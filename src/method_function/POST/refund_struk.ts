/*
──────────────────────────────────────────────────────────────
                          POSTdinus - Proses Refund / Retur Struk Pelanggan (POST)
──────────────────────────────────────────────────────────────
*/
import { eq, sql } from "drizzle-orm";
import { global } from "../../global";

export default async function(req: Request, token: string) {
    const user_info = await global.user_sessions.get(token);
    if (!token || !user_info) return new Response("Unauthorized", { status: 401 });

    const db = global.database;
    const { roles, users, penjualan, penjualan_item, barang, refund_penjualan, audit_hapus_kasir, settings } = global.schema;
    const [res_role] = await db.select({ permission_level: roles.permission_level }).from(roles).where(eq(roles.id, user_info.role_id)).limit(1);
    if (!res_role || !(res_role.permission_level & (global.permissions.ADMINISTRATOR | global.permissions.KASIR | global.permissions.MANAGE_PEMBUKUAN))) {
        return new Response("0", { status: 403 });
    }

    const body = await req.json();
    const penjualan_id = Number(body.penjualan_id);
    const alasan = String(body.alasan || "").trim();
    const reqItems = Array.isArray(body.items) ? body.items : [];
    const supervisor_pin = String(body.supervisor_pin || "").trim();

    if (!penjualan_id || !alasan || reqItems.length === 0) {
        return new Response(JSON.stringify({ message: "Pilih item retur dan isi alasan retur" }), {
            status: 400,
            headers: { "Content-Type": "application/json" }
        });
    }

    const isAdmin = Boolean(res_role.permission_level & global.permissions.ADMINISTRATOR);
    const [pinSetting] = await db.select().from(settings).where(eq(settings.key, "supervisor_pin_enabled")).limit(1);
    const pinRequired = !isAdmin && pinSetting?.value === "1";
    let supervisorUsed = isAdmin ? 1 : 0;

    if (pinRequired) {
        const [pinValueRow] = await db.select().from(settings).where(eq(settings.key, "supervisor_pin")).limit(1);
        const expectedPin = pinValueRow?.value || "123456";
        if (!supervisor_pin || supervisor_pin !== expectedPin) {
            return new Response(JSON.stringify({ require_pin: true, message: "PIN Supervisor salah atau belum diisi" }), {
                status: 403,
                headers: { "Content-Type": "application/json" }
            });
        }
        supervisorUsed = 1;
    }

    const [trxHeader] = await db.select().from(penjualan).where(eq(penjualan.id, penjualan_id)).limit(1);
    if (!trxHeader) {
        return new Response(JSON.stringify({ message: "Transaksi tidak ditemukan" }), { status: 404, headers: { "Content-Type": "application/json" } });
    }

    const trxItems = await db.select().from(penjualan_item).where(eq(penjualan_item.penjualan_id, penjualan_id));
    const prevRefunds = await db.select().from(refund_penjualan).where(eq(refund_penjualan.penjualan_id, penjualan_id));
    const refundedQtyMap: Record<number, number> = {};
    for (const rf of prevRefunds) {
        try {
            for (const it of JSON.parse(rf.items_json || "[]")) {
                refundedQtyMap[Number(it.barang_id)] = (refundedQtyMap[Number(it.barang_id)] || 0) + Number(it.qty || 0);
            }
        } catch {}
    }

    const [userRow] = await db.select({ full_name: users.full_name }).from(users).where(eq(users.id, user_info.user_id)).limit(1);
    const date = global.date;
    const now = date.getTime();
    const tanggal_key = date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();

    const validatedItems: Array<{ barang_id: number; nama_barang: string; qty: number; nominal: number }> = [];
    let totalRefund = 0;

    for (const reqIt of reqItems) {
        const bid = Number(reqIt.barang_id);
        const qty = Number(reqIt.qty);
        if (!bid || Number.isNaN(qty) || qty <= 0) continue;

        const orig = trxItems.find((x: any) => Number(x.barang_id) === bid);
        if (!orig) continue;

        const already = refundedQtyMap[bid] || 0;
        const maxQty = Math.max(0, Number(orig.jumlah) - already);
        if (qty > maxQty + 0.0001) {
            return new Response(JSON.stringify({ message: `Qty retur melebihi sisa item pada struk` }), {
                status: 400,
                headers: { "Content-Type": "application/json" }
            });
        }

        const [bRow] = await db.select({ nama_barang: barang.nama_barang }).from(barang).where(eq(barang.id, bid)).limit(1);
        const unitPrice = Number(orig.jumlah) > 0 ? Number(orig.harga_jual) / Number(orig.jumlah) : 0;
        const nominal = Math.round(unitPrice * qty);
        totalRefund += nominal;

        validatedItems.push({
            barang_id: bid,
            nama_barang: bRow?.nama_barang || `Barang #${bid}`,
            qty,
            nominal
        });
    }

    if (validatedItems.length === 0) {
        return new Response(JSON.stringify({ message: "Tidak ada item valid untuk diretur" }), {
            status: 400,
            headers: { "Content-Type": "application/json" }
        });
    }

    await db.transaction(async (trx: any) => {
        for (const it of validatedItems) {
            await trx
                .update(barang)
                .set({ stok_barang: sql`stok_barang + ${it.qty}`, modified_ms: now })
                .where(eq(barang.id, it.barang_id));

            await trx.insert(audit_hapus_kasir).values({
                kasir_id: user_info.user_id,
                kasir_nama: userRow?.full_name || "Kasir",
                tipe_aksi: "refund_struk",
                barang_id: it.barang_id,
                nama_barang: `${it.nama_barang} (${trxHeader.no_struk})`,
                qty: it.qty,
                harga: Math.round(it.nominal / it.qty),
                total_nilai: it.nominal,
                alasan,
                supervisor_pin_used: supervisorUsed,
                tanggal_key,
                created_ms: now
            });
        }

        await trx.insert(refund_penjualan).values({
            penjualan_id,
            no_struk: trxHeader.no_struk,
            kasir_id: user_info.user_id,
            kasir_nama: userRow?.full_name || "Kasir",
            total_refund: totalRefund,
            alasan,
            supervisor_pin_used: supervisorUsed,
            items_json: JSON.stringify(validatedItems),
            tanggal_key,
            created_ms: now
        });
    });

    return new Response(JSON.stringify({
        success: true,
        no_struk: trxHeader.no_struk,
        total_refund: totalRefund,
        items: validatedItems
    }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
    });
}
