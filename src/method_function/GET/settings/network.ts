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

import { user_session_interface } from "../../../user_session/user_session";
import { global } from "../../../global";
import { eq } from "drizzle-orm";
import os from "node:os";
import path from "node:path";
import { resolveLocalApkPath } from "../../../connect_page";

const APP_ROOT = path.resolve(import.meta.dir, "../../../..");

export interface NetworkInterfaceInfo {
    name: string;
    ip: string;
    family: string;
    mac: string;
    url: string;
    connect_url: string;
    apk_download_url: string;
    is_wifi: boolean;
    is_ethernet: boolean;
}

export default async function(req: Request, url: URL, user_info: user_session_interface) {
    const db = global.database;
    const { roles } = global.schema;
    const [res_role] = await db.select({ permission_level: roles.permission_level }).from(roles).where(eq(roles.id, user_info.role_id)).limit(1);
    if (!res_role) return new Response("Internal Server Error", { status: 500 });
    
    if (!(res_role.permission_level & global.permissions.ADMINISTRATOR)) {
        return new Response("0", { status: 403 });
    }

    const port = Number(Bun.env.APP_LISTEN_PORT || 80);
    const isTls = Bun.env.APP_USE_TLS === "1" || Bun.env.APP_USE_TLS === "true";
    const protocol = isTls ? "https" : "http";
    const portSuffix = (protocol === "http" && port === 80) || (protocol === "https" && port === 443) ? "" : `:${port}`;

    const nets = os.networkInterfaces();
    const interfaces: NetworkInterfaceInfo[] = [];

    for (const name of Object.keys(nets)) {
        const netList = nets[name];
        if (!netList) continue;

        for (const net of netList) {
            // Only IPv4 non-internal
            if (net.family === "IPv4" && !net.internal) {
                const lowerName = name.toLowerCase();
                const is_wifi = lowerName.includes("wi-fi") || lowerName.includes("wifi") || lowerName.includes("wlan") || lowerName.includes("wireless");
                const is_ethernet = lowerName.includes("ethernet") || lowerName.includes("eth") || lowerName.includes("lan");

                const baseUrl = `${protocol}://${net.address}${portSuffix}`;
                interfaces.push({
                    name,
                    ip: net.address,
                    family: net.family,
                    mac: net.mac,
                    url: baseUrl,
                    connect_url: `${baseUrl}/connect`,
                    apk_download_url: `${baseUrl}/download/android.apk`,
                    is_wifi,
                    is_ethernet
                });
            }
        }
    }

    // Sort so Wi-Fi and physical LAN appear first, virtual adapters last
    interfaces.sort((a, b) => {
        const aVirtual = a.name.toLowerCase().includes("vethernet") || a.name.toLowerCase().includes("virtual") || a.name.toLowerCase().includes("vmware") || a.name.toLowerCase().includes("vbox");
        const bVirtual = b.name.toLowerCase().includes("vethernet") || b.name.toLowerCase().includes("virtual") || b.name.toLowerCase().includes("vmware") || b.name.toLowerCase().includes("vbox");
        if (aVirtual && !bVirtual) return 1;
        if (!aVirtual && bVirtual) return -1;
        if (a.is_wifi && !b.is_wifi) return -1;
        if (!a.is_wifi && b.is_wifi) return 1;
        return 0;
    });

    const hostname = os.hostname();
    const firewallCmd = `netsh advfirewall firewall add rule name="POSTdinus Server" dir=in action=allow protocol=TCP localport=${port}`;
    const apkAvailableLocally = resolveLocalApkPath(APP_ROOT) !== null;

    return new Response(JSON.stringify({
        status: "ok",
        hostname,
        port,
        protocol,
        portSuffix,
        is_all_interfaces: true,
        apk_available_locally: apkAvailableLocally,
        primary_url: interfaces.length > 0 ? interfaces[0].url : `${protocol}://localhost${portSuffix}`,
        primary_connect_url: interfaces.length > 0 ? interfaces[0].connect_url : `${protocol}://localhost${portSuffix}/connect`,
        interfaces,
        firewall_command: firewallCmd
    }), {
        status: 200,
        headers: {
            "Content-Type": "application/json; charset=utf-8"
        }
    });
}
