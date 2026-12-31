/*
──────────────────────────────────────────────────────────────
                          POSTdinus - Purchase Order & Receiving (POST)
──────────────────────────────────────────────────────────────
*/
import { eq, sql } from "drizzle-orm";
import { global } from "../../global";

export default async function(req: Request, token: string) {
    const user_info = await global.user_sessions.get(token);
    if (!token || !user_info) return new Response("Unauthorized", { status: 401 });

    const db = global.database;
    const {
        roles, purchase_orders, purchase_order_items, barang, barang_masuk,
        hutang_supplier, gudang, gudang_stok
    } = global.schema;

    const [res_role] = await db.select({ permission_level: roles.permission_level }).from(roles).where(eq(roles.id, user_info.role_id)).limit(1);
    if (!res_role || !(res_role.permission_level & (global.permissions.ADMINISTRATOR | global.permissions.MANAGE_PEMBUKUAN))) {
        return new Response("0", { status: 403 });
    }

    let body: any;
    try {
        body = await req.json();
    } catch {
        return new Response("Format JSON tidak valid", { status: 400 });
    }
    const action = String(body.action || "create");
    const date = global.date;
    const now = date.getTime();
    const tanggal_key = date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();
    const todayStr = date.toISOString().slice(0, 10);

    if (action === "create") {
        const supplier_id = Number(body.supplier_id);
        const metode_bayar = body.metode_bayar === "tempo" ? "tempo" : "tunai";
        const jatuh_tempo = body.jatuh_tempo ? String(body.jatuh_tempo).trim() : null;
        const catatan = body.catatan ? String(body.catatan).trim() : null;
        const items = Array.isArray(body.items) ? body.items : [];

        if (!supplier_id || items.length === 0) {
            return new Response(JSON.stringify({ message: "Supplier dan minimal 1 item wajib diisi" }), {
                status: 400,
                headers: { "Content-Type": "application/json" }
            });
        }

        const no_po = `PO-${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, "0")}${String(date.getDate()).padStart(2, "0")}-${String(now).slice(-4)}`;
        let total_estimasi = 0;
        const cleanItems: any[] = [];

        for (const it of items) {
            const bid = Number(it.barang_id);
            const qty = Number(it.qty_pesan);
            const harga = Math.max(0, Math.round(Number(it.harga_beli) || 0));
            if (!bid || qty <= 0) continue;

            const [bRow] = await db.select({ nama_barang: barang.nama_barang, satuan: barang.satuan, harga_modal: barang.harga_modal }).from(barang).where(eq(barang.id, bid)).limit(1);
            if (!bRow) continue;

            const finalHarga = harga || Number(bRow.harga_modal || 0);
            total_estimasi += Math.round(finalHarga * qty);
            cleanItems.push({
                barang_id: bid,
                nama_barang: bRow.nama_barang,
                satuan: String(it.satuan || bRow.satuan || "pcs"),
                qty_pesan: qty,
                qty_diterima: 0,
                harga_beli: finalHarga
            });
        }

        if (cleanItems.length === 0) {
            return new Response(JSON.stringify({ message: "Item PO tidak valid" }), { status: 400, headers: { "Content-Type": "application/json" } });
        }

        const createdId = await db.transaction(async (trx: any) => {
            const [po] = await trx.insert(purchase_orders).values({
                no_po,
                supplier_id,
                status: "dipesan",
                metode_bayar,
                jatuh_tempo,
                total_estimasi,
                catatan,
                user_id: user_info.user_id,
                created_ms: now,
                modified_ms: now
            }).returning();
            for (const it of cleanItems) {
                await trx.insert(purchase_order_items).values({
                    po_id: Number(po.id),
                    ...it
                });
            }
            return Number(po.id);
        });

        return new Response(JSON.stringify({ id: createdId, no_po }), {
            status: 201,
            headers: { "Content-Type": "application/json" }
        });
    }

    if (action === "receive") {
        const po_id = Number(body.po_id);
        const receivedItems = Array.isArray(body.items) ? body.items : [];
        const no_faktur = String(body.no_faktur || "").trim() || null;

        if (!po_id || receivedItems.length === 0) {
            return new Response(JSON.stringify({ message: "Item penerimaan tidak boleh kosong" }), { status: 400, headers: { "Content-Type": "application/json" } });
        }

        const [po] = await db.select().from(purchase_orders).where(eq(purchase_orders.id, po_id)).limit(1);
        if (!po) return new Response("Not Found", { status: 404 });
        if (po.status === "diterima" || po.status === "batal") {
            return new Response(JSON.stringify({ message: "PO sudah selesai atau dibatalkan" }), { status: 400, headers: { "Content-Type": "application/json" } });
        }

        const poItems = await db.select().from(purchase_order_items).where(eq(purchase_order_items.po_id, po_id));
        const [utamaGudang] = await db.select().from(gudang).where(eq(gudang.is_utama, 1)).limit(1);

        await db.transaction(async (trx: any) => {
            let totalReceivedCost = 0;
            let firstBmId: number | null = null;

            for (const rec of receivedItems) {
                const itemId = Number(rec.id);
                const qtyTerima = Number(rec.qty_terima);
                if (!itemId || qtyTerima <= 0) continue;

                const poItem = poItems.find((x: any) => Number(x.id) === itemId);
                if (!poItem) continue;

                const sisa = Math.max(0, Number(poItem.qty_pesan) - Number(poItem.qty_diterima));
                const actualReceive = Math.min(qtyTerima, sisa);
                if (actualReceive <= 0) continue;

                const itemCost = Math.round(Number(poItem.harga_beli) * actualReceive);
                totalReceivedCost += itemCost;

                await trx
                    .update(purchase_order_items)
                    .set({ qty_diterima: Number((Number(poItem.qty_diterima) + actualReceive).toFixed(3)) })
                    .where(eq(purchase_order_items.id, itemId));

                const [bm] = await trx.insert(barang_masuk).values({
                    tanggal_key,
                    barang_id: Number(poItem.barang_id),
                    deskripsi: `Receiving PO ${po.no_po}`,
                    jumlah_barang: actualReceive,
                    supplier_id: po.supplier_id,
                    no_faktur: no_faktur || po.no_po,
                    metode_bayar: po.metode_bayar,
                    jatuh_tempo: po.jatuh_tempo,
                    total_biaya: itemCost,
                    satuan_masuk: poItem.satuan,
                    konversi_qty: 1,
                    created_ms: now,
                    modified_ms: now
                }).returning();

                if (!firstBmId) firstBmId = Number(bm.id);

                await trx
                    .update(barang)
                    .set({ stok_barang: sql`stok_barang + ${actualReceive}`, modified_ms: now })
                    .where(eq(barang.id, Number(poItem.barang_id)));

                if (utamaGudang) {
                    const existingGs = await trx
                        .select()
                        .from(gudang_stok)
                        .where(sql`gudang_id = ${utamaGudang.id} AND barang_id = ${poItem.barang_id}`)
                        .limit(1);
                    if (existingGs.length > 0) {
                        await trx
                            .update(gudang_stok)
                            .set({ stok: sql`stok + ${actualReceive}`, modified_ms: now })
                            .where(eq(gudang_stok.id, existingGs[0].id));
                    } else {
                        await trx.insert(gudang_stok).values({
                            gudang_id: Number(utamaGudang.id),
                            barang_id: Number(poItem.barang_id),
                            stok: actualReceive,
                            modified_ms: now
                        });
                    }
                }
            }

            if (po.metode_bayar === "tempo" && totalReceivedCost > 0 && firstBmId) {
                const due = po.jatuh_tempo || new Date(now + 30 * 86400000).toISOString().slice(0, 10);
                await trx.insert(hutang_supplier).values({
                    supplier_id: po.supplier_id,
                    barang_masuk_id: firstBmId,
                    no_faktur: no_faktur || `${po.no_po}-${String(now).slice(-3)}`,
                    total_hutang: totalReceivedCost,
                    sudah_dibayar: 0,
                    sisa_hutang: totalReceivedCost,
                    tanggal_faktur: todayStr,
                    jatuh_tempo: due,
                    status: "belum_lunas",
                    catatan: `Penerimaan PO ${po.no_po}`,
                    created_ms: now,
                    modified_ms: now
                });
            }

            const updatedItems = await trx.select().from(purchase_order_items).where(eq(purchase_order_items.po_id, po_id));
            const allDone = updatedItems.every((x: any) => Number(x.qty_diterima) >= Number(x.qty_pesan) - 0.0001);
            const anyDone = updatedItems.some((x: any) => Number(x.qty_diterima) > 0);
            const nextStatus = allDone ? "diterima" : anyDone ? "sebagian" : po.status;

            await trx.update(purchase_orders).set({ status: nextStatus, modified_ms: now }).where(eq(purchase_orders.id, po_id));
        });

        global.sse_clients.broadcast(JSON.stringify({
            type: 2,
            code: "UPDATE_BARANG",
            data: { source: "purchase_order", po_id }
        }));

        return new Response(JSON.stringify({ success: true }), { status: 200, headers: { "Content-Type": "application/json" } });
    }

    if (action === "cancel") {
        const po_id = Number(body.po_id);
        await db.update(purchase_orders).set({ status: "batal", modified_ms: now }).where(eq(purchase_orders.id, po_id));
        return new Response(JSON.stringify({ success: true }), { status: 200, headers: { "Content-Type": "application/json" } });
    }

    return new Response("Bad Request", { status: 400 });
}
