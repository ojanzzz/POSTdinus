/*
──────────────────────────────────────────────────────────────
                          POSTdinus
        Simple & Efficient Point of Sale (PoS) System

            Author      : Tdinus.com
            Copyright   : (C) 2026 Tdinus.com
            License     : POSTdinus License

    Permission is granted to modify and distribute this
    software, but the author's name must not be removed
                     or altered.
──────────────────────────────────────────────────────────────
*/

import * as Bun from "bun";
import { mkdir, access, constants } from "node:fs/promises";
import { existsSync } from "node:fs";
import net from "node:net";
import path from "node:path";

const APP_ROOT = path.resolve(import.meta.dir, "..");

export interface DiagnosticResult {
    category: string;
    name: string;
    status: "PASS" | "WARN" | "FAIL";
    message: string;
    detail?: string;
}

/**
 * Memeriksa apakah sebuah port TCP lokal dapat di-bind
 */
export function isPortAvailable(port: number, host: string = "0.0.0.0"): Promise<boolean> {
    return new Promise((resolve) => {
        const server = net.createServer();
        server.unref();

        server.once("error", () => {
            resolve(false);
        });

        server.listen(port, host, () => {
            server.close(() => {
                resolve(true);
            });
        });
    });
}

/**
 * Mencari port yang tersedia dari daftar pilihan
 */
export async function findAvailablePort(preferredPort: number, fallbackPorts: number[] = [3000, 8080, 8000]): Promise<number> {
    if (await isPortAvailable(preferredPort)) {
        return preferredPort;
    }

    for (const port of fallbackPorts) {
        if (port !== preferredPort && (await isPortAvailable(port))) {
            return port;
        }
    }

    // Jika semua pilihan default terpakai, cari port acak di atas 3000
    for (let p = 3001; p < 3050; p++) {
        if (await isPortAvailable(p)) {
            return p;
        }
    }

    return preferredPort;
}

/**
 * Memastikan direktori data tersedia dan dapat ditulis
 */
export async function ensureDataDirectories(): Promise<DiagnosticResult[]> {
    const results: DiagnosticResult[] = [];
    const dirs = ["./database", "./profile_img"];

    for (const dir of dirs) {
        try {
            await mkdir(dir, { recursive: true });
            await access(dir, constants.W_OK);
            results.push({
                category: "STORAGE",
                name: `Direktori ${dir}`,
                status: "PASS",
                message: "Direktori siap dan memiliki izin tulis."
            });
        } catch (err: any) {
            results.push({
                category: "STORAGE",
                name: `Direktori ${dir}`,
                status: "FAIL",
                message: `Gagal membuat/menulis direktori: ${err?.message || err}`,
                detail: "Pastikan aplikasi memiliki izin menulis (write permission) pada folder ini."
            });
        }
    }

    return results;
}

/**
 * Memeriksa ketersediaan aset frontend yang telah di-build
 */
export async function checkFrontendAssets(): Promise<DiagnosticResult[]> {
    const results: DiagnosticResult[] = [];

    const mainDist = path.join(APP_ROOT, "dist/index.html");
    const setupDist = path.join(APP_ROOT, "src/setup/dist/index.html");

    if (existsSync(mainDist)) {
        results.push({
            category: "FRONTEND",
            name: "Aplikasi Utama (dist/)",
            status: "PASS",
            message: "Build frontend utama ditemukan."
        });
    } else {
        results.push({
            category: "FRONTEND",
            name: "Aplikasi Utama (dist/)",
            status: "WARN",
            message: "Build frontend utama belum ditemukan.",
            detail: "Jalankan 'cd frontend && npm run build' untuk membuat file produksi."
        });
    }

    if (existsSync(setupDist)) {
        results.push({
            category: "FRONTEND",
            name: "Wizard Setup (src/setup/dist/)",
            status: "PASS",
            message: "Build wizard setup ditemukan."
        });
    } else {
        results.push({
            category: "FRONTEND",
            name: "Wizard Setup (src/setup/dist/)",
            status: "WARN",
            message: "Build wizard setup belum ditemukan.",
            detail: "Jalankan 'cd frontend/setup && npm run build' jika ingin menggunakan wizard setup web."
        });
    }

    return results;
}

/**
 * Memeriksa integritas dan kesiapan database (jika .env sudah ada)
 */
export async function checkDatabaseHealth(): Promise<DiagnosticResult[]> {
    const results: DiagnosticResult[] = [];

    const dbType = Bun.env.DB_TYPE;
    const dbName = Bun.env.DB_NAME;

    if (!dbType) {
        results.push({
            category: "DATABASE",
            name: "Konfigurasi Database",
            status: "WARN",
            message: "Belum dikonfigurasi (.env belum ada).",
            detail: "Sistem akan otomatis menjalankan Setup Wizard pada startup pertama."
        });
        return results;
    }

    switch (dbType) {
        case "sqlite": {
            const dbPath = `./database/${dbName}.db`;
            if (!existsSync(dbPath)) {
                results.push({
                    category: "DATABASE",
                    name: `SQLite (${dbName}.db)`,
                    status: "FAIL",
                    message: `File database '${dbPath}' tidak ditemukan.`,
                    detail: "Hapus file .env dan restart aplikasi untuk membuat database baru via Setup Wizard."
                });
                return results;
            }

            try {
                const { Database } = await import("bun:sqlite");
                const sqlite = new Database(dbPath);
                
                // Integrity Check
                const check = sqlite.query("PRAGMA integrity_check;").get() as any;
                const integrityResult = check ? Object.values(check)[0] : "unknown";

                if (integrityResult === "ok") {
                    // Pastikan WAL mode aktif untuk konkurensi optimal kasir
                    sqlite.exec("PRAGMA journal_mode = WAL;");
                    sqlite.exec("PRAGMA foreign_keys = ON;");
                    sqlite.close();

                    results.push({
                        category: "DATABASE",
                        name: `SQLite (${dbName}.db)`,
                        status: "PASS",
                        message: "Integritas database valid (PRAGMA integrity_check: ok, WAL Mode: ON)."
                    });
                } else {
                    sqlite.close();
                    results.push({
                        category: "DATABASE",
                        name: `SQLite (${dbName}.db)`,
                        status: "WARN",
                        message: `Peringatan integritas database: ${integrityResult}`,
                        detail: "Disarankan untuk melakukan backup file database."
                    });
                }
            } catch (err: any) {
                results.push({
                    category: "DATABASE",
                    name: `SQLite (${dbName}.db)`,
                    status: "FAIL",
                    message: `Gagal membaca database SQLite: ${err?.message || err}`
                });
            }
            break;
        }

        case "mysql": {
            const host = Bun.env.MYSQL_HOST || "127.0.0.1";
            const port = Number(Bun.env.MYSQL_PORT || 3306);
            const user = Bun.env.MYSQL_USER || "root";
            const password = Bun.env.MYSQL_PASSWORD || "";

            try {
                const { createConnection } = await import("mysql2/promise");
                const conn = await Promise.race([
                    createConnection({ host, port, user, password, database: dbName }),
                    new Promise<never>((_, reject) => setTimeout(() => reject(new Error("Connection timeout (4s)")), 4000))
                ]);
                await conn.end();

                results.push({
                    category: "DATABASE",
                    name: `MySQL (${host}:${port}/${dbName})`,
                    status: "PASS",
                    message: "Koneksi ke server MySQL berhasil dan database siap."
                });
            } catch (err: any) {
                results.push({
                    category: "DATABASE",
                    name: `MySQL (${host}:${port}/${dbName})`,
                    status: "FAIL",
                    message: `Gagal terhubung ke MySQL: ${err?.message || err}`,
                    detail: "Pastikan layanan MySQL aktif (misal di XAMPP/Laragon) dan kredensial di .env sesuai."
                });
            }
            break;
        }

        case "postgresql": {
            const host = Bun.env.POSTGRES_HOST || "127.0.0.1";
            const port = Number(Bun.env.POSTGRES_PORT || 5432);
            const user = Bun.env.POSTGRES_USER || "postgres";
            const password = Bun.env.POSTGRES_PASSWORD || "";

            try {
                const { Client } = await import("pg");
                const client = new Client({ host, port, user, password, database: dbName });
                await Promise.race([
                    client.connect(),
                    new Promise<never>((_, reject) => setTimeout(() => reject(new Error("Connection timeout (4s)")), 4000))
                ]);
                await client.end();

                results.push({
                    category: "DATABASE",
                    name: `PostgreSQL (${host}:${port}/${dbName})`,
                    status: "PASS",
                    message: "Koneksi ke server PostgreSQL berhasil dan database siap."
                });
            } catch (err: any) {
                results.push({
                    category: "DATABASE",
                    name: `PostgreSQL (${host}:${port}/${dbName})`,
                    status: "FAIL",
                    message: `Gagal terhubung ke PostgreSQL: ${err?.message || err}`,
                    detail: "Pastikan layanan PostgreSQL aktif dan kredensial di .env sesuai."
                });
            }
            break;
        }
    }

    return results;
}

/**
 * Menjalankan seluruh pemeriksaan pra-terbang (Pre-flight Checks)
 */
export async function runPreflightDiagnostics(): Promise<{
    ok: boolean;
    hasWarnings: boolean;
    results: DiagnosticResult[];
}> {
    const results: DiagnosticResult[] = [];

    // 1. Storage Directories
    const dirResults = await ensureDataDirectories();
    results.push(...dirResults);

    // 2. Frontend Assets
    const feResults = await checkFrontendAssets();
    results.push(...feResults);

    // 3. Database Health
    const dbResults = await checkDatabaseHealth();
    results.push(...dbResults);

    const hasFails = results.some((r) => r.status === "FAIL");
    const hasWarnings = results.some((r) => r.status === "WARN");

    return {
        ok: !hasFails,
        hasWarnings,
        results
    };
}

/**
 * CLI Runner untuk `bun run check:health`
 */
if (import.meta.main) {
    console.log("\n============================================================");
    console.log("       POSTdinus - Pre-Flight Health & Diagnostic Tool       ");
    console.log("============================================================\n");

    const diag = await runPreflightDiagnostics();

    for (const res of diag.results) {
        let badge = "[PASS]";
        if (res.status === "WARN") badge = "[WARN]";
        if (res.status === "FAIL") badge = "[FAIL]";

        console.log(`${badge} [${res.category}] ${res.name}: ${res.message}`);
        if (res.detail) {
            console.log(`       -> Solusi: ${res.detail}`);
        }
    }

    console.log("\n------------------------------------------------------------");
    if (diag.ok) {
        console.log("Status: SISTEM SIAP DIGUNAKAN (READY)");
        console.log("------------------------------------------------------------\n");
        process.exit(0);
    } else {
        console.log("Status: TERDAPAT KENDALA YANG PERLU DIPERBAIKI SEBELUM JALAN");
        console.log("------------------------------------------------------------\n");
        process.exit(1);
    }
}
