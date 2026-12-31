/*
──────────────────────────────────────────────────────────────
                          POSTdinus - Supervisor Settings (PATCH)
──────────────────────────────────────────────────────────────
*/

import { eq, and } from "drizzle-orm";
import { global } from "../../../global";

export default async function(req: Request, token: string) {
    const user_info = await global.user_sessions.get(token);
    if (!token || !user_info) return new Response("Unauthorized", { status: 401 });

    const db = global.database;
    const { roles, settings } = global.schema;
    const [res_role] = await db.select({ permission_level: roles.permission_level }).from(roles).where(eq(roles.id, user_info.role_id)).limit(1);
    if (!res_role) return new Response("Internal Server Error", { status: 500 });

    if (!(res_role.permission_level & global.permissions.ADMINISTRATOR)) {
        return new Response("0", { status: 403 });
    }

    let body: any;
    try {
        body = await req.json();
    } catch {
        return new Response("Format JSON tidak valid", { status: 400 });
    }
    const pin_enabled = body.pin_enabled ? "true" : "false";
    const pin_code = String(body.pin_code || "123456").trim();
    const pin_threshold = String(Math.max(0, Math.round(Number(body.pin_threshold) || 0)));

    if (pin_code.length < 4) {
        return new Response("PIN minimal 4 karakter", { status: 400 });
    }

    const now = Date.now();
    const updates = [
        { key: "pin_enabled", value: pin_enabled, type: "boolean" },
        { key: "pin_code", value: pin_code, type: "string" },
        { key: "pin_threshold", value: pin_threshold, type: "number" }
    ];

    for (const u of updates) {
        const [existing] = await db.select().from(settings).where(and(eq(settings.section, "supervisor"), eq(settings.key, u.key))).limit(1);
        if (existing) {
            await db.update(settings).set({ value: u.value, modified_ms: now }).where(eq(settings.id, existing.id));
        } else {
            await db.insert(settings).values({ section: "supervisor", key: u.key, value: u.value, type: u.type, created_ms: now, modified_ms: now });
        }
    }

    global.sse_clients.broadcast(JSON.stringify({
        type: 5,
        code: "UPDATE_SUPERVISOR_SETTINGS",
        data: { pin_enabled: pin_enabled === "true", pin_threshold: Number(pin_threshold) }
    }));

    return new Response("", { status: 200 });
}
