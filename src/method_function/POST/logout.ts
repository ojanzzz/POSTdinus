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

import { global } from "../../global";

export default async function(req: Request, token: string) {
    if (!token) return new Response("", {status: 200});
            
    await global.user_sessions.remove(token);
    global.sse_clients.remove(token);
    
    return new Response("", {status: 200, headers: {
        "set-cookie": "token=; Path=/; Max-Age=0"
    }});
}