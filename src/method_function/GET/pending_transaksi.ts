/*
──────────────────────────────────────────────────────────────
                          POSTdinus - Pending Transaksi (GET)
──────────────────────────────────────────────────────────────
*/

import { eq, desc } from "drizzle-orm";
import { global } from "../../global";
import { user_session_interface } from "../../user_session/user_session";

export default async function(req: Request, url: URL, user_info: user_session_interface) {
    const db = global.database;
    const { roles, pending_transaksi } = global.schema;
    const [res_role] = await db.select({ permission_level: roles.permission_level }).from(roles).where(eq(roles.id, user_info.role_id)).limit(1);
    if (!res_role) return new Response("Internal Server Error", { status: 500 });

    if (!(res_role.permission_level & (global.permissions.ADMINISTRATOR | global.permissions.KASIR))) {
        return new Response("0", { status: 403 });
    }

    const rows = await db
        .select()
        .from(pending_transaksi)
        .where(eq(pending_transaksi.kasir_id, user_info.user_id))
        .orderBy(desc(pending_transaksi.created_ms));

    return new Response(JSON.stringify(rows), {
        status: 200,
        headers: {
            "Content-Type": "application/json",
            "Cache-Control": "no-store",
        }
    });
}
