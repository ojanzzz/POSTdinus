/*
──────────────────────────────────────────────────────────────
                          POSTdinus - Verify Supervisor PIN (POST)
──────────────────────────────────────────────────────────────
*/

import { eq } from "drizzle-orm";
import { global } from "../../global";

export default async function(req: Request, token: string) {
    const user_info = await global.user_sessions.get(token);
    if (!token || !user_info) return new Response("Unauthorized", { status: 401 });

    const db = global.database;
    const { roles, settings } = global.schema;
    const [res_role] = await db.select({ permission_level: roles.permission_level }).from(roles).where(eq(roles.id, user_info.role_id)).limit(1);
    if (!res_role) return new Response("Internal Server Error", { status: 500 });

    if (!(res_role.permission_level & (global.permissions.ADMINISTRATOR | global.permissions.KASIR))) {
        return new Response("0", { status: 403 });
    }

    let body: any;
    try {
        body = await req.json();
    } catch {
        return new Response(JSON.stringify({ valid: false, message: "Format JSON tidak valid" }), {
            status: 400,
            headers: { "Content-Type": "application/json" }
        });
    }
    const pin = String(body.pin || "").trim();

    const supRows = await db.select().from(settings).where(eq(settings.section, "supervisor"));
    const kv = Object.fromEntries(supRows.map((r: any) => [r.key, r.value]));

    if (kv.pin_enabled !== "true") {
        return new Response(JSON.stringify({ valid: true }), { status: 200, headers: { "Content-Type": "application/json" } });
    }

    const valid = pin.length > 0 && pin === (kv.pin_code || "123456");
    return new Response(JSON.stringify({ valid }), {
        status: valid ? 200 : 403,
        headers: { "Content-Type": "application/json" }
    });
}
