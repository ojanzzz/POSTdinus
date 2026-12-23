/*
──────────────────────────────────────────────────────────────
                          POSTdinus - Master Gudang & Stok per Gudang (GET)
──────────────────────────────────────────────────────────────
*/
import { eq, asc } from "drizzle-orm";
import { global } from "../../global";
import { user_session_interface } from "../../user_session/user_session";

export default async function(req: Request, url: URL, user_info: user_session_interface) {
    const db = global.database;
    const { roles, gudang, gudang_stok, barang } = global.schema;
    const [res_role] = await db.select({ permission_level: roles.permission_level }).from(roles).where(eq(roles.id, user_info.role_id)).limit(1);
    if (!res_role || !(res_role.permission_level & (global.permissions.ADMINISTRATOR | global.permissions.MANAGE_PEMBUKUAN))) {
        return new Response("0", { status: 403 });
    }

    const warehouses = await db.select().from(gudang).orderBy(asc(gudang.id));
    const stockRows = await db
        .select({
            id: gudang_stok.id,
            gudang_id: gudang_stok.gudang_id,
            barang_id: gudang_stok.barang_id,
            stok: gudang_stok.stok,
            nama_barang: barang.nama_barang,
            barcode_barang: barang.barcode_barang,
            satuan: barang.satuan,
            modified_ms: gudang_stok.modified_ms,
        })
        .from(gudang_stok)
        .innerJoin(barang, eq(gudang_stok.barang_id, barang.id));

    return new Response(JSON.stringify({ gudang: warehouses, stok: stockRows }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
    });
}
