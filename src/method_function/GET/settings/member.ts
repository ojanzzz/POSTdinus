/*
──────────────────────────────────────────────────────────────
                          POSTdinus - Member Poin Settings (GET)
──────────────────────────────────────────────────────────────
*/
import { eq } from "drizzle-orm";
import { global } from "../../../global";
import { user_session_interface } from "../../../user_session/user_session";

export default async function(req: Request, url: URL, user_info: user_session_interface) {
    const db = global.database;
    const { roles, settings } = global.schema;
    const [res_role] = await db.select({ permission_level: roles.permission_level }).from(roles).where(eq(roles.id, user_info.role_id)).limit(1);
    if (!res_role || !(res_role.permission_level & global.permissions.ADMINISTRATOR)) {
        return new Response("0", { status: 403 });
    }

    const rows = await db.select().from(settings).where(eq(settings.section, "member"));
    const kv = Object.fromEntries(rows.map((r: any) => [r.key, r.value]));

    return new Response(JSON.stringify({
        poin_enabled: kv.poin_enabled !== "false",
        poin_per_rupiah: Number(kv.poin_per_rupiah) || 10000,
        nilai_tukar_poin: Number(kv.nilai_tukar_poin) || 500
    }), { status: 200, headers: { "Content-Type": "application/json" } });
}
