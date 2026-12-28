/*
──────────────────────────────────────────────────────────────
                           POSTdinus
        Simple & Efficient Point of Sale (PoS) System

            Author      : Tdinus.com
            Copyright   : (C) 2026 Tdinus.com
            License     : AplikasiKasir License

    Permission is granted to modify and distribute this
    software, but the author's name must not be removed
                     or altered.
──────────────────────────────────────────────────────────────
*/

import { eq } from "drizzle-orm";
import { global } from "../../global";
import { check_sql_is_duplicate_error } from "../../utils/utils";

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

    const nama_barang = <string>user_input.get("nama_barang");
    const stok_barang = Number(user_input.get("stok_barang"));
    const kategori_barang_id = Number(user_input.get("kategori_barang_id"));
    const harga_modal = Number(user_input.get("harga_modal"));
    const harga_jual = Number(user_input.get("harga_jual"));
    let barcode_barang = <string | null>user_input.get("barcode_barang");
    const satuan = user_input.get("satuan") || "pcs";
    const is_timbangan = user_input.get("is_timbangan") === "1" || user_input.get("is_timbangan") === "true" ? 1 : 0;
    const stok_minimum = user_input.get("stok_minimum") !== null ? Number(user_input.get("stok_minimum")) : 5;
    const expired_date = user_input.get("expired_date") || null;
    const harga_grosir_json = user_input.get("harga_grosir_json") || null;
    const berat = Number(user_input.get("berat") || 0);
    const barang_jasa = Number(user_input.get("barang_jasa") || 0) === 1 ? 1 : 0;
    const diskon = Number(user_input.get("diskon") || 0);
    const type_diskon = Number(user_input.get("type_diskon") || 0) === 1 ? 1 : 0;
    const jenis_harga = (user_input.get("jenis_harga") || "default").trim() || "default";
    const letak_rak = (user_input.get("letak_rak") || "").trim() || null;
    const keterangan = (user_input.get("keterangan") || "").trim() || null;
    const tampil_di_toko = Number.isNaN(Number(user_input.get("tampil_di_toko"))) ? 0 : Number(user_input.get("tampil_di_toko") || 0);
    const external_id = (user_input.get("external_id") || "").trim() || null;

    if (
        !nama_barang ||
        Number.isNaN(kategori_barang_id) || !kategori_barang_id ||
        Number.isNaN(stok_barang) ||
        Number.isNaN(harga_modal) || harga_modal < 0 ||
        Number.isNaN(harga_jual) || !harga_jual
    ) return new Response("Bad Request", {status: 400});

    if (!barcode_barang || !barcode_barang.length) barcode_barang = null;

    const now = Date.now();
    let last_row;
    try {
        const [result] = await db.insert(schema.barang).values({
            nama_barang,
            stok_barang,
            kategori_barang_id,
            harga_modal,
            harga_jual,
            barcode_barang,
            satuan,
            is_timbangan,
            stok_minimum: Number.isNaN(stok_minimum) ? 5 : stok_minimum,
            expired_date,
            harga_grosir_json,
            berat: Number.isNaN(berat) ? 0 : berat,
            barang_jasa,
            diskon: Number.isNaN(diskon) ? 0 : diskon,
            type_diskon,
            jenis_harga,
            letak_rak,
            keterangan,
            tampil_di_toko,
            external_id,
            created_ms: now,
            modified_ms: now
        }).returning();
        last_row = Number(result.id);
    } catch (e) {
        if (check_sql_is_duplicate_error(e)) return new Response("1", {status: 403});
        console.log("An error occured in POST Method at /barang:", e);
        return new Response("Internal Server Error", { status: 500 });
    }

    if (!last_row) return new Response("Internal Server Error", { status: 500 });

    global.sse_clients.broadcast(JSON.stringify({
        type: 2,
        code: "TAMBAH_BARANG",
        data: {
            id: last_row,
            nama_barang,
            stok_barang,
            kategori_barang_id,
            harga_modal,
            harga_jual,
            barcode_barang,
            satuan,
            is_timbangan,
            stok_minimum,
            expired_date,
            harga_grosir_json,
            berat: Number.isNaN(berat) ? 0 : berat,
            barang_jasa,
            diskon: Number.isNaN(diskon) ? 0 : diskon,
            type_diskon,
            jenis_harga,
            letak_rak,
            keterangan,
            tampil_di_toko,
            external_id,
            created_ms: now,
            modified_ms: now
        }
    }));

    return new Response("", {status: 200});
}