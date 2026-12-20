"""Penerima scan di laptop: mengetik kode dari HP ke jendela yang sedang aktif, lalu Enter.

Jalankan:  python receiver.py
Opsi:      --port 8765   --pin 123456   --no-enter
"""
import argparse, hmac, json, random, socket, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

try:
    import pyautogui
except ImportError:
    raise SystemExit("Pustaka pyautogui belum terpasang. Jalankan:  pip install pyautogui")

pyautogui.FAILSAFE = False
lock = threading.Lock()
args = None


def local_ips():
    ips = set()
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            ips.add(info[4][0])
    except OSError:
        pass
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("10.255.255.255", 1))
        ips.add(s.getsockname()[0])
        s.close()
    except OSError:
        pass
    return sorted(i for i in ips if not i.startswith("127."))


class Handler(BaseHTTPRequestHandler):
    def _reply(self, code, text="ok"):
        body = text.encode()
        self.send_response(code)
        self.send_header("Content-Type", "text/plain; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _authed(self):
        return hmac.compare_digest(self.headers.get("X-PIN", ""), args.pin)

    def do_GET(self):
        if self.path != "/ping":
            return self._reply(404, "not found")
        self._reply(200 if self._authed() else 403, "ok" if self._authed() else "pin salah")

    def do_POST(self):
        if self.path != "/scan":
            return self._reply(404, "not found")
        if not self._authed():
            return self._reply(403, "pin salah")
        try:
            n = int(self.headers.get("Content-Length", 0))
            code = str(json.loads(self.rfile.read(n))["code"]).strip()
        except Exception:
            return self._reply(400, "data tidak valid")
        if not code or len(code) > 200:
            return self._reply(400, "kode kosong atau terlalu panjang")
        with lock:
            pyautogui.write(code, interval=0.005)
            if not args.no_enter:
                pyautogui.press("enter")
        print("Diketik:", code)
        self._reply(200)

    def log_message(self, *a):
        pass


def main():
    global args
    p = argparse.ArgumentParser()
    p.add_argument("--port", type=int, default=8765)
    p.add_argument("--pin", default="".join(random.choice("0123456789") for _ in range(6)))
    p.add_argument("--no-enter", action="store_true", help="jangan tekan Enter setelah mengetik")
    args = p.parse_args()
    print("=" * 50)
    print("Penerima scan siap.")
    print("PIN        :", args.pin)
    for ip in local_ips():
        print("Alamat     : %s:%d" % (ip, args.port))
    print("USB adb    : 127.0.0.1:%d  (setelah: adb reverse tcp:%d tcp:%d)" % (args.port, args.port, args.port))
    print("Klik dulu jendela/sel tujuan (misalnya Excel), lalu scan dari HP.")
    print("Tekan Ctrl+C untuk berhenti.")
    print("=" * 50)
    ThreadingHTTPServer(("0.0.0.0", args.port), Handler).serve_forever()


if __name__ == "__main__":
    main()
