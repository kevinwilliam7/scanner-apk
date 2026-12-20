import { useEffect, useRef, useState } from 'react';
import {
  View, Text, TextInput, Pressable, ScrollView, StyleSheet, Switch, Vibration, StatusBar,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { useKeepAwake } from 'expo-keep-awake';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as XLSX from 'xlsx';

const C = { bg: '#f3f1ec', panel: '#fff', ink: '#1d2320', mute: '#66706b', line: '#d9d6cd', acc: '#0f5c4a', ok: '#3ddc97', bad: '#ff6b5e' };
const TYPES = ['ean13', 'ean8', 'upc_a', 'upc_e', 'code128', 'code39', 'code93', 'itf14', 'codabar', 'qr'];
const norm = (v) => String(v ?? '').trim().replace(/\s+/g, '');

export default function App() {
  useKeepAwake();
  const [perm, askPerm] = useCameraPermissions();
  const [camOn, setCamOn] = useState(false);
  const [torch, setTorch] = useState(false);
  const [fileName, setFileName] = useState('');
  const [headers, setHeaders] = useState([]);
  const [rows, setRows] = useState([]);
  const [colIdx, setColIdx] = useState(0);
  const [live, setLive] = useState(null); // {code, state, label}
  const [hit, setHit] = useState(null);
  const [hist, setHist] = useState([]);
  const [sendOn, setSendOn] = useState(false);
  const [addr, setAddr] = useState('192.168.1.10:8765');
  const [pin, setPin] = useState('');
  const [net, setNet] = useState('');
  const last = useRef({ code: '', t: 0 });
  const players = useRef({});
  const state = useRef({});
  state.current = { rows, headers, colIdx, sendOn, addr, pin };

  useEffect(() => {
    setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
    players.current.ok = createAudioPlayer(require('./assets/ok.wav'));
    players.current.bad = createAudioPlayer(require('./assets/bad.wav'));
    AsyncStorage.getItem('cfg').then((s) => {
      if (!s) return;
      const c = JSON.parse(s);
      if (c.addr) setAddr(c.addr);
      if (c.pin) setPin(c.pin);
      if (c.sendOn) setSendOn(true);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    AsyncStorage.setItem('cfg', JSON.stringify({ addr, pin, sendOn })).catch(() => {});
  }, [addr, pin, sendOn]);

  const beep = (ok) => {
    const p = ok ? players.current.ok : players.current.bad;
    try { p.seekTo(0); p.play(); } catch (e) {}
    Vibration.vibrate(ok ? 60 : [0, 80, 60, 80]);
  };

  async function pickFile() {
    try {
      const r = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true });
      if (r.canceled) return;
      const asset = r.assets[0];
      const buf = await new File(asset.uri).arrayBuffer();
      const wb = XLSX.read(new Uint8Array(buf), { type: 'array' });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const all = XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: '' });
      const hs = (all[0] || []).map((h, i) => String(h).trim() || `Kolom ${i + 1}`);
      const guess = hs.findIndex((h) => /barcode|bar code|kode|sku|ean|upc/i.test(h));
      setHeaders(hs); setRows(all.slice(1)); setColIdx(guess >= 0 ? guess : 0);
      setFileName(`${asset.name} (${all.length - 1} baris)`);
    } catch (e) {
      setFileName('File tidak bisa dibaca. Gunakan .xlsx, .xls, atau .csv.');
    }
  }

  async function sendToLaptop(code) {
    const s = state.current;
    if (!s.sendOn) return;
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 3000);
    try {
      const res = await fetch(`http://${s.addr.trim()}/scan`, {
        method: 'POST', signal: ctl.signal,
        headers: { 'Content-Type': 'application/json', 'X-PIN': s.pin.trim() },
        body: JSON.stringify({ code }),
      });
      setNet(res.ok ? 'Terkirim ke laptop' : res.status === 403 ? 'PIN salah' : `Laptop menolak (${res.status})`);
    } catch (e) {
      setNet('Laptop tidak terjangkau. Cek alamat dan koneksi.');
    } finally { clearTimeout(timer); }
  }

  async function testLaptop() {
    setNet('Menguji...');
    const s = state.current;
    try {
      const res = await fetch(`http://${s.addr.trim()}/ping`, { headers: { 'X-PIN': s.pin.trim() } });
      setNet(res.ok ? 'Tersambung ke laptop' : res.status === 403 ? 'PIN salah' : `Laptop menolak (${res.status})`);
    } catch (e) { setNet('Laptop tidak terjangkau. Cek alamat dan koneksi.'); }
  }

  function onScan({ data }) {
    const code = String(data).trim();
    const now = Date.now();
    if (!code || (code === last.current.code && now - last.current.t < 2500)) return;
    last.current = { code, t: now };
    const s = state.current;
    let found = null;
    for (const r of s.rows) { if (norm(r[s.colIdx]) === norm(code)) { found = r; break; } }
    const label = found ? String(found.filter((x, i) => i !== s.colIdx && x !== '')[0] || 'Ditemukan') : '';
    const st = !s.rows.length ? 'nofile' : found ? 'ok' : 'bad';
    setLive({ code, state: st, label });
    setHit(found);
    setHist((h) => [{ code, st, label, id: now }, ...h].slice(0, 15));
    beep(st === 'ok' || st === 'nofile');
    sendToLaptop(code);
  }

  const msg = (l) => (l.state === 'ok' ? l.label : l.state === 'bad' ? 'Tidak ada di Excel' : 'Belum ada file Excel');
  const color = (st) => (st === 'ok' ? C.ok : st === 'bad' ? C.bad : '#aaa');

  return (
    <View style={s.root}>
      <StatusBar barStyle="dark-content" />
      <ScrollView contentContainerStyle={s.pad} keyboardShouldPersistTaps="handled">
        <Text style={s.h1}>Scanner Barcode</Text>

        <View style={s.cam}>
          {camOn && perm?.granted ? (
            <>
              <CameraView
                style={StyleSheet.absoluteFill}
                facing="back"
                autofocus="on"
                enableTorch={torch}
                barcodeScannerSettings={{ barcodeTypes: TYPES }}
                onBarcodeScanned={onScan}
              />
              <View pointerEvents="none" style={s.shade}>
                <View style={s.frame}>
                  {['tl', 'tr', 'bl', 'br'].map((k) => <View key={k} style={[s.corner, s[k]]} />)}
                </View>
              </View>
              <Text style={s.hint}>Arahkan barcode ke dalam kotak</Text>
              {live && (
                <View pointerEvents="none" style={[s.live, { borderLeftColor: color(live.state) }]}>
                  <Text style={s.liveCode} numberOfLines={2}>{live.code}</Text>
                  <Text style={s.liveMsg}>{msg(live)}</Text>
                </View>
              )}
              <Pressable style={[s.torch, torch && s.torchOn]} onPress={() => setTorch(!torch)}>
                <Text style={[s.torchTxt, torch && { color: C.ink }]}>{torch ? 'Flash nyala' : 'Flash mati'}</Text>
              </Pressable>
            </>
          ) : (
            <View style={s.camOff}><Text style={s.camOffTxt}>Kamera mati</Text></View>
          )}
        </View>

        <Pressable
          style={s.btn}
          onPress={async () => {
            if (!camOn && !perm?.granted) { const r = await askPerm(); if (!r.granted) return; }
            setCamOn(!camOn); setTorch(false);
          }}>
          <Text style={s.btnTxt}>{camOn ? 'Tutup kamera' : 'Buka kamera'}</Text>
        </Pressable>

        <View style={s.card}>
          <Text style={s.h2}>File Excel</Text>
          <Pressable style={s.btnGhost} onPress={pickFile}><Text style={s.btnGhostTxt}>Pilih file Excel</Text></Pressable>
          <Text style={s.mute}>{fileName || 'Belum ada file.'}</Text>
          {headers.length > 0 && (
            <>
              <Text style={[s.mute, { marginTop: 8 }]}>Kolom barcode:</Text>
              <View style={s.chips}>
                {headers.map((h, i) => (
                  <Pressable key={i} onPress={() => setColIdx(i)} style={[s.chip, i === colIdx && s.chipOn]}>
                    <Text style={[s.chipTxt, i === colIdx && { color: '#fff' }]}>{h}</Text>
                  </Pressable>
                ))}
              </View>
            </>
          )}
        </View>

        <View style={s.card}>
          <View style={s.rowBetween}>
            <Text style={s.h2}>Kirim ke laptop</Text>
            <Switch value={sendOn} onValueChange={setSendOn} trackColor={{ true: C.acc }} />
          </View>
          <Text style={s.mute}>Hasil scan diketik otomatis di laptop, lalu Enter.</Text>
          <Text style={s.label}>Alamat laptop (IP:port)</Text>
          <TextInput style={s.input} value={addr} onChangeText={setAddr} autoCapitalize="none" autoCorrect={false} />
          <Text style={s.label}>PIN (tampil di program laptop)</Text>
          <TextInput style={s.input} value={pin} onChangeText={setPin} keyboardType="number-pad" />
          <Pressable style={[s.btnGhost, { marginTop: 10 }]} onPress={testLaptop}><Text style={s.btnGhostTxt}>Tes koneksi</Text></Pressable>
          {!!net && <Text style={s.net}>{net}</Text>}
        </View>

        <View style={s.card}>
          <Text style={s.h2}>Hasil terakhir</Text>
          {live ? (
            <>
              <Text style={s.code}>{live.code}</Text>
              <Text style={[s.msg, { color: live.state === 'bad' ? '#b3261e' : C.acc }]}>{msg(live)}</Text>
              {hit && headers.map((h, i) => (
                <View key={i} style={s.kv}><Text style={s.k}>{h}</Text><Text style={s.v}>{hit[i] === '' ? '-' : hit[i]}</Text></View>
              ))}
            </>
          ) : <Text style={s.mute}>Menunggu pindaian.</Text>}
        </View>

        <View style={s.card}>
          <Text style={s.h2}>Riwayat</Text>
          {hist.length === 0 && <Text style={s.mute}>Belum ada.</Text>}
          {hist.map((h) => (
            <View key={h.id} style={s.hrow}>
              <Text style={s.hcode}>{h.code}</Text>
              <Text style={[s.mute, h.st === 'bad' && { color: '#b3261e' }]}>{h.st === 'ok' ? h.label : h.st === 'bad' ? 'Tidak ditemukan' : '-'}</Text>
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  pad: { padding: 16, paddingTop: 48, paddingBottom: 40 },
  h1: { fontSize: 22, fontWeight: '700', color: C.ink, marginBottom: 12 },
  h2: { fontSize: 16, fontWeight: '700', color: C.ink },
  cam: { height: 320, borderRadius: 10, overflow: 'hidden', backgroundColor: '#000' },
  camOff: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  camOffTxt: { color: '#999' },
  shade: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  frame: { width: '80%', height: '45%', borderRadius: 6, borderColor: 'rgba(255,255,255,.35)', borderWidth: 1 },
  corner: { position: 'absolute', width: 28, height: 28, borderColor: '#fff' },
  tl: { left: -2, top: -2, borderLeftWidth: 4, borderTopWidth: 4 },
  tr: { right: -2, top: -2, borderRightWidth: 4, borderTopWidth: 4 },
  bl: { left: -2, bottom: -2, borderLeftWidth: 4, borderBottomWidth: 4 },
  br: { right: -2, bottom: -2, borderRightWidth: 4, borderBottomWidth: 4 },
  hint: { position: 'absolute', bottom: 8, width: '100%', textAlign: 'center', color: '#fff', fontSize: 13 },
  live: { position: 'absolute', left: 10, right: 120, top: 10, backgroundColor: 'rgba(0,0,0,.72)', padding: 8, borderRadius: 8, borderLeftWidth: 5 },
  liveCode: { color: '#fff', fontWeight: '700', fontSize: 16 },
  liveMsg: { color: '#fff', fontSize: 13, opacity: 0.9 },
  torch: { position: 'absolute', right: 10, top: 10, width: 100, paddingVertical: 10, borderRadius: 8, backgroundColor: 'rgba(0,0,0,.72)', borderWidth: 1, borderColor: 'rgba(255,255,255,.5)', alignItems: 'center' },
  torchOn: { backgroundColor: '#ffd23f', borderColor: '#ffd23f' },
  torchTxt: { color: '#fff', fontSize: 13, fontWeight: '600' },
  btn: { backgroundColor: C.acc, padding: 14, borderRadius: 8, alignItems: 'center', marginTop: 10 },
  btnTxt: { color: '#fff', fontWeight: '700', fontSize: 16 },
  btnGhost: { borderWidth: 1, borderColor: C.line, padding: 12, borderRadius: 8, alignItems: 'center', marginTop: 8 },
  btnGhostTxt: { color: C.ink, fontWeight: '600' },
  card: { backgroundColor: C.panel, borderColor: C.line, borderWidth: 1, borderRadius: 10, padding: 14, marginTop: 12 },
  mute: { color: C.mute, fontSize: 14, marginTop: 6 },
  label: { color: C.mute, fontSize: 13, marginTop: 10, marginBottom: 4 },
  input: { borderWidth: 1, borderColor: C.line, borderRadius: 8, padding: 10, fontSize: 16, color: C.ink, backgroundColor: C.bg },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  chip: { borderWidth: 1, borderColor: C.line, borderRadius: 16, paddingVertical: 6, paddingHorizontal: 12 },
  chipOn: { backgroundColor: C.acc, borderColor: C.acc },
  chipTxt: { color: C.ink, fontSize: 13 },
  net: { marginTop: 8, color: C.ink, fontWeight: '600' },
  code: { fontSize: 18, fontWeight: '700', color: C.ink, marginTop: 8 },
  msg: { fontWeight: '700', marginTop: 2 },
  kv: { flexDirection: 'row', marginTop: 6, gap: 10 },
  k: { width: '35%', color: C.mute, fontSize: 14 },
  v: { flex: 1, color: C.ink, fontSize: 15 },
  hrow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8, borderTopWidth: 1, borderTopColor: C.line, gap: 8 },
  hcode: { color: C.ink, fontWeight: '600', flexShrink: 1 },
});
