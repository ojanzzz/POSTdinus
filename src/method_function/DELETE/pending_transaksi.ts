/*
──────────────────────────────────────────────────────────────
                          POSTdinus - Pending Transaksi (DELETE)
──────────────────────────────────────────────────────────────
*/

import { eq, and } from "drizzle-orm";
import { global } from "../../global";

export default async function(req: Request, token: string) {
    const user_info = await global.user_sessions.get(token);
    if (!token || !user_info) return new Response("Unauthorized", { status: 401 });

    const db = global.database;
    const { roles, pending_transaksi } = global.schema;
    const [res_role] = await db.select({ permission_level: roles.permission_level }).from(roles).where(eq(roles.id, user_info.role_id)).limit(1);
    if (!res_role) return new Response("Internal Server Error", { status: 500 });

    if (!(res_role.permission_level & (global.permissions.ADMINISTRATOR | global.permissions.KASIR))) {
        return new Response("0", { status: 403 });
    }

    const url = new URL(req.url);
    const contentType = req.headers.get("content-type") || "";
    const rawBody = await req.text();
    let id = Number(url.searchParams.get("id"));

    if ((!id || Number.isNaN(id)) && rawBody.trim()) {
        if (contentType.includes("application/json")) {
            try {
                const parsed = JSON.parse(rawBody);
                id = Number(parsed?.id);
            } catch {
                return new Response(JSON.stringify({ message: "Format JSON tidak valid." }), {
                    status: 400,
                    headers: { "Content-Type": "application/json" }
                });
            }
        } else {
            const user_input = new URLSearchParams(rawBody);
            id = Number(user_input.get("id"));
        }
    }

    if (!id || Number.isNaN(id)) {
        return new Response(JSON.stringify({ message: "ID pending tidak valid." }), {
            status: 400,
            headers: { "Content-Type": "application/json" }
        });
    }

    const deleted = await db
        .delete(pending_transaksi)
        .where(and(eq(pending_transaksi.id, id), eq(pending_transaksi.kasir_id, user_info.user_id)))
        .returning({ id: pending_transaksi.id });

    if (!Array.isArray(deleted) || deleted.length === 0) {
        return new Response(JSON.stringify({ message: "Transaksi pending tidak ditemukan atau sudah dilanjutkan." }), {
            status: 404,
            headers: { "Content-Type": "application/json" }
        });
    }

    global.sse_clients.broadcast(JSON.stringify({
        type: 8,
        code: "UPDATE_PENDING_TRANSAKSI",
        data: { kasir_id: user_info.user_id, action: "delete", id }
    }));

    return new Response(JSON.stringify({ ok: true, id }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
    });
}
