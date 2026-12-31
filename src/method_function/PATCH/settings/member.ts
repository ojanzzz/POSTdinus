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

    let body: any;
    try {
        body = await req.json();
    } catch {
        return new Response("Format JSON tidak valid", { status: 400 });
    }
    const now = Date.now();
    const poinEnabled = Boolean(body.poin_enabled);
    const poinPerRupiah = Math.max(100, Number(body.poin_per_rupiah) || 10000);
    const nilaiTukarPoin = Math.max(1, Number(body.nilai_tukar_poin) || 500);
    const updates = [
        { key: "poin_enabled", value: poinEnabled ? "true" : "false", type: "boolean" },
        { key: "poin_per_rupiah", value: String(poinPerRupiah), type: "number" },
        { key: "nilai_tukar_poin", value: String(nilaiTukarPoin), type: "number" }
    ];

    for (const u of updates) {
        const [existing] = await db.select().from(settings).where(and(eq(settings.section, "member"), eq(settings.key, u.key))).limit(1);
        if (existing) {
            await db.update(settings).set({ value: u.value, modified_ms: now }).where(eq(settings.id, existing.id));
        } else {
            await db.insert(settings).values({ section: "member", key: u.key, value: u.value, type: u.type, created_ms: now, modified_ms: now });
        }
    }

    global.sse_clients.broadcast(JSON.stringify({
        type: 5,
        code: "UPDATE_MEMBER_SETTINGS",
        data: {
            poin_enabled: poinEnabled,
            poin_per_rupiah: poinPerRupiah,
            nilai_tukar_poin: nilaiTukarPoin
        }
    }));

    return new Response("", { status: 200 });
}
