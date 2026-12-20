# Scanner Barcode (React Native / Expo)

Aplikasi Android untuk memindai barcode dengan kamera HP, mencarinya di file Excel,
dan (opsional) mengetikkan hasilnya ke laptop lalu menekan Enter.

Isi proyek:
- `App.js` ... aplikasi di HP
- `laptop/receiver.py` ... program kecil di laptop (Windows / Mac)
- `.github/workflows/build-apk.yml` ... berkas agar GitHub membuatkan file .apk

## Bagian 1. Membuat file .apk lewat GitHub (sekali saja)

1. Ekstrak file zip ini. Buat akun gratis di https://github.com lalu klik **New repository**
   (nama bebas, misalnya `scanner-barcode`, pilih **Private**), lalu **Create repository**.
2. Di halaman repository, klik **uploading an existing file**. Seret SEMUA isi folder proyek
   (termasuk folder `.github`, `assets`, dan `laptop`) ke halaman itu, lalu klik **Commit changes**.
   Jika folder `.github` tidak ikut terunggah (folder tersembunyi), pakai GitHub Desktop atau
   Add file > Create new file, ketik nama `.github/workflows/build-apk.yml`, lalu tempel isi berkas itu.
   Jangan unggah folder `node_modules`.
3. Buka tab **Actions**. Build akan berjalan sendiri (sekitar 10-20 menit). Jika tidak, pilih
   **Build APK** lalu **Run workflow**.
4. Setelah berlogo centang hijau, klik build itu, turun ke bagian **Artifacts**, unduh
   **scanner-barcode-apk**. Ekstrak zip-nya, di dalamnya ada file `.apk`.
5. Kirim `.apk` ke HP, buka, dan izinkan "pasang dari sumber tidak dikenal" jika diminta.
   Jika Google Play Protect memberi peringatan, pilih "Tetap instal" (ini aplikasi Anda sendiri).

Jika build gagal (tanda silang merah), buka langkah yang merah, salin pesan error-nya, dan kirim ke saya.

## Bagian 2. Program di laptop

1. Pasang Python 3 dari https://python.org (Windows: centang "Add Python to PATH").
2. Buka Terminal / Command Prompt di folder `laptop`, lalu:
   ```
   pip install pyautogui
   python receiver.py
   ```
3. Program menampilkan **PIN** dan **alamat** laptop. Biarkan jendela ini terbuka.
4. Windows: saat muncul peringatan firewall, izinkan untuk jaringan **Pribadi**.
   Mac: beri izin Terminal di Pengaturan Sistem > Privasi & Keamanan > **Aksesibilitas**.

## Bagian 3. Menyambungkan HP ke laptop (pilih satu)

**A. WiFi** (paling mudah): HP dan laptop di WiFi yang sama. Di aplikasi isi alamat seperti
yang tampil di program laptop, misalnya `192.168.1.10:8765`.

**B. Kabel USB, tethering**: di HP aktifkan **Pengaturan > Hotspot & tethering > Tethering USB**.
Jalankan `receiver.py` lagi, lalu pakai alamat yang tampil (biasanya `192.168.x.x`
atau `10.x.x.x` dari jaringan tethering).

**C. Kabel USB, adb** (paling stabil): aktifkan Opsi Pengembang > **Debugging USB** di HP, pasang
Android platform-tools di laptop, lalu jalankan `adb reverse tcp:8765 tcp:8765`.
Di aplikasi isi alamat `127.0.0.1:8765`.

Di aplikasi: nyalakan **Kirim ke laptop**, isi alamat dan PIN, tekan **Tes koneksi**.

## Bagian 4. Cara pakai

1. Buka aplikasi, **Pilih file Excel** (kirim dulu file-nya ke HP), pastikan kolom barcode benar.
2. **Buka kamera**, arahkan barcode ke kotak. Tombol **Flash** ada di pojok kanan atas kamera.
3. Di laptop, klik dulu sel atau kolom tujuan (misalnya sel di Excel). Setiap scan akan
   diketik di sana lalu Enter, sehingga kursor pindah ke bawah.
4. Agar data muncul otomatis di Excel laptop, di kolom sebelahnya pakai rumus, misalnya:
   `=XLOOKUP(A2; Data!A:A; Data!B:B; "tidak ada")`
   (tanda `;` atau `,` mengikuti pengaturan Excel Anda).

## Catatan

- PIN dibuat acak setiap program laptop dijalankan (atau tentukan sendiri: `python receiver.py --pin 123456`).
  PIN mencegah orang lain di jaringan yang sama mengetik ke laptop Anda.
- Opsi: `--no-enter` agar tidak menekan Enter, `--port` untuk mengganti port.
- Flash bergantung pada HP; hampir semua HP Android mendukungnya.
- Kotak di layar adalah panduan bidik. Barcode terbaca selama masuk ke area kamera.
- APK ini ditandatangani dengan kunci debug sehingga cocok untuk pemakaian pribadi, bukan untuk Play Store.
