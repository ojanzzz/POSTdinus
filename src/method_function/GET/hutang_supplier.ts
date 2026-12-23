/*
──────────────────────────────────────────────────────────────
                          POSTdinus - Hutang Supplier (GET)
──────────────────────────────────────────────────────────────
*/
import { eq, desc } from "drizzle-orm";
import { global } from "../../global";
import { user_session_interface } from "../../user_session/user_session";

export default async function(req: Request, url: URL, user_info: user_session_interface) {
    const db = global.database;
    const { roles, hutang_supplier, suppliers, hutang_pembayaran } = global.schema;
    const [res_role] = await db.select({ permission_level: roles.permission_level }).from(roles).where(eq(roles.id, user_info.role_id)).limit(1);
    if (!res_role || !(res_role.permission_level & (global.permissions.ADMINISTRATOR | global.permissions.MANAGE_PEMBUKUAN))) {
        return new Response("0", { status: 403 });
    }

    const rows = await db
        .select({
            id: hutang_supplier.id,
            supplier_id: hutang_supplier.supplier_id,
            barang_masuk_id: hutang_supplier.barang_masuk_id,
            no_faktur: hutang_supplier.no_faktur,
            total_hutang: hutang_supplier.total_hutang,
            sudah_dibayar: hutang_supplier.sudah_dibayar,
            sisa_hutang: hutang_supplier.sisa_hutang,
            tanggal_faktur: hutang_supplier.tanggal_faktur,
            jatuh_tempo: hutang_supplier.jatuh_tempo,
            status: hutang_supplier.status,
            catatan: hutang_supplier.catatan,
            created_ms: hutang_supplier.created_ms,
            nama_perusahaan: suppliers.nama_perusahaan,
            kode_divisi: suppliers.kode_divisi,
        })
        .from(hutang_supplier)
        .leftJoin(suppliers, eq(hutang_supplier.supplier_id, suppliers.id))
        .orderBy(desc(hutang_supplier.created_ms));

    const payments = await db.select().from(hutang_pembayaran).orderBy(desc(hutang_pembayaran.created_ms));
    const todayStr = new Date().toISOString().slice(0, 10);

    const enriched = rows.map((r: any) => ({
        ...r,
        is_overdue: r.status !== "lunas" && r.jatuh_tempo < todayStr,
        payments: payments.filter((p: any) => p.hutang_id === r.id)
    }));

    return new Response(JSON.stringify(enriched), { status: 200, headers: { "Content-Type": "application/json" } });
}
