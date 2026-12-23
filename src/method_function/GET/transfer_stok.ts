/*
──────────────────────────────────────────────────────────────
                          POSTdinus - Riwayat Transfer Stok Antar Gudang (GET)
──────────────────────────────────────────────────────────────
*/
import { eq, desc, inArray } from "drizzle-orm";
import { global } from "../../global";
import { user_session_interface } from "../../user_session/user_session";

export default async function(req: Request, url: URL, user_info: user_session_interface) {
    const db = global.database;
    const { roles, transfer_stok, transfer_stok_items, gudang } = global.schema;
    const [res_role] = await db.select({ permission_level: roles.permission_level }).from(roles).where(eq(roles.id, user_info.role_id)).limit(1);
    if (!res_role || !(res_role.permission_level & (global.permissions.ADMINISTRATOR | global.permissions.MANAGE_PEMBUKUAN))) {
        return new Response("0", { status: 403 });
    }

    const warehouses = await db.select().from(gudang);
    const wMap = new Map(warehouses.map((w: any) => [Number(w.id), w.nama_gudang]));

    const rows = await db.select().from(transfer_stok).orderBy(desc(transfer_stok.created_ms)).limit(100);
    const tIds = rows.map((r: any) => Number(r.id));
    let itemsMap: Record<number, any[]> = {};
    if (tIds.length > 0) {
        const items = await db.select().from(transfer_stok_items).where(inArray(transfer_stok_items.transfer_id, tIds));
        for (const it of items) {
            const tid = Number(it.transfer_id);
            if (!itemsMap[tid]) itemsMap[tid] = [];
            itemsMap[tid].push(it);
        }
    }

    const result = rows.map((r: any) => ({
        ...r,
        dari_gudang_nama: wMap.get(Number(r.dari_gudang_id)) || `Gudang #${r.dari_gudang_id}`,
        ke_gudang_nama: wMap.get(Number(r.ke_gudang_id)) || `Gudang #${r.ke_gudang_id}`,
        items: itemsMap[Number(r.id)] || []
    }));

    return new Response(JSON.stringify(result), {
        status: 200,
        headers: { "Content-Type": "application/json" }
    });
}
