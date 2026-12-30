/*
──────────────────────────────────────────────────────────────
                          POSTdinus - Shortcuts Settings (GET)
──────────────────────────────────────────────────────────────
*/

import { asc, eq } from "drizzle-orm";
import { global } from "../../../global";
import { user_session_interface } from "../../../user_session/user_session";

export const DEFAULT_SHORTCUTS: Record<string, string> = {
    search: "F1",
    edit_qty: "F2",
    remove_item: "F4",
    hold_pending: "F6",
    pending_list: "Alt+P",
    cash_drawer: "F7",
    pay_alt: "F8",
    pay: "F9",
    member_search: "Alt+M",
    toggle_receipt: "F10",
};

export default async function(req: Request, url: URL, user_info: user_session_interface) {
    const db = global.database;
    const { roles, settings } = global.schema;
    const [res_role] = await db
        .select({ permission_level: roles.permission_level })
        .from(roles)
        .where(eq(roles.id, user_info.role_id))
        .limit(1);
    if (!res_role) return new Response("Internal Server Error", { status: 500 });

    if (!(
        res_role.permission_level & (
            global.permissions.ADMINISTRATOR |
            global.permissions.KASIR |
            global.permissions.MANAGE_PEMBUKUAN
        )
    )) return new Response("0", { status: 403 });

    const rows = await db
        .select({ key: settings.key, value: settings.value })
        .from(settings)
        .where(eq(settings.section, "shortcuts"))
        .orderBy(asc(settings.id));

    const kv = Object.fromEntries(
        rows.map((r: { key: string; value: string | null }) => [r.key, r.value ?? ""])
    );

    const out: Record<string, string> = {};
    for (const [k, def] of Object.entries(DEFAULT_SHORTCUTS)) {
        out[k] = (kv[k] && String(kv[k]).trim()) ? String(kv[k]).trim() : def;
    }

    return new Response(JSON.stringify(out), {
        status: 200,
        headers: {
            "Content-Type": "application/json",
            "Cache-Control": "no-store",
        },
    });
}
