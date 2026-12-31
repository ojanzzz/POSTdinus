/*
──────────────────────────────────────────────────────────────
                          POSTdinus - Audit Hapus Kasir (POST)
──────────────────────────────────────────────────────────────
*/

import { eq } from "drizzle-orm";
import { global } from "../../global";

export default async function(req: Request, token: string) {
    const user_info = await global.user_sessions.get(token);
    if (!token || !user_info) return new Response("Unauthorized", { status: 401 });

    const db = global.database;
    const { roles, users, audit_hapus_kasir } = global.schema;
    const [res_role] = await db.select({ permission_level: roles.permission_level }).from(roles).where(eq(roles.id, user_info.role_id)).limit(1);
    if (!res_role) return new Response("Internal Server Error", { status: 500 });

    if (!(res_role.permission_level & (global.permissions.ADMINISTRATOR | global.permissions.KASIR))) {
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
    const [userRow] = await db.select({ full_name: users.full_name, username: users.username }).from(users).where(eq(users.id, user_info.user_id)).limit(1);
    const kasir_nama = userRow?.full_name || userRow?.username || "Kasir";

    const date = global.date;
    const now = date.getTime();
    const tanggal_key = date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();

    const tipe_aksi = String(body.tipe_aksi || "hapus_item");
    const barang_id = body.barang_id ? Number(body.barang_id) : null;
    const nama_barang = String(body.nama_barang || "Item").trim();
    const qty = Number(body.qty) || 1;
    const harga = Math.round(Number(body.harga) || 0);
    const total_nilai = Math.round(Number(body.total_nilai) || harga * qty);
    const alasan = body.alasan ? String(body.alasan).trim() : null;
    const supervisor_pin_used = body.supervisor_pin_used ? 1 : 0;

    await db.insert(audit_hapus_kasir).values({
        kasir_id: user_info.user_id,
        kasir_nama,
        tipe_aksi,
        barang_id,
        nama_barang,
        qty,
        harga,
        total_nilai,
        alasan,
        supervisor_pin_used,
        tanggal_key,
        created_ms: now
    });

    return new Response("", { status: 200 });
}
