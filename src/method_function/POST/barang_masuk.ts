/*
──────────────────────────────────────────────────────────────
                           POSTdinus
        Simple & Efficient Point of Sale (PoS) System

            Author      : Tdinus.com
            Copyright   : (C) 2026 Tdinus.com
            License     : AplikasiKasir License
──────────────────────────────────────────────────────────────
*/

import { eq, sql } from "drizzle-orm";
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
            global.permissions.MANAGE_BARANG
        )
    )) return new Response("0", {status: 403});
    
    const user_input = new URLSearchParams(await req.text());
    
    const barang_id = Number(user_input.get("barang_id"));
    const deskripsi = <string>user_input.get("deskripsi");
    const jumlah_barang = Number(user_input.get("jumlah_barang"));
    const supplier_id = user_input.get("supplier_id") ? Number(user_input.get("supplier_id")) : null;
    const no_faktur = user_input.get("no_faktur")?.trim() || null;
    const metode_bayar = user_input.get("metode_bayar") === "tempo" ? "tempo" : "tunai";
    const jatuh_tempo = user_input.get("jatuh_tempo")?.trim() || null;
    const total_biaya = Math.max(0, Math.round(Number(user_input.get("total_biaya")) || 0));
    const satuan_masuk = user_input.get("satuan_masuk")?.trim() || "pcs";
    const konversi_qty = Math.max(0.001, Number(user_input.get("konversi_qty")) || 1);

    if (
        Number.isNaN(barang_id) || !barang_id ||
        Number.isNaN(jumlah_barang) || jumlah_barang <= 0 ||
        !deskripsi
    ) return new Response("Bad Request", {status: 400});
    
    const [res] = await db
        .select({id: schema.barang.id, nama_barang: schema.barang.nama_barang, stok_barang: schema.barang.stok_barang, harga_modal: schema.barang.harga_modal})
        .from(schema.barang)
        .where(eq(schema.barang.id, barang_id))
        .limit(1);
    
    if (!res) return new Response("1", {status: 404});
    
    const date = global.date;
    const now = date.getTime();
    const tanggal_key = date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();
    const todayStr = date.toISOString().slice(0, 10);
    const addedBaseQty = Number((jumlah_barang * konversi_qty).toFixed(3));
    let last_row;
    
    try {
        last_row = await db.transaction(async (trx: any) => {
            const [insertResult] = await trx.insert(schema.barang_masuk).values({
                tanggal_key,
                barang_id,
                deskripsi,
                jumlah_barang: addedBaseQty,
                supplier_id,
                no_faktur,
                metode_bayar,
                jatuh_tempo,
                total_biaya,
                satuan_masuk,
                konversi_qty,
                created_ms: now,
                modified_ms: now
            }).returning();

            const insertId = Number(insertResult.id);
            
            await trx
                .update(schema.barang)
                .set({
                    stok_barang: sql`stok_barang + ${addedBaseQty}`
                })
                .where(eq(schema.barang.id, barang_id));

            // Create Hutang Supplier if tempo
            if (metode_bayar === "tempo" && supplier_id) {
                const nominalHutang = total_biaya > 0 ? total_biaya : Math.round(res.harga_modal * addedBaseQty);
                const due = jatuh_tempo || new Date(now + 30 * 86400000).toISOString().slice(0, 10);
                await trx.insert(schema.hutang_supplier).values({
                    supplier_id,
                    barang_masuk_id: insertId,
                    no_faktur: no_faktur || `INV-${now}`,
                    total_hutang: nominalHutang,
                    sudah_dibayar: 0,
                    sisa_hutang: nominalHutang,
                    tanggal_faktur: todayStr,
                    jatuh_tempo: due,
                    status: "belum_lunas",
                    catatan: deskripsi,
                    created_ms: now,
                    modified_ms: now
                });
            }
            
            return insertId;
        });
    } catch (e) {
        console.log("An error occured in POST Method at /barang_masuk:", e);
        return new Response("Internal Server Error", { status: 500 });
    }
    
    global.sse_clients.broadcast(JSON.stringify({
        type: 6,
        code: "TAMBAH_BARANG_MASUK",
        data: {
            id: last_row,
            nama_barang: res.nama_barang,
            deskripsi,
            jumlah_barang: addedBaseQty,
            tanggal_key,
            barang_id: res.id,
            stok_barang: res.stok_barang + addedBaseQty
        }
    }));
    
    return new Response("", {status: 200});
}
