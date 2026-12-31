/*
──────────────────────────────────────────────────────────────
                          POSTdinus - Promos (PATCH)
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
    const id = Number(body.id);
    if (!id || Number.isNaN(id)) return new Response("Bad Request", { status: 400 });

    const now = Date.now();
    await db.update(promos).set({
        nama_promo: String(body.nama_promo || "").trim(),
        tipe: String(body.tipe || "diskon_persen"),
        barang_id: body.barang_id ? Number(body.barang_id) : null,
        kategori_id: body.kategori_id ? Number(body.kategori_id) : null,
        min_qty: Math.max(0.01, Number(body.min_qty) || 1),
        nilai_diskon: Math.max(0, Math.round(Number(body.nilai_diskon) || 0)),
        bonus_barang_id: body.bonus_barang_id ? Number(body.bonus_barang_id) : null,
        bonus_qty: Math.max(0, Number(body.bonus_qty) || 0),
        harga_bundling: body.harga_bundling ? Math.round(Number(body.harga_bundling)) : null,
        start_date: String(body.start_date || new Date().toISOString().slice(0, 10)),
        end_date: String(body.end_date || new Date().toISOString().slice(0, 10)),
        is_active: body.is_active === false || body.is_active === 0 ? 0 : 1,
        modified_ms: now
    }).where(eq(promos.id, id));

    return new Response("", { status: 200 });
}
