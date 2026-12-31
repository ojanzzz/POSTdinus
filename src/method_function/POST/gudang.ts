/*
──────────────────────────────────────────────────────────────
                          POSTdinus - Tambah / Edit Gudang (POST)
──────────────────────────────────────────────────────────────
*/
import { eq } from "drizzle-orm";
import { global } from "../../global";

export default async function(req: Request, token: string) {
    const user_info = await global.user_sessions.get(token);
    if (!token || !user_info) return new Response("Unauthorized", { status: 401 });

    const db = global.database;
    const { roles, gudang } = global.schema;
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
    const id = body.id ? Number(body.id) : null;
    const kode_gudang = String(body.kode_gudang || "").trim().toUpperCase();
    const nama_gudang = String(body.nama_gudang || "").trim();
    const alamat = body.alamat ? String(body.alamat).trim() : null;
    const is_utama = body.is_utama ? 1 : 0;

    if (!kode_gudang || !nama_gudang) {
        return new Response(JSON.stringify({ message: "Kode dan nama gudang wajib diisi" }), {
            status: 400,
            headers: { "Content-Type": "application/json" }
        });
    }

    const now = global.date.getTime();
    if (id) {
        await db.update(gudang).set({ kode_gudang, nama_gudang, alamat, is_utama }).where(eq(gudang.id, id));
        return new Response(JSON.stringify({ id }), { status: 200, headers: { "Content-Type": "application/json" } });
    }

    const [created] = await db.insert(gudang).values({ kode_gudang, nama_gudang, alamat, is_utama, created_ms: now }).returning();
    return new Response(JSON.stringify(created), { status: 201, headers: { "Content-Type": "application/json" } });
}
