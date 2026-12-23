/*
──────────────────────────────────────────────────────────────
                          POSTdinus - Supermarket Analytics & Pareto ABC (GET)
──────────────────────────────────────────────────────────────
*/

import { eq, and, gte, lte } from "drizzle-orm";
import { global } from "../../global";
import { user_session_interface } from "../../user_session/user_session";

export default async function(req: Request, url: URL, user_info: user_session_interface) {
    const db = global.database;
    const { roles, barang, kategori_barang, penjualan_item } = global.schema;
    const [res_role] = await db.select({ permission_level: roles.permission_level }).from(roles).where(eq(roles.id, user_info.role_id)).limit(1);
    if (!res_role) return new Response("Internal Server Error", { status: 500 });

    if (!(res_role.permission_level & (global.permissions.ADMINISTRATOR | global.permissions.MANAGE_PEMBUKUAN))) {
        return new Response("0", { status: 403 });
    }

    const now = global.date;
    const todayKey = now.getFullYear() * 10000 + (now.getMonth() + 1) * 100 + now.getDate();
    const startKey = Number(url.searchParams.get("start_key")) || (now.getFullYear() * 10000 + (now.getMonth() + 1) * 100 + 1);
    const endKey = Number(url.searchParams.get("end_key")) || todayKey;
    const kodeDivisiFilter = url.searchParams.get("kode_divisi")?.trim().toUpperCase() || "";
    const kategoriIdFilter = Number(url.searchParams.get("kategori_id")) || 0;

    // Fetch all products + categories
    const allProducts = await db
        .select({
            id: barang.id,
            nama_barang: barang.nama_barang,
            stok_barang: barang.stok_barang,
            satuan: barang.satuan,
            harga_modal: barang.harga_modal,
            harga_jual: barang.harga_jual,
            barcode_barang: barang.barcode_barang,
            kategori_id: barang.kategori_barang_id,
            nama_kategori: kategori_barang.nama_kategori,
            kode_divisi: kategori_barang.kode_divisi,
        })
        .from(barang)
        .innerJoin(kategori_barang, eq(barang.kategori_barang_id, kategori_barang.id));

    const filteredProducts = allProducts.filter((p: any) => {
        if (kodeDivisiFilter && (p.kode_divisi || "").toUpperCase() !== kodeDivisiFilter) return false;
        if (kategoriIdFilter && p.kategori_id !== kategoriIdFilter) return false;
        return true;
    });

    const productMap = new Map<number, any>();
    for (const p of filteredProducts) {
        productMap.set(p.id, {
            ...p,
            total_qty: 0,
            total_omzet: 0,
            total_modal: 0,
            total_laba: 0,
            jumlah_transaksi: 0,
        });
    }

    // Fetch sold items in range
    const soldItems = await db
        .select()
        .from(penjualan_item)
        .where(and(gte(penjualan_item.tanggal_key, startKey), lte(penjualan_item.tanggal_key, endKey)));

    const seenTxPerProduct = new Map<number, Set<number>>();
    for (const s of soldItems) {
        const entry = productMap.get(s.barang_id);
        if (!entry) continue;
        entry.total_qty += Number(s.jumlah) || 0;
        entry.total_omzet += Number(s.total_harga_jual) || 0;
        entry.total_modal += Number(s.total_harga_modal) || 0;
        entry.total_laba += (Number(s.total_harga_jual) || 0) - (Number(s.total_harga_modal) || 0);
        if (!seenTxPerProduct.has(s.barang_id)) seenTxPerProduct.set(s.barang_id, new Set());
        seenTxPerProduct.get(s.barang_id)!.add(s.penjualan_id);
    }

    for (const [id, set] of seenTxPerProduct.entries()) {
        const entry = productMap.get(id);
        if (entry) entry.jumlah_transaksi = set.size;
    }

    const allStats = Array.from(productMap.values());
    const grandTotalOmzet = allStats.reduce((sum, x) => sum + x.total_omzet, 0);

    // Best Sellers (by revenue & by volume)
    const best_sellers = [...allStats]
        .filter((x) => x.total_qty > 0)
        .sort((a, b) => b.total_omzet - a.total_omzet);

    // Slow Moving & Dead Stock
    const slow_dead_stock = [...allStats]
        .filter((x) => x.total_qty <= 2)
        .sort((a, b) => a.total_qty - b.total_qty || b.stok_barang - a.stok_barang);

    // Pareto ABC Analysis (80% / 15% / 5%)
    const sortedForPareto = [...allStats].sort((a, b) => b.total_omzet - a.total_omzet);
    let cumulative = 0;
    const pareto_abc = sortedForPareto.map((item) => {
        cumulative += item.total_omzet;
        const sharePct = grandTotalOmzet > 0 ? (item.total_omzet / grandTotalOmzet) * 100 : 0;
        const cumPct = grandTotalOmzet > 0 ? (cumulative / grandTotalOmzet) * 100 : 100;
        let kelas: "A" | "B" | "C" = "C";
        if (item.total_omzet > 0) {
            if (cumPct <= 80 || (cumulative - item.total_omzet) / (grandTotalOmzet || 1) < 0.80) {
                kelas = "A";
            } else if (cumPct <= 95) {
                kelas = "B";
            } else {
                kelas = "C";
            }
        }
        return {
            ...item,
            share_pct: Number(sharePct.toFixed(2)),
            cumulative_pct: Number(cumPct.toFixed(2)),
            kelas,
        };
    });

    // Division Breakdown (BM, SM, BB, etc.)
    const divMap = new Map<string, { kode_divisi: string; total_produk: number; total_qty: number; total_omzet: number; total_laba: number }>();
    for (const item of allStats) {
        const div = item.kode_divisi || "UMUM";
        if (!divMap.has(div)) {
            divMap.set(div, { kode_divisi: div, total_produk: 0, total_qty: 0, total_omzet: 0, total_laba: 0 });
        }
        const d = divMap.get(div)!;
        d.total_produk += 1;
        d.total_qty += item.total_qty;
        d.total_omzet += item.total_omzet;
        d.total_laba += item.total_laba;
    }

    const divisions = Array.from(divMap.values()).sort((a, b) => b.total_omzet - a.total_omzet);

    return new Response(JSON.stringify({
        grand_total_omzet: grandTotalOmzet,
        best_sellers,
        slow_dead_stock,
        pareto_abc,
        divisions,
    }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
    });
}
