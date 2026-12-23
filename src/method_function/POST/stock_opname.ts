/*
──────────────────────────────────────────────────────────────
                          POSTdinus - Stock Opname (POST)
──────────────────────────────────────────────────────────────
*/
import { eq } from "drizzle-orm";
import { global } from "../../global";

export default async function(req: Request, token: string) {
    const user_info = await global.user_sessions.get(token);
    if (!token || !user_info) return new Response("Unauthorized", { status: 401 });

    const db = global.database;
    const { roles, barang, kategori_barang, stock_opname_sessions, stock_opname_items } = global.schema;
    const [res_role] = await db.select({ permission_level: roles.permission_level }).from(roles).where(eq(roles.id, user_info.role_id)).limit(1);
    if (!res_role || !(res_role.permission_level & (global.permissions.ADMINISTRATOR | global.permissions.MANAGE_PEMBUKUAN))) {
        return new Response("0", { status: 403 });
    }

    const body = await req.json();
    const action = body.action || "create";
    const now = Date.now();

    if (action === "create") {
        const cakupan = body.cakupan || "semua";
        const filter_value = body.filter_value ? String(body.filter_value).trim() : null;
        const catatan = body.catatan ? String(body.catatan).trim() : null;

        const allBarang = await db
            .select({
                id: barang.id,
                nama_barang: barang.nama_barang,
                stok_barang: barang.stok_barang,
                satuan: barang.satuan,
                harga_modal: barang.harga_modal,
                kategori_id: barang.kategori_barang_id,
                kode_divisi: kategori_barang.kode_divisi,
            })
            .from(barang)
            .innerJoin(kategori_barang, eq(barang.kategori_barang_id, kategori_barang.id));

        const filtered = allBarang.filter((b: any) => {
            if (cakupan === "kategori" && filter_value) return String(b.kategori_id) === filter_value;
            if (cakupan === "divisi" && filter_value) return (b.kode_divisi || "").toUpperCase() === filter_value.toUpperCase();
            return true;
        });

        const kode_so = `SO-${new Date().toISOString().slice(0, 10).replaceAll("-", "")}-${String(now).slice(-4)}`;
        const createdSession = await db.transaction(async (trx: any) => {
            const [s] = await trx.insert(stock_opname_sessions).values({
                kode_so,
                cakupan,
                filter_value,
                status: "draft",
                total_selisih_qty: 0,
                total_selisih_hpp: 0,
                catatan,
                user_id: user_info.user_id,
                created_ms: now
            }).returning();

            for (const b of filtered) {
                await trx.insert(stock_opname_items).values({
                    session_id: s.id,
                    barang_id: b.id,
                    nama_barang: b.nama_barang,
                    satuan: b.satuan || "pcs",
                    stok_sistem: b.stok_barang,
                    stok_fisik: b.stok_barang,
                    selisih_qty: 0,
                    harga_modal: b.harga_modal,
                    selisih_hpp: 0
                });
            }
            return s;
        });

        return new Response(JSON.stringify(createdSession), { status: 200, headers: { "Content-Type": "application/json" } });
    }

    if (action === "save_counts" || action === "finalize") {
        const session_id = Number(body.session_id);
        const items = body.items as Array<{ id: number; stok_fisik: number }>;
        if (!session_id || !Array.isArray(items)) return new Response("Bad Request", { status: 400 });

        const [session] = await db.select().from(stock_opname_sessions).where(eq(stock_opname_sessions.id, session_id)).limit(1);
        if (!session) return new Response("Not Found", { status: 404 });
        if (session.status === "final") return new Response("Already finalized", { status: 400 });

        const dbItems = await db.select().from(stock_opname_items).where(eq(stock_opname_items.session_id, session_id));
        const itemMap = new Map<number, any>(dbItems.map((i: any) => [i.id, i]));

        let totalSelisihQty = 0;
        let totalSelisihHpp = 0;

        await db.transaction(async (trx: any) => {
            for (const u of items) {
                const existing = itemMap.get(u.id);
                if (!existing) continue;
                const fisik = Math.max(0, Number(Number(u.stok_fisik).toFixed(3)));
                const selisihQty = Number((fisik - existing.stok_sistem).toFixed(3));
                const selisihHpp = Math.round(selisihQty * existing.harga_modal);

                totalSelisihQty += selisihQty;
                totalSelisihHpp += selisihHpp;

                await trx.update(stock_opname_items).set({
                    stok_fisik: fisik,
                    selisih_qty: selisihQty,
                    selisih_hpp: selisihHpp
                }).where(eq(stock_opname_items.id, u.id));

                if (action === "finalize") {
                    await trx.update(barang).set({
                        stok_barang: fisik,
                        modified_ms: now
                    }).where(eq(barang.id, existing.barang_id));
                }
            }

            await trx.update(stock_opname_sessions).set({
                total_selisih_qty: Number(totalSelisihQty.toFixed(3)),
                total_selisih_hpp: totalSelisihHpp,
                ...(action === "finalize" ? { status: "final", finalized_ms: now } : {})
            }).where(eq(stock_opname_sessions.id, session_id));
        });

        return new Response(JSON.stringify({ status: action === "finalize" ? "final" : "draft", total_selisih_qty: totalSelisihQty, total_selisih_hpp: totalSelisihHpp }), {
            status: 200,
            headers: { "Content-Type": "application/json" }
        });
    }

    return new Response("Bad Request", { status: 400 });
}
