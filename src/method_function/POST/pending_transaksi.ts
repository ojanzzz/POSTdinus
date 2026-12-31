/*
──────────────────────────────────────────────────────────────
                          POSTdinus - Pending Transaksi (POST)
──────────────────────────────────────────────────────────────
*/

import { eq } from "drizzle-orm";
import { global } from "../../global";

export default async function(req: Request, token: string) {
    const user_info = await global.user_sessions.get(token);
    if (!token || !user_info) return new Response("Unauthorized", { status: 401 });

    const db = global.database;
    const { roles, pending_transaksi } = global.schema;
    const [res_role] = await db.select({ permission_level: roles.permission_level }).from(roles).where(eq(roles.id, user_info.role_id)).limit(1);
    if (!res_role) return new Response("Internal Server Error", { status: 500 });

    if (!(res_role.permission_level & (global.permissions.ADMINISTRATOR | global.permissions.KASIR))) {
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
    const nama_antrean = String(body.nama_antrean || "").trim() || `Antrean #${new Date().toLocaleTimeString("id-ID")}`;
    const catatan = body.catatan ? String(body.catatan).trim() : null;
    const items = body.items;
    const total_amount = Math.round(Number(body.total_amount) || 0);

    if (!Array.isArray(items) || items.length === 0) {
        return new Response("Bad Request", { status: 400 });
    }

    const now = Date.now();
    const [inserted] = await db.insert(pending_transaksi).values({
        kasir_id: user_info.user_id,
        nama_antrean,
        catatan,
        items_json: JSON.stringify(items),
        total_amount,
        created_ms: now
    }).returning();

    global.sse_clients.broadcast(JSON.stringify({
        type: 8,
        code: "UPDATE_PENDING_TRANSAKSI",
        data: { kasir_id: user_info.user_id, action: "create", id: inserted?.id }
    }));

    return new Response(JSON.stringify(inserted), {
        status: 200,
        headers: { "Content-Type": "application/json" }
    });
}
