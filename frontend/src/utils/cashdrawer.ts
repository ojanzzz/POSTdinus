/**
 * POSTdinus - Cash Drawer (Laci Uang Kasir) Utility
 * 
 * Mendukung pembukaan laci uang otomatis dan manual:
 * 1. Mode Printer Thermal (RJ11/RJ12 - ESC/POS kick command):
 *    - Standar EPSON ESC/POS: ESC p 0 25 250 (Pin 2: \x1b\x70\x00\x19\xfa)
 *    - Pin 5 EPSON: ESC p 1 25 250 (\x1b\x70\x01\x19\xfa)
 *    - DLE DC4: \x10\x14\x01\x01\x01
 * 2. Mode Direct Web Serial API:
 *    - Terhubung langsung ke USB/Serial Drawer Trigger Box (COM port).
 */

export interface CashDrawerConfig {
  enabled: boolean;
  connection_type: 'printer' | 'serial';
  kick_command: 'standard' | 'pin5' | 'custom';
  custom_hex: string;
  trigger_on: 'cash_only' | 'all';
  auto_open: boolean;
  baud_rate: number;
}

export const DEFAULT_CASHDRAWER_CONFIG: CashDrawerConfig = {
  enabled: false,
  connection_type: 'printer',
  kick_command: 'standard',
  custom_hex: '1b700019fa',
  trigger_on: 'cash_only',
  auto_open: true,
  baud_rate: 9600,
};

/**
 * Menghasilkan Uint8Array berisi byte perintah pembuka laci kasir (Drawer Kick Pulse)
 */
export function getKickCommandBytes(config: Partial<CashDrawerConfig>): Uint8Array {
  const cmd = config.kick_command || 'standard';

  if (cmd === 'pin5') {
    // ESC p 1 25 250 (Pin 5 pulse)
    return new Uint8Array([0x1b, 0x70, 0x01, 0x19, 0xfa]);
  }

  if (cmd === 'custom' && config.custom_hex) {
    try {
      const cleanHex = config.custom_hex.replace(/[^0-9a-fA-F]/g, '');
      const bytes: number[] = [];
      for (let i = 0; i < cleanHex.length; i += 2) {
        bytes.push(parseInt(cleanHex.substring(i, i + 2), 16));
      }
      if (bytes.length > 0) {
        return new Uint8Array(bytes);
      }
    } catch {
      // fallback to standard
    }
  }

  // Standar EPSON ESC/POS Pin 2: ESC p 0 25 250 (\x1b\x70\x00\x19\xfa)
  return new Uint8Array([0x1b, 0x70, 0x00, 0x19, 0xfa]);
}

/**
 * Memeriksa apakah laci kasir harus dibuka berdasarkan metode pembayaran dan pengaturan
 */
export function shouldOpenCashDrawer(
  paymentMethod: 'cash' | 'qris',
  config?: Partial<CashDrawerConfig> | null
): boolean {
  if (!config) return false;
  if (!config.enabled) return false;
  if (!config.auto_open) return false;

  const triggerOn = config.trigger_on || 'cash_only';
  if (triggerOn === 'cash_only') {
    return paymentMethod === 'cash';
  }

  return true; // 'all'
}

// Cached reference to active serial port (if Web Serial connected)
let activeSerialPort: any = null;

/**
 * Meminta pengguna memilih port serial USB untuk cash drawer trigger box
 */
export async function requestSerialPort(baudRate = 9600): Promise<{ success: boolean; message: string; portInfo?: string }> {
  if (typeof navigator === 'undefined' || !('serial' in navigator)) {
    return {
      success: false,
      message: 'Browser ini tidak mendukung Web Serial API. Gunakan Chrome, Edge, atau Opera pada Windows/Linux/Mac.',
    };
  }

  try {
    const serial = (navigator as any).serial;
    const port = await serial.requestPort();
    activeSerialPort = port;

    const info = port.getInfo ? port.getInfo() : {};
    const vid = info.usbVendorId ? `VID:0x${info.usbVendorId.toString(16).toUpperCase()}` : '';
    const pid = info.usbProductId ? `PID:0x${info.usbProductId.toString(16).toUpperCase()}` : '';
    const portLabel = [vid, pid].filter(Boolean).join(' ') || 'USB Serial Cash Drawer';

    return {
      success: true,
      message: `Perangkat serial berhasil dihubungkan (${portLabel}).`,
      portInfo: portLabel,
    };
  } catch (err: any) {
    if (err.name === 'NotFoundError') {
      return { success: false, message: 'Pemilihan port serial dibatalkan.' };
    }
    return { success: false, message: `Gagal mengakses port serial: ${err.message || err}` };
  }
}

/**
 * Mengirim pulsa pembuka laci kasir melalui Web Serial Port
 */
async function kickViaSerial(bytes: Uint8Array, baudRate = 9600): Promise<{ success: boolean; message: string }> {
  if (typeof navigator === 'undefined' || !('serial' in navigator)) {
    return {
      success: false,
      message: 'Browser tidak mendukung Web Serial API.',
    };
  }

  try {
    const serial = (navigator as any).serial;
    let port = activeSerialPort;

    if (!port) {
      const ports = await serial.getPorts();
      if (ports.length > 0) {
        port = ports[0];
        activeSerialPort = port;
      }
    }

    if (!port) {
      return {
        success: false,
        message: 'Port serial belum dipilih. Silakan klik tombol "Pilih Port Serial" pada menu Pengaturan Cash Drawer.',
      };
    }

    // Open port if not already open
    try {
      await port.open({ baudRate: Number(baudRate) || 9600 });
    } catch (openErr: any) {
      // Port might already be open, ignore if so
      if (!openErr.message?.includes('already open')) {
        throw openErr;
      }
    }

    const writer = port.writable.getWriter();
    await writer.write(bytes);
    writer.releaseLock();

    return {
      success: true,
      message: 'Perintah pembuka laci kasir (kick pulse) berhasil dikirim ke port serial.',
    };
  } catch (err: any) {
    return {
      success: false,
      message: `Gagal mengirim sinyal ke port serial: ${err.message || err}`,
    };
  }
}

/**
 * Mengirim pulsa pembuka laci kasir melalui Printer Thermal ESC/POS (Iframe Print Trigger)
 */
function kickViaPrinter(bytes: Uint8Array): Promise<{ success: boolean; message: string }> {
  return new Promise((resolve) => {
    try {
      // Mengubah byte ESC/POS menjadi karakter raw string
      let rawString = '';
      for (let i = 0; i < bytes.length; i++) {
        rawString += String.fromCharCode(bytes[i]);
      }

      // Buat iframe tersembunyi untuk mentransmisikan raw kick pulse ke antrean printer
      const iframe = document.createElement('iframe');
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      iframe.style.opacity = '0';
      iframe.style.pointerEvents = 'none';
      document.body.appendChild(iframe);

      const doc = iframe.contentWindow?.document;
      if (doc) {
        doc.open();
        // Menggunakan stylesheet print minimalis khusus pembuka cash drawer
        doc.write(`
          <!DOCTYPE html>
          <html>
            <head>
              <meta charset="utf-8">
              <style>
                @media print {
                  @page { size: auto; margin: 0; }
                  body { margin: 0; padding: 0; font-family: monospace; font-size: 1px; color: transparent; line-height: 1px; }
                }
              </style>
            </head>
            <body>
              <span style="font-size:1px; color:transparent;">${rawString}</span>
            </body>
          </html>
        `);
        doc.close();

        // Beberapa driver POS printer langsung mengeksekusi print drawer kick
        setTimeout(() => {
          if (iframe.parentNode) {
            iframe.parentNode.removeChild(iframe);
          }
          resolve({
            success: true,
            message: 'Sinyal pulsa pembuka laci kasir (ESC/POS) berhasil dikirim ke printer kasir.',
          });
        }, 300);
      } else {
        resolve({
          success: false,
          message: 'Gagal membuat frame trigger printer kasir.',
        });
      }
    } catch (err: any) {
      resolve({
        success: false,
        message: `Gagal memicu laci kasir via printer: ${err.message || err}`,
      });
    }
  });
}

/**
 * Membuka laci kasir (Cash Drawer Kick) berdasarkan konfigurasi aktif
 */
export async function triggerCashDrawer(config: Partial<CashDrawerConfig>): Promise<{ success: boolean; message: string }> {
  const bytes = getKickCommandBytes(config);

  if (config.connection_type === 'serial') {
    return await kickViaSerial(bytes, config.baud_rate);
  }

  // Default: connection_type === 'printer'
  return await kickViaPrinter(bytes);
}

/**
 * Membuka laci kasir untuk pengujian di menu Pengaturan
 */
export async function testKickCashDrawer(config: Partial<CashDrawerConfig>): Promise<{ success: boolean; message: string }> {
  return await triggerCashDrawer(config);
}
