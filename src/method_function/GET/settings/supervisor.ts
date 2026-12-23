/*
──────────────────────────────────────────────────────────────
                          POSTdinus - Supervisor Settings (GET)
──────────────────────────────────────────────────────────────
*/

import { eq } from "drizzle-orm";
import { global } from "../../../global";
import { user_session_interface } from "../../../user_session/user_session";

export default async function(req: Request, url: URL, user_info: user_session_interface) {
    const db = global.database;
    const { roles, settings } = global.schema;
    const [res_role] = await db.select({ permission_level: roles.permission_level }).from(roles).where(eq(roles.id, user_info.role_id)).limit(1);
    if (!res_role) return new Response("Internal Server Error", { status: 500 });

    if (!(res_role.permission_level & global.permissions.ADMINISTRATOR)) {
        return new Response("0", { status: 403 });
    }

    const rows = await db.select().from(settings).where(eq(settings.section, "supervisor"));
    const kv = Object.fromEntries(rows.map((r: any) => [r.key, r.value]));

    return new Response(JSON.stringify({
        pin_enabled: kv.pin_enabled === "true",
        pin_code: kv.pin_code || "123456",
        pin_threshold: Number(kv.pin_threshold) || 50000
    }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
    });
}
