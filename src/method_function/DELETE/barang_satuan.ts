/*
──────────────────────────────────────────────────────────────
                          POSTdinus - Multi-Satuan (DELETE)
──────────────────────────────────────────────────────────────
*/
import { eq } from "drizzle-orm";
import { global } from "../../global";

export default async function(req: Request, token: string) {
    const user_info = await global.user_sessions.get(token);
    if (!token || !user_info) return new Response("Unauthorized", { status: 401 });

    const db = global.database;
    const { roles, barang_satuan } = global.schema;
    const [res_role] = await db.select({ permission_level: roles.permission_level }).from(roles).where(eq(roles.id, user_info.role_id)).limit(1);
    if (!res_role || !(res_role.permission_level & (global.permissions.ADMINISTRATOR | global.permissions.MANAGE_BARANG))) {
        return new Response("0", { status: 403 });
    }

    const user_input = new URLSearchParams(await req.text());
    const id = Number(user_input.get("id"));
    if (!id) return new Response("Bad Request", { status: 400 });

    await db.delete(barang_satuan).where(eq(barang_satuan.id, id));
    return new Response("", { status: 200 });
}
