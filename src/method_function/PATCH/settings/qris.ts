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
import { extractMerchantName } from "../../../utils/qris";

export default async function(req: Request, token: string) {
    const user_info = await global.user_sessions.get(token);
    if (!token || !user_info) return new Response("Unauthorized", { status: 401 });

    const db = global.database;
    const { roles, settings } = global.schema;
    const [res_role] = await db.select({ permission_level: roles.permission_level }).from(roles).where(eq(roles.id, user_info.role_id)).limit(1);
    if (!res_role) return new Response("Internal Server Error", { status: 500 });

    if (!(
        res_role.permission_level & (
            global.permissions.ADMINISTRATOR
        )
    )) return new Response("0", { status: 403 });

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
            qris_enabled: params.get("qris_enabled"),
            qris_payload: params.get("qris_payload"),
            qris_merchant_name: params.get("qris_merchant_name"),
            qris_mode: params.get("qris_mode"),
        };
    }

    const qris_enabled = bodyData.qris_enabled === true || bodyData.qris_enabled === "true";
    const rawPayload = typeof bodyData.qris_payload === "string" ? bodyData.qris_payload.trim() : "";
    const extractedMerchant = rawPayload ? extractMerchantName(rawPayload) : null;
    const qris_merchant_name = (typeof bodyData.qris_merchant_name === "string" && bodyData.qris_merchant_name.trim()) 
        ? bodyData.qris_merchant_name.trim() 
        : (extractedMerchant || "");
    const qris_mode = bodyData.qris_mode === "static" ? "static" : "dynamic";

    const now = Date.now();
    const fieldsToSave = [
        { key: "enabled", value: String(qris_enabled), type: "boolean" },
        { key: "payload", value: rawPayload, type: "string" },
        { key: "merchant_name", value: qris_merchant_name, type: "string" },
        { key: "mode", value: qris_mode, type: "string" },
    ];

    for (const item of fieldsToSave) {
        const existing = await db
            .select()
            .from(settings)
            .where(and(eq(settings.section, "qris"), eq(settings.key, item.key)))
            .limit(1);

        if (existing.length > 0) {
            await db
                .update(settings)
                .set({
                    value: item.value,
                    modified_ms: now,
                })
                .where(and(eq(settings.section, "qris"), eq(settings.key, item.key)));
        } else {
            await db.insert(settings).values({
                section: "qris",
                key: item.key,
                value: item.value,
                type: item.type,
                created_ms: now,
                modified_ms: now,
            });
        }
    }

    const result = {
        qris_enabled,
        qris_payload: rawPayload,
        qris_merchant_name,
        qris_mode,
    };

    global.sse_clients.broadcast(JSON.stringify({
        type: 8,
        code: "UPDATE_QRIS_SETTING",
        data: {
            qris: result
        }
    }));

    return new Response(JSON.stringify(result), {
        status: 200,
        headers: { "Content-Type": "application/json" }
    });
}
