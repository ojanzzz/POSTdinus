/*
──────────────────────────────────────────────────────────────
                          POSTdinus
        Simple & Efficient Point of Sale (PoS) System

            Author      : Tdinus.com
            Copyright   : (C) 2026 Tdinus.com
            License     : POSTdinus License

    Permission is granted to modify and distribute this
    software, but the author's name must not be removed
                     or altered.
──────────────────────────────────────────────────────────────
*/

import { eq, sql, and } from "drizzle-orm";
import { global } from "../../global";

export default async function(req: Request, token: string) {
    const user_info = await global.user_sessions.get(token);
    if (!token || !user_info) return new Response("Unauthorized", {status: 401});

    const db = global.database;
    const schema = global.schema;
    const [res_role] = await db.select({permission_level: schema.roles.permission_level}).from(schema.roles).where(eq(schema.roles.id, user_info.role_id)).limit(1);
    if (!res_role) return new Response("Internal Server Error", {status: 500});
    
    if (!(
        res_role.permission_level & (
            global.permissions.ADMINISTRATOR |
            global.permissions.KASIR
        )
    )) return new Response("0", {status: 403});
    
    const user_data = await req.json();
    const allowedMethods = new Set(["cash", "qris", "debit", "kredit", "split"]);
    const payment_method = allowedMethods.has(user_data.payment_method) ? user_data.payment_method : "cash";
    const payment_details = user_data.payment_details ? JSON.stringify(user_data.payment_details) : null;
    const diskon_total = Math.max(0, Math.round(Number(user_data.diskon_total) || 0));
    const cetak_nota = user_data.cetak_nota === false || user_data.cetak_nota === 0 ? 0 : 1;
    const member_id = user_data.member_id ? Number(user_data.member_id) : null;
    const poin_redeemed = Math.max(0, Math.round(Number(user_data.poin_redeemed) || 0));
    const poin_discount = Math.max(0, Math.round(Number(user_data.poin_discount) || 0));

    const items = user_data.items as Array<{
        id: number;
        jumlah_barang: number;
        konversi_qty?: number;
        harga_modal: number;
        harga_jual: number;
        diskon_item?: number;
        satuan?: string;
        nama_barang: string;
    }>;

    if (!Array.isArray(items) || items.length === 0) return new Response("Bad Request", {status: 400});
    const date = global.date;
    const now = global.date.getTime();
    const date_now = date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();
    
    let total_barang = 0;
    let total_harga_modal = 0;
    let subtotal_harga_jual = 0;

    for (const data of items) {
        const qty = Number(data.jumlah_barang);
        const konversi = Math.max(0.001, Number(data.konversi_qty) || 1);
        const baseQty = Number((qty * konversi).toFixed(3));
        if (!qty || qty <= 0) return new Response("Bad Request", { status: 400 });
        total_barang += qty;
        
        const [barangRow] = await db
            .select()
            .from(schema.barang)
            .where(eq(schema.barang.id, data.id))
            .limit(1);
        
        if (!barangRow) return new Response("Not Found", { status: 404 });
        if ((barangRow.stok_barang - baseQty) < -0.0001) return new Response("1", { status: 403 });

        // Compute effective unit price (respecting tiered wholesale pricing if configured)
        let effectivePrice = barangRow.harga_jual;
        if (barangRow.harga_grosir_json && konversi === 1) {
            try {
                const tiers = JSON.parse(barangRow.harga_grosir_json) as Array<{ min_qty: number; harga: number }>;
                tiers.sort((a, b) => b.min_qty - a.min_qty);
                const matched = tiers.find((t) => qty >= t.min_qty);
                if (matched && matched.harga > 0) {
                    effectivePrice = matched.harga;
                }
            } catch {}
        }

        // Allow client-calculated promo/wholesale/multi-satuan price
        const clientPrice = Number(data.harga_jual);
        const finalUnitPrice = !Number.isNaN(clientPrice) && clientPrice >= 0 ? clientPrice : effectivePrice;
        const diskonItem = Math.max(0, Math.round(Number(data.diskon_item) || 0));

        data.harga_modal = Math.round(barangRow.harga_modal * konversi);
        data.harga_jual = finalUnitPrice;
        data.diskon_item = diskonItem;
        data.satuan = data.satuan || barangRow.satuan || "pcs";
        data.konversi_qty = konversi;
        data.nama_barang = barangRow.nama_barang;
        
        total_harga_modal += Math.round(data.harga_modal * qty);
        subtotal_harga_jual += Math.max(0, Math.round(finalUnitPrice * qty) - diskonItem);
    }

    const total_harga_jual = Math.max(0, subtotal_harga_jual - diskon_total - poin_discount);
    const no_struk = `TRX-${now}`;
    let created_id = 0;

    // Determine active shift for this cashier
    const [openShift] = await db
        .select()
        .from(schema.kasir_shifts)
        .where(and(eq(schema.kasir_shifts.user_id, user_info.user_id), eq(schema.kasir_shifts.status, "open")))
        .limit(1);

    const activeShiftId = user_data.shift_id ? Number(user_data.shift_id) : (openShift?.id ?? null);
    
    try {
        await db.transaction(async (trx: any) => {
            const [res_user] = await trx.select({full_name: schema.users.full_name}).from(schema.users).where(eq(schema.users.id, user_info.user_id)).limit(1);
            if (!res_user) throw new Error("User not found");

            // Calculate member poin earned
            let poin_earned = 0;
            if (member_id) {
                const memSettings = await trx.select().from(schema.settings).where(eq(schema.settings.section, "member"));
                const kv = Object.fromEntries(memSettings.map((r: any) => [r.key, r.value]));
                if (kv.poin_enabled !== "false") {
                    const perRp = Math.max(100, Number(kv.poin_per_rupiah) || 10000);
                    poin_earned = Math.floor((total_harga_jual / 100) / perRp);
                }
            }

            const [penjualanResult] = await trx.insert(schema.penjualan).values({
                no_struk,
                kasir_id: user_info.user_id,
                total_barang,
                total_harga_modal,
                total_harga_jual,
                diskon_total,
                payment_method,
                payment_details,
                shift_id: activeShiftId,
                cetak_nota,
                member_id,
                poin_earned,
                poin_redeemed,
                poin_discount,
                tanggal_key: date_now,
                created_ms: now,
                modified_ms: now
            }).returning();
            created_id = Number(penjualanResult.id);

            if (member_id) {
                const netSpend = Math.max(0, Number(total_harga_jual) - Number(diskon_total || 0) - Number(poin_discount || 0));
                const [memRow] = await trx.select({ poin: schema.members.poin }).from(schema.members).where(eq(schema.members.id, member_id)).limit(1);
                const curPoin = Number(memRow?.poin || 0);
                const afterRedeem = Math.max(0, curPoin - Number(poin_redeemed || 0));
                const finalPoin = Math.max(0, afterRedeem + Number(poin_earned || 0));

                await trx.update(schema.members).set({
                    poin: finalPoin,
                    total_belanja: sql`COALESCE(total_belanja, 0) + ${netSpend}`,
                    modified_ms: now
                }).where(eq(schema.members.id, member_id));

                if (Number(poin_redeemed) > 0) {
                    await trx.insert(schema.member_poin_logs).values({
                        member_id,
                        penjualan_id: created_id,
                        tipe: 'redeem',
                        poin_delta: -Math.abs(Number(poin_redeemed)),
                        saldo_akhir: afterRedeem,
                        keterangan: `Tukar poin pada struk ${no_struk}`,
                        user_id: user_info.user_id,
                        created_ms: now
                    });
                }
                if (Number(poin_earned) > 0) {
                    await trx.insert(schema.member_poin_logs).values({
                        member_id,
                        penjualan_id: created_id,
                        tipe: 'masuk',
                        poin_delta: Number(poin_earned),
                        saldo_akhir: finalPoin,
                        keterangan: `Poin belanja struk ${no_struk}`,
                        user_id: user_info.user_id,
                        created_ms: now
                    });
                }
            }

            await trx.insert(schema.pembukuan).values({
                tipe: 0,
                jumlah_uang: total_harga_jual,
                referensi_id: created_id,
                tanggal_key: date_now,
                created_ms: now,
                modified_ms: now
            });
            
            for (const e of items) {
                const itemTotalModal = Math.round(e.harga_modal * e.jumlah_barang);
                const itemTotalJual = Math.max(0, Math.round(e.harga_jual * e.jumlah_barang) - (e.diskon_item || 0));

                await trx.insert(schema.penjualan_item).values({
                    penjualan_id: created_id,
                    barang_id: e.id,
                    nama_barang: e.nama_barang,
                    jumlah: e.jumlah_barang,
                    satuan: e.satuan || "pcs",
                    diskon_item: e.diskon_item || 0,
                    harga_modal: e.harga_modal,
                    total_harga_modal: itemTotalModal,
                    harga_jual: e.harga_jual,
                    total_harga_jual: itemTotalJual,
                    tanggal_key: date_now,
                    created_ms: now,
                    modified_ms: now
                });
                
                const deductQty = Number((e.jumlah_barang * (e.konversi_qty || 1)).toFixed(3));
                await trx
                    .update(schema.barang)
                    .set({
                        stok_barang: sql`CASE 
                            WHEN stok_barang - ${deductQty} < 0 THEN 0 
                            ELSE ROUND(stok_barang - ${deductQty}, 3) 
                        END`
                    })
                    .where(eq(schema.barang.id, e.id));
            }

            // Update active shift payment counters
            if (activeShiftId) {
                let addCash = 0, addQris = 0, addCard = 0;
                if (payment_method === "cash") addCash = total_harga_jual;
                else if (payment_method === "qris") addQris = total_harga_jual;
                else if (payment_method === "debit" || payment_method === "kredit") addCard = total_harga_jual;
                else if (payment_method === "split" && user_data.payment_details?.methods) {
                    for (const m of user_data.payment_details.methods) {
                        const amt = Math.round(Number(m.amount) || 0);
                        if (m.method === "cash") addCash += amt;
                        else if (m.method === "qris") addQris += amt;
                        else if (m.method === "debit" || m.method === "kredit") addCard += amt;
                    }
                }

                await trx.update(schema.kasir_shifts).set({
                    total_penjualan_sistem: sql`total_penjualan_sistem + ${total_harga_jual}`,
                    total_tunai_sistem: sql`total_tunai_sistem + ${addCash}`,
                    total_qris_sistem: sql`total_qris_sistem + ${addQris}`,
                    total_kartu_sistem: sql`total_kartu_sistem + ${addCard}`,
                }).where(eq(schema.kasir_shifts.id, activeShiftId));
            }
        });
    } catch (e) {
        console.log("An error occured in POST Method at /masuk_ke_pembukuan:", e);
        return new Response("Internal Server Error", { status: 500 });
    }
                
    global.sse_clients.broadcast(JSON.stringify({
        type: 4,
        code: "TAMBAH_PENJUALAN",
        data: {
            id: created_id,
            no_struk,
            items,
            payment_method,
            tanggal_key: date_now
        }
    }));

    return new Response(JSON.stringify({
        id: created_id,
        no_struk,
        total_harga_jual,
        tanggal_key: date_now,
        created_ms: now
    }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
    });
}
