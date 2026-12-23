@echo off
setlocal enabledelayedexpansion
title POSTdinus - Point of Sale (PoS)

echo ============================================================
echo                      POSTdinus PoS                          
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

:: 2. Jika Bun belum ada, unduh Bun portabel otomatis menggunakan PowerShell bawaan Windows
if "%BUN_BIN%"=="" (
    echo [INFO] Runtime Bun belum terpasang di komputer ini.
    echo [INFO] Mengunduh runtime Bun portabel resmi dari GitHub...
    if not exist "%SCRIPT_DIR%.bin" mkdir "%SCRIPT_DIR%.bin"
    
    powershell -NoProfile -ExecutionPolicy Bypass -Command ^
        "$ProgressPreference = 'SilentlyContinue';" ^
        "$zipPath = Join-Path $env:TEMP 'bun-windows-x64.zip';" ^
        "$url = 'https://github.com/oven-sh/bun/releases/latest/download/bun-windows-x64.zip';" ^
        "Write-Host '[INFO] Mengunduh dari:' $url;" ^
        "Invoke-WebRequest -Uri $url -OutFile $zipPath;" ^
        "Write-Host '[INFO] Mengekstrak bun.exe ke folder .bin...';" ^
        "Expand-Archive -Path $zipPath -DestinationPath $env:TEMP\bun-temp -Force;" ^
        "Copy-Item -Path $env:TEMP\bun-temp\bun-windows-x64\bun.exe -Destination '%SCRIPT_DIR%.bin\bun.exe' -Force;" ^
        "Remove-Item -Path $zipPath -Force -ErrorAction SilentlyContinue;" ^
        "Remove-Item -Path $env:TEMP\bun-temp -Recurse -Force -ErrorAction SilentlyContinue;"
    
    if exist "%SCRIPT_DIR%.bin\bun.exe" (
        set "BUN_BIN=%SCRIPT_DIR%.bin\bun.exe"
        echo [INFO] Bun portabel berhasil disiapkan di folder .bin\bun.exe!
    ) else (
        echo [ERROR] Gagal mengunduh Bun portabel secara otomatis.
        echo [SOLUSI] Pastikan koneksi internet aktif atau pasang Bun secara manual via https://bun.sh
        pause
        exit /b 1
    )
)

:: 3. Verifikasi dependensi node_modules
if not exist "node_modules\" (
    echo [INFO] Memasang dependensi aplikasi...
    "%BUN_BIN%" install
)

:: 4. Verifikasi build frontend
if not exist "dist\index.html" (
    echo [INFO] Menyiapkan file produksi frontend...
    "%BUN_BIN%" run frontend:build
)
if not exist "src\setup\dist\index.html" (
    echo [INFO] Menyiapkan file produksi wizard setup...
    "%BUN_BIN%" run setup:build
)

:: 5. Deteksi apakah file konfigurasi .env sudah ada
if not exist ".env" (
    echo ============================================================
    echo           SETUP BASIS DATA PERTAMA KALI (FRESH SETUP)        
    echo ============================================================
    echo Pilih mode database yang ingin digunakan:
    echo.
    echo  [1] SQLite  (Paling Praktis ^& 100%% Offline)
    echo      -> Cocok untuk komputer fresh tanpa perlu install MySQL.
    echo      -> Langsung siap digunakan seketika.
    echo.
    echo  [2] MySQL / MariaDB (Untuk Multi-Kasir / Jaringan Toko)
    echo      -> Gunakan server MySQL lokal (XAMPP/Laragon/Service)
    echo         atau database server di jaringan LAN/Cloud.
    echo.
    echo  [3] Setup Lengkap via Web Browser (GUI)
    echo      -> Panduan visual lengkap di browser.
    echo ============================================================
    set /p DB_CHOICE="Masukkan nomor pilihan [1/2/3, default: 1]: "
    if "!DB_CHOICE!"=="" set "DB_CHOICE=1"

    if "!DB_CHOICE!"=="2" (
        echo.
        echo [INFO] Memeriksa apakah server MySQL lokal aktif di port 3306...
        powershell -NoProfile -Command ^
            "$client = New-Object System.Net.Sockets.TcpClient;" ^
            "try { $client.Connect('127.0.0.1', 3306); Write-Host '[OK] Server MySQL aktif di port 3306!'; $client.Close(); } catch { Write-Host '[PERINGATAN] Server MySQL lokal di port 3306 belum aktif. Pastikan XAMPP/MySQL service sudah di-START atau jalankan scripts\install-db-server.bat'; }"
        echo.
        echo Menjalankan wizard setup untuk mengonfigurasi MySQL...
    )
)

:: 6. Buat / Pastikan Shortcut Desktop tersedia di Windows
powershell -NoProfile -ExecutionPolicy Bypass -File "scripts\create-desktop-shortcut.ps1" >nul 2>&1

:: 7. Jalankan pemeriksaan kesehatan dan server aplikasi
echo [INFO] Menjalankan POSTdinus Server...
"%BUN_BIN%" run index.ts

if %errorlevel% neq 0 (
    echo.
    echo [ERROR] Server berhenti dengan kode error: %errorlevel%
    pause
)
