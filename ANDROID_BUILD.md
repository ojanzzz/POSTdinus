# Panduan Akses dari HP & Build APK Android — POSTdinus

Dokumen ini menjelaskan dua cara mengakses **POSTdinus** dari HP Android/iOS pada jaringan WiFi/LAN yang sama, serta cara build file **`.apk`** Android.

---

## 1. Cara Mengakses POSTdinus dari HP (Tanpa Install APK — Langsung via Browser)

Server POSTdinus yang berjalan di PC (baik versi web maupun versi Desktop `.exe`) otomatis mendengarkan semua interface jaringan (`0.0.0.0` / `::`).

1. **Pastikan PC dan HP terhubung ke WiFi/Router yang sama.**
2. **Cek alamat IP & Port server POSTdinus di PC:**
   - Buka POSTdinus sebagai **Administrator** → masuk ke menu **Pengaturan → Jaringan**, lalu lihat **URL Akses LAN** (contoh: `http://192.168.1.10:18080`).
   - Atau lewat CMD di PC: jalankan `ipconfig` dan lihat **IPv4 Address** pada adapter Wi-Fi/Ethernet.
3. **Buka Firewall Windows (jika HP belum bisa terhubung):**
   Jalankan Command Prompt (Run as Administrator) di PC:
   ```cmd
   netsh advfirewall firewall add rule name="POSTdinus Server" dir=in action=allow protocol=TCP localport=18080
   ```
   *(Ganti `18080` dengan port aktif POSTdinus jika berbeda).*
4. **Buka di Browser HP (Chrome/Safari):**
   Ketik `http://<IP-PC>:<PORT>` (contoh: `http://192.168.1.10:18080`), lalu login seperti biasa. Semua fitur (Kasir, QRIS, Stok, Pembukuan, Realtime SSE) bekerja identik.

---

## 2. Aplikasi Android APK (`mobile/`)

Proyek native Android berbasis **Capacitor** sudah disiapkan di folder `mobile/` dengan fitur:
- **App ID:** `com.tdinus.postdinus` (`POSTdinus`, Powered by `Tdinus.com`).
- **Auto-Connect LAN:** Menyimpan alamat server PC (`http://192.168.x.x:18080`), mengecek koneksi `/ping`, dan memuat aplikasi POSTdinus penuh di dalam WebView Android (`usesCleartextTraffic="true"`).
- **100% Fitur Sama Persis:** Login, Kasir, QRIS offline/dinamis, Cetak Struk, Manajemen Barang, Pembukuan, dan SSE Realtime bekerja penuh karena langsung terhubung ke server PC lokal.

---

## 3. Cara Build File `.apk`

### Opsi A — Build Otomatis via GitHub Actions (Tanpa Install Android Studio di PC)
Workflow sudah tersedia di `.github/workflows/android-apk.yml`.
1. Push perubahan ke repository GitHub (`ojanzzz/POSTdinus`).
2. Buka tab **Actions** di GitHub → pilih workflow **Build Android APK** → klik **Run workflow**.
3. Setelah selesai, unduh file **`POSTdinus-Android-APK`** (`app-debug.apk`) dari bagian Artifacts dan instal di HP Android.

### Opsi B — Build Lokal di Windows
Prasyarat lokal yang wajib terpasang:
- **Java JDK 17** (Eclipse Temurin / OpenJDK 17)
- **Android SDK** (melalui Android Studio atau Android Command Line Tools, dengan env `ANDROID_HOME`)

Langkah build lokal:
```bash
cd mobile
bun install
bunx cap sync android
cd android
gradlew assembleDebug
```
Output APK akan berada di:
`mobile/android/app/build/outputs/apk/debug/app-debug.apk`
