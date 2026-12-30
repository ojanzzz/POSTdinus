/*
──────────────────────────────────────────────────────────────
                           POSTdinus
        Simple & Efficient Point of Sale (PoS) System

            Author      : Tdinus.com
            Copyright   : (C) 2026 Tdinus.com
            License     : AplikasiKasir License

    Permission is granted to modify and distribute this
    software, but the author's name must not be removed
                     or altered.
──────────────────────────────────────────────────────────────
*/

import { user_session_interface } from "../../../user_session/user_session";
import { global } from "../../../global";
import { asc, eq } from "drizzle-orm";

export default async function(req: Request, url: URL, user_info: user_session_interface) {
    const db = global.database;
    const { roles, settings } = global.schema;
    const [res_role] = await db.select({ permission_level: roles.permission_level }).from(roles).where(eq(roles.id, user_info.role_id)).limit(1);
    if (!res_role) return new Response("Internal Server Error", {status: 500});
    
    if (!(
        res_role.permission_level & (
            global.permissions.ADMINISTRATOR |
            global.permissions.KASIR |
            global.permissions.MANAGE_PEMBUKUAN
        )
    )) return new Response("0", {status: 403});

    const res = await db
        .select({
            key: settings.key,
            value: settings.value
        })
        .from(settings)
        .where(eq(settings.section, "receipt"))
        .orderBy(asc(settings.id));

    const kv = Object.fromEntries(
        res.map((item: { key: string, value: string }) => [item.key, item.value])
    );

    const out = {
        content: kv.content ?? "",
        enabled: kv.enabled ?? "true",
        auto_print: kv.auto_print === "true",
        silent_print: kv.silent_print !== "false",
        compact_mode: kv.compact_mode === "true",
        paper_width: kv.paper_width === "80mm" ? "80mm" : "58mm",
        printer_name: kv.printer_name ?? "",
    };

    return new Response(JSON.stringify(out), {
        status: 200,
        headers: {
            "Content-Type": "application/json",
            "Cache-Control": "no-store",
        }
    });
}
