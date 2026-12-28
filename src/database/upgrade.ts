/*
──────────────────────────────────────────────────────────────
                          POSTdinus
        Simple & Efficient Point of Sale (PoS) System

            Author      : Tdinus.com
            Copyright   : (C) 2026 Tdinus.com
            License     : POSTdinus License
──────────────────────────────────────────────────────────────
*/

import { sql } from "drizzle-orm";
import type { DatabaseType } from "./migrate";

async function execSql(db: any, queryStr: string) {
    return typeof db.run === "function"
        ? db.run(sql.raw(queryStr))
        : await db.execute(sql.raw(queryStr));
}

async function ensureSqliteColumn(db: any, table: string, column: string, definition: string) {
    try {
        const cols = db.all(sql.raw(`PRAGMA table_info("${table}")`)) as Array<{ name: string }>;
        if (!cols.some((c) => c.name === column)) {
            await execSql(db, `ALTER TABLE "${table}" ADD COLUMN "${column}" ${definition}`);
        }
    } catch (e) {
        console.warn(`[UPGRADE] Warning adding ${table}.${column}:`, e);
    }
}

export async function ensureSchemaUpgrades(db: any, dbType: DatabaseType) {
    if (dbType === "sqlite") {
        // kategori_barang columns
        await ensureSqliteColumn(db, "kategori_barang", "parent_id", "INTEGER");
        await ensureSqliteColumn(db, "kategori_barang", "kode_divisi", "TEXT");

        // barang columns
        await ensureSqliteColumn(db, "barang", "satuan", "TEXT NOT NULL DEFAULT 'pcs'");
        await ensureSqliteColumn(db, "barang", "is_timbangan", "INTEGER NOT NULL DEFAULT 0");
        await ensureSqliteColumn(db, "barang", "stok_minimum", "REAL NOT NULL DEFAULT 5");
        await ensureSqliteColumn(db, "barang", "expired_date", "TEXT");
        await ensureSqliteColumn(db, "barang", "harga_grosir_json", "TEXT");
        // Kasir Pintar compatible product columns
        await ensureSqliteColumn(db, "barang", "berat", "REAL NOT NULL DEFAULT 0");
        await ensureSqliteColumn(db, "barang", "barang_jasa", "INTEGER NOT NULL DEFAULT 0");
        await ensureSqliteColumn(db, "barang", "diskon", "REAL NOT NULL DEFAULT 0");
        await ensureSqliteColumn(db, "barang", "type_diskon", "INTEGER NOT NULL DEFAULT 0");
        await ensureSqliteColumn(db, "barang", "jenis_harga", "TEXT NOT NULL DEFAULT 'default'");
        await ensureSqliteColumn(db, "barang", "letak_rak", "TEXT");
        await ensureSqliteColumn(db, "barang", "keterangan", "TEXT");
        await ensureSqliteColumn(db, "barang", "tampil_di_toko", "INTEGER NOT NULL DEFAULT 0");
        await ensureSqliteColumn(db, "barang", "external_id", "TEXT");

        // penjualan columns
        await ensureSqliteColumn(db, "penjualan", "diskon_total", "INTEGER NOT NULL DEFAULT 0");
        await ensureSqliteColumn(db, "penjualan", "payment_details", "TEXT");
        await ensureSqliteColumn(db, "penjualan", "shift_id", "INTEGER");
        await ensureSqliteColumn(db, "penjualan", "cetak_nota", "INTEGER NOT NULL DEFAULT 1");

        // penjualan_item columns
        await ensureSqliteColumn(db, "penjualan_item", "satuan", "TEXT NOT NULL DEFAULT 'pcs'");
        await ensureSqliteColumn(db, "penjualan_item", "diskon_item", "INTEGER NOT NULL DEFAULT 0");

        // barang_masuk columns
        await ensureSqliteColumn(db, "barang_masuk", "supplier_id", "INTEGER");
        await ensureSqliteColumn(db, "barang_masuk", "no_faktur", "TEXT");
        await ensureSqliteColumn(db, "barang_masuk", "metode_bayar", "TEXT NOT NULL DEFAULT 'tunai'");
        await ensureSqliteColumn(db, "barang_masuk", "jatuh_tempo", "TEXT");
        await ensureSqliteColumn(db, "barang_masuk", "total_biaya", "INTEGER NOT NULL DEFAULT 0");
        await ensureSqliteColumn(db, "barang_masuk", "satuan_masuk", "TEXT NOT NULL DEFAULT 'pcs'");
        await ensureSqliteColumn(db, "barang_masuk", "konversi_qty", "REAL NOT NULL DEFAULT 1");

        // penjualan member/poin columns
        await ensureSqliteColumn(db, "penjualan", "member_id", "INTEGER");
        await ensureSqliteColumn(db, "penjualan", "poin_earned", "INTEGER NOT NULL DEFAULT 0");
        await ensureSqliteColumn(db, "penjualan", "poin_redeemed", "INTEGER NOT NULL DEFAULT 0");
        await ensureSqliteColumn(db, "penjualan", "poin_discount", "INTEGER NOT NULL DEFAULT 0");

        // New tables
        await execSql(db, `
            CREATE TABLE IF NOT EXISTS "kasir_shifts" (
                "id" INTEGER PRIMARY KEY,
                "user_id" INTEGER NOT NULL,
                "username" TEXT NOT NULL,
                "full_name" TEXT NOT NULL,
                "modal_awal" INTEGER NOT NULL DEFAULT 0,
                "total_penjualan_sistem" INTEGER NOT NULL DEFAULT 0,
                "total_tunai_sistem" INTEGER NOT NULL DEFAULT 0,
                "total_qris_sistem" INTEGER NOT NULL DEFAULT 0,
                "total_kartu_sistem" INTEGER NOT NULL DEFAULT 0,
                "uang_fisik_akhir" INTEGER,
                "selisih" INTEGER,
                "catatan" TEXT,
                "status" TEXT NOT NULL DEFAULT 'open',
                "opened_ms" INTEGER NOT NULL,
                "closed_ms" INTEGER
            )
        `);

        await execSql(db, `
            CREATE TABLE IF NOT EXISTS "pending_transaksi" (
                "id" INTEGER PRIMARY KEY,
                "kasir_id" INTEGER NOT NULL,
                "nama_antrean" TEXT NOT NULL,
                "catatan" TEXT,
                "items_json" TEXT NOT NULL,
                "total_amount" INTEGER NOT NULL DEFAULT 0,
                "created_ms" INTEGER NOT NULL
            )
        `);

        await execSql(db, `
            CREATE TABLE IF NOT EXISTS "audit_hapus_kasir" (
                "id" INTEGER PRIMARY KEY,
                "kasir_id" INTEGER NOT NULL,
                "kasir_nama" TEXT NOT NULL,
                "tipe_aksi" TEXT NOT NULL,
                "barang_id" INTEGER,
                "nama_barang" TEXT NOT NULL,
                "qty" REAL NOT NULL,
                "harga" INTEGER NOT NULL,
                "total_nilai" INTEGER NOT NULL,
                "alasan" TEXT,
                "supervisor_pin_used" INTEGER NOT NULL DEFAULT 0,
                "tanggal_key" INTEGER NOT NULL,
                "created_ms" INTEGER NOT NULL
            )
        `);

        await execSql(db, `
            CREATE TABLE IF NOT EXISTS "promos" (
                "id" INTEGER PRIMARY KEY,
                "nama_promo" TEXT NOT NULL,
                "tipe" TEXT NOT NULL,
                "barang_id" INTEGER,
                "kategori_id" INTEGER,
                "min_qty" REAL NOT NULL DEFAULT 1,
                "nilai_diskon" INTEGER NOT NULL DEFAULT 0,
                "bonus_barang_id" INTEGER,
                "bonus_qty" REAL NOT NULL DEFAULT 0,
                "harga_bundling" INTEGER,
                "start_date" TEXT NOT NULL,
                "end_date" TEXT NOT NULL,
                "is_active" INTEGER NOT NULL DEFAULT 1,
                "created_ms" INTEGER NOT NULL,
                "modified_ms" INTEGER NOT NULL
            )
        `);

        // Ensure default supervisor PIN settings exist
        const now = Date.now();
        const existingSup = db.all(sql.raw(`SELECT key FROM settings WHERE section = 'supervisor'`)) as Array<{ key: string }>;
        const existingKeys = new Set(existingSup.map((r) => r.key));
        if (!existingKeys.has("pin_enabled")) {
            await execSql(db, `INSERT INTO settings (section, key, value, type, created_ms, modified_ms) VALUES ('supervisor', 'pin_enabled', 'false', 'boolean', ${now}, ${now})`);
        }
        if (!existingKeys.has("pin_code")) {
            await execSql(db, `INSERT INTO settings (section, key, value, type, created_ms, modified_ms) VALUES ('supervisor', 'pin_code', '123456', 'string', ${now}, ${now})`);
        }
        if (!existingKeys.has("pin_threshold")) {
            await execSql(db, `INSERT INTO settings (section, key, value, type, created_ms, modified_ms) VALUES ('supervisor', 'pin_threshold', '50000', 'number', ${now}, ${now})`);
        }

        // New v2.5 Supermarket Tables
        await execSql(db, `
            CREATE TABLE IF NOT EXISTS "barang_satuan" (
                "id" INTEGER PRIMARY KEY,
                "barang_id" INTEGER NOT NULL,
                "nama_satuan" TEXT NOT NULL,
                "konversi" REAL NOT NULL DEFAULT 1,
                "barcode" TEXT,
                "harga_jual" INTEGER NOT NULL DEFAULT 0,
                "created_ms" INTEGER NOT NULL,
                "modified_ms" INTEGER NOT NULL
            )
        `);
        await execSql(db, `CREATE INDEX IF NOT EXISTS "idx_barang_satuan_barang" ON "barang_satuan" ("barang_id")`);
        await execSql(db, `CREATE INDEX IF NOT EXISTS "idx_barang_satuan_barcode" ON "barang_satuan" ("barcode")`);

        await execSql(db, `
            CREATE TABLE IF NOT EXISTS "suppliers" (
                "id" INTEGER PRIMARY KEY,
                "nama_perusahaan" TEXT NOT NULL,
                "nama_sales" TEXT,
                "no_hp" TEXT,
                "alamat" TEXT,
                "kode_divisi" TEXT,
                "termin_tempo_hari" INTEGER NOT NULL DEFAULT 30,
                "created_ms" INTEGER NOT NULL,
                "modified_ms" INTEGER NOT NULL
            )
        `);

        await execSql(db, `
            CREATE TABLE IF NOT EXISTS "hutang_supplier" (
                "id" INTEGER PRIMARY KEY,
                "supplier_id" INTEGER NOT NULL,
                "barang_masuk_id" INTEGER,
                "no_faktur" TEXT NOT NULL,
                "total_hutang" INTEGER NOT NULL DEFAULT 0,
                "sudah_dibayar" INTEGER NOT NULL DEFAULT 0,
                "sisa_hutang" INTEGER NOT NULL DEFAULT 0,
                "tanggal_faktur" TEXT NOT NULL,
                "jatuh_tempo" TEXT NOT NULL,
                "status" TEXT NOT NULL DEFAULT 'belum_lunas',
                "catatan" TEXT,
                "created_ms" INTEGER NOT NULL,
                "modified_ms" INTEGER NOT NULL
            )
        `);
        await execSql(db, `CREATE INDEX IF NOT EXISTS "idx_hutang_supplier_status" ON "hutang_supplier" ("status", "jatuh_tempo")`);

        await execSql(db, `
            CREATE TABLE IF NOT EXISTS "hutang_pembayaran" (
                "id" INTEGER PRIMARY KEY,
                "hutang_id" INTEGER NOT NULL,
                "jumlah_bayar" INTEGER NOT NULL,
                "metode_bayar" TEXT NOT NULL DEFAULT 'cash',
                "catatan" TEXT,
                "tanggal_bayar" TEXT NOT NULL,
                "created_ms" INTEGER NOT NULL
            )
        `);

        await execSql(db, `
            CREATE TABLE IF NOT EXISTS "stock_opname_sessions" (
                "id" INTEGER PRIMARY KEY,
                "kode_so" TEXT NOT NULL,
                "cakupan" TEXT NOT NULL DEFAULT 'semua',
                "filter_value" TEXT,
                "status" TEXT NOT NULL DEFAULT 'draft',
                "total_selisih_qty" REAL NOT NULL DEFAULT 0,
                "total_selisih_hpp" INTEGER NOT NULL DEFAULT 0,
                "catatan" TEXT,
                "user_id" INTEGER NOT NULL,
                "created_ms" INTEGER NOT NULL,
                "finalized_ms" INTEGER
            )
        `);

        await execSql(db, `
            CREATE TABLE IF NOT EXISTS "stock_opname_items" (
                "id" INTEGER PRIMARY KEY,
                "session_id" INTEGER NOT NULL,
                "barang_id" INTEGER NOT NULL,
                "nama_barang" TEXT NOT NULL,
                "satuan" TEXT NOT NULL DEFAULT 'pcs',
                "stok_sistem" REAL NOT NULL DEFAULT 0,
                "stok_fisik" REAL NOT NULL DEFAULT 0,
                "selisih_qty" REAL NOT NULL DEFAULT 0,
                "harga_modal" INTEGER NOT NULL DEFAULT 0,
                "selisih_hpp" INTEGER NOT NULL DEFAULT 0
            )
        `);
        await execSql(db, `CREATE INDEX IF NOT EXISTS "idx_so_items_session" ON "stock_opname_items" ("session_id")`);

        await execSql(db, `
            CREATE TABLE IF NOT EXISTS "stock_adjustments" (
                "id" INTEGER PRIMARY KEY,
                "barang_id" INTEGER NOT NULL,
                "nama_barang" TEXT NOT NULL,
                "qty" REAL NOT NULL,
                "satuan" TEXT NOT NULL DEFAULT 'pcs',
                "alasan" TEXT NOT NULL,
                "catatan" TEXT,
                "kerugian_hpp" INTEGER NOT NULL DEFAULT 0,
                "user_id" INTEGER NOT NULL,
                "tanggal_key" INTEGER NOT NULL,
                "created_ms" INTEGER NOT NULL
            )
        `);

        await execSql(db, `
            CREATE TABLE IF NOT EXISTS "members" (
                "id" INTEGER PRIMARY KEY,
                "kode_member" TEXT NOT NULL UNIQUE,
                "nama" TEXT NOT NULL,
                "no_hp" TEXT,
                "level" TEXT NOT NULL DEFAULT 'Reguler',
                "poin" INTEGER NOT NULL DEFAULT 0,
                "diskon_persen" REAL NOT NULL DEFAULT 0,
                "created_ms" INTEGER NOT NULL,
                "modified_ms" INTEGER NOT NULL
            )
        `);

        // members extra columns
        await ensureSqliteColumn(db, "members", "alamat", "TEXT");
        await ensureSqliteColumn(db, "members", "tanggal_lahir", "TEXT");
        await ensureSqliteColumn(db, "members", "catatan", "TEXT");
        await ensureSqliteColumn(db, "members", "status", "TEXT NOT NULL DEFAULT 'aktif'");
        await ensureSqliteColumn(db, "members", "total_belanja", "INTEGER NOT NULL DEFAULT 0");

        await execSql(db, `
            CREATE TABLE IF NOT EXISTS "member_poin_logs" (
                "id" INTEGER PRIMARY KEY,
                "member_id" INTEGER NOT NULL,
                "penjualan_id" INTEGER,
                "tipe" TEXT NOT NULL,
                "poin_delta" INTEGER NOT NULL,
                "saldo_akhir" INTEGER NOT NULL,
                "keterangan" TEXT,
                "user_id" INTEGER,
                "created_ms" INTEGER NOT NULL
            )
        `);
        await execSql(db, `CREATE INDEX IF NOT EXISTS "idx_member_poin_member" ON "member_poin_logs" ("member_id")`);

        await execSql(db, `
            CREATE TABLE IF NOT EXISTS "refund_penjualan" (
                "id" INTEGER PRIMARY KEY,
                "penjualan_id" INTEGER NOT NULL,
                "no_struk" TEXT NOT NULL,
                "kasir_id" INTEGER NOT NULL,
                "kasir_nama" TEXT NOT NULL,
                "total_refund" INTEGER NOT NULL,
                "alasan" TEXT NOT NULL,
                "supervisor_pin_used" INTEGER NOT NULL DEFAULT 0,
                "items_json" TEXT NOT NULL,
                "tanggal_key" INTEGER NOT NULL,
                "created_ms" INTEGER NOT NULL
            )
        `);

        await execSql(db, `
            CREATE TABLE IF NOT EXISTS "purchase_orders" (
                "id" INTEGER PRIMARY KEY,
                "no_po" TEXT NOT NULL,
                "supplier_id" INTEGER NOT NULL,
                "status" TEXT NOT NULL DEFAULT 'draft',
                "metode_bayar" TEXT NOT NULL DEFAULT 'tunai',
                "jatuh_tempo" TEXT,
                "total_estimasi" INTEGER NOT NULL DEFAULT 0,
                "catatan" TEXT,
                "user_id" INTEGER NOT NULL,
                "created_ms" INTEGER NOT NULL,
                "modified_ms" INTEGER NOT NULL
            )
        `);

        await execSql(db, `
            CREATE TABLE IF NOT EXISTS "purchase_order_items" (
                "id" INTEGER PRIMARY KEY,
                "po_id" INTEGER NOT NULL,
                "barang_id" INTEGER NOT NULL,
                "nama_barang" TEXT NOT NULL,
                "satuan" TEXT NOT NULL DEFAULT 'pcs',
                "qty_pesan" REAL NOT NULL,
                "qty_diterima" REAL NOT NULL DEFAULT 0,
                "harga_beli" INTEGER NOT NULL DEFAULT 0
            )
        `);

        await execSql(db, `
            CREATE TABLE IF NOT EXISTS "gudang" (
                "id" INTEGER PRIMARY KEY,
                "kode_gudang" TEXT NOT NULL,
                "nama_gudang" TEXT NOT NULL,
                "alamat" TEXT,
                "is_utama" INTEGER NOT NULL DEFAULT 0,
                "created_ms" INTEGER NOT NULL
            )
        `);

        await execSql(db, `
            CREATE TABLE IF NOT EXISTS "gudang_stok" (
                "id" INTEGER PRIMARY KEY,
                "gudang_id" INTEGER NOT NULL,
                "barang_id" INTEGER NOT NULL,
                "stok" REAL NOT NULL DEFAULT 0,
                "modified_ms" INTEGER NOT NULL
            )
        `);

        await execSql(db, `
            CREATE TABLE IF NOT EXISTS "transfer_stok" (
                "id" INTEGER PRIMARY KEY,
                "no_transfer" TEXT NOT NULL,
                "dari_gudang_id" INTEGER NOT NULL,
                "ke_gudang_id" INTEGER NOT NULL,
                "status" TEXT NOT NULL DEFAULT 'dikirim',
                "catatan" TEXT,
                "user_id" INTEGER NOT NULL,
                "created_ms" INTEGER NOT NULL,
                "received_ms" INTEGER
            )
        `);

        await execSql(db, `
            CREATE TABLE IF NOT EXISTS "transfer_stok_items" (
                "id" INTEGER PRIMARY KEY,
                "transfer_id" INTEGER NOT NULL,
                "barang_id" INTEGER NOT NULL,
                "nama_barang" TEXT NOT NULL,
                "satuan" TEXT NOT NULL DEFAULT 'pcs',
                "qty" REAL NOT NULL
            )
        `);

        // Ensure default Gudang Utama exists
        const existingGudang = db.all(sql.raw(`SELECT id FROM gudang LIMIT 1`)) as Array<{ id: number }>;
        if (existingGudang.length === 0) {
            await execSql(db, `INSERT INTO gudang (kode_gudang, nama_gudang, alamat, is_utama, created_ms) VALUES ('GDG-01', 'Gudang Utama / Toko', 'Lokasi Utama', 1, ${now})`);
        }

        // Default member poin settings
        const existingMem = db.all(sql.raw(`SELECT key FROM settings WHERE section = 'member'`)) as Array<{ key: string }>;
        const memKeys = new Set(existingMem.map((r) => r.key));
        if (!memKeys.has("poin_enabled")) {
            await execSql(db, `INSERT INTO settings (section, key, value, type, created_ms, modified_ms) VALUES ('member', 'poin_enabled', 'true', 'boolean', ${now}, ${now})`);
        }
        if (!memKeys.has("poin_per_rupiah")) {
            await execSql(db, `INSERT INTO settings (section, key, value, type, created_ms, modified_ms) VALUES ('member', 'poin_per_rupiah', '10000', 'number', ${now}, ${now})`);
        }
        if (!memKeys.has("nilai_tukar_poin")) {
            await execSql(db, `INSERT INTO settings (section, key, value, type, created_ms, modified_ms) VALUES ('member', 'nilai_tukar_poin', '500', 'number', ${now}, ${now})`);
        }
    }
}
