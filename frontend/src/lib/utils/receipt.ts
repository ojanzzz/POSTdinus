import { formatRupiah, formatNumber, formatDateTime } from './format';
import DOMPurify from 'dompurify';
import type { ReceiptData } from '../components/pos/PaymentModal.svelte';

export interface StoreInfo {
  name?: string | null;
  desc?: string | null;
  address?: string | null;
  phone_num?: string | null;
  logo?: string | null;
}

export interface ReceiptOptions {
  compact_mode?: boolean;
  paper_width?: '58mm' | '80mm';
}

export interface TemplateVariable {
  key: string;
  label: string;
  example: string;
  category: 'toko' | 'transaksi' | 'produk' | 'pembayaran';
}

export const TEMPLATE_VARIABLES: TemplateVariable[] = [
  // Toko
  { key: '{{logo}}', label: 'Logo Toko (Gambar)', example: '<img src="..." class="receipt-logo" />', category: 'toko' },
  { key: '{{nama_toko}}', label: 'Nama Toko / Usaha', example: 'EXAMPLE MART', category: 'toko' },
  { key: '{{deskripsi_toko}}', label: 'Deskripsi / Slogan', example: 'Sahabat Belanja Hemat', category: 'toko' },
  { key: '{{alamat_toko}}', label: 'Alamat Lengkap Toko', example: 'Jl. Example No. 1, Jakarta', category: 'toko' },
  { key: '{{telepon_toko}}', label: 'Nomor Telepon / WA', example: '0812-3456-7890', category: 'toko' },

  // Transaksi
  { key: '{{no_struk}}', label: 'Nomor Struk / Nota', example: `TRX-${Date.now()}`, category: 'transaksi' },
  { key: '{{tanggal}}', label: 'Tanggal & Jam Transaksi', example: '19-07-2026 14:32:08', category: 'transaksi' },
  { key: '{{kasir}}', label: 'Nama Kasir yang Bertugas', example: 'John Doe', category: 'transaksi' },

  // Produk
  { key: '{{daftar_barang}}', label: 'Daftar Item / Produk (HTML Table)', example: 'Tabel daftar item belanjaan', category: 'produk' },
  { key: '{{total_barang}}', label: 'Total Jumlah Barang', example: '7 item', category: 'produk' },

  // Pembayaran
  { key: '{{total_belanja}}', label: 'Total Pembayaran', example: 'Rp172.000,00', category: 'pembayaran' },
  { key: '{{payment_method}}', label: 'Metode Pembayaran (Tunai / QRIS)', example: 'Tunai', category: 'pembayaran' },
  { key: '{{tunai}}', label: 'Jumlah Uang Tunai', example: 'Rp200.000,00', category: 'pembayaran' },
  { key: '{{kembalian}}', label: 'Jumlah Uang Kembalian', example: 'Rp28.000,00', category: 'pembayaran' },
];

export const RECEIPT_PRESETS = [
  {
    id: 'common_struk',
    name: 'Struk Rinci & Lengkap',
    description: 'Format struk ritel lengkap dengan pembagian baris, tabel item dinamis, dan header rapi.',
    template: `<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Struk Belanja</title>
    <style>
        * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
        }

        body {
            background: #ffffff;
            color: #000000;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
            display: flex;
            justify-content: center;
            padding: 8px;
        }

        .receipt {
            background: white;
            color: black;
            width: 100%;
            max-width: 330px;
            font-size: 12px;
            line-height: 1.4;
            word-break: break-word;
            overflow-wrap: anywhere;
        }

        @media print {
            @page {
                margin: 0;
                size: auto;
            }
            body {
                padding: 0;
                background: white;
                -webkit-print-color-adjust: exact;
                print-color-adjust: exact;
            }
            .receipt {
                width: 100% !important;
                max-width: 100% !important;
                padding: 0;
                margin: 0;
            }
        }

        .store-name {
            text-align: center;
            font-size: 16px;
            font-weight: bold;
            letter-spacing: 0.5px;
            margin-bottom: 2px;
            text-transform: uppercase;
        }
        .store-tagline {
            text-align: center;
            font-size: 10px;
            margin-bottom: 4px;
            color: #333;
        }
        .store-info {
            text-align: center;
            font-size: 10px;
            line-height: 1.3;
            margin-bottom: 4px;
        }

        .divider {
            border: none;
            border-top: 1px dashed black;
            margin: 6px 0;
        }
        .divider-dot {
            border: none;
            border-top: 1px dotted black;
            margin: 6px 0;
        }

        .row {
            display: flex;
            justify-content: space-between;
            font-size: 11px;
            margin: 2px 0;
        }
        .label {
            white-space: nowrap;
        }
        .value {
            text-align: right;
            font-weight: 500;
        }

        .item-list {
            width: 100%;
            margin: 4px 0;
        }
        .item-header {
            display: flex;
            justify-content: space-between;
            font-size: 11px;
            font-weight: bold;
            border-bottom: 1px solid black;
            padding-bottom: 2px;
            margin-bottom: 4px;
            gap: 4px;
        }
        .item-header .item-name {
            flex: 1;
            min-width: 0;
        }
        .item-header .item-qty {
            width: 24px;
            text-align: center;
            flex-shrink: 0;
        }
        .item-header .item-price {
            width: 66px;
            text-align: right;
            flex-shrink: 0;
        }
        .item-header .item-total {
            width: 72px;
            text-align: right;
            flex-shrink: 0;
        }
        .item {
            display: flex;
            justify-content: space-between;
            align-items: flex-start;
            font-size: 11px;
            line-height: 1.35;
            margin-bottom: 4px;
            gap: 4px;
        }
        .item-name {
            flex: 1;
            min-width: 0;
            word-break: break-word;
            overflow-wrap: anywhere;
            white-space: normal;
        }
        .item-qty {
            width: 24px;
            text-align: center;
            white-space: nowrap;
            flex-shrink: 0;
        }
        .item-price {
            width: 66px;
            text-align: right;
            white-space: nowrap;
            flex-shrink: 0;
        }
        .item-total {
            width: 72px;
            text-align: right;
            font-weight: bold;
            white-space: nowrap;
            flex-shrink: 0;
        }

        .summary, .payment {
            font-size: 11px;
        }
        .total-row {
            font-weight: bold;
            font-size: 13px;
            border-top: 1.5px solid black;
            padding-top: 4px;
            margin-top: 4px;
        }
        .change {
            font-weight: bold;
            font-size: 12px;
        }

        .footer {
            text-align: center;
            font-size: 10px;
            line-height: 1.4;
            margin-top: 8px;
        }
        .thank-you {
            font-weight: bold;
            font-size: 11px;
            margin-bottom: 3px;
        }
    </style>
</head>
<body>

    <div class="receipt">

        <!-- TOKO -->
        {{logo}}
        <div class="store-name">{{nama_toko}}</div>
        <div class="store-tagline">{{deskripsi_toko}}</div>
        <div class="store-info">
            {{alamat_toko}}<br>
            Telp: {{telepon_toko}}
        </div>

        <hr class="divider-dot">

        <!-- META TRANSAKSI -->
        <div class="row"><span class="label">No. Struk</span><span class="value">{{no_struk}}</span></div>
        <div class="row"><span class="label">Tgl / Jam</span><span class="value">{{tanggal}}</span></div>
        <div class="row"><span class="label">Kasir</span><span class="value">{{kasir}}</span></div>

        <hr class="divider">

        <!-- DAFTAR ITEM -->
        <div class="item-list">
            <div class="item-header">
                <span class="item-name">Nama Barang</span>
                <span class="item-qty">Qty</span>
                <span class="item-price">Harga</span>
                <span class="item-total">Total</span>
            </div>
            {{daftar_barang}}
        </div>

        <hr class="divider">

        <!-- RINGKASAN -->
        <div class="summary">
            <div class="row"><span class="label">Total Item</span><span class="value">{{total_barang}}</span></div>
            <div class="row total-row"><span class="label">TOTAL</span><span class="value">{{total_belanja}}</span></div>
        </div>

        <hr class="divider-dot">

        <!-- PEMBAYARAN -->
        <div class="payment">
            <div class="row"><span class="label">Tunai</span><span class="value">{{tunai}}</span></div>
            <div class="row change"><span class="label">Kembali</span><span class="value">{{kembalian}}</span></div>
        </div>

        <hr class="divider-dot">

        <!-- FOOTER -->
        <div class="footer">
            <div class="thank-you">*** TERIMA KASIH ***</div>
            <div>
                Barang yang sudah dibeli tidak dapat ditukar / dikembalikan.<br>
                Simpan struk ini sebagai bukti pembayaran sah.
            </div>
        </div>

    </div>

</body>
</html>`
  },
  {
    id: 'modern',
    name: 'Modern & Bersih 80mm',
    description: 'Format lebar 80mm yang rapi dengan typography jelas dan tabel tegas.',
    template: `<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <title>Struk 80mm</title>
    <style>
      * { margin: 0; padding: 0; box-sizing: border-box; }
      body {
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        background: #fff;
        color: #111;
        display: flex;
        justify-content: center;
        padding: 12px;
      }
      .receipt {
        width: 100%;
        max-width: 380px;
        font-size: 12px;
        line-height: 1.5;
        word-break: break-word;
        overflow-wrap: anywhere;
      }
      .header { text-align: center; padding-bottom: 10px; border-bottom: 2px solid #222; }
      .header h2 { font-size: 18px; font-weight: 800; text-transform: uppercase; }
      .meta { display: flex; justify-content: space-between; font-size: 11px; margin: 8px 0; color: #333; }
      .items-table { width: 100%; margin: 8px 0; border-top: 1px solid #ddd; border-bottom: 1px solid #ddd; padding: 6px 0; }
      .totals { font-size: 12px; line-height: 1.6; }
      .totals .grand-total { font-size: 15px; font-weight: 800; border-top: 2px solid #222; padding-top: 4px; margin-top: 4px; }
      .footer { text-align: center; margin-top: 12px; padding-top: 8px; border-top: 1px dashed #ccc; font-size: 10px; color: #555; }
    </style>
</head>
<body>
  <div class="receipt">
    <div class="header">
      {{logo}}
      <h2>{{nama_toko}}</h2>
      <p style="font-size: 11px; color: #555;">{{deskripsi_toko}}</p>
      <p style="font-size: 10px; color: #777;">{{alamat_toko}} • {{telepon_toko}}</p>
    </div>

    <div class="meta">
      <div>
        <div>Nota: <b>{{no_struk}}</b></div>
        <div>Kasir: {{kasir}}</div>
      </div>
      <div style="text-align: right;">
        <div>{{tanggal}}</div>
      </div>
    </div>

    <div class="items-table">
      {{daftar_barang}}
    </div>

    <div class="totals">
      <div style="display: flex; justify-content: space-between; color: #555;">
        <span>Jumlah Item</span>
        <span>{{total_barang}}</span>
      </div>
      <div class="grand-total" style="display: flex; justify-content: space-between;">
        <span>TOTAL</span>
        <span>{{total_belanja}}</span>
      </div>
      <div style="display: flex; justify-content: space-between; color: #333;">
        <span>Tunai</span>
        <span>{{tunai}}</span>
      </div>
      <div style="display: flex; justify-content: space-between; color: #333;">
        <span>Kembalian</span>
        <span>{{kembalian}}</span>
      </div>
    </div>

    <div class="footer">
      <p style="font-weight: 700; color: #222;">Terima Kasih Atas Kunjungan Anda!</p>
      <p style="margin-top: 2px;">Simpan struk ini sebagai bukti transaksi sah.</p>
    </div>
  </div>
</body>
</html>`
  },
  {
    id: 'minimal',
    name: 'Minimalis Ringkas',
    description: 'Format hemat kertas thermal untuk operasional kasir cepat.',
    template: `<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <style>
      * { margin: 0; padding: 0; box-sizing: border-box; }
      body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background: #fff; color: #000; font-size: 11px; line-height: 1.3; display: flex; justify-content: center; padding: 4px; }
      .receipt { width: 100%; max-width: 280px; word-break: break-word; overflow-wrap: anywhere; }
    </style>
</head>
<body>
  <div class="receipt">
    <div style="text-align: center; margin-bottom: 4px;">
      {{logo}}
      <b style="font-size: 13px;">{{nama_toko}}</b>
      <div style="font-size: 10px;">{{telepon_toko}}</div>
    </div>
    <div style="border-bottom: 1px dashed #000; margin-bottom: 4px;"></div>
    <div style="display: flex; justify-content: space-between; font-size: 10px;">
      <span>{{no_struk}}</span>
      <span>{{tanggal}}</span>
    </div>
    <div style="border-bottom: 1px dashed #000; margin: 4px 0;"></div>
    {{daftar_barang}}
    <div style="border-bottom: 1px dashed #000; margin: 4px 0;"></div>
    <div style="display: flex; justify-content: space-between; font-weight: bold; font-size: 12px;">
      <span>TOTAL:</span>
      <span>{{total_belanja}}</span>
    </div>
    <div style="display: flex; justify-content: space-between; font-size: 10px; margin-top: 2px;">
      <span>TUNAI / KEMBALI:</span>
      <span>{{tunai}} / {{kembalian}}</span>
    </div>
    <div style="text-align: center; margin-top: 6px; font-size: 10px;">
      -- TERIMA KASIH --
    </div>
  </div>
</body>
</html>`
  },
  {
    id: 'compact_thermal',
    name: 'Hemat Kertas (58mm Compact)',
    description: 'Sangat ringkas untuk hemat kertas thermal tanpa spasi berlebih',
    template: `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <style>
    @page { margin: 0; size: 58mm auto; }
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: 'Courier New', monospace; background: #fff; color: #000; display: flex; justify-content: center; }
    .receipt { width: 58mm; max-width: 100%; padding: 2mm 1.5mm; font-size: 10px; line-height: 1.15; }
    .c { text-align: center; }
    .b { font-weight: bold; }
    .line { border-top: 1px dashed #000; margin: 3px 0; }
    .row { display: flex; justify-content: space-between; font-size: 10px; line-height: 1.2; }
    .receipt-logo { max-height: 32px !important; margin-bottom: 2px !important; }
  </style>
</head>
<body>
  <div class="receipt">
    <div class="c b" style="font-size: 12px;">{{nama_toko}}</div>
    <div class="c" style="font-size: 9px;">{{alamat_toko}} {{telepon_toko}}</div>
    <div class="line"></div>
    <div class="row"><span>{{no_struk}}</span><span>{{tanggal}}</span></div>
    <div class="row"><span>Kasir: {{kasir}}</span><span>{{payment_method}}</span></div>
    <div class="line"></div>
    <div>{{daftar_barang}}</div>
    <div class="line"></div>
    <div class="row b" style="font-size: 11px;"><span>TOTAL ({{total_barang}})</span><span>{{total_belanja}}</span></div>
    <div class="row"><span>Bayar / Kembali</span><span>{{tunai}} / {{kembalian}}</span></div>
    <div class="c" style="margin-top: 4px; font-size: 9px;">Terima Kasih</div>
  </div>
</body>
</html>`
  }
];

export function escapeHtml(str: unknown): string {
  if (str === null || str === undefined) return '';
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function sanitizeReceiptHtml(htmlContent: string): string {
  if (!htmlContent || typeof htmlContent !== 'string') return '';
  if (typeof window === 'undefined') return htmlContent;

  const purifier = typeof (DOMPurify as any)?.sanitize === 'function'
    ? DOMPurify
    : (typeof DOMPurify === 'function' ? (DOMPurify as any)(window) : null);

  if (!purifier || typeof purifier.sanitize !== 'function') {
    return htmlContent;
  }

  return purifier.sanitize(htmlContent, {
    WHOLE_DOCUMENT: true,
    ALLOWED_TAGS: [
      'html', 'head', 'body', 'title', 'meta', 'style',
      'div', 'span', 'p', 'b', 'strong', 'i', 'em', 'u', 's',
      'table', 'thead', 'tbody', 'tfoot', 'tr', 'td', 'th',
      'hr', 'br', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
      'small', 'pre', 'center', 'section', 'header', 'footer', 'img'
    ],
    ALLOWED_ATTR: [
      'class', 'id', 'style', 'width', 'height', 'align',
      'colspan', 'rowspan', 'border', 'cellpadding', 'cellspacing',
      'lang', 'dir', 'charset', 'name', 'content', 'src', 'alt'
    ],
    FORBID_TAGS: ['script', 'iframe', 'object', 'embed', 'form', 'input', 'textarea', 'button', 'select', 'base', 'link', 'audio', 'video', 'canvas', 'svg', 'math'],
    FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'onfocus', 'onblur', 'onkeydown', 'onkeyup', 'href', 'action', 'data', 'formaction'],
    ALLOW_DATA_ATTR: false,
  });
}

export function generateItemsHtml(
  items: Array<{ nama_barang: string; harga_jual: number; jumlah_barang: number; satuan?: string; diskon_item?: number }>,
  options?: ReceiptOptions
): string {
  if (!items || items.length === 0) {
    return `<div style="color: #888; text-align: center; padding: 4px 0; font-size: 11px;">(Tidak ada item)</div>`;
  }

  const compact = Boolean(options?.compact_mode);
  const itemMargin = compact ? '3px' : '5px';
  const nameFontSize = compact ? '10px' : '11px';
  const metaFontSize = compact ? '9.5px' : '10.5px';
  const lineHeight = compact ? '1.2' : '1.3';
  const discFontSize = compact ? '9px' : '10px';

  return items
    .map((item) => {
      const subtotal = Math.max(0, Math.round(item.harga_jual * item.jumlah_barang) - (item.diskon_item || 0));
      const safeName = escapeHtml(item.nama_barang);
      const unitLabel = item.satuan && item.satuan !== 'pcs' ? ` ${escapeHtml(item.satuan)}` : '';
      const discNote =
        item.diskon_item && item.diskon_item > 0
          ? `<div style="font-size: ${discFontSize}; color: #444; line-height: 1.2;">Diskon: -${formatRupiah(item.diskon_item)}</div>`
          : '';
      return `<div class="item-block" style="margin-bottom: ${itemMargin};">
        <div class="item-name" style="font-size: ${nameFontSize}; font-weight: 600; line-height: ${lineHeight}; word-break: normal; overflow-wrap: break-word;">${safeName}</div>
        <div class="item" style="display: flex; justify-content: space-between; align-items: baseline; gap: 8px; font-size: ${metaFontSize}; line-height: ${lineHeight}; font-variant-numeric: tabular-nums;">
          <span class="item-qty-price" style="color: #333; white-space: nowrap;">${formatNumber(item.jumlah_barang)}${unitLabel} &times; ${formatRupiah(item.harga_jual)}</span>
          <span class="item-total" style="font-weight: bold; white-space: nowrap; text-align: right;">${formatRupiah(subtotal)}</span>
        </div>
        ${discNote}
      </div>`;
    })
    .join('');
}

function formatPaymentMethodLabel(data?: Partial<ReceiptData> | null): string {
  const pm = data?.paymentMethod;
  if (pm === 'qris') return 'QRIS';
  if (pm === 'debit') {
    const bank = data?.paymentDetails?.methods?.[0]?.bank;
    return bank ? `Kartu Debit (${bank})` : 'Kartu Debit';
  }
  if (pm === 'kredit') {
    const bank = data?.paymentDetails?.methods?.[0]?.bank;
    return bank ? `Kartu Kredit (${bank})` : 'Kartu Kredit';
  }
  if (pm === 'split' && data?.paymentDetails?.methods) {
    return data.paymentDetails.methods
      .map((m) => `${m.method.toUpperCase()} ${formatRupiah(m.amount)}`)
      .join(' + ');
  }
  return 'Tunai';
}

export function renderReceiptHtml(
  template: string | null | undefined,
  data?: Partial<ReceiptData> | null,
  storeInfo?: StoreInfo | null,
  options?: ReceiptOptions
): string {
  let content = template && template.trim() ? template : RECEIPT_PRESETS[0].template;
  const paperWidth = options?.paper_width === '80mm' ? '80mm' : '58mm';
  const compactMode = Boolean(options?.compact_mode);

  const namaToko = escapeHtml(storeInfo?.name?.trim() || 'EXAMPLE MART');
  const descToko = escapeHtml(storeInfo?.desc?.trim() || '');
  const alamatToko = escapeHtml(storeInfo?.address?.trim() || '');
  const telpToko = escapeHtml(storeInfo?.phone_num?.trim() || '');

  const noStruk = escapeHtml(data?.receiptNo || 'TRX-20260719-004281');
  const tanggal = escapeHtml(data?.timestamp ? formatDateTime(data.timestamp) : formatDateTime(Date.now()));
  const kasir = escapeHtml(data?.cashierName || 'Kasir Utama');
  const totalBarang = escapeHtml(data?.totalItems !== undefined ? `${formatNumber(data.totalItems)} item` : '7 item');
  const totalBelanja = escapeHtml(data?.totalAmount !== undefined ? formatRupiah(data.totalAmount) : 'Rp 172.000');
  const paymentMethod = escapeHtml(formatPaymentMethodLabel(data));
  const tunai = escapeHtml(data?.cashPaid !== undefined ? formatRupiah(data.cashPaid) : 'Rp 200.000');
  const kembalian = escapeHtml(data?.changeAmount !== undefined ? formatRupiah(data.changeAmount) : 'Rp 28.000');

  const dummyItems = [
    { nama_barang: 'Indomie Goreng Rasa Ayam Geprek Sambal Korek Pedas Nampol Limited Edition', harga_jual: 3500, jumlah_barang: 2 },
    { nama_barang: 'Telur Ayam 1kg', harga_jual: 28000, jumlah_barang: 1 },
    { nama_barang: 'Beras Ramos 5kg', harga_jual: 67500, jumlah_barang: 1 },
    { nama_barang: 'Minyak Goreng Bimoli 2L', harga_jual: 36000, jumlah_barang: 1 },
    { nama_barang: 'Kopi Kapal Api Special', harga_jual: 16500, jumlah_barang: 1 },
    { nama_barang: 'Roti Tawar Sari', harga_jual: 14000, jumlah_barang: 1 },
    { nama_barang: 'Sabun Lifebuoy Merah', harga_jual: 4200, jumlah_barang: 2 },
  ];

  const itemsList = data?.items && data.items.length > 0 ? data.items : dummyItems;
  const daftarBarangHtml = generateItemsHtml(itemsList, options);

  const rawLogo = storeInfo?.logo?.trim() || '';
  const logoHtml = rawLogo
    ? `<div class="receipt-logo-container" style="text-align: center; margin: 0 auto 6px auto;"><img src="${escapeHtml(rawLogo)}" alt="Logo Toko" class="receipt-logo" style="max-height: 55px; max-width: 140px; display: inline-block; object-fit: contain; filter: grayscale(100%) contrast(120%);" /></div>`
    : '';

  // If user's template doesn't have {{logo}} yet, auto-place it right before {{nama_toko}}
  if (rawLogo && !content.includes('{{logo}}') && content.includes('{{nama_toko}}')) {
    content = content.replace('{{nama_toko}}', `{{logo}}{{nama_toko}}`);
  }

  // Inject [COPY / CETAK ULANG] watermark banner for reprints
  if (data?.isReprint && content.includes('{{nama_toko}}')) {
    const reprintBanner = `<div style="text-align: center; font-weight: bold; font-size: 11px; border: 1px dashed #000; padding: 3px 6px; margin-bottom: 6px; letter-spacing: 0.5px;">[COPY / CETAK ULANG]</div>`;
    content = content.replace('{{nama_toko}}', `${reprintBanner}{{nama_toko}}`);
  }

  const rendered = content
    .replaceAll('{{logo}}', logoHtml)
    .replaceAll('{{nama_toko}}', namaToko)
    .replaceAll('{{deskripsi_toko}}', descToko)
    .replaceAll('{{alamat_toko}}', alamatToko)
    .replaceAll('{{telepon_toko}}', telpToko)
    .replaceAll('{{no_struk}}', noStruk)
    .replaceAll('{{tanggal}}', tanggal)
    .replaceAll('{{kasir}}', kasir)
    .replaceAll('{{daftar_barang}}', daftarBarangHtml)
    .replaceAll('{{total_barang}}', totalBarang)
    .replaceAll('{{total_belanja}}', totalBelanja)
    .replaceAll('{{payment_method}}', paymentMethod)
    .replaceAll('{{tunai}}', tunai)
    .replaceAll('{{kembalian}}', kembalian);

  // If content is a snippet without full <html> wrapper, wrap it cleanly for iframe rendering
  let fullHtml = rendered;
  if (!rendered.includes('<html') && !rendered.includes('<!DOCTYPE')) {
    fullHtml = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      background: #ffffff;
      color: #000000;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      display: flex;
      justify-content: center;
      padding: 8px;
    }
  </style>
</head>
<body>
  ${rendered}
</body>
</html>`;
  }

  const thermalStyle = `<style>
    @page { margin: 0; size: ${paperWidth} auto; }
    * { box-sizing: border-box; }
    .receipt {
      word-break: normal;
      overflow-wrap: break-word;
    }
    @media print {
      html, body { margin: 0 !important; padding: 0 !important; }
    }
    ${compactMode ? `
      body { padding: 0 !important; }
      .receipt {
        width: ${paperWidth} !important;
        max-width: 100% !important;
        padding: 1.5mm 2mm !important;
        font-size: 10px !important;
        line-height: 1.2 !important;
      }
      .receipt .header, .receipt .footer { margin: 2px 0 !important; }
      .receipt .divider, .receipt hr { margin: 3px 0 !important; }
      .receipt h1, .receipt h2, .receipt h3, .receipt .store-name {
        font-size: 12px !important;
        margin-bottom: 1px !important;
        line-height: 1.15 !important;
      }
      .receipt p, .receipt .row, .receipt .meta-row, .receipt .summary-row {
        margin-top: 1px !important;
        margin-bottom: 1px !important;
        line-height: 1.2 !important;
      }
      .receipt-logo {
        max-height: 30px !important;
        margin-bottom: 2px !important;
      }
    ` : ''}
  </style>`;

  if (fullHtml.includes('</head>')) {
    fullHtml = fullHtml.replace('</head>', `${thermalStyle}</head>`);
  } else {
    fullHtml = `${thermalStyle}${fullHtml}`;
  }

  return sanitizeReceiptHtml(fullHtml);
}

/**
 * Fast receipt printing: uses Electron silent thermal print when available,
 * otherwise falls back to a fast hidden iframe print without artificial delays.
 */
export async function printReceiptFast(
  html: string,
  options?: { silentPrint?: boolean }
): Promise<boolean> {
  if (typeof window === 'undefined' || !html) return false;

  const desktopBridge = (window as any).postdinusDesktop;
  if (desktopBridge && typeof desktopBridge.silentPrint === 'function') {
    try {
      const res = await desktopBridge.silentPrint(html, {
        silent: options?.silentPrint ?? true,
      });
      if (res?.ok) return true;
    } catch (err) {
      console.warn('[POSTdinus] Desktop silentPrint failed, falling back to browser print:', err);
    }
  }

  return new Promise<boolean>((resolve) => {
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = 'none';
    iframe.style.opacity = '0';
    iframe.setAttribute('aria-hidden', 'true');
    document.body.appendChild(iframe);

    let finished = false;
    const cleanup = () => {
      if (finished) return;
      finished = true;
      setTimeout(() => {
        if (document.body.contains(iframe)) {
          document.body.removeChild(iframe);
        }
      }, 300);
      resolve(true);
    };

    const doc = iframe.contentWindow?.document;
    if (!doc) {
      cleanup();
      return;
    }

    doc.open();
    doc.write(html);
    doc.close();

    const trigger = () => {
      try {
        iframe.contentWindow?.focus();
        if (iframe.contentWindow) {
          iframe.contentWindow.onafterprint = cleanup;
        }
        iframe.contentWindow?.print();
      } catch (e) {
        console.error('Print error:', e);
      } finally {
        setTimeout(cleanup, 1200);
      }
    };

    if (doc.readyState === 'complete') {
      requestAnimationFrame(() => setTimeout(trigger, 40));
    } else {
      iframe.onload = () => requestAnimationFrame(() => setTimeout(trigger, 40));
      setTimeout(trigger, 350);
    }
  });
}
