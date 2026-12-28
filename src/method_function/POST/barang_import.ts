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

interface ImportRow {
    kode_barang?: string;
    barcode_barang?: string;
    sku?: string;
    nama_barang?: string;
    name?: string;
    kategori?: string;
    category?: string;
    stok?: number | string;
    stok_barang?: number | string;
    quantity?: number | string;
    stok_minimum?: number | string;
    stock_minim?: number | string;
    satuan?: string;
    unit?: string;
    harga_beli?: number | string;
    harga_modal?: number | string;
    purchase_price?: number | string;
    harga_jual?: number | string;
    sell_price?: number | string;
    berat?: number | string;
    weight?: number | string;
    barang_jasa?: number | string;
    diskon?: number | string;
    discount?: number | string;
    type_diskon?: number | string;
    discount_type?: number | string;
    jenis_harga?: string;
    product_type?: string;
    letak_rak?: string;
    rack_loc?: string;
    expired_date?: string;
    is_timbangan?: number | string;
    tampil_di_toko?: number | string;
    show_store?: number | string;
    keterangan?: string;
    desc?: string;
    id?: string | number;
    external_id?: string | number;
}

function toNum(val: unknown, fallback = 0): number {
    if (val === null || val === undefined || val === "") return fallback;
    if (typeof val === "number") return Number.isFinite(val) ? val : fallback;
    const cleaned = String(val)
        .trim()
        .replace(/rp\.?/gi, "")
        .replace(/\s+/g, "");
    if (!cleaned) return fallback;
    // Handle Indonesian formatting like "12.000" or "12.000,50"
    let normalized = cleaned;
    if (cleaned.includes(",") && cleaned.includes(".")) {
        normalized = cleaned.replaceAll(".", "").replace(",", ".");
    } else if (cleaned.includes(",")) {
        normalized = cleaned.replace(",", ".");
    }
    const n = Number(normalized);
    return Number.isFinite(n) ? n : fallback;
}

function cleanStr(val: unknown): string {
    if (val === null || val === undefined) return "";
    const s = String(val).trim();
    return s.toLowerCase() === "null" ? "" : s;
}

export default async function (req: Request, token: string) {
    const user_info = await global.user_sessions.get(token);
    if (!token || !user_info) return new Response("Unauthorized", { status: 401 });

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

    let payload: { rows?: ImportRow[]; mode?: "upsert" | "skip" | "update"; price_unit?: "rupiah" | "cents" };
    try {
        payload = await req.json();
    } catch {
        return new Response("JSON tidak valid", { status: 400 });
    }

    const rows = Array.isArray(payload.rows) ? payload.rows : [];
    const mode = payload.mode === "skip" || payload.mode === "update" ? payload.mode : "upsert";
    const priceMultiplier = payload.price_unit === "cents" ? 1 : 100;

    if (rows.length === 0) {
        return new Response(JSON.stringify({ message: "Tidak ada baris data untuk diimpor." }), {
            status: 400,
            headers: { "Content-Type": "application/json" },
        });
    }

    if (rows.length > 5000) {
        return new Response(JSON.stringify({ message: "Maksimal 5.000 baris per impor." }), {
            status: 400,
            headers: { "Content-Type": "application/json" },
        });
    }

    const now = Date.now();

    // Preload categories (case-insensitive map)
    const existingCats = await db.select().from(kategori_barang);
    const catMap = new Map<string, number>();
    let defaultCatId = 1;
    for (const c of existingCats) {
        catMap.set(String(c.nama_kategori).trim().toLowerCase(), Number(c.id));
        if (String(c.nama_kategori).trim().toLowerCase() === "tidak ada") {
            defaultCatId = Number(c.id);
        }
    }
    if (!existingCats.some((c: any) => Number(c.id) === defaultCatId) && existingCats.length > 0) {
        defaultCatId = Number(existingCats[0].id);
    }

    // Preload existing products by barcode & name
    const existingItems = await db
        .select({
            id: barang.id,
            barcode_barang: barang.barcode_barang,
            nama_barang: barang.nama_barang,
        })
        .from(barang);
    const byBarcode = new Map<string, number>();
    for (const b of existingItems) {
        if (b.barcode_barang) {
            byBarcode.set(String(b.barcode_barang).trim().toLowerCase(), Number(b.id));
        }
    }

    let inserted = 0;
    let updated = 0;
    let skipped = 0;
    let categoriesCreated = 0;
    const errors: Array<{ row: number; name: string; error: string }> = [];

    for (let i = 0; i < rows.length; i++) {
        const raw = rows[i] || {};
        const nama = cleanStr(raw.nama_barang ?? raw.name);
        if (!nama) {
            errors.push({ row: i + 1, name: "", error: "Nama barang kosong" });
            continue;
        }

        const barcodeRaw = cleanStr(raw.kode_barang ?? raw.barcode_barang ?? raw.sku);
        const barcode = barcodeRaw || null;
        const katName = cleanStr(raw.kategori ?? raw.category);

        let katId = defaultCatId;
        if (katName) {
            const key = katName.toLowerCase();
            if (catMap.has(key)) {
                katId = catMap.get(key)!;
            } else {
                try {
                    const [createdCat] = await db
                        .insert(kategori_barang)
                        .values({ nama_kategori: katName, created_ms: now, modified_ms: now })
                        .returning();
                    katId = Number(createdCat.id);
                    catMap.set(key, katId);
                    categoriesCreated++;
                } catch {
                    // Fallback to existing default category if race/duplicate
                    katId = catMap.get(key) ?? defaultCatId;
                }
            }
        }

        const stok = toNum(raw.stok ?? raw.stok_barang ?? raw.quantity, 0);
        const stokMin = toNum(raw.stok_minimum ?? raw.stock_minim, 5);
        const satuan = cleanStr(raw.satuan ?? raw.unit) || "pcs";
        const modalCents = Math.max(0, Math.round(toNum(raw.harga_beli ?? raw.harga_modal ?? raw.purchase_price, 0) * priceMultiplier));
        const jualCents = Math.max(0, Math.round(toNum(raw.harga_jual ?? raw.sell_price, 0) * priceMultiplier));
        const berat = Math.max(0, toNum(raw.berat ?? raw.weight, 0));
        const barangJasa = toNum(raw.barang_jasa, 0) === 1 ? 1 : 0;
        const diskon = Math.max(0, toNum(raw.diskon ?? raw.discount, 0));
        const typeDiskon = toNum(raw.type_diskon ?? raw.discount_type, 0) === 1 ? 1 : 0;
        const jenisHarga = cleanStr(raw.jenis_harga ?? raw.product_type) || "default";
        const letakRak = cleanStr(raw.letak_rak ?? raw.rack_loc) || null;
        const expiredDate = cleanStr(raw.expired_date) || null;
        const isTimbangan = toNum(raw.is_timbangan, 0) === 1 ? 1 : 0;
        const tampilDiToko = Math.max(0, Math.min(3, Math.trunc(toNum(raw.tampil_di_toko ?? raw.show_store, 0))));
        const keterangan = cleanStr(raw.keterangan ?? raw.desc) || null;
        const externalId = cleanStr(raw.external_id ?? raw.id) || null;

        const existingId = barcode ? byBarcode.get(barcode.toLowerCase()) : undefined;

        try {
            if (existingId) {
                if (mode === "skip") {
                    skipped++;
                    continue;
                }
                const updateFields: Record<string, any> = {
                    nama_barang: nama,
                    stok_barang: stok,
                    kategori_barang_id: katId,
                    harga_jual: jualCents,
                    satuan,
                    stok_minimum: stokMin,
                    berat,
                    barang_jasa: barangJasa,
                    diskon,
                    type_diskon: typeDiskon,
                    jenis_harga: jenisHarga,
                    letak_rak: letakRak,
                    expired_date: expiredDate,
                    is_timbangan: isTimbangan,
                    tampil_di_toko: tampilDiToko,
                    keterangan,
                    external_id: externalId,
                    modified_ms: now,
                };
                if (canSeeProfit) {
                    updateFields.harga_modal = modalCents;
                }
                await db.update(barang).set(updateFields).where(eq(barang.id, existingId));
                updated++;
            } else {
                if (mode === "update") {
                    skipped++;
                    continue;
                }
                const [insertedRow] = await db
                    .insert(barang)
                    .values({
                        nama_barang: nama,
                        stok_barang: stok,
                        kategori_barang_id: katId,
                        harga_modal: canSeeProfit ? modalCents : 0,
                        harga_jual: jualCents,
                        barcode_barang: barcode,
                        satuan,
                        is_timbangan: isTimbangan,
                        stok_minimum: stokMin,
                        expired_date: expiredDate,
                        harga_grosir_json: null,
                        berat,
                        barang_jasa: barangJasa,
                        diskon,
                        type_diskon: typeDiskon,
                        jenis_harga: jenisHarga,
                        letak_rak: letakRak,
                        keterangan,
                        tampil_di_toko: tampilDiToko,
                        external_id: externalId,
                        created_ms: now,
                        modified_ms: now,
                    })
                    .returning();
                if (barcode && insertedRow?.id) {
                    byBarcode.set(barcode.toLowerCase(), Number(insertedRow.id));
                }
                inserted++;
            }
        } catch (err: any) {
            errors.push({ row: i + 1, name: nama, error: err?.message || "Gagal menyimpan baris" });
        }
    }

    global.sse_clients.broadcast(
        JSON.stringify({
            type: 2,
            code: "SYNC_BARANG",
            data: { inserted, updated, skipped },
        })
    );

    return new Response(
        JSON.stringify({
            ok: true,
            total: rows.length,
            inserted,
            updated,
            skipped,
            categoriesCreated,
            errors: errors.slice(0, 50),
        }),
        {
            status: 200,
            headers: { "Content-Type": "application/json; charset=utf-8" },
        }
    );
}
