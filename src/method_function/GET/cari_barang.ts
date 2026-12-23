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
import { eq, or, like, gt, and, lte, gte, inArray } from "drizzle-orm";

export default async function(req: Request, url: URL, user_info: user_session_interface) {
    const db = global.database;
    const { roles, barang, kategori_barang, promos, barang_satuan } = global.schema;
    const [res_role] = await db.select({ permission_level: roles.permission_level }).from(roles).where(eq(roles.id, user_info.role_id)).limit(1);
    if (!res_role) return new Response("Internal Server Error", {status: 500});

    if (!(
        res_role.permission_level & (
            global.permissions.ADMINISTRATOR |
            global.permissions.MANAGE_BARANG |
            global.permissions.KASIR
        )
    )) return new Response("0", {status: 403});

    const canSeeProfit = Boolean(
        res_role.permission_level & (
            global.permissions.ADMINISTRATOR |
            global.permissions.MANAGE_PEMBUKUAN
        )
    );

    const user_input = url.searchParams;
    const barang_name = (<string>user_input.get("barang") || "").trim();
    const bm = <string>user_input.get("bm");
    const limit = Math.min(50, Math.max(1, Number(user_input.get("limit")) || 25));
    if (!barang_name) return new Response("Bad Request", {status: 400});

    const qLower = barang_name.toLowerCase();
    const qUpper = barang_name.toUpperCase();

    // Fetch candidate products joined with category (for kode_divisi search)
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
            nama_kategori: kategori_barang.nama_kategori,
            kode_divisi: kategori_barang.kode_divisi,
        })
        .from(barang)
        .leftJoin(kategori_barang, eq(barang.kategori_barang_id, kategori_barang.id));

    const searchCondition = or(
        eq(barang.barcode_barang, barang_name),
        like(barang.nama_barang, `%${barang_name}%`),
        like(barang.barcode_barang, `%${barang_name}%`),
        like(kategori_barang.kode_divisi, `%${qUpper}%`),
        ...(Number.isInteger(Number(barang_name)) && Number(barang_name) > 0 ? [eq(barang.id, Number(barang_name))] : [])
    );

    let res: any[] = bm
        ? await baseQuery.where(searchCondition)
        : await baseQuery.where(and(gt(barang.stok_barang, 0), searchCondition));

    // Also search Multi-Satuan barcodes
    let matchedSatuanMap = new Map<number, any>();
    try {
        const msMatches = await db
            .select()
            .from(barang_satuan)
            .where(or(eq(barang_satuan.barcode, barang_name), like(barang_satuan.barcode, `%${barang_name}%`)));
        if (msMatches.length > 0) {
            const msIds = Array.from(new Set(msMatches.map((m: any) => m.barang_id)));
            const msProds = bm
                ? await baseQuery.where(inArray(barang.id, msIds))
                : await baseQuery.where(and(gt(barang.stok_barang, 0), inArray(barang.id, msIds)));
            const existingIds = new Set(res.map((r) => r.id));
            for (const p of msProds) {
                const exactMs = msMatches.find((m: any) => m.barang_id === p.id && m.barcode === barang_name);
                if (exactMs) matchedSatuanMap.set(p.id, exactMs);
                if (!existingIds.has(p.id)) {
                    res.push(p);
                    existingIds.add(p.id);
                }
            }
        }
    } catch {}

    // Weighing Scale EAN-13 Barcode Support (Format: 2X PPPPP WWWWW C)
    // 1 kg = 10 ons = 1000 gr (1 ons = 100 gr)
    let scanned_qty: number | null = null;
    if (res.length === 0 && /^2[0-9]\d{11}$/.test(barang_name)) {
        const pluRaw = barang_name.slice(2, 7);
        const pluTrimmed = pluRaw.replace(/^0+/, '') || '0';
        const weightGrams = Number(barang_name.slice(7, 12));

        const scaleCond = or(
            eq(barang.barcode_barang, pluRaw),
            eq(barang.barcode_barang, pluTrimmed),
            like(barang.barcode_barang, `%${pluRaw}`)
        );
        const scaleRes = bm
            ? await baseQuery.where(scaleCond)
            : await baseQuery.where(and(gt(barang.stok_barang, 0), scaleCond));

        if (scaleRes.length > 0 && weightGrams > 0) {
            res = scaleRes;
            const unit = (scaleRes[0].satuan || 'kg').toLowerCase();
            if (unit === 'ons') scanned_qty = Number((weightGrams / 100).toFixed(3));
            else if (unit === 'gr') scanned_qty = weightGrams;
            else scanned_qty = Number((weightGrams / 1000).toFixed(3));
        }
    }

    // Smart Ranking: Exact Barcode > Starts With Name > Division Match > Contains Name
    res.sort((a: any, b: any) => {
        const aExact = a.barcode_barang === barang_name || matchedSatuanMap.has(a.id) ? 0 : 1;
        const bExact = b.barcode_barang === barang_name || matchedSatuanMap.has(b.id) ? 0 : 1;
        if (aExact !== bExact) return aExact - bExact;

        const aStarts = (a.nama_barang || "").toLowerCase().startsWith(qLower) ? 0 : 1;
        const bStarts = (b.nama_barang || "").toLowerCase().startsWith(qLower) ? 0 : 1;
        if (aStarts !== bStarts) return aStarts - bStarts;

        return (a.nama_barang || "").localeCompare(b.nama_barang || "");
    });

    res = res.slice(0, limit);

    // Fetch multi_satuan for matched products
    const productIds = res.map((r: any) => r.id);
    let allMultiSatuan: any[] = [];
    if (productIds.length > 0) {
        try {
            allMultiSatuan = await db.select().from(barang_satuan).where(inArray(barang_satuan.barang_id, productIds));
        } catch {}
    }

    // Fetch active promos for today
    let activePromos: any[] = [];
    try {
        const todayStr = new Date().toISOString().slice(0, 10);
        activePromos = await db
            .select()
            .from(promos)
            .where(and(eq(promos.is_active, 1), lte(promos.start_date, todayStr), gte(promos.end_date, todayStr)));
    } catch {}

    const sanitized = res.map((item: any) => {
        const matchingPromos = activePromos.filter(
            (p: any) => p.barang_id === item.id || p.kategori_id === item.kategori_barang_id
        );
        let hargaGrosir: any[] = [];
        if (item.harga_grosir_json) {
            try { hargaGrosir = JSON.parse(item.harga_grosir_json); } catch {}
        }
        const multiSatuan = allMultiSatuan.filter((s: any) => s.barang_id === item.id);
        const matchedSatuan = matchedSatuanMap.get(item.id) || null;

        const out: any = {
            ...item,
            harga_grosir: hargaGrosir,
            promos: matchingPromos,
            multi_satuan: multiSatuan,
            ...(matchedSatuan ? { matched_satuan: matchedSatuan } : {}),
            ...(scanned_qty !== null ? { scanned_qty } : {}),
        };
        if (!canSeeProfit) {
            delete out.harga_modal;
        }
        return out;
    });

    return new Response(JSON.stringify(sanitized), {
        status: 200,
        headers: { "Content-Type": "application/json" }
    });
}
