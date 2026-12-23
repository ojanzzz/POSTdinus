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
    const [res_role] = await db.select({ permission_level: roles.permission_level }).from(roles).where(eq(roles.id, user_info.role_id)).limit(1);
    if (!res_role) return new Response("Internal Server Error", { status: 500 });

    if (!(
        res_role.permission_level & (
            global.permissions.ADMINISTRATOR |
            global.permissions.KASIR |
            global.permissions.MANAGE_PEMBUKUAN
        )
    )) return new Response("0", { status: 403 });

    const rows = await db
        .select({
            key: settings.key,
            value: settings.value,
        })
        .from(settings)
        .where(eq(settings.section, "qris"));

    const kv = Object.fromEntries(rows.map((r: { key: string; value: any }) => [r.key, r.value]));

    const responseData = {
        qris_enabled: kv.enabled === "true" || kv.qris_enabled === "true",
        qris_payload: kv.payload ?? kv.qris_payload ?? "",
        qris_merchant_name: kv.merchant_name ?? kv.qris_merchant_name ?? "",
        qris_mode: kv.mode ?? kv.qris_mode ?? "dynamic",
    };

    return new Response(JSON.stringify(responseData), {
        status: 200,
        headers: { "Content-Type": "application/json" }
    });
}
