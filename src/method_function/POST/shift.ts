/*
──────────────────────────────────────────────────────────────
                          POSTdinus - Open Shift (POST)
──────────────────────────────────────────────────────────────
*/

import { eq, and } from "drizzle-orm";
import { global } from "../../global";

export default async function(req: Request, token: string) {
    const user_info = await global.user_sessions.get(token);
    if (!token || !user_info) return new Response("Unauthorized", { status: 401 });

    const db = global.database;
    const { roles, users, kasir_shifts } = global.schema;
    const [res_role] = await db.select({ permission_level: roles.permission_level }).from(roles).where(eq(roles.id, user_info.role_id)).limit(1);
    if (!res_role) return new Response("Internal Server Error", { status: 500 });

    if (!(res_role.permission_level & (global.permissions.ADMINISTRATOR | global.permissions.KASIR))) {
        return new Response("0", { status: 403 });
    }

    const [existing] = await db
        .select()
        .from(kasir_shifts)
        .where(and(eq(kasir_shifts.user_id, user_info.user_id), eq(kasir_shifts.status, "open")))
        .limit(1);

    if (existing) {
        return new Response(JSON.stringify(existing), { status: 200, headers: { "Content-Type": "application/json" } });
    }

    let body: any;
    try {
        body = await req.json();
    } catch {
        return new Response("Format JSON tidak valid", { status: 400 });
    }
    const modal_awal = Math.max(0, Math.round(Number(body.modal_awal) || 0));
    const catatan = body.catatan ? String(body.catatan).trim() : null;

    const [userRow] = await db.select({ username: users.username, full_name: users.full_name }).from(users).where(eq(users.id, user_info.user_id)).limit(1);
    if (!userRow) return new Response("Not Found", { status: 404 });

    const now = Date.now();
    const [created] = await db.insert(kasir_shifts).values({
        user_id: user_info.user_id,
        username: userRow.username,
        full_name: userRow.full_name,
        modal_awal,
        total_penjualan_sistem: 0,
        total_tunai_sistem: 0,
        total_qris_sistem: 0,
        total_kartu_sistem: 0,
        catatan,
        status: "open",
        opened_ms: now
    }).returning();

    return new Response(JSON.stringify(created), { status: 200, headers: { "Content-Type": "application/json" } });
}
