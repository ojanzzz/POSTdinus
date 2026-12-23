#!/usr/bin/env bash
# ──────────────────────────────────────────────────────────────
#            POSTdinus - Database Server Helper (Linux/Mac)
# ──────────────────────────────────────────────────────────────

set -e

echo "============================================================"
echo "      POSTdinus - Database Server Installer Helper          "
echo "============================================================"
echo ""
echo "Pilih opsi instalasi server MySQL / MariaDB:"
echo " [1] Ubuntu/Debian (sudo apt-get install mariadb-server)"
echo " [2] CentOS/RHEL/Fedora (sudo dnf install mariadb-server)"
echo " [3] macOS Homebrew (brew install mariadb)"
echo " [4] Batal (Gunakan SQLite tanpa server database)"
echo "============================================================"
read -rp "Pilihan Anda [1/2/3/4]: " OPTION

case "$OPTION" in
    1)
        echo "[INFO] Menjalankan apt update & install mariadb-server..."
        sudo apt-get update && sudo apt-get install -y mariadb-server
        sudo systemctl start mariadb
        sudo systemctl enable mariadb
        echo "[OK] MariaDB Server telah aktif!"
        ;;
    2)
        echo "[INFO] Menjalankan dnf install mariadb-server..."
        sudo dnf install -y mariadb-server
        sudo systemctl start mariadb
        sudo systemctl enable mariadb
        echo "[OK] MariaDB Server telah aktif!"
        ;;
    3)
        echo "[INFO] Menjalankan brew install mariadb..."
        brew install mariadb
        brew services start mariadb
        echo "[OK] MariaDB Server telah aktif!"
        ;;
    *)
        echo "[INFO] Menggunakan opsi SQLite. Jalankan ./start.sh dan pilih SQLite."
        ;;
esac
