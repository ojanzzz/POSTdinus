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

import { and, eq, inArray, sql } from "drizzle-orm";
import { global } from "../../../global";
import { check_image_type } from "../../../utils/utils";

export default async function(req: Request, token: string) {
    const user_info = await global.user_sessions.get(token);
    if (!token || !user_info) return new Response("Unauthorized", {status: 401});
    
    const db = global.database;
    const { roles, settings } = global.schema;
    const res_role = await db.select({ permission_level: roles.permission_level }).from(roles).where(eq(roles.id, user_info.role_id)).limit(1).then((r: any) => r[0]);
    if (!res_role) return new Response("Internal Server Error", {status: 500});

    if (!(
        res_role.permission_level & (
            global.permissions.ADMINISTRATOR
        )
    )) return new Response("0", {status: 403});
    
    const contentType = req.headers.get("content-type") || "";
    const rawBody = await req.text();

    let nama_toko: string | null = null;
    let deskripsi_toko: string | null = null;
    let alamat_toko: string | null = null;
    let telepon_toko: string | null = null;
    let logo: string | null = null;

    if (contentType.includes("application/json")) {
        try {
            const json = JSON.parse(rawBody);
            nama_toko = json.nama_toko ?? json.name ?? null;
            deskripsi_toko = json.deskripsi_toko ?? json.desc ?? null;
            alamat_toko = json.alamat_toko ?? json.address ?? null;
            telepon_toko = json.telepon_toko ?? json.phone_num ?? null;
            logo = json.logo ?? json.logo_toko ?? null;
        } catch {
            return new Response("Bad Request: Invalid JSON", { status: 400 });
        }
    } else {
        const user_input = new URLSearchParams(rawBody);
        nama_toko = user_input.get("nama_toko");
        deskripsi_toko = user_input.get("deskripsi_toko");
        alamat_toko = user_input.get("alamat_toko");
        telepon_toko = user_input.get("telepon_toko");
        logo = user_input.get("logo") ?? user_input.get("logo_toko");
    }

    const phoneRegex = /^[0-9+\-\s()]+$/;

    if (telepon_toko && !phoneRegex.test(telepon_toko.trim())) {
        return new Response("Bad Request", {
            status: 400
        });
    }

    const now = Date.now();

    await db
        .update(settings)
        .set({
            value: sql`
                CASE ${settings.key}
                    WHEN 'name' THEN ${nama_toko}
                    WHEN 'desc' THEN ${deskripsi_toko}
                    WHEN 'address' THEN ${alamat_toko}
                    WHEN 'phone_num' THEN ${telepon_toko}
                    ELSE ${settings.value}
                END
            `,
            modified_ms: now,
        })
        .where(
            and(
                eq(settings.section, "store"),
                inArray(settings.key, [
                    "name",
                    "desc",
                    "address",
                    "phone_num",
                ])
            )
        )
    .execute();

    let logo_val: string | undefined = undefined;

    if (logo !== null && logo !== undefined) {
        if (logo === "" || logo === "null") {
            logo_val = "";
        } else if (logo.startsWith("data:image/") || (!logo.startsWith("/") && !logo.startsWith("http"))) {
            let base64Data = logo;
            if (logo.includes(",")) {
                base64Data = logo.split(",")[1];
            }
            try {
                const img_buffer = Buffer.from(base64Data, "base64");
                const get_type = check_image_type(img_buffer) || "png";

                const fs = await import("fs/promises");
                await fs.mkdir("profile_img", { recursive: true });

                const file_path_img = `profile_img/store_logo_${now}.${get_type}`;
                await Bun.write(file_path_img, img_buffer);
                logo_val = `/${file_path_img}`;
            } catch (err) {
                console.error("Failed to write store logo:", err);
                return new Response("Failed to save logo", { status: 500 });
            }
        } else {
            logo_val = logo;
        }

        const [existingLogo] = await db
            .select({ id: settings.id, value: settings.value })
            .from(settings)
            .where(
                and(
                    eq(settings.section, "store"),
                    eq(settings.key, "logo")
                )
            )
            .limit(1);

        if (existingLogo) {
            await db
                .update(settings)
                .set({
                    value: logo_val,
                    modified_ms: now,
                })
                .where(eq(settings.id, existingLogo.id))
                .execute();
        } else {
            await db
                .insert(settings)
                .values({
                    section: "store",
                    key: "logo",
                    value: logo_val,
                    type: "string",
                    created_ms: now,
                    modified_ms: now,
                })
                .execute();
        }
    } else {
        const [existingLogo] = await db
            .select({ value: settings.value })
            .from(settings)
            .where(
                and(
                    eq(settings.section, "store"),
                    eq(settings.key, "logo")
                )
            )
            .limit(1);
        if (existingLogo) {
            logo_val = existingLogo.value || "";
        }
    }

    global.sse_clients.broadcast(JSON.stringify({
        type: 8,
        code: "UPDATE_TOKO_SETTING",
        data: {
            store: {
                name: nama_toko,
                description: deskripsi_toko,
                address: alamat_toko,
                no_phone: telepon_toko,
                logo: logo_val ?? ""
            }
        }
    }));

    return new Response(JSON.stringify({
        status: "success",
        logo: logo_val ?? ""
    }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
    });
}