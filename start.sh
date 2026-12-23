#!/usr/bin/env bash
# ──────────────────────────────────────────────────────────────
#                           POSTdinus
#         Simple & Efficient Point of Sale (PoS) System
#
#             Author      : Tdinus.com
#             Copyright   : (C) 2026 Tdinus.com
#             License     : POSTdinus License
# ──────────────────────────────────────────────────────────────

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

echo "============================================================"
echo "                     POSTdinus PoS                          "
echo "           Simple & Efficient Point of Sale System          "
echo "                  Powered by Tdinus.com                     "
echo "============================================================"
echo ""

# 1. Cek runtime Bun
BUN_BIN=""
if command -v bun &> /dev/null; then
    BUN_BIN="bun"
elif [ -f "$SCRIPT_DIR/.bin/bun" ]; then
    BUN_BIN="$SCRIPT_DIR/.bin/bun"
fi

if [ -z "$BUN_BIN" ]; then
    echo "[INFO] Runtime Bun belum terpasang di sistem ini."
    echo "[INFO] Mengunduh runtime Bun resmi..."
    mkdir -p "$SCRIPT_DIR/.bin"
    curl -fsSL https://bun.sh/install | BUN_INSTALL="$SCRIPT_DIR/.bin" bash
    BUN_BIN="$SCRIPT_DIR/.bin/bin/bun"
fi

# 2. Cek dependensi
if [ ! -d "node_modules" ]; then
    echo "[INFO] Memasang dependensi aplikasi..."
    "$BUN_BIN" install
fi

# 3. Cek build frontend
if [ ! -f "dist/index.html" ]; then
    echo "[INFO] Menyiapkan file produksi frontend..."
    "$BUN_BIN" run frontend:build
fi
if [ ! -f "src/setup/dist/index.html" ]; then
    echo "[INFO] Menyiapkan file produksi wizard setup..."
    "$BUN_BIN" run setup:build
fi

# 4. Deteksi apakah .env sudah ada
if [ ! -f ".env" ]; then
    echo "============================================================"
    echo "          SETUP BASIS DATA PERTAMA KALI (FRESH SETUP)       "
    echo "============================================================"
    echo "Pilih mode database yang ingin digunakan:"
    echo ""
    echo " [1] SQLite  (Paling Praktis & 100% Offline)"
    echo "     -> Tanpa perlu install server MySQL/Postgres."
    echo "     -> Langsung siap digunakan seketika."
    echo ""
    echo " [2] MySQL / MariaDB (Untuk Multi-Kasir / Jaringan Toko)"
    echo "     -> Hubungkan ke server MySQL lokal atau server jaringan."
    echo ""
    echo " [3] Setup Lengkap via Web Browser (GUI)"
    echo "============================================================"
    read -rp "Masukkan pilihan [1/2/3, default: 1]: " DB_CHOICE
    DB_CHOICE="${DB_CHOICE:-1}"

    if [ "$DB_CHOICE" = "2" ]; then
        echo "[INFO] Memeriksa apakah server MySQL lokal aktif di port 3306..."
        if nc -z 127.0.0.1 3306 2>/dev/null; then
            echo "[OK] Server MySQL aktif di port 3306!"
        else
            echo "[PERINGATAN] Server MySQL lokal di port 3306 belum terdeteksi aktif."
            echo "Pastikan service MySQL/MariaDB sudah dijalankan (misal: sudo systemctl start mysql)."
        fi
    fi
fi

echo "[INFO] Menjalankan POSTdinus Server..."
"$BUN_BIN" run index.ts
