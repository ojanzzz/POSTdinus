/*
──────────────────────────────────────────────────────────────
                          POSTdinus
        Simple & Efficient Point of Sale (PoS) System

            Author      : Tdinus.com
            Copyright   : (C) 2026 Tdinus.com
            License     : POSTdinus License
──────────────────────────────────────────────────────────────
*/

import { user_session_interface } from "../../user_session/user_session";
import { global } from "../../global";
import { and, eq, inArray } from "drizzle-orm";

export default async function(req: Request, url: URL, user_info: user_session_interface) {
    const db = global.database;
    const { settings } = global.schema;

    const toko_settings = await db
        .select({
            key: settings.key,
            value: settings.value,
        })
        .from(settings)
        .where(
            and(
                eq(settings.section, "store"),
                inArray(settings.key, [
                    "name",
                    "desc",
                    "address",
                    "phone_num",
                    "logo",
                ])
            )
        );

    const store = Object.fromEntries(
        toko_settings.map((item: { key: string; value: string }) => [item.key, item.value])
    );

    const qris_settings = await db
        .select({
            key: settings.key,
            value: settings.value,
        })
        .from(settings)
        .where(eq(settings.section, "qris"));

    const qrisKv = Object.fromEntries(
        qris_settings.map((item: { key: string; value: string }) => [item.key, item.value])
    );

    const qris = {
        qris_enabled: qrisKv.enabled === "true" || qrisKv.qris_enabled === "true",
        qris_payload: qrisKv.payload ?? qrisKv.qris_payload ?? "",
        qris_merchant_name: qrisKv.merchant_name ?? qrisKv.qris_merchant_name ?? "",
        qris_mode: qrisKv.mode ?? qrisKv.qris_mode ?? "dynamic",
    };

    const cashdrawer_settings = await db
        .select({
            key: settings.key,
            value: settings.value,
        })
        .from(settings)
        .where(eq(settings.section, "cashdrawer"));

    const cdKv = Object.fromEntries(
        cashdrawer_settings.map((item: { key: string; value: string }) => [item.key, item.value])
    );

    const cashdrawer = {
        enabled: cdKv.enabled === "true",
        connection_type: cdKv.connection_type || "printer",
        kick_command: cdKv.kick_command || "standard",
        custom_hex: cdKv.custom_hex || "1b700019fa",
        trigger_on: cdKv.trigger_on || "cash_only",
        auto_open: cdKv.auto_open !== "false",
        baud_rate: Number(cdKv.baud_rate) || 9600,
    };

    const supSettings = await db
        .select({
            key: settings.key,
            value: settings.value,
        })
        .from(settings)
        .where(eq(settings.section, "supervisor"));

    const supKv = Object.fromEntries(
        supSettings.map((item: { key: string; value: string }) => [item.key, item.value])
    );

    const supervisor = {
        pin_enabled: supKv.pin_enabled === "true",
        pin_threshold: Number(supKv.pin_threshold) || 50000,
    };

    const memSettings = await db
        .select({ key: settings.key, value: settings.value })
        .from(settings)
        .where(eq(settings.section, "member"));
    const memKv = Object.fromEntries(memSettings.map((item: { key: string; value: string }) => [item.key, item.value]));
    const member = {
        poin_enabled: memKv.poin_enabled !== "false",
        poin_per_rupiah: Number(memKv.poin_per_rupiah) || 10000,
        nilai_tukar_poin: Number(memKv.nilai_tukar_poin) || 500,
    };

    return new Response(JSON.stringify({ store, qris, cashdrawer, supervisor, member }), {
        status: 200,
        headers: {
            "Content-Type": "application/json"
        }
    });
}
