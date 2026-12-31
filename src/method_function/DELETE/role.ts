/*
──────────────────────────────────────────────────────────────
                           POSTdinus
        Simple & Efficient Point of Sale (PoS) System

            Author      : Tdinus.com
            Copyright   : (C) 2026 Tdinus.com
            License     : AplikasiKasir License

    Permission is granted to modify and distribute this
    software, but the author's name must not be removed
                     or altered.
──────────────────────────────────────────────────────────────
*/

import { eq, sql } from "drizzle-orm";
import { global } from "../../global";

export default async function(req: Request, token: string) {
    const user_info = await global.user_sessions.get(token);
    if (!token || !user_info) return new Response("Unauthorized", {status: 401});
    
    const db = global.database;
    const schema = global.schema;
    const [res_role] = await db.select({permission_level: schema.roles.permission_level}).from(schema.roles).where(eq(schema.roles.id, user_info.role_id)).limit(1);
    if (!res_role) return new Response("Internal Server Error", {status: 500});
    
    if (!(
        res_role.permission_level & (
            global.permissions.ADMINISTRATOR
        )
    )) return new Response("0", {status: 403});
    
    const user_input = new URLSearchParams(await req.text());
    
    const id = Number(user_input.get("id"));
    const recursive = user_input.get("recursive");
    
    if (
        Number.isNaN(id) || !id
    ) return new Response("Bad Request", {status: 400});
    
    if (id === 1) return new Response("1", {status: 403});
    if (id === user_info.role_id) return new Response("3", {status: 403});

    const affectedUsers = await db
        .select({ id: schema.users.id })
        .from(schema.users)
        .where(eq(schema.users.role_id, id));

    if (!recursive && affectedUsers.length > 0) {
        return new Response("2", { status: 403 });
    }

    if (affectedUsers.some((u: any) => u.id === 1 || u.id === user_info.user_id)) {
        return new Response("3", { status: 403 });
    }

    const affectedUserIds = affectedUsers.map((u: any) => Number(u.id));

    try {
        await db.transaction(async (trx: any) => {
            if (recursive && affectedUserIds.length > 0) {
                await trx.delete(schema.users).where(eq(schema.users.role_id, id));
            }
            await trx.delete(schema.roles).where(eq(schema.roles.id, id));
        });
    } catch (e) {
        console.log("An error occured in DELETE Method at /role:", e);
        return new Response("Internal Server Error", { status: 500 });
    }

    for (const uid of affectedUserIds) {
        for (const tok of await global.user_sessions.get_ids_by_userid(uid)) {
            global.sse_clients.remove(tok);
        }
        await global.user_sessions.revoke_all_by_userid(uid);
    }

    for (const tok of await global.user_sessions.get_ids_by_roleid(id)) {
        global.sse_clients.remove(tok);
    }

    await global.user_sessions.revoke_all_by_roleid(id);

    for (const tok of await global.user_sessions.get_ids_by_roleid(1)) {
        global.sse_clients.send(tok, JSON.stringify({
            type: 1,
            code: "REFRESH_RP"
        }));
        if (affectedUserIds.length > 0) {
            global.sse_clients.send(tok, JSON.stringify({
                type: 1,
                code: "REFRESH_USERS"
            }));
        }
    }
    
    return new Response("", {status: 200});
}
