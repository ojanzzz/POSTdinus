/*
──────────────────────────────────────────────────────────────
                           POSTdinus
         Simple & Efficient Point of Sale (PoS) System

             Author      : Tdinus.com
             Copyright   : (C) 2026 Tdinus.com
             License     : POSTdinus License
──────────────────────────────────────────────────────────────
*/

import { and, eq } from "drizzle-orm";
import { global } from "../../../global";

export default async function(req: Request, token: string) {
    const user_info = await global.user_sessions.get(token);
    if (!token || !user_info) return new Response("Unauthorized", { status: 401 });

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
            global.permissions.ADMINISTRATOR
        )
    )) return new Response("Forbidden", { status: 403 });

    let bodyData: any = {};
    const contentType = req.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
        try {
            bodyData = await req.json();
        } catch {
            return new Response(JSON.stringify({ message: "Format JSON tidak valid." }), {
                status: 400,
                headers: { "Content-Type": "application/json" }
            });
        }
    } else {
        const text = await req.text();
        const params = new URLSearchParams(text);
        bodyData = {
            enabled: params.get("enabled"),
            connection_type: params.get("connection_type"),
            kick_command: params.get("kick_command"),
            custom_hex: params.get("custom_hex"),
            trigger_on: params.get("trigger_on"),
            auto_open: params.get("auto_open"),
            baud_rate: params.get("baud_rate"),
        };
    }

    const enabled = bodyData.enabled === true || bodyData.enabled === "true";
    const connection_type = bodyData.connection_type === "serial" ? "serial" : "printer";
    const kick_command = typeof bodyData.kick_command === "string" ? bodyData.kick_command : "standard";
    const custom_hex = typeof bodyData.custom_hex === "string" ? bodyData.custom_hex.trim() : "1b700019fa";
    const trigger_on = bodyData.trigger_on === "all" ? "all" : "cash_only";
    const auto_open = bodyData.auto_open !== false && bodyData.auto_open !== "false";
    const baud_rate = Number(bodyData.baud_rate) || 9600;

    const now = Date.now();
    const fieldsToSave = [
        { key: "enabled", value: String(enabled), type: "boolean" },
        { key: "connection_type", value: connection_type, type: "string" },
        { key: "kick_command", value: kick_command, type: "string" },
        { key: "custom_hex", value: custom_hex, type: "string" },
        { key: "trigger_on", value: trigger_on, type: "string" },
        { key: "auto_open", value: String(auto_open), type: "boolean" },
        { key: "baud_rate", value: String(baud_rate), type: "number" },
    ];

    for (const item of fieldsToSave) {
        const existing = await db
            .select()
            .from(settings)
            .where(and(eq(settings.section, "cashdrawer"), eq(settings.key, item.key)))
            .limit(1);

        if (existing.length > 0) {
            await db
                .update(settings)
                .set({
                    value: item.value,
                    modified_ms: now,
                })
                .where(and(eq(settings.section, "cashdrawer"), eq(settings.key, item.key)));
        } else {
            await db.insert(settings).values({
                section: "cashdrawer",
                key: item.key,
                value: item.value,
                type: item.type,
                created_ms: now,
                modified_ms: now,
            });
        }
    }

    const result = {
        enabled,
        connection_type,
        kick_command,
        custom_hex,
        trigger_on,
        auto_open,
        baud_rate,
    };

    global.sse_clients.broadcast(JSON.stringify({
        type: 9,
        code: "UPDATE_CASHDRAWER_SETTING",
        data: {
            cashdrawer: result
        }
    }));

    return new Response(JSON.stringify(result), {
        status: 200,
        headers: { "Content-Type": "application/json" }
    });
}
