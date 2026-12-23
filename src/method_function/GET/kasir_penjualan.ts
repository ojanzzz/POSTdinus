/*
──────────────────────────────────────────────────────────────
                          POSTdinus - Kasir Shift Sales (GET)
                          (Strict No-Profit / No-HPP View)
──────────────────────────────────────────────────────────────
*/

import { eq, desc, and, inArray } from "drizzle-orm";
import { global } from "../../global";
import { user_session_interface } from "../../user_session/user_session";

export default async function(req: Request, url: URL, user_info: user_session_interface) {
    const db = global.database;
    const { roles, penjualan, penjualan_item, kasir_shifts } = global.schema;
    const [res_role] = await db.select({ permission_level: roles.permission_level }).from(roles).where(eq(roles.id, user_info.role_id)).limit(1);
    if (!res_role) return new Response("Internal Server Error", { status: 500 });

    if (!(res_role.permission_level & (global.permissions.ADMINISTRATOR | global.permissions.KASIR))) {
        return new Response("0", { status: 403 });
    }

    const date = global.date;
    const todayKey = Number(url.searchParams.get("tanggal_key")) || (date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate());

    const [activeShift] = await db
        .select()
        .from(kasir_shifts)
        .where(and(eq(kasir_shifts.user_id, user_info.user_id), eq(kasir_shifts.status, "open")))
        .limit(1);

    const salesRows = await db
        .select({
            id: penjualan.id,
            no_struk: penjualan.no_struk,
            total_barang: penjualan.total_barang,
            total_harga_jual: penjualan.total_harga_jual,
            diskon_total: penjualan.diskon_total,
            payment_method: penjualan.payment_method,
            payment_details: penjualan.payment_details,
            shift_id: penjualan.shift_id,
            tanggal_key: penjualan.tanggal_key,
            created_ms: penjualan.created_ms,
        })
        .from(penjualan)
        .where(
            activeShift
                ? and(eq(penjualan.kasir_id, user_info.user_id), eq(penjualan.shift_id, activeShift.id))
                : and(eq(penjualan.kasir_id, user_info.user_id), eq(penjualan.tanggal_key, todayKey))
        )
        .orderBy(desc(penjualan.created_ms));

    const saleIds = salesRows.map((s: any) => s.id);
    let itemsBySale: Record<number, any[]> = {};
    if (saleIds.length > 0) {
        const allItems = await db
            .select({
                id: penjualan_item.id,
                penjualan_id: penjualan_item.penjualan_id,
                barang_id: penjualan_item.barang_id,
                nama_barang: penjualan_item.nama_barang,
                jumlah: penjualan_item.jumlah,
                satuan: penjualan_item.satuan,
                diskon_item: penjualan_item.diskon_item,
                harga_jual: penjualan_item.harga_jual,
                total_harga_jual: penjualan_item.total_harga_jual,
            })
            .from(penjualan_item)
            .where(inArray(penjualan_item.penjualan_id, saleIds));

        for (const item of allItems) {
            if (!itemsBySale[item.penjualan_id]) itemsBySale[item.penjualan_id] = [];
            itemsBySale[item.penjualan_id].push(item);
        }
    }

    let totalOmzet = 0, totalTunai = 0, totalQris = 0, totalKartu = 0;
    const transactions = salesRows.map((s: any) => {
        totalOmzet += s.total_harga_jual || 0;
        let parsedDetails: any = null;
        if (s.payment_details) {
            try { parsedDetails = JSON.parse(s.payment_details); } catch {}
        }

        if (s.payment_method === "cash") totalTunai += s.total_harga_jual || 0;
        else if (s.payment_method === "qris") totalQris += s.total_harga_jual || 0;
        else if (s.payment_method === "debit" || s.payment_method === "kredit") totalKartu += s.total_harga_jual || 0;
        else if (s.payment_method === "split" && parsedDetails?.methods) {
            for (const m of parsedDetails.methods) {
                if (m.method === "cash") totalTunai += Number(m.amount) || 0;
                else if (m.method === "qris") totalQris += Number(m.amount) || 0;
                else if (m.method === "debit" || m.method === "kredit") totalKartu += Number(m.amount) || 0;
            }
        }

        return {
            ...s,
            payment_details: parsedDetails,
            items: itemsBySale[s.id] || []
        };
    });

    return new Response(JSON.stringify({
        summary: {
            jumlah_transaksi: transactions.length,
            total_omzet: totalOmzet,
            total_tunai: totalTunai,
            total_qris: totalQris,
            total_kartu: totalKartu,
        },
        active_shift: activeShift || null,
        transactions
    }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
    });
}
