/*
──────────────────────────────────────────────────────────────
                          POSTdinus - Shift Management (GET)
──────────────────────────────────────────────────────────────
*/

import { eq, desc, and } from "drizzle-orm";
import { global } from "../../global";
import { user_session_interface } from "../../user_session/user_session";

export default async function(req: Request, url: URL, user_info: user_session_interface) {
    const db = global.database;
    const { roles, kasir_shifts } = global.schema;
    const [res_role] = await db.select({ permission_level: roles.permission_level }).from(roles).where(eq(roles.id, user_info.role_id)).limit(1);
    if (!res_role) return new Response("Internal Server Error", { status: 500 });

    const isAdmin = Boolean(res_role.permission_level & (global.permissions.ADMINISTRATOR | global.permissions.MANAGE_PEMBUKUAN));
    const isKasir = Boolean(res_role.permission_level & global.permissions.KASIR);
    if (!isAdmin && !isKasir) return new Response("0", { status: 403 });

    const mode = url.searchParams.get("mode") || "current";

    if (mode === "all" && isAdmin) {
        const list = await db.select().from(kasir_shifts).orderBy(desc(kasir_shifts.opened_ms)).limit(100);
        return new Response(JSON.stringify(list), { status: 200, headers: { "Content-Type": "application/json" } });
    }

    const [active] = await db
        .select()
        .from(kasir_shifts)
        .where(and(eq(kasir_shifts.user_id, user_info.user_id), eq(kasir_shifts.status, "open")))
        .orderBy(desc(kasir_shifts.opened_ms))
        .limit(1);

    const history = await db
        .select()
        .from(kasir_shifts)
        .where(eq(kasir_shifts.user_id, user_info.user_id))
        .orderBy(desc(kasir_shifts.opened_ms))
        .limit(20);

    return new Response(JSON.stringify({ active: active || null, history }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
    });
}
