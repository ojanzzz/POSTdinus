/*
──────────────────────────────────────────────────────────────
                          POSTdinus - Member Poin Settings (PATCH)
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
    if (!res_role || !(res_role.permission_level & global.permissions.ADMINISTRATOR)) {
        return new Response("0", { status: 403 });
    }

    const body = await req.json();
    const now = Date.now();
    const updates = [
        { key: "poin_enabled", value: body.poin_enabled ? "true" : "false", type: "boolean" },
        { key: "poin_per_rupiah", value: String(Math.max(100, Number(body.poin_per_rupiah) || 10000)), type: "number" },
        { key: "nilai_tukar_poin", value: String(Math.max(1, Number(body.nilai_tukar_poin) || 500)), type: "number" }
    ];

    for (const u of updates) {
        const [existing] = await db.select().from(settings).where(and(eq(settings.section, "member"), eq(settings.key, u.key))).limit(1);
        if (existing) {
            await db.update(settings).set({ value: u.value, modified_ms: now }).where(eq(settings.id, existing.id));
        } else {
            await db.insert(settings).values({ section: "member", key: u.key, value: u.value, type: u.type, created_ms: now, modified_ms: now });
        }
    }

    return new Response("", { status: 200 });
}
