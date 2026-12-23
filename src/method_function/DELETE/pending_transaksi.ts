/*
──────────────────────────────────────────────────────────────
                          POSTdinus - Pending Transaksi (DELETE)
──────────────────────────────────────────────────────────────
*/

import { eq, and } from "drizzle-orm";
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

    const user_input = new URLSearchParams(await req.text());
    const id = Number(user_input.get("id"));
    if (!id || Number.isNaN(id)) return new Response("Bad Request", { status: 400 });

    await db.delete(pending_transaksi).where(and(eq(pending_transaksi.id, id), eq(pending_transaksi.kasir_id, user_info.user_id)));

    return new Response("", { status: 200 });
}
