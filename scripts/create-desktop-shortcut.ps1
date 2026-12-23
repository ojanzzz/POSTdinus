# Script Pembuat Shortcut Desktop untuk POSTdinus
param(
    [string]$Port = "80",
    [string]$Protocol = "http"
)

$ErrorActionPreference = "SilentlyContinue"

try {
    $scriptDir = Split-Path -Parent $PSScriptRoot
    if (-not $scriptDir) { $scriptDir = (Get-Location).Path }
    
    $desktopPath = [Environment]::GetFolderPath([Environment+SpecialFolder]::Desktop)
    if (-not (Test-Path $desktopPath)) {
        $desktopPath = Join-Path $env:USERPROFILE "Desktop"
    }

    $iconPath = Join-Path $scriptDir "dist\favicon.ico"
    if (-not (Test-Path $iconPath)) {
        $iconPath = Join-Path $scriptDir "frontend\public\favicon.ico"
    }

    $batPath = Join-Path $scriptDir "start.bat"
    $urlPortSuffix = if ($Port -eq "80" -or $Port -eq "443") { "" } else { ":$Port" }
    $appUrl = "$Protocol`://localhost$urlPortSuffix"

    $wshShell = New-Object -ComObject WScript.Shell

    # Cari browser untuk App-Mode (Chrome atau Edge)
    $browserExe = ""
    $chromePath1 = "C:\Program Files\Google\Chrome\Application\chrome.exe"
    $chromePath2 = "C:\Program Files (x86)\Google\Chrome\Application\chrome.exe"
    $edgePath1 = "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
    $edgePath2 = "C:\Program Files\Microsoft\Edge\Application\msedge.exe"

    if (Test-Path $chromePath1) { $browserExe = $chromePath1 }
    elseif (Test-Path $chromePath2) { $browserExe = $chromePath2 }
    elseif (Test-Path $edgePath1) { $browserExe = $edgePath1 }
    elseif (Test-Path $edgePath2) { $browserExe = $edgePath2 }

    # 1. Shortcut Utama: POSTdinus Kasir (Membuka langsung sebagai Aplikasi Desktop Standalone)
    if ($browserExe) {
        $appShortcutPath = Join-Path $desktopPath "POSTdinus Kasir.lnk"
        $appShortcut = $wshShell.CreateShortcut($appShortcutPath)
        $appShortcut.TargetPath = $browserExe
        $appShortcut.Arguments = "--app=$appUrl"
        $appShortcut.WorkingDirectory = $scriptDir
        if (Test-Path $iconPath) {
            $appShortcut.IconLocation = "$iconPath,0"
        }
        $appShortcut.Description = "Aplikasi Kasir POSTdinus - Akses Langsung Mode Aplikasi"
        $appShortcut.WindowStyle = 1
        $appShortcut.Save()
        Write-Host "[OK] Shortcut Aplikasi Standalone dibuat: $appShortcutPath" -ForegroundColor Green
    }

    # 2. Shortcut Server: POSTdinus (Jalankan Server)
    $serverShortcutPath = Join-Path $desktopPath "POSTdinus (Jalankan Server).lnk"
    $serverShortcut = $wshShell.CreateShortcut($serverShortcutPath)
    $serverShortcut.TargetPath = $batPath
    $serverShortcut.WorkingDirectory = $scriptDir
    if (Test-Path $iconPath) {
        $serverShortcut.IconLocation = "$iconPath,0"
    }
    $serverShortcut.Description = "Menjalankan Server POSTdinus dan Membuka Aplikasi"
    $serverShortcut.WindowStyle = 1
    $serverShortcut.Save()
    Write-Host "[OK] Shortcut Server dibuat: $serverShortcutPath" -ForegroundColor Green

    # 3. Shortcut Web Langsung (.url)
    $urlShortcutPath = Join-Path $desktopPath "POSTdinus Web.url"
    $urlContent = @"
[InternetShortcut]
URL=$appUrl
IconFile=$iconPath
IconIndex=0
"@
    Set-Content -Path $urlShortcutPath -Value $urlContent -Encoding ASCII
    Write-Host "[OK] Shortcut Browser Web dibuat: $urlShortcutPath" -ForegroundColor Green

    # Hapus file shortcut lama jika ada nama sebelumnya
    $oldLnk = Join-Path $desktopPath "POSTdinus PoS.lnk"
    if (Test-Path $oldLnk) {
        Remove-Item $oldLnk -Force -ErrorAction SilentlyContinue
    }

    exit 0
} catch {
    Write-Host "[ERROR] Gagal membuat shortcut: $_" -ForegroundColor Red
    exit 1
}
