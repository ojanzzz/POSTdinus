@echo off
setlocal enabledelayedexpansion
title POSTdinus - Installer ^& Setup Awal

echo ============================================================
echo         POSTdinus - Point of Sale (PoS) Installer           
echo            Simple ^& Efficient Point of Sale System          
echo                   Powered by Tdinus.com                     
echo ============================================================
echo.

set "SCRIPT_DIR=%~dp0"
cd /d "%SCRIPT_DIR%"

:: 1. Periksa ketersediaan Bun di sistem
set "BUN_BIN="
where bun >nul 2>&1
if %errorlevel% equ 0 (
    set "BUN_BIN=bun"
) else (
    if exist "%SCRIPT_DIR%.bin\bun.exe" (
        set "BUN_BIN=%SCRIPT_DIR%.bin\bun.exe"
    )
)

:: 2. Unduh Bun portabel otomatis jika belum ada
if "%BUN_BIN%"=="" (
    echo [1/5] Mengunduh runtime Bun portabel resmi...
    if not exist "%SCRIPT_DIR%.bin" mkdir "%SCRIPT_DIR%.bin"
    
    powershell -NoProfile -ExecutionPolicy Bypass -Command ^
        "$ProgressPreference = 'SilentlyContinue';" ^
        "$zipPath = Join-Path $env:TEMP 'bun-windows-x64.zip';" ^
        "$url = 'https://github.com/oven-sh/bun/releases/latest/download/bun-windows-x64.zip';" ^
        "Invoke-WebRequest -Uri $url -OutFile $zipPath;" ^
        "Expand-Archive -Path $zipPath -DestinationPath $env:TEMP\bun-temp -Force;" ^
        "Copy-Item -Path $env:TEMP\bun-temp\bun-windows-x64\bun.exe -Destination '%SCRIPT_DIR%.bin\bun.exe' -Force;" ^
        "Remove-Item -Path $zipPath -Force -ErrorAction SilentlyContinue;" ^
        "Remove-Item -Path $env:TEMP\bun-temp -Recurse -Force -ErrorAction SilentlyContinue;"
    
    if exist "%SCRIPT_DIR%.bin\bun.exe" (
        set "BUN_BIN=%SCRIPT_DIR%.bin\bun.exe"
        echo [OK] Runtime Bun siap!
    ) else (
        echo [ERROR] Gagal mengunduh Bun portabel otomatis.
        pause
        exit /b 1
    )
) else (
    echo [1/5] Runtime Bun terdeteksi: %BUN_BIN%
)

:: 3. Verifikasi dependensi node_modules
echo [2/5] Memeriksa dependensi aplikasi...
if not exist "node_modules\" (
    echo [INFO] Memasang paket dependensi...
    "%BUN_BIN%" install
) else (
    echo [OK] Dependensi node_modules sudah lengkap.
)

:: 4. Verifikasi berkas build frontend & wizard
echo [3/5] Memeriksa berkas produksi UI...
if not exist "dist\index.html" (
    echo [INFO] Membangun antarmuka utama POSTdinus...
    "%BUN_BIN%" run frontend:build
)
if not exist "src\setup\dist\index.html" (
    echo [INFO] Membangun antarmuka wizard instalasi...
    "%BUN_BIN%" run setup:build
)
echo [OK] Berkas produksi siap.

:: 5. Buat Shortcut di Desktop Pengguna
echo [4/5] Membuat Shortcut Desktop "POSTdinus PoS"...
powershell -NoProfile -ExecutionPolicy Bypass -File "scripts\create-desktop-shortcut.ps1"
echo [OK] Shortcut Desktop berhasil disiapkan!

:: 6. Jalankan Server / Setup Wizard
echo [5/5] Menjalankan POSTdinus...
echo.
echo ============================================================
echo   Jika ini instalasi pertama kali, jendela peramban (browser) 
echo   akan otomatis terbuka untuk memandu setup database, 
echo   akun admin, dan profil toko Anda.
echo ============================================================
echo.

"%BUN_BIN%" run index.ts

if %errorlevel% neq 0 (
    echo.
    echo [ERROR] Terjadi kesalahan saat menjalankan aplikasi (Kode: %errorlevel%).
    pause
)
