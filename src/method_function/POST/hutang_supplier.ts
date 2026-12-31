/*
──────────────────────────────────────────────────────────────
                          POSTdinus - Bayar Hutang Supplier (POST)
──────────────────────────────────────────────────────────────
*/
import { eq } from "drizzle-orm";
import { global } from "../../global";

export default async function(req: Request, token: string) {
    const user_info = await global.user_sessions.get(token);
    if (!token || !user_info) return new Response("Unauthorized", { status: 401 });

    const db = global.database;
    const { roles, hutang_supplier, hutang_pembayaran, pembukuan, suppliers } = global.schema;
    const [res_role] = await db.select({ permission_level: roles.permission_level }).from(roles).where(eq(roles.id, user_info.role_id)).limit(1);
    if (!res_role || !(res_role.permission_level & (global.permissions.ADMINISTRATOR | global.permissions.MANAGE_PEMBUKUAN))) {
        return new Response("0", { status: 403 });
    }

    let body: any;
    try {
        body = await req.json();
    } catch {
        return new Response(JSON.stringify({ message: "Format JSON tidak valid." }), {
            status: 400,
            headers: { "Content-Type": "application/json" }
        });
    }
    const hutang_id = Number(body.hutang_id);
    const jumlah_bayar = Math.max(1, Math.round(Number(body.jumlah_bayar) || 0));
    const metode_bayar = String(body.metode_bayar || "cash");
    const catatan = body.catatan ? String(body.catatan).trim() : null;

    const [hutang] = await db.select().from(hutang_supplier).where(eq(hutang_supplier.id, hutang_id)).limit(1);
    if (!hutang) return new Response("Not Found", { status: 404 });

    const [sup] = await db.select().from(suppliers).where(eq(suppliers.id, hutang.supplier_id)).limit(1);
    const actualPay = Math.min(jumlah_bayar, hutang.sisa_hutang);
    const newSudah = hutang.sudah_dibayar + actualPay;
    const newSisa = Math.max(0, hutang.total_hutang - newSudah);
    const newStatus = newSisa === 0 ? "lunas" : "sebagian";

    const date = global.date;
    const now = date.getTime();
    const tanggal_key = date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();
    const tanggal_bayar = date.toISOString().slice(0, 10);

    await db.transaction(async (trx: any) => {
        await trx.insert(hutang_pembayaran).values({
            hutang_id,
            jumlah_bayar: actualPay,
            metode_bayar,
            catatan,
            tanggal_bayar,
            created_ms: now
        });

        await trx.update(hutang_supplier).set({
            sudah_dibayar: newSudah,
            sisa_hutang: newSisa,
            status: newStatus,
            modified_ms: now
        }).where(eq(hutang_supplier.id, hutang_id));

        // Automatically record cash outflow to pembukuan (tipe = 1)
        await trx.insert(pembukuan).values({
            tipe: 1,
            deskripsi: `Bayar Hutang Supplier ${sup?.nama_perusahaan || ""} (${hutang.no_faktur})`,
            jumlah_uang: actualPay,
            referensi_id: hutang_id,
            tanggal_key,
            created_ms: now,
            modified_ms: now
        });
    });

    return new Response(JSON.stringify({ status: newStatus, sisa_hutang: newSisa }), { status: 200, headers: { "Content-Type": "application/json" } });
}
