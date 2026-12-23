/*
──────────────────────────────────────────────────────────────
                          POSTdinus - Stok Minimum, Expired & Hutang Alerts (GET)
──────────────────────────────────────────────────────────────
*/

import { eq, ne } from "drizzle-orm";
import { global } from "../../global";
import { user_session_interface } from "../../user_session/user_session";

export default async function(req: Request, url: URL, user_info: user_session_interface) {
    const db = global.database;
    const { roles, barang, kategori_barang, hutang_supplier, suppliers } = global.schema;
    const [res_role] = await db.select({ permission_level: roles.permission_level }).from(roles).where(eq(roles.id, user_info.role_id)).limit(1);
    if (!res_role) return new Response("Internal Server Error", { status: 500 });

    if (!(res_role.permission_level & (global.permissions.ADMINISTRATOR | global.permissions.MANAGE_BARANG | global.permissions.DASHBOARD))) {
        return new Response("0", { status: 403 });
    }

    const canSeeFinance = Boolean(res_role.permission_level & (global.permissions.ADMINISTRATOR | global.permissions.MANAGE_PEMBUKUAN));

    const daysThreshold = Number(url.searchParams.get("days")) || 30;
    const rows = await db
        .select({
            id: barang.id,
            nama_barang: barang.nama_barang,
            stok_barang: barang.stok_barang,
            stok_minimum: barang.stok_minimum,
            satuan: barang.satuan,
            expired_date: barang.expired_date,
            barcode_barang: barang.barcode_barang,
            nama_kategori: kategori_barang.nama_kategori,
            kode_divisi: kategori_barang.kode_divisi
        })
        .from(barang)
        .innerJoin(kategori_barang, eq(barang.kategori_barang_id, kategori_barang.id));

    const nowMs = Date.now();
    const thresholdMs = nowMs + daysThreshold * 86400000;

    const low_stock: any[] = [];
    const expiring_soon: any[] = [];

    for (const r of rows) {
        const minStock = r.stok_minimum ?? 5;
        if (r.stok_barang <= minStock) {
            low_stock.push(r);
        }
        if (r.expired_date) {
            const expMs = new Date(r.expired_date + "T23:59:59").getTime();
            if (!Number.isNaN(expMs) && expMs <= thresholdMs) {
                const daysLeft = Math.ceil((expMs - nowMs) / 86400000);
                expiring_soon.push({ ...r, days_left: daysLeft, is_expired: daysLeft < 0 });
            }
        }
    }

    expiring_soon.sort((a, b) => a.days_left - b.days_left);
    low_stock.sort((a, b) => a.stok_barang - b.stok_barang);

    let due_debts: any[] = [];
    if (canSeeFinance) {
        try {
            const debts = await db
                .select({
                    id: hutang_supplier.id,
                    no_faktur: hutang_supplier.no_faktur,
                    sisa_hutang: hutang_supplier.sisa_hutang,
                    jatuh_tempo: hutang_supplier.jatuh_tempo,
                    status: hutang_supplier.status,
                    nama_perusahaan: suppliers.nama_perusahaan,
                })
                .from(hutang_supplier)
                .leftJoin(suppliers, eq(hutang_supplier.supplier_id, suppliers.id))
                .where(ne(hutang_supplier.status, "lunas"));

            const debtThresholdMs = nowMs + 7 * 86400000;
            for (const d of debts) {
                const dueMs = new Date(d.jatuh_tempo + "T23:59:59").getTime();
                if (!Number.isNaN(dueMs) && dueMs <= debtThresholdMs) {
                    const daysLeft = Math.ceil((dueMs - nowMs) / 86400000);
                    due_debts.push({ ...d, days_left: daysLeft, is_overdue: daysLeft < 0 });
                }
            }
            due_debts.sort((a, b) => a.days_left - b.days_left);
        } catch {}
    }

    return new Response(JSON.stringify({ low_stock, expiring_soon, due_debts }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
    });
}
