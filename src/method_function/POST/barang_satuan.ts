/*
──────────────────────────────────────────────────────────────
                          POSTdinus - Multi-Satuan (POST)
──────────────────────────────────────────────────────────────
*/
import { eq } from "drizzle-orm";
import { global } from "../../global";

export default async function(req: Request, token: string) {
    const user_info = await global.user_sessions.get(token);
    if (!token || !user_info) return new Response("Unauthorized", { status: 401 });

    const db = global.database;
    const { roles, barang_satuan } = global.schema;
    const [res_role] = await db.select({ permission_level: roles.permission_level }).from(roles).where(eq(roles.id, user_info.role_id)).limit(1);
    if (!res_role || !(res_role.permission_level & (global.permissions.ADMINISTRATOR | global.permissions.MANAGE_BARANG))) {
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
    const barang_id = Number(body.barang_id);
    const nama_satuan = String(body.nama_satuan || "").trim();
    const konversi = Math.max(0.001, Number(body.konversi) || 1);
    const barcode = body.barcode ? String(body.barcode).trim() : null;
    const harga_jual = Math.max(0, Math.round(Number(body.harga_jual) || 0));

    if (!barang_id || !nama_satuan || harga_jual <= 0) return new Response("Bad Request", { status: 400 });

    const now = Date.now();
    const [created] = await db.insert(barang_satuan).values({
        barang_id,
        nama_satuan,
        konversi,
        barcode,
        harga_jual,
        created_ms: now,
        modified_ms: now
    }).returning();

    return new Response(JSON.stringify(created), { status: 200, headers: { "Content-Type": "application/json" } });
}
