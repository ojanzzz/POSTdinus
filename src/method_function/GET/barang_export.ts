/*
──────────────────────────────────────────────────────────────
                           POSTdinus
        Simple & Efficient Point of Sale (PoS) System

            Author      : Tdinus.com
            Copyright   : (C) 2026 Tdinus.com
            License     : POSTdinus License
──────────────────────────────────────────────────────────────
*/

import { eq } from "drizzle-orm";
import { global } from "../../global";
import type { user_session_interface } from "../../user_session/user_session";

function csvCell(val: unknown): string {
    const s = val == null ? "" : String(val);
    return /[",\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

export default async function (req: Request, url: URL, user_info: user_session_interface) {
    const db = global.database;
    const { roles, barang, kategori_barang } = global.schema;
    const [res_role] = await db
        .select({ permission_level: roles.permission_level })
        .from(roles)
        .where(eq(roles.id, user_info.role_id))
        .limit(1);
    if (!res_role) return new Response("Internal Server Error", { status: 500 });

    if (
        !(
            res_role.permission_level &
            (global.permissions.ADMINISTRATOR | global.permissions.MANAGE_BARANG)
        )
    ) {
        return new Response("0", { status: 403 });
    }

    const canSeeProfit = Boolean(
        res_role.permission_level &
            (global.permissions.ADMINISTRATOR | global.permissions.MANAGE_PEMBUKUAN)
    );

    const format = (url.searchParams.get("format") || "csv").toLowerCase();

    const rows = await db
        .select({
            id: barang.id,
            external_id: barang.external_id,
            barcode_barang: barang.barcode_barang,
            nama_barang: barang.nama_barang,
            nama_kategori: kategori_barang.nama_kategori,
            stok_barang: barang.stok_barang,
            stok_minimum: barang.stok_minimum,
            satuan: barang.satuan,
            harga_modal: barang.harga_modal,
            harga_jual: barang.harga_jual,
            berat: barang.berat,
            barang_jasa: barang.barang_jasa,
            diskon: barang.diskon,
            type_diskon: barang.type_diskon,
            jenis_harga: barang.jenis_harga,
            letak_rak: barang.letak_rak,
            expired_date: barang.expired_date,
            is_timbangan: barang.is_timbangan,
            tampil_di_toko: barang.tampil_di_toko,
            keterangan: barang.keterangan,
            modified_ms: barang.modified_ms,
        })
        .from(barang)
        .leftJoin(kategori_barang, eq(barang.kategori_barang_id, kategori_barang.id));

    const exportData = rows.map((r: any) => ({
        kode_barang: r.barcode_barang || "",
        nama_barang: r.nama_barang || "",
        kategori: r.nama_kategori === "Tidak Ada" ? "" : r.nama_kategori || "",
        stok: r.stok_barang ?? 0,
        stok_minimum: r.stok_minimum ?? 5,
        satuan: r.satuan || "pcs",
        ...(canSeeProfit ? { harga_beli: Math.round((r.harga_modal ?? 0) / 100) } : {}),
        harga_jual: Math.round((r.harga_jual ?? 0) / 100),
        berat: r.berat ?? 0,
        barang_jasa: r.barang_jasa ?? 0,
        diskon: r.diskon ?? 0,
        type_diskon: r.type_diskon ?? 0,
        jenis_harga: r.jenis_harga || "default",
        letak_rak: r.letak_rak || "",
        expired_date: r.expired_date || "",
        is_timbangan: r.is_timbangan ?? 0,
        tampil_di_toko: r.tampil_di_toko ?? 0,
        keterangan: r.keterangan || "",
        id: r.external_id || String(r.id),
    }));

    const stamp = new Date().toISOString().slice(0, 10);

    if (format === "json") {
        return new Response(JSON.stringify(exportData, null, 2), {
            status: 200,
            headers: {
                "Content-Type": "application/json; charset=utf-8",
                "Content-Disposition": `attachment; filename="postdinus_produk_${stamp}.json"`,
            },
        });
    }

    const headers = [
        "kode_barang",
        "nama_barang",
        "kategori",
        "stok",
        "stok_minimum",
        "satuan",
        ...(canSeeProfit ? ["harga_beli"] : []),
        "harga_jual",
        "berat",
        "barang_jasa",
        "diskon",
        "type_diskon",
        "jenis_harga",
        "letak_rak",
        "expired_date",
        "is_timbangan",
        "tampil_di_toko",
        "keterangan",
        "id",
    ];

    const csv =
        "\uFEFF" +
        [
            headers.join(","),
            ...exportData.map((row: Record<string, unknown>) =>
                headers.map((h) => csvCell(row[h])).join(",")
            ),
        ].join("\r\n") +
        "\r\n";

    return new Response(csv, {
        status: 200,
        headers: {
            "Content-Type": "text/csv; charset=utf-8",
            "Content-Disposition": `attachment; filename="postdinus_produk_${stamp}.csv"`,
        },
    });
}
