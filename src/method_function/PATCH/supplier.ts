/*
──────────────────────────────────────────────────────────────
                          POSTdinus - Supplier (PATCH)
──────────────────────────────────────────────────────────────
*/
import { eq } from "drizzle-orm";
import { global } from "../../global";

export default async function(req: Request, token: string) {
    const user_info = await global.user_sessions.get(token);
    if (!token || !user_info) return new Response("Unauthorized", { status: 401 });

    const db = global.database;
    const { roles, suppliers } = global.schema;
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
    const nama_perusahaan = String(body.nama_perusahaan || "").trim();
    if (!id || !nama_perusahaan) return new Response("Bad Request", { status: 400 });

    await db.update(suppliers).set({
        nama_perusahaan,
        nama_sales: body.nama_sales ? String(body.nama_sales).trim() : null,
        no_hp: body.no_hp ? String(body.no_hp).trim() : null,
        alamat: body.alamat ? String(body.alamat).trim() : null,
        kode_divisi: body.kode_divisi ? String(body.kode_divisi).trim().toUpperCase() : null,
        termin_tempo_hari: Math.max(0, Number(body.termin_tempo_hari) || 30),
        modified_ms: Date.now()
    }).where(eq(suppliers.id, id));

    return new Response("", { status: 200 });
}
