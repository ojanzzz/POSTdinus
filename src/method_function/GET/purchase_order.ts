/*
──────────────────────────────────────────────────────────────
                          POSTdinus - Daftar Purchase Order (GET)
──────────────────────────────────────────────────────────────
*/
import { eq, desc, inArray } from "drizzle-orm";
import { global } from "../../global";
import { user_session_interface } from "../../user_session/user_session";

export default async function(req: Request, url: URL, user_info: user_session_interface) {
    const db = global.database;
    const { roles, purchase_orders, purchase_order_items, suppliers } = global.schema;
    const [res_role] = await db.select({ permission_level: roles.permission_level }).from(roles).where(eq(roles.id, user_info.role_id)).limit(1);
    if (!res_role || !(res_role.permission_level & (global.permissions.ADMINISTRATOR | global.permissions.MANAGE_PEMBUKUAN))) {
        return new Response("0", { status: 403 });
    }

    const rows = await db
        .select()
        .from(purchase_orders)
        .orderBy(desc(purchase_orders.created_ms))
        .limit(100);

    const supRows = await db.select().from(suppliers);
    const supMap = new Map(supRows.map((s: any) => [Number(s.id), s.nama_supplier || s.nama || "-"]));

    const poIds = rows.map((r: any) => Number(r.id));
    let itemsByPo: Record<number, any[]> = {};
    if (poIds.length > 0) {
        const allItems = await db
            .select()
            .from(purchase_order_items)
            .where(inArray(purchase_order_items.po_id, poIds));
        for (const it of allItems) {
            const pid = Number(it.po_id);
            if (!itemsByPo[pid]) itemsByPo[pid] = [];
            itemsByPo[pid].push(it);
        }
    }

    const result = rows.map((r: any) => ({
        ...r,
        nama_supplier: supMap.get(Number(r.supplier_id)) || "-",
        items: itemsByPo[Number(r.id)] || []
    }));

    return new Response(JSON.stringify(result), {
        status: 200,
        headers: { "Content-Type": "application/json" }
    });
}
