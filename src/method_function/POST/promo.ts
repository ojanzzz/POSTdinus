/*
──────────────────────────────────────────────────────────────
                          POSTdinus - Promos (POST)
──────────────────────────────────────────────────────────────
*/

import { eq } from "drizzle-orm";
import { global } from "../../global";

export default async function(req: Request, token: string) {
    const user_info = await global.user_sessions.get(token);
    if (!token || !user_info) return new Response("Unauthorized", { status: 401 });

    const db = global.database;
    const { roles, promos } = global.schema;
    const [res_role] = await db.select({ permission_level: roles.permission_level }).from(roles).where(eq(roles.id, user_info.role_id)).limit(1);
    if (!res_role) return new Response("Internal Server Error", { status: 500 });

    if (!(res_role.permission_level & (global.permissions.ADMINISTRATOR | global.permissions.MANAGE_BARANG))) {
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
    const nama_promo = String(body.nama_promo || "").trim();
    const tipe = String(body.tipe || "diskon_persen");
    const barang_id = body.barang_id ? Number(body.barang_id) : null;
    const kategori_id = body.kategori_id ? Number(body.kategori_id) : null;
    const min_qty = Math.max(0.01, Number(body.min_qty) || 1);
    const nilai_diskon = Math.max(0, Math.round(Number(body.nilai_diskon) || 0));
    const bonus_barang_id = body.bonus_barang_id ? Number(body.bonus_barang_id) : null;
    const bonus_qty = Math.max(0, Number(body.bonus_qty) || 0);
    const harga_bundling = body.harga_bundling ? Math.round(Number(body.harga_bundling)) : null;
    const start_date = String(body.start_date || new Date().toISOString().slice(0, 10));
    const end_date = String(body.end_date || new Date().toISOString().slice(0, 10));
    const is_active = body.is_active === false || body.is_active === 0 ? 0 : 1;

    if (!nama_promo) return new Response("Bad Request", { status: 400 });

    const now = Date.now();
    const [created] = await db.insert(promos).values({
        nama_promo,
        tipe,
        barang_id,
        kategori_id,
        min_qty,
        nilai_diskon,
        bonus_barang_id,
        bonus_qty,
        harga_bundling,
        start_date,
        end_date,
        is_active,
        created_ms: now,
        modified_ms: now
    }).returning();

    return new Response(JSON.stringify(created), { status: 200, headers: { "Content-Type": "application/json" } });
}
