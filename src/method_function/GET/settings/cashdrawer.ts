/*
──────────────────────────────────────────────────────────────
                           POSTdinus
         Simple & Efficient Point of Sale (PoS) System

             Author      : Tdinus.com
             Copyright   : (C) 2026 Tdinus.com
             License     : POSTdinus License
──────────────────────────────────────────────────────────────
*/

import { user_session_interface } from "../../../user_session/user_session";
import { global } from "../../../global";
import { eq } from "drizzle-orm";

export default async function(req: Request, url: URL, user_info: user_session_interface) {
    const db = global.database;
    const { roles, settings } = global.schema;
    
    const [res_role] = await db
        .select({ permission_level: roles.permission_level })
        .from(roles)
        .where(eq(roles.id, user_info.role_id))
        .limit(1);

    if (!res_role) return new Response("Internal Server Error", { status: 500 });

    if (!(
        res_role.permission_level & (
            global.permissions.ADMINISTRATOR |
            global.permissions.KASIR |
            global.permissions.MANAGE_PEMBUKUAN
        )
    )) return new Response("Forbidden", { status: 403 });

    const rows = await db
        .select({
            key: settings.key,
            value: settings.value
        })
        .from(settings)
        .where(eq(settings.section, "cashdrawer"));

    const kv = Object.fromEntries(
        rows.map((item: { key: string; value: string }) => [item.key, item.value])
    );

    const config = {
        enabled: kv.enabled === "true",
        connection_type: kv.connection_type || "printer",
        kick_command: kv.kick_command || "standard",
        custom_hex: kv.custom_hex || "1b700019fa",
        trigger_on: kv.trigger_on || "cash_only",
        auto_open: kv.auto_open !== "false",
        baud_rate: Number(kv.baud_rate) || 9600,
    };

    return new Response(JSON.stringify(config), {
        status: 200,
        headers: { "Content-Type": "application/json" }
    });
}
