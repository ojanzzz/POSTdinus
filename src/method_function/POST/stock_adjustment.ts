/*
──────────────────────────────────────────────────────────────
                          POSTdinus - Stock Adjustment / Shrinkage (POST)
──────────────────────────────────────────────────────────────
*/
import { eq, sql } from "drizzle-orm";
import { global } from "../../global";

export default async function(req: Request, token: string) {
    const user_info = await global.user_sessions.get(token);
    if (!token || !user_info) return new Response("Unauthorized", { status: 401 });

    const db = global.database;
    const { roles, barang, stock_adjustments } = global.schema;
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
    const barang_id = Number(body.barang_id);
    const qty = Number(Number(body.qty).toFixed(3));
    const alasan = String(body.alasan || "rusak").trim();
    const catatan = body.catatan ? String(body.catatan).trim() : null;

    if (!barang_id || !qty || qty <= 0) return new Response("Bad Request", { status: 400 });

    const [prod] = await db.select().from(barang).where(eq(barang.id, barang_id)).limit(1);
    if (!prod) return new Response("Not Found", { status: 404 });

    const date = global.date;
    const now = date.getTime();
    const tanggal_key = date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();
    const kerugian_hpp = Math.round(prod.harga_modal * qty);

    const created = await db.transaction(async (trx: any) => {
        const [adj] = await trx.insert(stock_adjustments).values({
            barang_id,
            nama_barang: prod.nama_barang,
            qty,
            satuan: prod.satuan || "pcs",
            alasan,
            catatan,
            kerugian_hpp,
            user_id: user_info.user_id,
            tanggal_key,
            created_ms: now
        }).returning();

        await trx.update(barang).set({
            stok_barang: sql`CASE WHEN stok_barang - ${qty} < 0 THEN 0 ELSE ROUND(stok_barang - ${qty}, 3) END`,
            modified_ms: now
        }).where(eq(barang.id, barang_id));

        return adj;
    });

    return new Response(JSON.stringify(created), { status: 200, headers: { "Content-Type": "application/json" } });
}
