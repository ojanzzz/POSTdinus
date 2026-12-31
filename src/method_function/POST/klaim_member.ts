/*
──────────────────────────────────────────────────────────────
                          POSTdinus - Klaim Poin Member Setelah Bayar (POST)
──────────────────────────────────────────────────────────────
*/
import { eq, sql } from "drizzle-orm";
import { global } from "../../global";

export default async function(req: Request, token: string) {
    const user_info = await global.user_sessions.get(token);
    if (!token || !user_info) return new Response("Unauthorized", { status: 401 });

    const db = global.database;
    const { roles, penjualan, members, member_poin_logs, settings } = global.schema;
    const [res_role] = await db.select({ permission_level: roles.permission_level }).from(roles).where(eq(roles.id, user_info.role_id)).limit(1);
    if (!res_role || !(res_role.permission_level & (global.permissions.ADMINISTRATOR | global.permissions.KASIR))) {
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
    const penjualan_id = Number(body.penjualan_id);
    const member_id = Number(body.member_id);
    if (!penjualan_id || !member_id) return new Response("Bad Request", { status: 400 });

    const [tx] = await db.select().from(penjualan).where(eq(penjualan.id, penjualan_id)).limit(1);
    if (!tx) return new Response("Struk tidak ditemukan", { status: 404 });
    if (tx.member_id) return new Response("Struk ini sudah diklaim ke member sebelumnya", { status: 409 });

    const [mem] = await db.select().from(members).where(eq(members.id, member_id)).limit(1);
    if (!mem) return new Response("Member tidak ditemukan", { status: 404 });

    const memSettings = await db.select().from(settings).where(eq(settings.section, "member"));
    const kv = Object.fromEntries(memSettings.map((r: any) => [r.key, r.value]));
    const perRp = Math.max(100, Number(kv.poin_per_rupiah) || 10000);
    const poinEarned = kv.poin_enabled !== "false" ? Math.floor((tx.total_harga_jual / 100) / perRp) : 0;

    const now = Date.now();
    const newPoin = mem.poin + poinEarned;

    await db.transaction(async (trx: any) => {
        await trx.update(penjualan).set({
            member_id,
            poin_earned: poinEarned,
            modified_ms: now
        }).where(eq(penjualan.id, penjualan_id));

        await trx.update(members).set({
            poin: newPoin,
            total_belanja: sql`total_belanja + ${tx.total_harga_jual}`,
            modified_ms: now
        }).where(eq(members.id, member_id));

        await trx.insert(member_poin_logs).values({
            member_id,
            penjualan_id,
            tipe: "klaim",
            poin_delta: poinEarned,
            saldo_akhir: newPoin,
            keterangan: `Klaim struk ${tx.no_struk}`,
            user_id: user_info.user_id,
            created_ms: now
        });
    });

    return new Response(JSON.stringify({ poin_earned: poinEarned, saldo_akhir: newPoin, member_nama: mem.nama }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
    });
}
