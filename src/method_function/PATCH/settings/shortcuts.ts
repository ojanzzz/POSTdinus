/*
──────────────────────────────────────────────────────────────
                          POSTdinus - Shortcuts Settings (PATCH)
──────────────────────────────────────────────────────────────
*/

import { and, eq } from "drizzle-orm";
import { global } from "../../../global";
import { DEFAULT_SHORTCUTS } from "../../GET/settings/shortcuts";

const ALLOWED_KEYS = Object.keys(DEFAULT_SHORTCUTS);

function canonicalMainKey(raw: string): string {
    const trimmed = raw.trim();
    if (!trimmed) return "";
    const lower = trimmed.toLowerCase();
    if (/^f([1-9]|1[0-2])$/i.test(trimmed)) return trimmed.toUpperCase();
    if (lower === "space" || lower === "spacebar" || trimmed === " ") return "Space";
    if (lower === "plus" || lower === "add" || lower === "numpadadd" || trimmed === "+") return "Plus";
    if (lower === "comma" || trimmed === ",") return ",";
    if (lower === "del") return "Delete";
    if (lower === "ins") return "Insert";
    if (lower === "esc") return "Escape";
    if (trimmed.length === 1) return trimmed.toUpperCase();
    return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

function normalizeCombo(raw: unknown): string {
    if (typeof raw !== "string") return "";
    const replaced = raw.replace(/\+\+/g, "+Plus");
    let parts = replaced.split("+").map((p) => p.trim()).filter(Boolean);
    if (parts.length === 0 && raw.trim() === "+") parts = ["Plus"];
    if (parts.length === 0) return "";
    const mods: string[] = [];
    let mainKey = "";
    for (const p of parts) {
        const lower = p.toLowerCase();
        if (lower === "ctrl" || lower === "control") {
            if (!mods.includes("Ctrl")) mods.push("Ctrl");
        } else if (lower === "alt" || lower === "option") {
            if (!mods.includes("Alt")) mods.push("Alt");
        } else if (lower === "shift") {
            if (!mods.includes("Shift")) mods.push("Shift");
        } else {
            mainKey = canonicalMainKey(p);
        }
    }
    if (!mainKey) return "";
    const ordered = ["Ctrl", "Alt", "Shift"].filter((m) => mods.includes(m));
    return [...ordered, mainKey].join("+");
}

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

    if (!(res_role.permission_level & global.permissions.ADMINISTRATOR)) {
        return new Response("0", { status: 403 });
    }

    let body: Record<string, unknown>;
    try {
        body = await req.json();
    } catch {
        return new Response(JSON.stringify({ message: "Format JSON tidak valid." }), {
            status: 400,
            headers: { "Content-Type": "application/json" },
        });
    }

    if (!body || typeof body !== "object") {
        return new Response(JSON.stringify({ message: "Payload shortcut tidak valid." }), {
            status: 400,
            headers: { "Content-Type": "application/json" },
        });
    }

    // Load current stored values to validate conflicts across full set
    const existingRows = await db
        .select({ key: settings.key, value: settings.value })
        .from(settings)
        .where(eq(settings.section, "shortcuts"));
    const currentKv = Object.fromEntries(
        existingRows.map((r: { key: string; value: string | null }) => [r.key, r.value ?? ""])
    );

    const nextMap: Record<string, string> = {};
    for (const key of ALLOWED_KEYS) {
        if (body[key] !== undefined) {
            const norm = normalizeCombo(body[key]);
            if (!norm) {
                return new Response(JSON.stringify({ message: `Tombol shortcut untuk "${key}" tidak valid.` }), {
                    status: 400,
                    headers: { "Content-Type": "application/json" },
                });
            }
            nextMap[key] = norm;
        } else {
            nextMap[key] = (currentKv[key] && String(currentKv[key]).trim())
                ? String(currentKv[key]).trim()
                : DEFAULT_SHORTCUTS[key];
        }
    }

    // Check duplicate assignments
    const seen = new Map<string, string>();
    for (const [action, combo] of Object.entries(nextMap)) {
        const keyLower = combo.toLowerCase();
        if (seen.has(keyLower)) {
            return new Response(JSON.stringify({
                message: `Konflik shortcut: tombol "${combo}" digunakan ganda oleh "${seen.get(keyLower)}" dan "${action}".`,
            }), {
                status: 400,
                headers: { "Content-Type": "application/json" },
            });
        }
        seen.set(keyLower, action);
    }

    const now = Date.now();
    for (const [key, value] of Object.entries(nextMap)) {
        const rows = await db
            .select({ id: settings.id })
            .from(settings)
            .where(and(eq(settings.section, "shortcuts"), eq(settings.key, key)));
        if (rows.length > 0) {
            await db
                .update(settings)
                .set({ value, type: "string", modified_ms: now })
                .where(and(eq(settings.section, "shortcuts"), eq(settings.key, key)));
        } else {
            await db.insert(settings).values({
                section: "shortcuts",
                key,
                value,
                type: "string",
                created_ms: now,
                modified_ms: now,
            });
        }
    }

    global.sse_clients.broadcast(JSON.stringify({
        type: 8,
        code: "UPDATE_SHORTCUTS_SETTING",
        data: nextMap,
    }));

    return new Response(JSON.stringify({ ok: true, shortcuts: nextMap }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
    });
}
