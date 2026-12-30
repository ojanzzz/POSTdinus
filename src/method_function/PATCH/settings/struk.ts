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

import { and, eq } from "drizzle-orm";
import { global } from "../../../global";

export default async function(req: Request, token: string) {
    const user_info = await global.user_sessions.get(token);
    if (!token || !user_info) return new Response("Unauthorized", {status: 401});
    
    const db = global.database;
    const { roles, settings } = global.schema;
    const res_role = await db.select({ permission_level: roles.permission_level }).from(roles).where(eq(roles.id, user_info.role_id)).limit(1).then((r: any) => r[0]);
    if (!res_role) return new Response("Internal Server Error", {status: 500});

    if (!(
        res_role.permission_level & (
            global.permissions.ADMINISTRATOR
        )
    )) return new Response("0", {status: 403});

    let body: any;
    try {
        body = await req.json();
    } catch {
        return new Response(JSON.stringify({ message: "Format JSON tidak valid." }), {
            status: 400,
            headers: { "Content-Type": "application/json" },
        });
    }
    const { enabled, content, auto_print, silent_print, compact_mode, paper_width, printer_name } = body ?? {};
    const now = Date.now();

    async function upsertReceiptSetting(key: string, value: string, type: string) {
        const existingRows = await db
            .select({ id: settings.id })
            .from(settings)
            .where(and(eq(settings.section, "receipt"), eq(settings.key, key)));
        if (existingRows.length > 0) {
            await db
                .update(settings)
                .set({ value, type, modified_ms: now })
                .where(and(eq(settings.section, "receipt"), eq(settings.key, key)));
        } else {
            await db.insert(settings).values({
                section: "receipt",
                key,
                value,
                type,
                created_ms: now,
                modified_ms: now,
            });
        }
    }

    if (content !== undefined && content !== null) {
        await upsertReceiptSetting("content", String(content), "string");
    }

    if (enabled !== undefined && enabled !== null) {
        await upsertReceiptSetting("enabled", String(enabled === true || String(enabled).toLowerCase() === "true"), "boolean");
    }
    if (auto_print !== undefined) {
        await upsertReceiptSetting("auto_print", String(auto_print === true || String(auto_print).toLowerCase() === "true"), "boolean");
    }
    if (silent_print !== undefined) {
        await upsertReceiptSetting("silent_print", String(silent_print === true || String(silent_print).toLowerCase() === "true"), "boolean");
    }
    if (compact_mode !== undefined) {
        await upsertReceiptSetting("compact_mode", String(compact_mode === true || String(compact_mode).toLowerCase() === "true"), "boolean");
    }
    if (paper_width !== undefined) {
        await upsertReceiptSetting("paper_width", paper_width === "80mm" ? "80mm" : "58mm", "string");
    }
    if (printer_name !== undefined && printer_name !== null) {
        await upsertReceiptSetting("printer_name", String(printer_name).trim(), "string");
    }

    const enabledBool = enabled !== undefined && enabled !== null
        ? (enabled === true || String(enabled).toLowerCase() === "true")
        : undefined;

    global.sse_clients.broadcast(JSON.stringify({
        type: 8,
        code: "UPDATE_STRUK_SETTING",
        data: {
            enabled: enabledBool,
            content: content !== undefined && content !== null ? String(content) : undefined,
            auto_print: auto_print !== undefined ? (auto_print === true || String(auto_print).toLowerCase() === "true") : undefined,
            silent_print: silent_print !== undefined ? (silent_print === true || String(silent_print).toLowerCase() === "true") : undefined,
            compact_mode: compact_mode !== undefined ? (compact_mode === true || String(compact_mode).toLowerCase() === "true") : undefined,
            paper_width: paper_width === "80mm" ? "80mm" : (paper_width === "58mm" ? "58mm" : undefined),
            printer_name: printer_name !== undefined && printer_name !== null ? String(printer_name).trim() : undefined,
        }
    }));

    return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
    });
}