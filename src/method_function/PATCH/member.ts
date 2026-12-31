/*
──────────────────────────────────────────────────────────────
                          POSTdinus - Members (PATCH)
──────────────────────────────────────────────────────────────
*/
import { eq } from "drizzle-orm";
import { global } from "../../global";

export default async function(req: Request, token: string) {
    const user_info = await global.user_sessions.get(token);
    if (!token || !user_info) return new Response("Unauthorized", { status: 401 });

    const db = global.database;
    const { roles, members } = global.schema;
    const [res_role] = await db.select({ permission_level: roles.permission_level }).from(roles).where(eq(roles.id, user_info.role_id)).limit(1);
    if (!res_role || !(res_role.permission_level & (global.permissions.ADMINISTRATOR | global.permissions.MANAGE_PEMBUKUAN))) {
        return new Response("0", { status: 403 });
    }

    let body: any;
    try {
        body = await req.json();
    } catch {
        return new Response(JSON.stringify({ message: "Format JSON tidak valid." }), {
            status: 400,
            headers: { "Content-Type": "application/json" }
        });
    }
    const id = Number(body.id);
    if (!id) return new Response("Bad Request", { status: 400 });

    await db.update(members).set({
        kode_member: String(body.kode_member || "").trim().toUpperCase(),
        nama: String(body.nama || "").trim(),
        no_hp: body.no_hp ? String(body.no_hp).trim() : null,
        level: String(body.level || "Reguler"),
        poin: Math.max(0, Math.round(Number(body.poin) || 0)),
        diskon_persen: Math.max(0, Number(body.diskon_persen) || 0),
        modified_ms: Date.now()
    }).where(eq(members.id, id));

    return new Response("", { status: 200 });
}
