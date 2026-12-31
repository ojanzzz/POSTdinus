/*
──────────────────────────────────────────────────────────────
                          POSTdinus - Proses Transfer Stok Antar Gudang (POST)
──────────────────────────────────────────────────────────────
*/
import { eq, sql } from "drizzle-orm";
import { global } from "../../global";

export default async function(req: Request, token: string) {
    const user_info = await global.user_sessions.get(token);
    if (!token || !user_info) return new Response("Unauthorized", { status: 401 });

    const db = global.database;
    const { roles, gudang, gudang_stok, transfer_stok, transfer_stok_items, barang } = global.schema;
    const [res_role] = await db.select({ permission_level: roles.permission_level }).from(roles).where(eq(roles.id, user_info.role_id)).limit(1);
    if (!res_role || !(res_role.permission_level & (global.permissions.ADMINISTRATOR | global.permissions.MANAGE_PEMBUKUAN))) {
        return new Response("0", { status: 403 });
    }

    let body: any;
    try {
        body = await req.json();
    } catch {
        return new Response(JSON.stringify({ message: "Format JSON tidak valid." }), {
            status: 400,
            headers: { "Content-Type": "application/json" }
        });
    }
    const action = String(body.action || "create");
    const date = global.date;
    const now = date.getTime();

    if (action === "create") {
        const dari_gudang_id = Number(body.dari_gudang_id);
        const ke_gudang_id = Number(body.ke_gudang_id);
        const catatan = body.catatan ? String(body.catatan).trim() : null;
        const items = Array.isArray(body.items) ? body.items : [];

        if (!dari_gudang_id || !ke_gudang_id || dari_gudang_id === ke_gudang_id || items.length === 0) {
            return new Response(JSON.stringify({ message: "Gudang asal, tujuan (harus berbeda), dan item wajib diisi" }), {
                status: 400,
                headers: { "Content-Type": "application/json" }
            });
        }

        const [fromG] = await db.select().from(gudang).where(eq(gudang.id, dari_gudang_id)).limit(1);
        const no_transfer = `TRF-${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, "0")}${String(date.getDate()).padStart(2, "0")}-${String(now).slice(-4)}`;

        const createdId = await db.transaction(async (trx: any) => {
            const [tr] = await trx.insert(transfer_stok).values({
                no_transfer,
                dari_gudang_id,
                ke_gudang_id,
                status: "dikirim",
                catatan,
                user_id: user_info.user_id,
                created_ms: now
            }).returning();

            for (const it of items) {
                const bid = Number(it.barang_id);
                const qty = Number(it.qty);
                if (!bid || qty <= 0) continue;
                const [bRow] = await trx.select({ nama_barang: barang.nama_barang, satuan: barang.satuan, stok_barang: barang.stok_barang }).from(barang).where(eq(barang.id, bid)).limit(1);
                if (!bRow) continue;

                await trx.insert(transfer_stok_items).values({
                    transfer_id: Number(tr.id),
                    barang_id: bid,
                    nama_barang: bRow.nama_barang,
                    satuan: bRow.satuan || "pcs",
                    qty
                });

                const existingFrom = await trx
                    .select()
                    .from(gudang_stok)
                    .where(sql`gudang_id = ${dari_gudang_id} AND barang_id = ${bid}`)
                    .limit(1);

                if (existingFrom.length > 0) {
                    await trx
                        .update(gudang_stok)
                        .set({ stok: sql`CASE WHEN stok - ${qty} < 0 THEN 0 ELSE stok - ${qty} END`, modified_ms: now })
                        .where(eq(gudang_stok.id, existingFrom[0].id));
                } else {
                    const seedStok = fromG?.is_utama ? Number(bRow.stok_barang || 0) : 0;
                    await trx.insert(gudang_stok).values({
                        gudang_id: dari_gudang_id,
                        barang_id: bid,
                        stok: Math.max(0, Number((seedStok - qty).toFixed(3))),
                        modified_ms: now
                    });
                }

                if (fromG?.is_utama) {
                    await trx
                        .update(barang)
                        .set({ stok_barang: sql`CASE WHEN stok_barang - ${qty} < 0 THEN 0 ELSE stok_barang - ${qty} END`, modified_ms: now })
                        .where(eq(barang.id, bid));
                }
            }
            return Number(tr.id);
        });

        return new Response(JSON.stringify({ id: createdId, no_transfer }), {
            status: 201,
            headers: { "Content-Type": "application/json" }
        });
    }

    if (action === "receive") {
        const transfer_id = Number(body.transfer_id);
        const [tr] = await db.select().from(transfer_stok).where(eq(transfer_stok.id, transfer_id)).limit(1);
        if (!tr || tr.status !== "dikirim") {
            return new Response(JSON.stringify({ message: "Transfer tidak ditemukan atau sudah diterima" }), {
                status: 400,
                headers: { "Content-Type": "application/json" }
            });
        }

        const [toG] = await db.select().from(gudang).where(eq(gudang.id, Number(tr.ke_gudang_id))).limit(1);
        const items = await db.select().from(transfer_stok_items).where(eq(transfer_stok_items.transfer_id, transfer_id));

        await db.transaction(async (trx: any) => {
            for (const it of items) {
                const existingTo = await trx
                    .select()
                    .from(gudang_stok)
                    .where(sql`gudang_id = ${tr.ke_gudang_id} AND barang_id = ${it.barang_id}`)
                    .limit(1);
                if (existingTo.length > 0) {
                    await trx
                        .update(gudang_stok)
                        .set({ stok: sql`stok + ${it.qty}`, modified_ms: now })
                        .where(eq(gudang_stok.id, existingTo[0].id));
                } else {
                    await trx.insert(gudang_stok).values({
                        gudang_id: Number(tr.ke_gudang_id),
                        barang_id: Number(it.barang_id),
                        stok: Number(it.qty),
                        modified_ms: now
                    });
                }

                if (toG?.is_utama) {
                    await trx
                        .update(barang)
                        .set({ stok_barang: sql`stok_barang + ${it.qty}`, modified_ms: now })
                        .where(eq(barang.id, Number(it.barang_id)));
                }
            }

            await trx
                .update(transfer_stok)
                .set({ status: "diterima", received_ms: now })
                .where(eq(transfer_stok.id, transfer_id));
        });

        return new Response(JSON.stringify({ success: true }), { status: 200, headers: { "Content-Type": "application/json" } });
    }

    return new Response("Bad Request", { status: 400 });
}
