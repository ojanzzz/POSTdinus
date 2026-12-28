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

import { eq } from "drizzle-orm";
import { global } from "../../global";

export default async function(req: Request, token: string) {
    const user_input = new URLSearchParams(await req.text());
    
    const username = user_input.get("username");
    const password = user_input.get("password");
    
    if (
        !username ||
        !password
    ) return new Response("Bad Request", {status: 400});
    
    const db = global.database;
    const schema = global.schema;
    
    const [row] = await db
        .select({
            id: schema.users.id,
            password_hash: schema.users.password_hash,
            role_id: schema.users.role_id
        })
        .from(schema.users)
        .where(eq(schema.users.username, username))
    .limit(1);
    
    if (!row || !row.password_hash) return new Response("Forbidden", { status: 403 });
    let passwordValid = false;
    try {
        passwordValid = Bun.password.verifySync(password, global.ph_text + row.password_hash);
    } catch {
        return new Response("Forbidden", { status: 403 });
    }
    if (!passwordValid) return new Response("Forbidden", { status: 403 });
    
    const session_id = await global.user_sessions.add(row.id, row.role_id);
    if (!session_id) return new Response("Internal Server Error", { status: 500 });
    
    const isTls = Bun.env.APP_USE_TLS === "1" || Bun.env.APP_USE_TLS === "true";
    return new Response(session_id, {
        status: 200,
        headers: {
            "set-cookie": `token=${session_id}; Path=/; HttpOnly; SameSite=Lax${isTls ? "; Secure" : ""}`
        }
    });
}