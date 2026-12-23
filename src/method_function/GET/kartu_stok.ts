/*
──────────────────────────────────────────────────────────────
                          POSTdinus - Kartu Stok / Stock Card Ledger (GET)
──────────────────────────────────────────────────────────────
*/
import { eq, desc } from "drizzle-orm";
import { global } from "../../global";
import { user_session_interface } from "../../user_session/user_session";

export default async function(req: Request, url: URL, user_info: user_session_interface) {
    const db = global.database;
    const {
        roles, barang, barang_masuk, penjualan_item, penjualan, retur_barang,
        refund_penjualan, stock_opname_items, stock_opname_sessions, stock_adjustments
    } = global.schema;

    const [res_role] = await db.select({ permission_level: roles.permission_level }).from(roles).where(eq(roles.id, user_info.role_id)).limit(1);
    if (!res_role || !(res_role.permission_level & (global.permissions.ADMINISTRATOR | global.permissions.MANAGE_PEMBUKUAN))) {
        return new Response("0", { status: 403 });
    }

    const barang_id = Number(url.searchParams.get("barang_id"));
    if (!barang_id) return new Response("Bad Request", { status: 400 });

    const [prod] = await db.select({
        id: barang.id,
        nama_barang: barang.nama_barang,
        barcode_barang: barang.barcode_barang,
        satuan: barang.satuan,
        stok_barang: barang.stok_barang,
        stok_minimum: barang.stok_minimum,
    }).from(barang).where(eq(barang.id, barang_id)).limit(1);

    if (!prod) return new Response("Not Found", { status: 404 });

    const events: Array<{ tipe: string; referensi: string; keterangan: string; delta: number; created_ms: number }> = [];

    const bmRows = await db.select().from(barang_masuk).where(eq(barang_masuk.barang_id, barang_id));
    for (const r of bmRows) {
        events.push({
            tipe: "Barang Masuk",
            referensi: r.no_faktur || `BM-${r.id}`,
            keterangan: r.deskripsi || "Stok masuk",
            delta: Number(r.jumlah_barang),
            created_ms: Number(r.created_ms)
        });
    }

    const pjRows = await db
        .select({
            jumlah: penjualan_item.jumlah,
            no_struk: penjualan.no_struk,
            created_ms: penjualan.created_ms,
        })
        .from(penjualan_item)
        .innerJoin(penjualan, eq(penjualan_item.penjualan_id, penjualan.id))
        .where(eq(penjualan_item.barang_id, barang_id));
    for (const r of pjRows) {
        events.push({
            tipe: "Penjualan",
            referensi: r.no_struk,
            keterangan: "Transaksi POS",
            delta: -Math.abs(Number(r.jumlah)),
            created_ms: Number(r.created_ms)
        });
    }

    const retRows = await db.select().from(retur_barang).where(eq(retur_barang.barang_id, barang_id));
    for (const r of retRows) {
        events.push({
            tipe: "Retur Supplier",
            referensi: `RET-${r.id}`,
            keterangan: r.alasan || "Retur barang",
            delta: -Math.abs(Number(r.jumlah_barang)),
            created_ms: Number(r.created_ms)
        });
    }

    const rfRows = await db.select().from(refund_penjualan).orderBy(desc(refund_penjualan.created_ms)).limit(500);
    for (const rf of rfRows) {
        try {
            const items = JSON.parse(rf.items_json || "[]");
            for (const it of items) {
                if (Number(it.barang_id) === barang_id) {
                    events.push({
                        tipe: "Refund Pelanggan",
                        referensi: rf.no_struk,
                        keterangan: rf.alasan || "Retur struk pelanggan",
                        delta: Math.abs(Number(it.qty)),
                        created_ms: Number(rf.created_ms)
                    });
                }
            }
        } catch {}
    }

    const soRows = await db
        .select({
            selisih_qty: stock_opname_items.selisih_qty,
            kode_so: stock_opname_sessions.kode_so,
            status: stock_opname_sessions.status,
            finalized_ms: stock_opname_sessions.finalized_ms,
            created_ms: stock_opname_sessions.created_ms,
        })
        .from(stock_opname_items)
        .innerJoin(stock_opname_sessions, eq(stock_opname_items.session_id, stock_opname_sessions.id))
        .where(eq(stock_opname_items.barang_id, barang_id));
    for (const r of soRows) {
        if (r.status === "final" && Number(r.selisih_qty) !== 0) {
            events.push({
                tipe: "Stock Opname",
                referensi: r.kode_so,
                keterangan: "Penyesuaian opname",
                delta: Number(r.selisih_qty),
                created_ms: Number(r.finalized_ms || r.created_ms)
            });
        }
    }

    const adjRows = await db.select().from(stock_adjustments).where(eq(stock_adjustments.barang_id, barang_id));
    for (const r of adjRows) {
        events.push({
            tipe: "Susut / Rusak",
            referensi: `ADJ-${r.id}`,
            keterangan: `${r.alasan}${r.catatan ? ` - ${r.catatan}` : ""}`,
            delta: -Math.abs(Number(r.qty)),
            created_ms: Number(r.created_ms)
        });
    }

    events.sort((a, b) => a.created_ms - b.created_ms);

    let running = 0;
    const ledger = events.map((ev) => {
        running = Number((running + ev.delta).toFixed(3));
        return { ...ev, saldo_berjalan: running };
    });

    ledger.reverse();

    return new Response(JSON.stringify({ barang: prod, ledger: ledger.slice(0, 200) }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
    });
}
