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

import { user_session_interface } from "../../user_session/user_session";
import { global } from "../../global";
import { eq } from "drizzle-orm";

export default async function(req: Request, url: URL, user_info: user_session_interface) {
    const db = global.database;
    const { users, roles } = global.schema;

    const [res] = await db
        .select({
            id: users.id,
            username: users.username,
            full_name: users.full_name,
            profile_img: users.profile_img,
            modified_ms: users.modified_ms,
            created_ms: users.created_ms,
            role_name: roles.name,
            permission_level: roles.permission_level
        })
        .from(users)
        .innerJoin(roles, eq(users.role_id, roles.id))
        .where(eq(users.id, user_info.user_id))
    .limit(1);

    if (!res) return new Response("Not Found", { status: 404 });
    return new Response(JSON.stringify(res), {
        status: 200,
        headers: { "Content-Type": "application/json" }
    });
}
