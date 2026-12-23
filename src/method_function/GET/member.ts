/*
──────────────────────────────────────────────────────────────
                          POSTdinus - Members (GET)
──────────────────────────────────────────────────────────────
*/
import { eq, desc, or, like } from "drizzle-orm";
import { global } from "../../global";
import { user_session_interface } from "../../user_session/user_session";

function normalizePhoneSearch(raw: string): string {
    const digits = raw.replace(/[^0-9]/g, "");
    if (digits.startsWith("62")) return "0" + digits.slice(2);
    return digits;
}

export default async function(req: Request, url: URL, user_info: user_session_interface) {
    const db = global.database;
    const { roles, members } = global.schema;
    const [res_role] = await db.select({ permission_level: roles.permission_level }).from(roles).where(eq(roles.id, user_info.role_id)).limit(1);
    if (!res_role || !(res_role.permission_level & (global.permissions.ADMINISTRATOR | global.permissions.MANAGE_PEMBUKUAN | global.permissions.KASIR))) {
        return new Response("0", { status: 403 });
    }

    const q = url.searchParams.get("q")?.trim();
    if (q) {
        const normPhone = normalizePhoneSearch(q);
        const rows = await db
            .select()
            .from(members)
            .where(or(
                eq(members.kode_member, q.toUpperCase()),
                like(members.kode_member, `%${q.toUpperCase()}%`),
                like(members.nama, `%${q}%`),
                like(members.no_hp, `%${q}%`),
                ...(normPhone.length >= 3 ? [like(members.no_hp, `%${normPhone}%`)] : [])
            ))
            .limit(20);
        return new Response(JSON.stringify(rows), { status: 200, headers: { "Content-Type": "application/json" } });
    }

    const rows = await db.select().from(members).orderBy(desc(members.created_ms));
    return new Response(JSON.stringify(rows), { status: 200, headers: { "Content-Type": "application/json" } });
}
