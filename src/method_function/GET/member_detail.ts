/*
──────────────────────────────────────────────────────────────
                          POSTdinus - Member Detail, Purchase History & Poin Logs (GET)
──────────────────────────────────────────────────────────────
*/
import { eq, desc } from "drizzle-orm";
import { global } from "../../global";
import { user_session_interface } from "../../user_session/user_session";

export default async function(req: Request, url: URL, user_info: user_session_interface) {
    const db = global.database;
    const { roles, members, penjualan, member_poin_logs } = global.schema;
    const [res_role] = await db.select({ permission_level: roles.permission_level }).from(roles).where(eq(roles.id, user_info.role_id)).limit(1);
    if (!res_role || !(res_role.permission_level & (global.permissions.ADMINISTRATOR | global.permissions.MANAGE_PEMBUKUAN))) {
        return new Response("0", { status: 403 });
    }

    const id = Number(url.searchParams.get("id"));
    if (!id) return new Response("Bad Request", { status: 400 });

    const [member] = await db.select().from(members).where(eq(members.id, id)).limit(1);
    if (!member) return new Response("Not Found", { status: 404 });

    const transactions = await db
        .select({
            id: penjualan.id,
            no_struk: penjualan.no_struk,
            total_barang: penjualan.total_barang,
            total_harga_jual: penjualan.total_harga_jual,
            payment_method: penjualan.payment_method,
            poin_earned: penjualan.poin_earned,
            poin_redeemed: penjualan.poin_redeemed,
            created_ms: penjualan.created_ms,
        })
        .from(penjualan)
        .where(eq(penjualan.member_id, id))
        .orderBy(desc(penjualan.created_ms))
        .limit(50);

    const poin_logs = await db
        .select()
        .from(member_poin_logs)
        .where(eq(member_poin_logs.member_id, id))
        .orderBy(desc(member_poin_logs.created_ms))
        .limit(100);

    return new Response(JSON.stringify({ member, transactions, poin_logs }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
    });
}
