# Panduan Build & Instalasi Desktop Windows — POSTdinus

**POSTdinus** versi Desktop Windows dikemas menggunakan **Electron** dengan **embedded Bun runtime** dan **SQLite lokal** sehingga dapat berjalan **100% offline** tanpa perlu instalasi manual Node.js, Bun, atau server database eksternal.

- **Nama Aplikasi:** POSTdinus
- **Publisher:** Tdinus.com
- **App ID:** `com.tdinus.postdinus`
- **Target Output:** Installer Windows NSIS (`.exe`, x64) di `release-desktop/POSTdinus Setup 2.5.1.exe`

---

## Arsitektur Teknis Desktop

1. **Embedded Backend (`resources/runtime/bun.exe` + `resources/backend/`)**
   - Menjalankan server backend POSTdinus (`index.ts`) secara lokal pada `http://127.0.0.1:<port>` (tanpa jendela terminal/CMD).
   - Mendukung **SQLite** (offline-ready, zero-config) serta **MySQL/MariaDB** dan **PostgreSQL** jika dibutuhkan untuk multi-kasir jaringan.
2. **Penyimpanan Data Terpisah (`%APPDATA%\POSTdinus\data\`)**
   - Konfigurasi `.env`, database SQLite (`database/postdinus.db`), foto profil (`profile_img/`), dan sertifikat TLS (`cert/`) disimpan di direktori data pengguna (`%APPDATA%\POSTdinus\data\`), sehingga aplikasi tetap berjalan lancar meskipun diinstal di folder `Program Files` yang bersifat *read-only*.
3. **Autentikasi, Session, Offline Mode, Struk Thermal & Barcode Scanner**
   - **Session & Cookie:** Frontend berjalan pada origin lokal yang sama (`http://127.0.0.1:<port>`), sehingga cookie `HttpOnly` (`SameSite=Lax`), `localStorage`, dan koneksi SSE (`/api/sse`) tetap persisten di dalam Electron WebView.
   - **Cetak Struk Thermal:** Mendukung dialog cetak sistem Windows (`window.print()`) dan format struk 58mm/80mm.
   - **Barcode Scanner (HID Keyboard):** Scanner USB/Bluetooth yang bekerja sebagai keyboard HID otomatis terbaca oleh input fokus di halaman Kasir.

---

## Prasyarat Build Ulang (Mesin Developer Windows)

Untuk melakukan build ulang installer `.exe`, pastikan mesin Windows memiliki:
- **Node.js** (v20+ atau v24+, sudah termasuk `npm`)
- **Bun** (v1.3+ / v1.4+)
- Koneksi internet saat pertama kali mengunduh binary Electron & NSIS (selanjutnya tersimpan di cache lokal `electron-builder`).

*(Catatan: Tidak memerlukan Rust/MSVC karena wrapper desktop menggunakan Electron + Bun runtime).*

---

## Cara Build Ulang Installer Windows (`.exe`)

Dari root proyek (`POSTdinus/`), jalankan:

```bash
bun run desktop:build
```

Perintah tersebut akan menjalankan tahapan berikut secara otomatis:
1. `bun run desktop:prepare` (`desktop/prepare-backend.mjs`):
   - Memastikan build produksi `dist/` dan `src/setup/dist/` tersedia.
   - Menyalin `bun.exe` ke `desktop/staging/runtime/`.
   - Menyalin `index.ts`, `src/`, `dist/`, `config/`, dan `database/migrations/` ke `desktop/staging/backend/` (tanpa `.env` maupun database lokal).
   - Memasang hanya *production dependencies* backend di `desktop/staging/backend/`.
2. `cd desktop && npm install`:
   - Memasang dependensi Electron & `electron-builder`.
3. `bun run build:win` (`electron-builder --win nsis`):
   - Menghasilkan installer di:
     - `release-desktop/POSTdinus Setup 2.5.1.exe`
     - Versi unpacked (portabel untuk pengujian cepat): `release-desktop/win-unpacked/POSTdinus.exe`

---

## Cara Menjalankan Mode Development Desktop

Jika ingin menguji tampilan desktop secara langsung tanpa membuat installer:

```bash
bun run desktop:dev
```

*(Catatan: Jika `npm` memblokir postinstall script `electron`, jalankan `node desktop/node_modules/electron/install.js` sekali terlebih dahulu).*

---

## Cara Instalasi di Komputer Kasir (Pengguna Akhir)

1. Salin dan jalankan file **`POSTdinus Setup 2.5.1.exe`**.
2. Pilih folder instalasi (default: `%LOCALAPPDATA%\Programs\POSTdinus`) lalu klik **Install**.
3. Setelah selesai, buka **POSTdinus** dari Desktop Shortcut atau Start Menu.
4. Pada pemakaian pertama, **Setup Wizard** akan muncul otomatis di jendela aplikasi:
   - Pilih protokol **HTTP** (rekomendasi port `18080` atau `8080` / `80` jika kosong).
   - Pilih mesin database **SQLite** untuk penggunaan kasir offline tunggal.
   - Buat akun **Administrator** (dan akun **Kasir** jika diperlukan) serta isi profil toko.
5. Setelah Setup Wizard selesai, login menggunakan akun yang telah dibuat dan aplikasi kasir siap digunakan.

---

## Catatan Troubleshooting

- **Error `winCodeSign` symlink di Windows saat build:**
  Konfigurasi `desktop/package.json` telah menyertakan `"signAndEditExecutable": false` agar proses build NSIS berjalan lancar di Windows tanpa memerlukan hak Administrator / Developer Mode untuk ekstraksi symlink macOS di arsip `winCodeSign`.
- **Reset Konfigurasi Awal Desktop:**
  Hapus folder `%APPDATA%\POSTdinus\data\` lalu jalankan ulang aplikasi untuk memulai Setup Wizard dari awal.
