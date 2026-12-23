/*
──────────────────────────────────────────────────────────────
                          POSTdinus
        Simple & Efficient Point of Sale (PoS) System

            Author      : Tdinus.com
            Copyright   : (C) 2026 Tdinus.com
            License     : POSTdinus License
──────────────────────────────────────────────────────────────
*/

/**
 * Menghitung CRC16-CCITT (0xFFFF, polynomial 0x1021)
 * Digunakan untuk standar EMVCo QRIS (Tag 63).
 */
export function calculateCRC16(data: string): string {
    let crc = 0xFFFF;
    for (let i = 0; i < data.length; i++) {
        crc ^= (data.charCodeAt(i) << 8);
        for (let j = 0; j < 8; j++) {
            if ((crc & 0x8000) !== 0) {
                crc = ((crc << 1) ^ 0x1021) & 0xFFFF;
            } else {
                crc = (crc << 1) & 0xFFFF;
            }
        }
    }
    return crc.toString(16).toUpperCase().padStart(4, "0");
}

/**
 * Helper parser untuk mengekstrak Nama Merchant (Tag 59) dari raw string QRIS.
 */
export function extractMerchantName(payload: string): string | null {
    if (!payload || typeof payload !== "string") return null;
    const cleanPayload = payload.trim();

    // 1. Coba parsing TLV formal EMVCo
    try {
        let i = 0;
        while (i < cleanPayload.length - 4) {
            const tag = cleanPayload.substring(i, i + 2);
            const len = parseInt(cleanPayload.substring(i + 2, i + 4), 10);
            if (isNaN(len) || len <= 0 || i + 4 + len > cleanPayload.length) break;
            const val = cleanPayload.substring(i + 4, i + 4 + len);
            if (tag === "59") {
                return val.trim();
            }
            i += 4 + len;
        }
    } catch {}

    // 2. Regex fallback jika ada variasi formatting TLV
    const match = cleanPayload.match(/(?:5802ID)?59(\d{2})([^]{1,99}?)(?:60\d{2}|61\d{2}|62\d{2}|6304)/);
    if (match) {
        const len = parseInt(match[1], 10);
        return match[2].substring(0, len).trim();
    }

    const fallbackMatch = cleanPayload.match(/59(\d{2})([A-Za-z0-9\s.,_\-&()\/]+)/);
    if (fallbackMatch) {
        const len = parseInt(fallbackMatch[1], 10);
        return fallbackMatch[2].substring(0, len).trim();
    }

    return null;
}

/**
 * Konversi QRIS Statis menjadi QRIS Dinamis secara offline dengan nominal transaksi (Standar EMVCo):
 * 1. Hapus 4 karakter CRC lama di akhir string (setelah '6304').
 * 2. Ubah '010211' (statis) menjadi '010212' (dinamis).
 * 3. Sisipkan Tag 54 (54 + 2 digit panjang nominal + nominal bulat) tepat sebelum '5802ID'.
 * 4. Hitung ulang CRC16-CCITT dan tempelkan 4 karakter hex uppercase di akhir.
 */
export function convertToDynamicQRIS(staticPayload: string, nominal: number): string {
    if (!staticPayload || typeof staticPayload !== "string") {
        throw new Error("Payload QRIS tidak valid.");
    }

    let payload = staticPayload.trim();

    // Validasi dasar EMVCo QRIS (harus diawali 000201)
    if (!payload.startsWith("000201")) {
        throw new Error("Format QRIS tidak valid: Harus diawali '000201'.");
    }

    // 1. Hapus 4 karakter CRC lama di akhir string jika ada Tag 6304
    const crcIdx = payload.lastIndexOf("6304");
    if (crcIdx !== -1) {
        payload = payload.substring(0, crcIdx + 4);
    } else if (payload.length >= 4) {
        payload = payload.slice(0, -4);
    }

    // 2. Ubah 010211 (statis) menjadi 010212 (dinamis)
    if (payload.includes("010211")) {
        payload = payload.replace("010211", "010212");
    }

    // 3. Buat Tag 54 untuk nominal
    const roundedNominal = Math.round(nominal);
    const nominalStr = roundedNominal.toString();
    const lenStr = nominalStr.length.toString().padStart(2, "0");
    const tag54 = `54${lenStr}${nominalStr}`;

    // Bersihkan Tag 54 lama jika ada sebelum Tag 58
    payload = payload.replace(/54\d{2}\d+?(?=5802ID)/, "");

    // Sisipkan Tag 54 tepat sebelum 5802ID (atau sebelum 6304 jika 5802ID tidak ada)
    if (payload.includes("5802ID")) {
        payload = payload.replace("5802ID", `${tag54}5802ID`);
    } else if (payload.includes("6304")) {
        payload = payload.replace("6304", `${tag54}6304`);
    } else {
        payload = `${payload}${tag54}6304`;
    }

    // Pastikan berakhiran 6304 sebelum kalkulasi CRC
    if (!payload.endsWith("6304")) {
        payload = `${payload}6304`;
    }

    // 4. Hitung ulang CRC16-CCITT dan tempelkan 4 karakter hex uppercase di akhir
    const crc = calculateCRC16(payload);
    return `${payload}${crc}`;
}
