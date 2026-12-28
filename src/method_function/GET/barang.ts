/*
──────────────────────────────────────────────────────────────
                           POSTdinus
        Simple & Efficient Point of Sale (PoS) System

            Author      : Tdinus.com
            Copyright   : (C) 2026 Tdinus.com
            License     : AplikasiKasir License
──────────────────────────────────────────────────────────────
*/

import { user_session_interface } from "../../user_session/user_session";
import { global } from "../../global";
import { eq } from "drizzle-orm";

export default async function(req: Request, url: URL, user_info: user_session_interface) {
    const db = global.database;
    const { roles, barang, kategori_barang, barang_satuan } = global.schema;
    const [res_role] = await db.select({ permission_level: roles.permission_level }).from(roles).where(eq(roles.id, user_info.role_id)).limit(1);
    if (!res_role) return new Response("Internal Server Error", {status: 500});
    
    if (!(
        res_role.permission_level & (
            global.permissions.ADMINISTRATOR |
            global.permissions.MANAGE_BARANG
        )
    )) return new Response("0", {status: 403});

    const canSeeProfit = Boolean(
        res_role.permission_level & (
            global.permissions.ADMINISTRATOR |
            global.permissions.MANAGE_PEMBUKUAN
        )
    );
    
    const user_input = url.searchParams;
    const id = Number(user_input.get("id"));
                    
    const baseQuery = db
        .select({
            id: barang.id,
            nama_barang: barang.nama_barang,
            stok_barang: barang.stok_barang,
            kategori_barang_id: barang.kategori_barang_id,
            harga_modal: barang.harga_modal,
            harga_jual: barang.harga_jual,
            barcode_barang: barang.barcode_barang,
            satuan: barang.satuan,
            is_timbangan: barang.is_timbangan,
            stok_minimum: barang.stok_minimum,
            expired_date: barang.expired_date,
            harga_grosir_json: barang.harga_grosir_json,
            berat: barang.berat,
            barang_jasa: barang.barang_jasa,
            diskon: barang.diskon,
            type_diskon: barang.type_diskon,
            jenis_harga: barang.jenis_harga,
            letak_rak: barang.letak_rak,
            keterangan: barang.keterangan,
            tampil_di_toko: barang.tampil_di_toko,
            external_id: barang.external_id,
            created_ms: barang.created_ms,
            modified_ms: barang.modified_ms,
            nama_kategori: kategori_barang.nama_kategori,
            kode_divisi: kategori_barang.kode_divisi
        })
        .from(barang)
        .innerJoin(kategori_barang, eq(barang.kategori_barang_id, kategori_barang.id));

    let allSatuan: any[] = [];
    try { allSatuan = await db.select().from(barang_satuan); } catch {}

    let res: any;
    if (Number.isNaN(id) || !id) {
        const rows = await baseQuery;
        res = rows.map((r: any) => {
            const out: any = {
                ...r,
                multi_satuan: allSatuan.filter((s: any) => s.barang_id === r.id)
            };
            if (!canSeeProfit) delete out.harga_modal;
            return out;
        });
    } else {
        const row = await baseQuery.where(eq(barang.id, id)).limit(1).then((r: any) => r[0]);
        if (row) {
            const out: any = {
                ...row,
                multi_satuan: allSatuan.filter((s: any) => s.barang_id === row.id)
            };
            if (!canSeeProfit) delete out.harga_modal;
            res = out;
        }
    }
    
    return new Response(JSON.stringify(res), {status: 200});
}
