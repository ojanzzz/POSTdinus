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
    description: 'Format struk ritel lengkap dengan pembagian baris, daftar item rapi, dan header jelas.',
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
            padding: 8px;
        }

        .receipt {
            background: #ffffff;
            color: #000000;
            width: 100%;
            max-width: 100%;
            margin: 0 auto;
            font-size: 11px;
            line-height: 1.35;
            overflow-wrap: break-word;
            word-break: normal;
        }

        .store-name {
            text-align: center;
            font-size: 14px;
            font-weight: bold;
            letter-spacing: 0.4px;
            margin-bottom: 2px;
            text-transform: uppercase;
        }
        .store-tagline {
            text-align: center;
            font-size: 10px;
            margin-bottom: 2px;
            color: #333;
        }
        .store-info {
            text-align: center;
            font-size: 9.5px;
            line-height: 1.3;
            color: #222;
            margin-bottom: 4px;
        }

        .divider {
            border: none;
            border-top: 1px dashed #000;
            margin: 5px 0;
        }
        .divider-dot {
            border: none;
            border-top: 1px dotted #000;
            margin: 5px 0;
        }

        .row {
            display: flex;
            justify-content: space-between;
            align-items: baseline;
            flex-wrap: wrap;
            gap: 2px 8px;
            font-size: 10.5px;
            margin: 2px 0;
            font-variant-numeric: tabular-nums;
        }
        .label {
            color: #222;
            white-space: nowrap;
        }
        .value {
            text-align: right;
            font-weight: 500;
            margin-left: auto;
            overflow-wrap: break-word;
        }

        .item-list {
            width: 100%;
            margin: 4px 0;
        }
        .item-header {
            display: flex;
            justify-content: space-between;
            font-size: 10px;
            font-weight: bold;
            border-bottom: 1px solid #000;
            padding-bottom: 2px;
            margin-bottom: 4px;
            gap: 6px;
        }

        .summary, .payment {
            font-size: 10.5px;
        }
        .total-row {
            font-weight: bold;
            font-size: 12.5px;
            border-top: 1.5px solid #000;
            padding-top: 4px;
            margin-top: 4px;
        }
        .change {
            font-weight: bold;
            font-size: 11px;
        }

        .footer {
            text-align: center;
            font-size: 9.5px;
            line-height: 1.35;
            margin-top: 8px;
        }
        .thank-you {
            font-weight: bold;
            font-size: 10.5px;
            margin-bottom: 2px;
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
                <span>Barang / Qty &times; Harga</span>
                <span>Subtotal</span>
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
            <div class="row"><span class="label">{{payment_method}}</span><span class="value">{{tunai}}</span></div>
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
    description: 'Format modern yang rapi di ukuran 58mm maupun 80mm dengan tipografi tegas.',
    template: `<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <title>Struk Modern</title>
    <style>
      * { margin: 0; padding: 0; box-sizing: border-box; }
      body {
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        background: #fff;
        color: #111;
        padding: 10px;
      }
      .receipt {
        width: 100%;
        max-width: 100%;
        margin: 0 auto;
        font-size: 11px;
        line-height: 1.4;
        overflow-wrap: break-word;
        word-break: normal;
      }
      .header { text-align: center; padding-bottom: 8px; border-bottom: 2px solid #222; }
      .header h2 { font-size: 15px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.3px; }
      .meta { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 4px 10px; font-size: 10px; margin: 7px 0; color: #333; font-variant-numeric: tabular-nums; }
      .items-table { width: 100%; margin: 6px 0; border-top: 1px solid #ddd; border-bottom: 1px solid #ddd; padding: 6px 0; }
      .totals { font-size: 11px; line-height: 1.5; font-variant-numeric: tabular-nums; }
      .row { display: flex; justify-content: space-between; align-items: baseline; flex-wrap: wrap; gap: 2px 8px; }
      .totals .grand-total { font-size: 13px; font-weight: 800; border-top: 2px solid #222; padding-top: 4px; margin-top: 4px; }
      .footer { text-align: center; margin-top: 10px; padding-top: 7px; border-top: 1px dashed #ccc; font-size: 9.5px; color: #444; }
    </style>
</head>
<body>
  <div class="receipt">
    <div class="header">
      {{logo}}
      <h2>{{nama_toko}}</h2>
      <p style="font-size: 10px; color: #555;">{{deskripsi_toko}}</p>
      <p style="font-size: 9.5px; color: #666;">{{alamat_toko}} • {{telepon_toko}}</p>
    </div>

    <div class="meta">
      <div>
        <div>Nota: <b>{{no_struk}}</b></div>
        <div>Kasir: {{kasir}}</div>
      </div>
      <div style="text-align: right; margin-left: auto;">
        <div>{{tanggal}}</div>
      </div>
    </div>

    <div class="items-table">
      {{daftar_barang}}
    </div>

    <div class="totals">
      <div class="row" style="color: #555;">
        <span>Jumlah Item</span>
        <span style="margin-left: auto;">{{total_barang}}</span>
      </div>
      <div class="row grand-total">
        <span>TOTAL</span>
        <span style="margin-left: auto;">{{total_belanja}}</span>
      </div>
      <div class="row" style="color: #333;">
        <span>{{payment_method}}</span>
        <span style="margin-left: auto;">{{tunai}}</span>
      </div>
      <div class="row" style="color: #333; font-weight: 600;">
        <span>Kembalian</span>
        <span style="margin-left: auto;">{{kembalian}}</span>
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
    description: 'Format simpel & rapi untuk operasional kasir cepat di segala ukuran kertas.',
    template: `<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <style>
      * { margin: 0; padding: 0; box-sizing: border-box; }
      body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background: #fff; color: #000; font-size: 10.5px; line-height: 1.3; padding: 6px; }
      .receipt { width: 100%; max-width: 100%; margin: 0 auto; overflow-wrap: break-word; word-break: normal; }
      .row { display: flex; justify-content: space-between; align-items: baseline; flex-wrap: wrap; gap: 2px 8px; font-variant-numeric: tabular-nums; }
      .line { border-bottom: 1px dashed #000; margin: 4px 0; }
    </style>
</head>
<body>
  <div class="receipt">
    <div style="text-align: center; margin-bottom: 4px;">
      {{logo}}
      <div style="font-weight: bold; font-size: 12.5px;">{{nama_toko}}</div>
      <div style="font-size: 9.5px;">{{telepon_toko}}</div>
    </div>
    <div class="line"></div>
    <div class="row" style="font-size: 9.5px;">
      <span>{{no_struk}}</span>
      <span style="margin-left: auto;">{{tanggal}}</span>
    </div>
    <div class="row" style="font-size: 9.5px;">
      <span>Kasir: {{kasir}}</span>
      <span style="margin-left: auto;">{{payment_method}}</span>
    </div>
    <div class="line"></div>
    {{daftar_barang}}
    <div class="line"></div>
    <div class="row" style="font-weight: bold; font-size: 11.5px;">
      <span>TOTAL ({{total_barang}})</span>
      <span style="margin-left: auto;">{{total_belanja}}</span>
    </div>
    <div class="row" style="font-size: 9.5px; margin-top: 2px;">
      <span>Bayar / Kembali</span>
      <span style="margin-left: auto;">{{tunai}} / {{kembalian}}</span>
    </div>
    <div style="text-align: center; margin-top: 6px; font-size: 9.5px;">
      -- TERIMA KASIH --
    </div>
  </div>
</body>
</html>`
  },
  {
    id: 'compact_thermal',
    name: 'Hemat Kertas (Compact)',
    description: 'Sangat ringkas untuk hemat kertas thermal tanpa spasi berlebih, rapi di 58mm & 80mm.',
    template: `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: 'Courier New', ui-monospace, monospace; background: #fff; color: #000; padding: 4px; }
    .receipt { width: 100%; max-width: 100%; margin: 0 auto; font-size: 10px; line-height: 1.2; overflow-wrap: break-word; word-break: normal; font-variant-numeric: tabular-nums; }
    .c { text-align: center; }
    .b { font-weight: bold; }
    .line { border-top: 1px dashed #000; margin: 3px 0; }
    .row { display: flex; justify-content: space-between; align-items: baseline; flex-wrap: wrap; gap: 1px 6px; font-size: 9.5px; line-height: 1.25; }
    .row > span:last-child { margin-left: auto; text-align: right; }
    .receipt-logo { max-height: 28px !important; margin-bottom: 2px !important; }
  </style>
</head>
<body>
  <div class="receipt">
    {{logo}}
    <div class="c b" style="font-size: 12px;">{{nama_toko}}</div>
    <div class="c" style="font-size: 9px;">{{alamat_toko}} • {{telepon_toko}}</div>
    <div class="line"></div>
    <div class="row"><span>{{no_struk}}</span><span>{{tanggal}}</span></div>
    <div class="row"><span>Kasir: {{kasir}}</span><span>{{payment_method}}</span></div>
    <div class="line"></div>
    <div>{{daftar_barang}}</div>
    <div class="line"></div>
    <div class="row b" style="font-size: 10.5px;"><span>TOTAL ({{total_barang}})</span><span>{{total_belanja}}</span></div>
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
        <div class="item" style="display: flex; justify-content: space-between; align-items: baseline; flex-wrap: wrap; gap: 1px 8px; font-size: ${metaFontSize}; line-height: ${lineHeight}; font-variant-numeric: tabular-nums;">
          <span class="item-qty-price" style="color: #333; white-space: nowrap;">${formatNumber(item.jumlah_barang)}${unitLabel} &times; ${formatRupiah(item.harga_jual)}</span>
          <span class="item-total" style="font-weight: bold; white-space: nowrap; text-align: right; margin-left: auto;">${formatRupiah(subtotal)}</span>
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
    { nama_barang: 'Indomie Goreng Rasa Ayam Geprek Sambal Korek Pedas Nampol Limited Edition', harga_jual: 350000, jumlah_barang: 2 },
    { nama_barang: 'Telur Ayam 1kg', harga_jual: 2800000, jumlah_barang: 1 },
    { nama_barang: 'Beras Ramos 5kg', harga_jual: 6750000, jumlah_barang: 1 },
    { nama_barang: 'Minyak Goreng Bimoli 2L', harga_jual: 3600000, jumlah_barang: 1 },
    { nama_barang: 'Kopi Kapal Api Special', harga_jual: 1650000, jumlah_barang: 1 },
    { nama_barang: 'Roti Tawar Sari', harga_jual: 1400000, jumlah_barang: 1 },
    { nama_barang: 'Sabun Lifebuoy Merah', harga_jual: 420000, jumlah_barang: 2 },
  ];

  const itemsList = data?.items && data.items.length > 0 ? data.items : dummyItems;
  const daftarBarangHtml = generateItemsHtml(itemsList, options);

  let rawLogo = storeInfo?.logo?.trim() || '';
  if (rawLogo && rawLogo.startsWith('/') && typeof window !== 'undefined' && window.location?.origin) {
    rawLogo = `${window.location.origin}${rawLogo}`;
  }
  const logoHtml = rawLogo
    ? `<div class="receipt-logo-container" style="text-align: center; margin: 0 auto 6px auto;"><img src="${escapeHtml(rawLogo)}" alt="Logo Toko" class="receipt-logo" style="max-height: ${compactMode ? '30px' : '48px'}; max-width: ${paperWidth === '80mm' ? '160px' : '110px'}; display: inline-block; object-fit: contain; filter: grayscale(100%) contrast(120%);" /></div>`
    : '';

  // If user's template doesn't have {{logo}} yet, auto-place it right before {{nama_toko}}
  if (rawLogo && !content.includes('{{logo}}') && content.includes('{{nama_toko}}')) {
    content = content.replace('{{nama_toko}}', `{{logo}}{{nama_toko}}`);
  }

  // Avoid dangling separators when optional store metadata is empty
  if (!telpToko) {
    content = content
      .replaceAll('Telp: {{telepon_toko}}', '')
      .replaceAll(' • {{telepon_toko}}', '')
      .replaceAll('{{telepon_toko}} • ', '');
  }
  if (!alamatToko) {
    content = content
      .replaceAll('{{alamat_toko}}<br>', '')
      .replaceAll('{{alamat_toko}} • ', '')
      .replaceAll(' • {{alamat_toko}}', '');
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

  const is80mm = paperWidth === '80mm';
  const thermalStyle = `<style>
    @page { margin: 0; size: ${paperWidth} auto; }
    * { box-sizing: border-box; }
    html, body {
      width: 100%;
      margin: 0;
      padding: ${compactMode ? '4px' : '8px'};
      background: #ffffff;
      color: #000000;
      overflow-x: hidden;
      display: block !important;
    }
    img { max-width: 100%; height: auto; }
    table { width: 100%; border-collapse: collapse; }
    .receipt {
      width: 100% !important;
      max-width: 100% !important;
      margin: 0 auto !important;
      word-break: normal;
      overflow-wrap: break-word;
      font-variant-numeric: tabular-nums;
    }
    .receipt .row {
      flex-wrap: wrap;
      gap: 1px 6px;
    }
    @media print {
      html, body {
        width: 100% !important;
        height: auto !important;
        min-height: 0 !important;
        margin: 0 !important;
        padding: 0 !important;
        display: block !important;
        overflow: visible !important;
        background: #ffffff !important;
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }
      .receipt {
        width: 100% !important;
        max-width: ${paperWidth} !important;
        margin: 0 auto !important;
        padding: ${compactMode ? '1mm 1.5mm' : '1.5mm 2mm'} !important;
        page-break-after: avoid !important;
        break-after: avoid !important;
      }
      .receipt > *:last-child {
        margin-bottom: 0 !important;
        padding-bottom: 0 !important;
      }
    }
    ${compactMode ? `
      .receipt {
        padding: 1mm 1.5mm !important;
        font-size: ${is80mm ? '10.5px' : '9.5px'} !important;
        line-height: 1.18 !important;
      }
      .receipt .header, .receipt .footer { margin: 2px 0 !important; padding-top: 2px !important; padding-bottom: 1px !important; }
      .receipt .divider, .receipt .divider-dot, .receipt .line, .receipt hr { margin: 2.5px 0 !important; }
      .receipt h1, .receipt h2, .receipt h3, .receipt .store-name {
        font-size: ${is80mm ? '13px' : '11.5px'} !important;
        margin-bottom: 1px !important;
        line-height: 1.15 !important;
      }
      .receipt p, .receipt .row, .receipt .meta-row, .receipt .summary-row {
        margin-top: 1px !important;
        margin-bottom: 1px !important;
        line-height: 1.18 !important;
      }
      .receipt > *:last-child {
        margin-bottom: 0 !important;
        padding-bottom: 0 !important;
      }
      .receipt-logo {
        max-height: ${is80mm ? '36px' : '28px'} !important;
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
 * Automatically resizes a same-origin receipt preview iframe to fit its content cleanly.
 */
export function autoResizeReceiptIframe(iframe: HTMLIFrameElement | null, minHeight = 320, maxHeight = 1400) {
  if (!iframe) return;
  try {
    const doc = iframe.contentDocument;
    if (!doc) return;
    const height = Math.max(
      doc.body?.scrollHeight ?? 0,
      doc.documentElement?.scrollHeight ?? 0
    );
    if (height > 0) {
      iframe.style.height = `${Math.max(minHeight, Math.min(height + 8, maxHeight))}px`;
    }
  } catch {
    // Ignore cross-origin errors
  }
}

/**
 * Helpers for listing desktop printers and generating thermal test prints.
 */
export interface DesktopPrinterInfo {
  name: string;
  displayName: string;
  description?: string;
  isDefault?: boolean;
  status?: number;
}

export async function listDesktopPrinters(): Promise<{
  available: boolean;
  printers: DesktopPrinterInfo[];
  error?: string;
}> {
  if (typeof window === 'undefined') return { available: false, printers: [] };
  const desktopBridge = (window as any).postdinusDesktop;
  if (!desktopBridge || typeof desktopBridge.listPrinters !== 'function') {
    return { available: false, printers: [] };
  }
  try {
    const res = await desktopBridge.listPrinters();
    if (res?.ok && Array.isArray(res.printers)) {
      return { available: true, printers: res.printers };
    }
    return { available: true, printers: [], error: res?.error || 'Gagal membaca daftar printer.' };
  } catch (err: any) {
    return { available: true, printers: [], error: err?.message || String(err) };
  }
}

export function buildTestPrintHtml(
  storeInfo?: StoreInfo | null,
  options?: { paperWidth?: '58mm' | '80mm'; compactMode?: boolean; printerLabel?: string }
): string {
  const paperWidth = options?.paperWidth === '80mm' ? '80mm' : '58mm';
  const compact = Boolean(options?.compactMode);
  const storeName = escapeHtml(storeInfo?.name?.trim() || 'POSTdinus POS');
  const printerLabel = escapeHtml(options?.printerLabel?.trim() || 'Default Sistem');
  const nowStr = escapeHtml(formatDateTime(Date.now()));
  const ruler = paperWidth === '80mm'
    ? '123456789012345678901234567890123456789012345678'
    : '12345678901234567890123456789012';

  const html = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <style>
    @page { margin: 0; size: ${paperWidth} auto; }
    * { margin: 0; padding: 0; box-sizing: border-box; }
    html, body {
      width: 100%;
      height: auto;
      min-height: 0;
      margin: 0;
      padding: 0;
      background: #ffffff;
      color: #000000;
      font-family: 'Courier New', ui-monospace, monospace;
      font-size: ${compact ? '9.5px' : '11px'};
      line-height: 1.25;
    }
    .receipt { width: 100%; max-width: ${paperWidth}; margin: 0 auto; padding: ${compact ? '1mm 1.5mm' : '1.5mm 2mm'}; }
    .receipt > *:last-child { margin-bottom: 0; padding-bottom: 0; }
    .c { text-align: center; }
    .b { font-weight: bold; }
    .line { border-top: 1px dashed #000; margin: 3px 0; }
    .row { display: flex; justify-content: space-between; gap: 6px; font-size: ${compact ? '9px' : '10px'}; }
    .ruler { font-size: 9px; letter-spacing: 0; overflow: hidden; white-space: nowrap; text-align: center; margin: 2px 0; }
  </style>
</head>
<body>
  <div class="receipt">
    <div class="c b" style="font-size: ${compact ? '12px' : '14px'};">UJI CETAK PRINTER</div>
    <div class="c b">${storeName}</div>
    <div class="line"></div>
    <div class="row"><span>Waktu</span><span>${nowStr}</span></div>
    <div class="row"><span>Kertas</span><span>${paperWidth} ${compact ? '(Compact)' : '(Standar)'}</span></div>
    <div class="row"><span>Printer</span><span>${printerLabel}</span></div>
    <div class="line"></div>
    <div class="c" style="font-size: 9px;">Uji Batas Lebar Kertas:</div>
    <div class="ruler">${ruler}</div>
    <div class="line"></div>
    <div class="c b" style="margin-top: 4px;">OK - PRINTER SIAP DIGUNAKAN</div>
    <div class="c" style="font-size: 9px; margin-top: 2px;">POSTdinus • Tdinus.com</div>
  </div>
</body>
</html>`;
  return sanitizeReceiptHtml(html);
}

/**
 * Fast receipt printing returning detailed outcome (used by Settings Test Print & Print helper).
 */
export async function printReceiptDetailed(
  html: string,
  options?: { silentPrint?: boolean; paperWidth?: '58mm' | '80mm'; printerName?: string; strictPrinter?: boolean }
): Promise<{ ok: boolean; error?: string; via: 'desktop' | 'browser'; printerUsed?: string }> {
  if (typeof window === 'undefined' || !html) {
    return { ok: false, error: 'Konten struk kosong.', via: 'browser' };
  }

  const desktopBridge = (window as any).postdinusDesktop;
  if (desktopBridge && typeof desktopBridge.silentPrint === 'function') {
    try {
      const res = await desktopBridge.silentPrint(html, {
        silent: options?.silentPrint ?? true,
        paperWidth: options?.paperWidth === '80mm' ? '80mm' : '58mm',
        printerName: options?.printerName?.trim() || '',
        strictPrinter: Boolean(options?.strictPrinter),
      });
      if (res?.ok) {
        return { ok: true, via: 'desktop', printerUsed: res.printerUsed };
      }
      if (options?.strictPrinter) {
        return { ok: false, error: res?.error || 'Gagal mencetak ke printer terpilih.', via: 'desktop' };
      }
      console.warn('[POSTdinus] Desktop silentPrint returned error, falling back to browser print:', res?.error);
    } catch (err: any) {
      if (options?.strictPrinter) {
        return { ok: false, error: err?.message || String(err), via: 'desktop' };
      }
      console.warn('[POSTdinus] Desktop silentPrint failed, falling back to browser print:', err);
    }
  }

  const ok = await new Promise<boolean>((resolve) => {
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

  return { ok, via: 'browser' };
}

/**
 * Fast receipt printing: uses Electron silent thermal print when available,
 * otherwise falls back to a fast hidden iframe print without artificial delays.
 */
export async function printReceiptFast(
  html: string,
  options?: { silentPrint?: boolean; paperWidth?: '58mm' | '80mm'; printerName?: string; strictPrinter?: boolean }
): Promise<boolean> {
  const res = await printReceiptDetailed(html, options);
  return res.ok;
}
