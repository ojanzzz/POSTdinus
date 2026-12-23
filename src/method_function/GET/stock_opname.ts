/*
──────────────────────────────────────────────────────────────
                          POSTdinus - Stock Opname (GET)
──────────────────────────────────────────────────────────────
*/
import { eq, desc } from "drizzle-orm";
import { global } from "../../global";
import { user_session_interface } from "../../user_session/user_session";

export default async function(req: Request, url: URL, user_info: user_session_interface) {
    const db = global.database;
    const { roles, stock_opname_sessions, stock_opname_items } = global.schema;
    const [res_role] = await db.select({ permission_level: roles.permission_level }).from(roles).where(eq(roles.id, user_info.role_id)).limit(1);
    if (!res_role || !(res_role.permission_level & (global.permissions.ADMINISTRATOR | global.permissions.MANAGE_PEMBUKUAN))) {
        return new Response("0", { status: 403 });
    }

    const sessionId = Number(url.searchParams.get("session_id"));
    if (sessionId) {
        const [session] = await db.select().from(stock_opname_sessions).where(eq(stock_opname_sessions.id, sessionId)).limit(1);
        if (!session) return new Response("Not Found", { status: 404 });
        const items = await db.select().from(stock_opname_items).where(eq(stock_opname_items.session_id, sessionId));
        return new Response(JSON.stringify({ session, items }), { status: 200, headers: { "Content-Type": "application/json" } });
    }

    const sessions = await db.select().from(stock_opname_sessions).orderBy(desc(stock_opname_sessions.created_ms)).limit(50);
    return new Response(JSON.stringify(sessions), { status: 200, headers: { "Content-Type": "application/json" } });
}
