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

import { eq, sql, and, gte } from "drizzle-orm";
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
    
    let user_data: any;
    try {
        user_data = await req.json();
    } catch {
        return new Response("Bad Request", { status: 400 });
    }
    const isAdmin = Boolean(res_role.permission_level & global.permissions.ADMINISTRATOR);
    const allowedMethods = new Set(["cash", "qris", "debit", "kredit", "split"]);
    const payment_method = allowedMethods.has(user_data.payment_method) ? user_data.payment_method : "cash";
    const payment_details = user_data.payment_details ? JSON.stringify(user_data.payment_details) : null;
    const diskon_total = Math.max(0, Math.round(Number(user_data.diskon_total) || 0));
    const cetak_nota = user_data.cetak_nota === false || user_data.cetak_nota === 0 ? 0 : 1;
    const member_id = user_data.member_id ? Number(user_data.member_id) : null;
    const poin_redeemed = Math.max(0, Math.round(Number(user_data.poin_redeemed) || 0));
    const supervisor_pin = String(user_data.supervisor_pin || "").trim();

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
    const todayStr = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

    // Load supervisor, member, and active promos for server-side validation
    const supRows = await db.select().from(schema.settings).where(eq(schema.settings.section, "supervisor"));
    const supKv = Object.fromEntries(supRows.map((r: any) => [r.key, r.value]));
    const supPinEnabled = supKv.pin_enabled === "true";
    const supPinCode = String(supKv.pin_code || "123456");
    const hasValidSupervisorPin = isAdmin || (supervisor_pin.length > 0 && supervisor_pin === supPinCode);

    const memRows = await db.select().from(schema.settings).where(eq(schema.settings.section, "member"));
    const memKv = Object.fromEntries(memRows.map((r: any) => [r.key, r.value]));
    const poinEnabled = memKv.poin_enabled !== "false";
    const poinPerRupiah = Math.max(100, Number(memKv.poin_per_rupiah) || 10000);
    const nilaiTukarPoin = Math.max(1, Number(memKv.nilai_tukar_poin) || 500);

    const activePromos = await db
        .select()
        .from(schema.promos)
        .where(eq(schema.promos.is_active, 1));
    const currentPromos = activePromos.filter((p: any) => {
        const startOk = !p.start_date || todayStr >= String(p.start_date);
        const endOk = !p.end_date || todayStr <= String(p.end_date);
        return startOk && endOk;
    });
    
    let total_barang = 0;
    let total_harga_modal = 0;
    let subtotal_harga_jual = 0;

    for (const data of items) {
        const qty = Number(data.jumlah_barang);
        if (!data.id || Number.isNaN(qty) || qty <= 0) return new Response("Bad Request", { status: 400 });
        total_barang += qty;
        
        const [barangRow] = await db
            .select()
            .from(schema.barang)
            .where(eq(schema.barang.id, data.id))
            .limit(1);
        
        if (!barangRow) return new Response("Not Found", { status: 404 });

        // Resolve multi-satuan conversion & base unit price strictly from DB
        const requestedSatuan = String(data.satuan || barangRow.satuan || "pcs").trim();
        let konversi = 1;
        let serverBasePrice = Number(barangRow.harga_jual) || 0;
        if (requestedSatuan && requestedSatuan !== (barangRow.satuan || "pcs")) {
            const satuanRows = await db
                .select()
                .from(schema.barang_satuan)
                .where(eq(schema.barang_satuan.barang_id, barangRow.id));
            const matchedSatuan = satuanRows.find((s: any) => String(s.nama_satuan) === requestedSatuan);
            if (matchedSatuan) {
                konversi = Math.max(0.001, Number(matchedSatuan.konversi) || 1);
                serverBasePrice = Number(matchedSatuan.harga_jual) > 0
                    ? Number(matchedSatuan.harga_jual)
                    : Math.round(serverBasePrice * konversi);
            } else {
                return new Response(JSON.stringify({ message: `Satuan "${requestedSatuan}" tidak terdaftar untuk ${barangRow.nama_barang}.` }), {
                    status: 400,
                    headers: { "Content-Type": "application/json" }
                });
            }
        }

        const baseQty = Number((qty * konversi).toFixed(3));
        if ((barangRow.stok_barang - baseQty) < -0.0001) return new Response("1", { status: 403 });

        // Compute effective unit price (respecting DB tiered wholesale pricing)
        let effectivePrice = serverBasePrice;
        if (barangRow.harga_grosir_json && konversi === 1) {
            try {
                const tiers = JSON.parse(barangRow.harga_grosir_json) as Array<{ min_qty: number; harga: number }>;
                tiers.sort((a, b) => b.min_qty - a.min_qty);
                const matched = tiers.find((t) => qty >= t.min_qty && t.harga > 0);
                if (matched && matched.harga < effectivePrice) {
                    effectivePrice = matched.harga;
                }
            } catch {}
        }

        // Compute maximum allowed automatic promo discount from DB
        let maxPromoDisc = 0;
        for (const p of currentPromos) {
            const appliesToBarang = p.barang_id && Number(p.barang_id) === Number(barangRow.id);
            const appliesToKat = p.kategori_id && Number(p.kategori_id) === Number(barangRow.kategori_barang_id);
            if (!appliesToBarang && !appliesToKat) continue;
            if (qty < (Number(p.min_qty) || 1)) continue;

            if (p.tipe === "diskon_persen" && Number(p.nilai_diskon) > 0) {
                const disc = Math.round((effectivePrice * qty * Number(p.nilai_diskon)) / 100);
                if (disc > maxPromoDisc) maxPromoDisc = disc;
            } else if (p.tipe === "diskon_nominal" && Number(p.nilai_diskon) > 0) {
                const disc = Math.min(effectivePrice * qty, Math.round(Number(p.nilai_diskon)));
                if (disc > maxPromoDisc) maxPromoDisc = disc;
            } else if (p.tipe === "bundling" && p.harga_bundling && Number(p.min_qty) > 0) {
                const bundles = Math.floor(qty / Number(p.min_qty));
                if (bundles > 0) {
                    const diff = Math.max(0, effectivePrice * Number(p.min_qty) * bundles - Number(p.harga_bundling) * bundles);
                    if (diff > maxPromoDisc) maxPromoDisc = diff;
                }
            }
        }

        const clientPrice = Number(data.harga_jual);
        const requestedPrice = !Number.isNaN(clientPrice) && clientPrice >= 0 ? Math.round(clientPrice) : effectivePrice;
        const requestedDiskonItem = Math.max(0, Math.round(Number(data.diskon_item) || 0));

        // Reject client-tampered lower price or higher item discount unless Admin / valid Supervisor PIN
        if (!hasValidSupervisorPin && (requestedPrice < effectivePrice - 1 || requestedDiskonItem > maxPromoDisc + 1)) {
            return new Response(JSON.stringify({
                require_pin: true,
                message: `Harga atau diskon item "${barangRow.nama_barang}" melebihi ketentuan sistem. Diperlukan otorisasi Supervisor.`
            }), {
                status: 403,
                headers: { "Content-Type": "application/json" }
            });
        }

        const finalUnitPrice = hasValidSupervisorPin ? requestedPrice : Math.max(requestedPrice, effectivePrice);
        const diskonItem = hasValidSupervisorPin ? Math.min(Math.round(finalUnitPrice * qty), requestedDiskonItem) : Math.min(requestedDiskonItem, maxPromoDisc);

        data.harga_modal = Math.round(barangRow.harga_modal * konversi);
        data.harga_jual = finalUnitPrice;
        data.diskon_item = diskonItem;
        data.satuan = requestedSatuan || barangRow.satuan || "pcs";
        data.konversi_qty = konversi;
        data.nama_barang = barangRow.nama_barang;
        
        total_harga_modal += Math.round(data.harga_modal * qty);
        subtotal_harga_jual += Math.max(0, Math.round(finalUnitPrice * qty) - diskonItem);
    }

    if (diskon_total > subtotal_harga_jual) {
        return new Response(JSON.stringify({ message: "Diskon total tidak boleh melebihi subtotal transaksi." }), {
            status: 400,
            headers: { "Content-Type": "application/json" }
        });
    }

    // Enforce Supervisor PIN on backend for manual transaction discounts when enabled
    if (diskon_total > 0 && supPinEnabled && !hasValidSupervisorPin) {
        const recentAuth = await db
            .select({ id: schema.audit_hapus_kasir.id, total_nilai: schema.audit_hapus_kasir.total_nilai })
            .from(schema.audit_hapus_kasir)
            .where(
                and(
                    eq(schema.audit_hapus_kasir.kasir_id, user_info.user_id),
                    eq(schema.audit_hapus_kasir.tipe_aksi, "diskon_manual"),
                    eq(schema.audit_hapus_kasir.supervisor_pin_used, 1),
                    gte(schema.audit_hapus_kasir.created_ms, now - 30 * 60 * 1000)
                )
            );
        const hasRecentApproval = recentAuth.some((r: any) => Math.round(Number(r.total_nilai)) === diskon_total);
        if (!hasRecentApproval) {
            return new Response(JSON.stringify({
                require_pin: true,
                message: "Diskon manual memerlukan otorisasi PIN Supervisor."
            }), {
                status: 403,
                headers: { "Content-Type": "application/json" }
            });
        }
    }

    // Validate member & compute point redemption discount strictly from DB
    let poin_discount = 0;
    if (poin_redeemed > 0) {
        if (!member_id) {
            return new Response(JSON.stringify({ message: "Pilih member untuk menukar poin." }), {
                status: 400,
                headers: { "Content-Type": "application/json" }
            });
        }
        if (!poinEnabled) {
            return new Response(JSON.stringify({ message: "Fitur poin member sedang dinonaktifkan." }), {
                status: 400,
                headers: { "Content-Type": "application/json" }
            });
        }
        const [memCheck] = await db.select({ poin: schema.members.poin, status: schema.members.status }).from(schema.members).where(eq(schema.members.id, member_id)).limit(1);
        if (!memCheck || memCheck.status === "nonaktif") {
            return new Response(JSON.stringify({ message: "Member tidak ditemukan atau tidak aktif." }), {
                status: 400,
                headers: { "Content-Type": "application/json" }
            });
        }
        if (poin_redeemed > Number(memCheck.poin || 0)) {
            return new Response(JSON.stringify({ message: `Poin member tidak mencukupi (tersedia: ${memCheck.poin} pts).` }), {
                status: 400,
                headers: { "Content-Type": "application/json" }
            });
        }
        poin_discount = Math.min(Math.max(0, subtotal_harga_jual - diskon_total), poin_redeemed * nilaiTukarPoin * 100);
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
            if (member_id && poinEnabled) {
                poin_earned = Math.floor((total_harga_jual / 100) / poinPerRupiah);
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
                const netSpend = Math.max(0, Number(total_harga_jual) || 0);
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
