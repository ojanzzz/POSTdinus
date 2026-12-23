/*
──────────────────────────────────────────────────────────────
                          POSTdinus
        Simple & Efficient Point of Sale (PoS) System

            Author      : Tdinus.com
            Copyright   : (C) 2026 Tdinus.com
            License     : POSTdinus License

    Permission is granted to modify and distribute this
    software, but the author's name must not be removed
                     or altered.
──────────────────────────────────────────────────────────────
*/

import { user_session_interface } from "../../user_session/user_session";
import { global } from "../../global";
import { eq, gte, lte, and } from "drizzle-orm";

export default async function(req: Request, url: URL, user_info: user_session_interface) {
    const db = global.database;
    const { roles, penjualan, pembukuan } = global.schema;
    const [res_role] = await db.select({ permission_level: roles.permission_level }).from(roles).where(eq(roles.id, user_info.role_id)).limit(1);
    if (!res_role) return new Response("Internal Server Error", { status: 500 });

    if (!(
        res_role.permission_level & (
            global.permissions.ADMINISTRATOR |
            global.permissions.MANAGE_PEMBUKUAN
        )
    )) return new Response("0", { status: 403 });
                
    const user_input = url.searchParams;
                
    const tanggal_start = Number(user_input.get("tanggal_start"));
    const tanggal_end = Number(user_input.get("tanggal_end"));
    
    if (
        Number.isNaN(tanggal_start) || !tanggal_start ||
        Number.isNaN(tanggal_end) || !tanggal_end
    ) return new Response("Bad Request", { status: 400 });

    const penjualan_res = await db
        .select()
        .from(penjualan)
        .where(and(gte(penjualan.tanggal_key, tanggal_start), lte(penjualan.tanggal_key, tanggal_end)));

    const pengeluaran_res = await db
        .select()
        .from(pembukuan)
        .where(and(eq(pembukuan.tipe, 1), gte(pembukuan.tanggal_key, tanggal_start), lte(pembukuan.tanggal_key, tanggal_end)));

    let total_tunai = 0;
    let total_qris = 0;
    for (const p of penjualan_res as any[]) {
        if (p.payment_method === "qris") {
            total_qris += Number(p.total_harga_jual || 0);
        } else {
            total_tunai += Number(p.total_harga_jual || 0);
        }
    }

    return new Response(JSON.stringify({
        penjualan: penjualan_res,
        pengeluaran: pengeluaran_res,
        ringkasan_metode_bayar: {
            tunai: total_tunai,
            qris: total_qris,
            total: total_tunai + total_qris
        }
    }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
    });
}
