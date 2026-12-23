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

import type { DatabaseType, MigrationDb, MigrationSchema } from "../../../src/database/migrate";

export default async function(db: MigrationDb, dbType: DatabaseType) {
    const schema = (await import(`../../../src/database/schema/${dbType}`)) as MigrationSchema;
    const now = Date.now();

    try {
        await db.insert(schema.settings).values([
            {
                section: "qris",
                key: "enabled",
                value: "false",
                type: "boolean",
                created_ms: now,
                modified_ms: now
            },
            {
                section: "qris",
                key: "payload",
                value: "",
                type: "string",
                created_ms: now,
                modified_ms: now
            },
            {
                section: "qris",
                key: "merchant_name",
                value: "",
                type: "string",
                created_ms: now,
                modified_ms: now
            },
            {
                section: "qris",
                key: "mode",
                value: "dynamic",
                type: "string",
                created_ms: now,
                modified_ms: now
            }
        ]);
    } catch (e) {
        // Abaikan jika sudah ada
    }
}
