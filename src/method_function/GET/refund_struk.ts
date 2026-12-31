/*
──────────────────────────────────────────────────────────────
                          POSTdinus - Cari Struk untuk Refund / Retur (GET)
──────────────────────────────────────────────────────────────
*/
import { eq, desc, like } from "drizzle-orm";
import { global } from "../../global";
import { user_session_interface } from "../../user_session/user_session";

export default async function(req: Request, url: URL, user_info: user_session_interface) {
    const db = global.database;
    const { roles, penjualan, penjualan_item, barang, refund_penjualan, users } = global.schema;
    const [res_role] = await db.select({ permission_level: roles.permission_level }).from(roles).where(eq(roles.id, user_info.role_id)).limit(1);
    if (!res_role || !(res_role.permission_level & (global.permissions.ADMINISTRATOR | global.permissions.KASIR | global.permissions.MANAGE_PEMBUKUAN))) {
        return new Response("0", { status: 403 });
    }

    const q = (url.searchParams.get("no_struk") || "").trim();
    if (!q) {
        const recentRefunds = await db.select().from(refund_penjualan).orderBy(desc(refund_penjualan.created_ms)).limit(30);
        return new Response(JSON.stringify({ refunds: recentRefunds }), {
            status: 200,
            headers: { "Content-Type": "application/json" }
        });
    }

    const [trx] = await db
        .select({
            id: penjualan.id,
            no_struk: penjualan.no_struk,
            kasir_id: penjualan.kasir_id,
            kasir_nama: users.full_name,
            total_barang: penjualan.total_barang,
            total_harga_jual: penjualan.total_harga_jual,
            diskon_total: penjualan.diskon_total,
            payment_method: penjualan.payment_method,
            created_ms: penjualan.created_ms,
        })
        .from(penjualan)
        .leftJoin(users, eq(penjualan.kasir_id, users.id))
        .where(like(penjualan.no_struk, `%${q}%`))
        .orderBy(desc(penjualan.created_ms))
        .limit(1);

    if (!trx) {
        return new Response(JSON.stringify({ found: false, message: "Struk tidak ditemukan" }), {
            status: 404,
            headers: { "Content-Type": "application/json" }
        });
    }

    const items = await db
        .select({
            id: penjualan_item.id,
            barang_id: penjualan_item.barang_id,
            nama_barang: barang.nama_barang,
            barcode_barang: barang.barcode_barang,
            satuan: barang.satuan,
            jumlah: penjualan_item.jumlah,
            harga_jual: penjualan_item.harga_jual,
            total_harga_jual: penjualan_item.total_harga_jual,
        })
        .from(penjualan_item)
        .leftJoin(barang, eq(penjualan_item.barang_id, barang.id))
        .where(eq(penjualan_item.penjualan_id, trx.id));

    const prevRefunds = await db
        .select()
        .from(refund_penjualan)
        .where(eq(refund_penjualan.penjualan_id, trx.id));

    const refundedQtyMap: Record<number, number> = {};
    for (const rf of prevRefunds) {
        try {
            const parsed = JSON.parse(rf.items_json || "[]");
            for (const it of parsed) {
                const bid = Number(it.barang_id);
                refundedQtyMap[bid] = (refundedQtyMap[bid] || 0) + Number(it.qty || 0);
            }
        } catch {}
    }

    const enrichedItems = items.map((it: any) => {
        const refunded = refundedQtyMap[Number(it.barang_id)] || 0;
        const origQty = Number(it.jumlah) || 0;
        const unitPrice = origQty > 0 && Number(it.total_harga_jual) > 0
            ? Math.round(Number(it.total_harga_jual) / origQty)
            : Math.round(Number(it.harga_jual) || 0);
        return {
            ...it,
            harga_satuan: unitPrice,
            qty_sudah_refund: refunded,
            qty_sisa: Math.max(0, Number((origQty - refunded).toFixed(3))),
        };
    });

    return new Response(JSON.stringify({ found: true, transaksi: trx, items: enrichedItems, refunds: prevRefunds }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
    });
}
