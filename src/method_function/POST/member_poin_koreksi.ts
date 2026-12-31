/*
──────────────────────────────────────────────────────────────
                          POSTdinus - Koreksi Poin Member Manual (Admin Only)
──────────────────────────────────────────────────────────────
*/
import { eq } from "drizzle-orm";
import { global } from "../../global";

export default async function(req: Request, token: string) {
    const user_info = await global.user_sessions.get(token);
    if (!token || !user_info) return new Response("Unauthorized", { status: 401 });

    const db = global.database;
    const { roles, users, members, member_poin_logs, audit_hapus_kasir } = global.schema;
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
    const member_id = Number(body.member_id);
    const poin_delta = Math.round(Number(body.poin_delta) || 0);
    const alasan = String(body.alasan || "").trim();

    if (!member_id || poin_delta === 0 || !alasan) {
        return new Response("Alasan dan perubahan poin wajib diisi", { status: 400 });
    }

    const [mem] = await db.select().from(members).where(eq(members.id, member_id)).limit(1);
    if (!mem) return new Response("Not Found", { status: 404 });

    const [userRow] = await db.select({ full_name: users.full_name }).from(users).where(eq(users.id, user_info.user_id)).limit(1);
    const newSaldo = Math.max(0, mem.poin + poin_delta);
    const date = global.date;
    const now = date.getTime();
    const tanggal_key = date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();

    await db.transaction(async (trx: any) => {
        await trx.update(members).set({ poin: newSaldo, modified_ms: now }).where(eq(members.id, member_id));
        await trx.insert(member_poin_logs).values({
            member_id,
            tipe: "koreksi",
            poin_delta,
            saldo_akhir: newSaldo,
            keterangan: alasan,
            user_id: user_info.user_id,
            created_ms: now
        });
        await trx.insert(audit_hapus_kasir).values({
            kasir_id: user_info.user_id,
            kasir_nama: userRow?.full_name || "Admin",
            tipe_aksi: "koreksi_poin",
            nama_barang: `Member: ${mem.nama} (${poin_delta > 0 ? '+' : ''}${poin_delta} pts)`,
            qty: Math.abs(poin_delta),
            harga: 0,
            total_nilai: 0,
            alasan,
            supervisor_pin_used: 1,
            tanggal_key,
            created_ms: now
        });
    });

    return new Response(JSON.stringify({ saldo_akhir: newSaldo }), { status: 200, headers: { "Content-Type": "application/json" } });
}
