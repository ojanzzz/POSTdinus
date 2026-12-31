/*
──────────────────────────────────────────────────────────────
                          POSTdinus - Members (POST - Dual Entry: Admin + Kasir Quick Add)
──────────────────────────────────────────────────────────────
*/
import { eq, or } from "drizzle-orm";
import { global } from "../../global";
import { check_sql_is_duplicate_error } from "../../utils/utils";

function normalizePhone(raw: string): string {
    const digits = raw.replace(/[^0-9]/g, "");
    if (!digits) return "";
    if (digits.startsWith("62")) return "0" + digits.slice(2);
    if (digits.startsWith("8")) return "0" + digits;
    return digits;
}

export default async function(req: Request, token: string) {
    const user_info = await global.user_sessions.get(token);
    if (!token || !user_info) return new Response("Unauthorized", { status: 401 });

    const db = global.database;
    const { roles, members } = global.schema;
    const [res_role] = await db.select({ permission_level: roles.permission_level }).from(roles).where(eq(roles.id, user_info.role_id)).limit(1);
    if (!res_role || !(res_role.permission_level & (global.permissions.ADMINISTRATOR | global.permissions.MANAGE_PEMBUKUAN | global.permissions.KASIR))) {
        return new Response("0", { status: 403 });
    }

    const isAdmin = Boolean(res_role.permission_level & (global.permissions.ADMINISTRATOR | global.permissions.MANAGE_PEMBUKUAN));
    let body: any;
    try {
        body = await req.json();
    } catch {
        return new Response(JSON.stringify({ message: "Format JSON tidak valid." }), {
            status: 400,
            headers: { "Content-Type": "application/json" }
        });
    }
    const nama = String(body.nama || "").trim();
    const no_hp = normalizePhone(String(body.no_hp || ""));
    const nowDate = new Date();
    const ym = `${nowDate.getFullYear()}${String(nowDate.getMonth() + 1).padStart(2, "0")}`;
    const rand4 = String(Date.now()).slice(-4);
    const kode_member = String(body.kode_member || `MBR-${ym}-${rand4}`).trim().toUpperCase();

    if (!nama) return new Response("Nama lengkap wajib diisi", { status: 400 });

    // Check duplicate phone number
    if (no_hp) {
        const [dupPhone] = await db.select().from(members).where(eq(members.no_hp, no_hp)).limit(1);
        if (dupPhone) {
            return new Response(JSON.stringify({
                duplicate: true,
                message: `Nomor HP sudah terdaftar atas nama ${dupPhone.nama} — klik untuk memilih`,
                existing: dupPhone
            }), { status: 409, headers: { "Content-Type": "application/json" } });
        }
    }

    const now = Date.now();
    try {
        const [created] = await db.insert(members).values({
            kode_member,
            nama,
            no_hp: no_hp || null,
            alamat: body.alamat ? String(body.alamat).trim() : null,
            tanggal_lahir: isAdmin && body.tanggal_lahir ? String(body.tanggal_lahir).trim() : null,
            catatan: body.catatan ? String(body.catatan).trim() : null,
            level: isAdmin ? String(body.level || "Reguler") : "Reguler",
            status: isAdmin ? String(body.status || "aktif") : "aktif",
            poin: isAdmin ? Math.max(0, Math.round(Number(body.poin) || 0)) : 0,
            total_belanja: 0,
            diskon_persen: isAdmin ? Math.max(0, Number(body.diskon_persen) || 0) : 0,
            created_ms: now,
            modified_ms: now
        }).returning();
        return new Response(JSON.stringify(created), { status: 200, headers: { "Content-Type": "application/json" } });
    } catch (e) {
        if (check_sql_is_duplicate_error(e)) {
            const [dupCode] = await db.select().from(members).where(or(eq(members.kode_member, kode_member), eq(members.no_hp, no_hp))).limit(1);
            return new Response(JSON.stringify({
                duplicate: true,
                message: dupCode ? `Member sudah terdaftar atas nama ${dupCode.nama}` : "Kode member sudah terdaftar",
                existing: dupCode || null
            }), { status: 409, headers: { "Content-Type": "application/json" } });
        }
        return new Response("Internal Server Error", { status: 500 });
    }
}
