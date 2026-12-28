/*
──────────────────────────────────────────────────────────────
                           POSTdinus
        Simple & Efficient Point of Sale (PoS) System

            Author      : Tdinus.com
            Copyright   : (C) 2026 Tdinus.com
            License     : AplikasiKasir License

    Permission is granted to modify and distribute this
    software, but the author's name must not be removed
                     or altered.
──────────────────────────────────────────────────────────────
*/

import { sql } from "drizzle-orm";
import type { DatabaseType, MigrationDb } from "../../../src/database/migrate";

async function execSql(db: MigrationDb, query: any) {
    return typeof db.run === "function" ? db.run(query) : await db.execute(query);
}

export default async function(db: MigrationDb, dbType: DatabaseType) {
    const now = Date.now();
    const keyCol = dbType === "mysql" ? sql.raw("`key`") : sql.raw('"key"');

    // buat setting loh ya (gunakan kolom awal 0000_init agar tidak bentrok dengan kolom migrasi lanjutan)
    const initialSettings = [
        { section: "store", key: "name", value: "", type: "string" },
        { section: "store", key: "desc", value: "", type: "string" },
        { section: "store", key: "address", value: "", type: "string" },
        { section: "store", key: "phone_num", value: "", type: "string" },
        { section: "store", key: "logo", value: "", type: "string" },
        { section: "receipt", key: "content", value: "", type: "string" },
        { section: "receipt", key: "enabled", value: "false", type: "boolean" },
    ];
    for (const s of initialSettings) {
        await execSql(
            db,
            sql`INSERT INTO settings (section, ${keyCol}, value, type, created_ms, modified_ms) VALUES (${s.section}, ${s.key}, ${s.value}, ${s.type}, ${now}, ${now})`
        );
    }

    // ini untuk roles
    const initialRoles = [
        { name: "Administrator", permission_level: 1 },
        { name: "Karyawan", permission_level: 22 }, // Menu Utama (Dashboard: 16 | Kasir: 4) + Menu Barang (2)
        { name: "Kasir", permission_level: 4 }, // Kasir (4)
    ];
    for (const r of initialRoles) {
        await execSql(
            db,
            sql`INSERT INTO roles (name, permission_level, created_ms, modified_ms) VALUES (${r.name}, ${r.permission_level}, ${now}, ${now})`
        );
    }

    // ini untuk users
    await execSql(
        db,
        sql`INSERT INTO users (username, full_name, password_hash, profile_img, role_id, created_ms, modified_ms) VALUES (${"admin"}, ${"Administrator"}, ${""}, ${""}, ${1}, ${now}, ${now})`
    );

    // ini buat inisialisasi kategori barang
    await execSql(
        db,
        sql`INSERT INTO kategori_barang (nama_kategori, created_ms, modified_ms) VALUES (${"Tidak Ada"}, ${now}, ${now})`
    );
}
