@echo off
setlocal enabledelayedexpansion
title POSTdinus - Database Server Installer Helper

echo ============================================================
echo       POSTdinus - Database Server Installer Helper          
echo ============================================================
echo.
echo Skrip ini membantu Anda memasang Server Database (MariaDB/MySQL)
echo di komputer Windows ini agar dapat digunakan untuk mode multi-kasir.
echo.
echo Jika Anda HANYA membutuhkan kasir di komputer ini (Single-PC),
echo Anda TIDAK PERLU memasang server database; cukup pilih SQLite
echo saat menjalankan start.bat (100%% offline, langsung siap pakai).
echo.
echo ============================================================
echo Pilihan Penyediaan Server Database:
echo  [1] Pasang MariaDB Server secara otomatis via Windows Package Manager (winget)
echo  [2] Buka halaman download XAMPP (Apache + MySQL) di browser
echo  [3] Buka halaman resmi download MariaDB Server di browser
echo  [4] Batal / Kembali (Gunakan SQLite)
echo ============================================================
echo.

set /p OPTION="Pilih opsi [1/2/3/4]: "

if "%OPTION%"=="1" (
    echo.
    echo [INFO] Memeriksa Windows Package Manager (winget)...
    where winget >nul 2>&1
    if %errorlevel% equ 0 (
        echo [INFO] Memulai instalasi MariaDB Server melalui winget...
        echo Silakan setujui dialog Administrator (UAC) jika muncul di layar.
        winget install MariaDB.Server --accept-package-agreements --accept-source-agreements
        echo.
        echo [INFO] Instalasi selesai! Pastikan layanan MariaDB aktif,
        echo lalu jalankan start.bat untuk melanjutkan setup POSTdinus.
    ) else (
        echo [PERINGATAN] winget tidak tersedia di versi Windows ini.
        echo Membuka halaman unduhan resmi MariaDB di browser Anda...
        start https://mariadb.org/download/
    )
) else if "%OPTION%"=="2" (
    echo [INFO] Membuka halaman unduh XAMPP di browser...
    start https://www.apachefriends.org/download.html
) else if "%OPTION%"=="3" (
    echo [INFO] Membuka halaman unduh resmi MariaDB...
    start https://mariadb.org/download/
) else (
    echo [INFO] Dibatalkan. Silakan jalankan start.bat dan pilih opsi [1] SQLite.
)

echo.
pause
