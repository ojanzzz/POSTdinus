/*
──────────────────────────────────────────────────────────────
                          POSTdinus - Close Shift (PATCH)
──────────────────────────────────────────────────────────────
*/

import { eq, and } from "drizzle-orm";
import { global } from "../../global";

export default async function(req: Request, token: string) {
    const user_info = await global.user_sessions.get(token);
    if (!token || !user_info) return new Response("Unauthorized", { status: 401 });

    const db = global.database;
    const { roles, kasir_shifts } = global.schema;
    const [res_role] = await db.select({ permission_level: roles.permission_level }).from(roles).where(eq(roles.id, user_info.role_id)).limit(1);
    if (!res_role) return new Response("Internal Server Error", { status: 500 });

    if (!(res_role.permission_level & (global.permissions.ADMINISTRATOR | global.permissions.KASIR))) {
        return new Response("0", { status: 403 });
    }

    let body: any;
    try {
        body = await req.json();
    } catch {
        return new Response("Format JSON tidak valid", { status: 400 });
    }
    const uang_fisik_akhir = Math.max(0, Math.round(Number(body.uang_fisik_akhir) || 0));
    const catatan = body.catatan ? String(body.catatan).trim() : null;

    const [active] = await db
        .select()
        .from(kasir_shifts)
        .where(and(eq(kasir_shifts.user_id, user_info.user_id), eq(kasir_shifts.status, "open")))
        .limit(1);

    if (!active) return new Response("No active shift found", { status: 404 });

    const expectedCash = (active.modal_awal || 0) + (active.total_tunai_sistem || 0);
    const selisih = uang_fisik_akhir - expectedCash;
    const now = Date.now();

    const [closed] = await db
        .update(kasir_shifts)
        .set({
            uang_fisik_akhir,
            selisih,
            catatan: catatan || active.catatan,
            status: "closed",
            closed_ms: now
        })
        .where(eq(kasir_shifts.id, active.id))
        .returning();

    return new Response(JSON.stringify(closed), { status: 200, headers: { "Content-Type": "application/json" } });
}
