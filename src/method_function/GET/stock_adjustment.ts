/*
──────────────────────────────────────────────────────────────
                          POSTdinus - Stock Adjustment / Shrinkage (GET)
──────────────────────────────────────────────────────────────
*/
import { eq, desc } from "drizzle-orm";
import { global } from "../../global";
import { user_session_interface } from "../../user_session/user_session";

export default async function(req: Request, url: URL, user_info: user_session_interface) {
    const db = global.database;
    const { roles, stock_adjustments } = global.schema;
    const [res_role] = await db.select({ permission_level: roles.permission_level }).from(roles).where(eq(roles.id, user_info.role_id)).limit(1);
    if (!res_role || !(res_role.permission_level & (global.permissions.ADMINISTRATOR | global.permissions.MANAGE_PEMBUKUAN))) {
        return new Response("0", { status: 403 });
    }

    const rows = await db.select().from(stock_adjustments).orderBy(desc(stock_adjustments.created_ms)).limit(200);
    return new Response(JSON.stringify(rows), { status: 200, headers: { "Content-Type": "application/json" } });
}
