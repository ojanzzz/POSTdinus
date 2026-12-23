/*
──────────────────────────────────────────────────────────────
                          POSTdinus - Audit Hapus Kasir (GET)
──────────────────────────────────────────────────────────────
*/

import { eq, desc, and, gte, lte } from "drizzle-orm";
import { global } from "../../global";
import { user_session_interface } from "../../user_session/user_session";

export default async function(req: Request, url: URL, user_info: user_session_interface) {
    const db = global.database;
    const { roles, audit_hapus_kasir } = global.schema;
    const [res_role] = await db.select({ permission_level: roles.permission_level }).from(roles).where(eq(roles.id, user_info.role_id)).limit(1);
    if (!res_role) return new Response("Internal Server Error", { status: 500 });

    if (!(res_role.permission_level & (global.permissions.ADMINISTRATOR | global.permissions.MANAGE_PEMBUKUAN))) {
        return new Response("0", { status: 403 });
    }

    const startKey = Number(url.searchParams.get("start_key")) || 0;
    const endKey = Number(url.searchParams.get("end_key")) || 99999999;

    const rows = await db
        .select()
        .from(audit_hapus_kasir)
        .where(and(gte(audit_hapus_kasir.tanggal_key, startKey), lte(audit_hapus_kasir.tanggal_key, endKey)))
        .orderBy(desc(audit_hapus_kasir.created_ms))
        .limit(500);

    return new Response(JSON.stringify(rows), {
        status: 200,
        headers: { "Content-Type": "application/json" }
    });
}
