export type ShortcutScope = 'Kasir' | 'Pembayaran' | 'Navigasi Global';

export type ShortcutActionKey =
  // Kasir
  | 'search'
  | 'edit_qty'
  | 'discount'
  | 'remove_item'
  | 'void_cart'
  | 'hold_pending'
  | 'pending_list'
  | 'cash_drawer'
  | 'pay_alt'
  | 'pay'
  | 'member_search'
  | 'quick_member'
  | 'shift_report'
  | 'refund_struk'
  | 'shift_toggle'
  | 'customer_display'
  // Pembayaran
  | 'toggle_receipt'
  | 'pay_cash'
  | 'pay_qris'
  | 'pay_card'
  | 'pay_split'
  // Navigasi Global
  | 'nav_dashboard'
  | 'nav_kasir'
  | 'nav_barang'
  | 'nav_penjualan'
  | 'nav_pengeluaran'
  | 'nav_laporan'
  | 'nav_member'
  | 'nav_users'
  | 'nav_settings'
  | 'shortcut_help';

export type ShortcutMap = Record<ShortcutActionKey, string>;

export interface ShortcutDefinition {
  key: ShortcutActionKey;
  label: string;
  description: string;
  scope: ShortcutScope;
  defaultCombo: string;
  /** Optional permission bit required to show/trigger (matches Permissions enum). */
  permission?: number;
}

export const SHORTCUT_DEFINITIONS: ShortcutDefinition[] = [
  // === KASIR ===
  {
    key: 'search',
    label: 'Fokus Cari / Scan Barcode',
    description: 'Memindahkan kursor langsung ke kolom scan barcode / cari barang.',
    scope: 'Kasir',
    defaultCombo: 'F1',
    permission: 4,
  },
  {
    key: 'edit_qty',
    label: 'Ubah Qty / Berat Item',
    description: 'Membuka modal ubah jumlah atau berat pada item yang dipilih.',
    scope: 'Kasir',
    defaultCombo: 'F2',
    permission: 4,
  },
  {
    key: 'discount',
    label: 'Diskon Tambahan Transaksi',
    description: 'Membuka modal diskon manual untuk seluruh transaksi.',
    scope: 'Kasir',
    defaultCombo: 'F3',
    permission: 4,
  },
  {
    key: 'remove_item',
    label: 'Hapus Item dari Keranjang',
    description: 'Membuka konfirmasi hapus pada item yang sedang dipilih.',
    scope: 'Kasir',
    defaultCombo: 'F4',
    permission: 4,
  },
  {
    key: 'void_cart',
    label: 'Void / Batal Keranjang',
    description: 'Membuka konfirmasi pembatalan seluruh item di keranjang.',
    scope: 'Kasir',
    defaultCombo: 'Alt+V',
    permission: 4,
  },
  {
    key: 'hold_pending',
    label: 'Hold / Pending Transaksi',
    description: 'Memarkir transaksi jika keranjang terisi, atau membuka daftar Pending jika kosong.',
    scope: 'Kasir',
    defaultCombo: 'F6',
    permission: 4,
  },
  {
    key: 'pending_list',
    label: 'Buka Daftar Antrean Pending',
    description: 'Selalu membuka daftar transaksi yang sedang diparkir.',
    scope: 'Kasir',
    defaultCombo: 'Alt+P',
    permission: 4,
  },
  {
    key: 'cash_drawer',
    label: 'Buka Laci Kasir (Cash Drawer)',
    description: 'Mengirim sinyal pembuka laci uang kasir secara manual.',
    scope: 'Kasir',
    defaultCombo: 'F7',
    permission: 4,
  },
  {
    key: 'pay_alt',
    label: 'Bayar Transaksi (Alternatif)',
    description: 'Tombol pintasan bayar kedua untuk memudahkan alur kasir.',
    scope: 'Kasir',
    defaultCombo: 'F8',
    permission: 4,
  },
  {
    key: 'pay',
    label: 'Bayar Transaksi (Utama)',
    description: 'Membuka modal pembayaran transaksi kasir.',
    scope: 'Kasir',
    defaultCombo: 'F9',
    permission: 4,
  },
  {
    key: 'member_search',
    label: 'Fokus Cari Member',
    description: 'Memindahkan kursor ke kolom pencarian member / pelanggan.',
    scope: 'Kasir',
    defaultCombo: 'Alt+M',
    permission: 4,
  },
  {
    key: 'quick_member',
    label: 'Tambah Member Baru Cepat',
    description: 'Membuka modal pendaftaran member baru langsung dari layar kasir.',
    scope: 'Kasir',
    defaultCombo: 'Alt+N',
    permission: 4,
  },
  {
    key: 'shift_report',
    label: 'Riwayat & Reprint Struk',
    description: 'Membuka rekap penjualan shift aktif dan cetak ulang struk.',
    scope: 'Kasir',
    defaultCombo: 'Alt+R',
    permission: 4,
  },
  {
    key: 'refund_struk',
    label: 'Buka Refund / Retur Struk',
    description: 'Membuka modal pencarian struk untuk refund / retur pelanggan.',
    scope: 'Kasir',
    defaultCombo: 'Alt+X',
    permission: 4,
  },
  {
    key: 'shift_toggle',
    label: 'Buka / Tutup Shift Kasir',
    description: 'Membuka modal buka shift jika belum aktif, atau tutup shift jika sedang aktif.',
    scope: 'Kasir',
    defaultCombo: 'Alt+S',
    permission: 4,
  },
  {
    key: 'customer_display',
    label: 'Buka Layar Pelanggan',
    description: 'Membuka popup jendela kedua Layar Pelanggan (Desktop / Web).',
    scope: 'Kasir',
    defaultCombo: 'Alt+L',
    permission: 4,
  },

  // === PEMBAYARAN ===
  {
    key: 'toggle_receipt',
    label: 'Toggle Cetak Struk',
    description: 'Mengaktifkan / menonaktifkan cetak nota saat di layar pembayaran.',
    scope: 'Pembayaran',
    defaultCombo: 'F10',
    permission: 4,
  },
  {
    key: 'pay_cash',
    label: 'Pilih Metode Tunai',
    description: 'Langsung beralih ke tab pembayaran Tunai di modal pembayaran.',
    scope: 'Pembayaran',
    defaultCombo: 'Alt+1',
    permission: 4,
  },
  {
    key: 'pay_qris',
    label: 'Pilih Metode QRIS',
    description: 'Langsung beralih ke tab pembayaran QRIS jika aktif.',
    scope: 'Pembayaran',
    defaultCombo: 'Alt+2',
    permission: 4,
  },
  {
    key: 'pay_card',
    label: 'Pilih Metode Kartu (Debit/Kredit)',
    description: 'Langsung beralih ke tab pembayaran Kartu Debit / Kredit.',
    scope: 'Pembayaran',
    defaultCombo: 'Alt+3',
    permission: 4,
  },
  {
    key: 'pay_split',
    label: 'Pilih Metode Split Payment',
    description: 'Langsung beralih ke tab pembayaran gabungan (Split Payment).',
    scope: 'Pembayaran',
    defaultCombo: 'Alt+4',
    permission: 4,
  },

  // === NAVIGASI GLOBAL ===
  {
    key: 'nav_dashboard',
    label: 'Buka Dashboard',
    description: 'Pindah cepat ke halaman Dashboard Analitik.',
    scope: 'Navigasi Global',
    defaultCombo: 'Alt+D',
    permission: 16,
  },
  {
    key: 'nav_kasir',
    label: 'Buka Kasir (PoS)',
    description: 'Pindah cepat ke halaman transaksi Kasir.',
    scope: 'Navigasi Global',
    defaultCombo: 'Alt+K',
    permission: 4,
  },
  {
    key: 'nav_barang',
    label: 'Buka Daftar Barang',
    description: 'Pindah cepat ke halaman manajemen Daftar Barang & Stok.',
    scope: 'Navigasi Global',
    defaultCombo: 'Alt+B',
    permission: 2,
  },
  {
    key: 'nav_penjualan',
    label: 'Buka Penjualan',
    description: 'Pindah cepat ke riwayat Pembukuan Penjualan.',
    scope: 'Navigasi Global',
    defaultCombo: 'Alt+J',
    permission: 8,
  },
  {
    key: 'nav_pengeluaran',
    label: 'Buka Pengeluaran',
    description: 'Pindah cepat ke halaman catatan Pengeluaran toko.',
    scope: 'Navigasi Global',
    defaultCombo: 'Alt+E',
    permission: 8,
  },
  {
    key: 'nav_laporan',
    label: 'Buka Laporan Keuangan',
    description: 'Pindah cepat ke halaman Laporan Laba Rugi & Omzet.',
    scope: 'Navigasi Global',
    defaultCombo: 'Alt+O',
    permission: 8,
  },
  {
    key: 'nav_member',
    label: 'Buka Member & Poin',
    description: 'Pindah cepat ke halaman manajemen Member & Poin.',
    scope: 'Navigasi Global',
    defaultCombo: 'Alt+C',
    permission: 8,
  },
  {
    key: 'nav_users',
    label: 'Buka Manajemen Users',
    description: 'Pindah cepat ke halaman akun Admin, Karyawan & Staff.',
    scope: 'Navigasi Global',
    defaultCombo: 'Alt+U',
    permission: 1,
  },
  {
    key: 'nav_settings',
    label: 'Buka Pengaturan Sistem',
    description: 'Pindah cepat ke halaman Pengaturan Toko, Struk, Printer & Shortcut.',
    scope: 'Navigasi Global',
    defaultCombo: 'Ctrl+,',
    permission: 1,
  },
  {
    key: 'shortcut_help',
    label: 'Panduan Shortcut Cepat',
    description: 'Menampilkan daftar lengkap tombol pintasan sesuai hak akses Anda.',
    scope: 'Navigasi Global',
    defaultCombo: 'Alt+H',
  },
];

export const DEFAULT_SHORTCUTS: ShortcutMap = {
  // Kasir
  search: 'F1',
  edit_qty: 'F2',
  discount: 'F3',
  remove_item: 'F4',
  void_cart: 'Alt+V',
  hold_pending: 'F6',
  pending_list: 'Alt+P',
  cash_drawer: 'F7',
  pay_alt: 'F8',
  pay: 'F9',
  member_search: 'Alt+M',
  quick_member: 'Alt+N',
  shift_report: 'Alt+R',
  refund_struk: 'Alt+X',
  shift_toggle: 'Alt+S',
  customer_display: 'Alt+L',
  // Pembayaran
  toggle_receipt: 'F10',
  pay_cash: 'Alt+1',
  pay_qris: 'Alt+2',
  pay_card: 'Alt+3',
  pay_split: 'Alt+4',
  // Navigasi Global
  nav_dashboard: 'Alt+D',
  nav_kasir: 'Alt+K',
  nav_barang: 'Alt+B',
  nav_penjualan: 'Alt+J',
  nav_pengeluaran: 'Alt+E',
  nav_laporan: 'Alt+O',
  nav_member: 'Alt+C',
  nav_users: 'Alt+U',
  nav_settings: 'Ctrl+,',
  shortcut_help: 'Alt+H',
};

const MODIFIER_KEYS = new Set(['Control', 'Alt', 'Shift', 'Meta', 'AltGraph']);
const RESERVED_BARE_KEYS = new Set(['Enter', 'Escape', 'Tab', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']);

function canonicalMainKey(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const lower = trimmed.toLowerCase();
  if (/^f([1-9]|1[0-2])$/i.test(trimmed)) return trimmed.toUpperCase();
  if (lower === 'space' || lower === 'spacebar' || trimmed === ' ') return 'Space';
  if (lower === 'plus' || lower === 'add' || lower === 'numpadadd' || trimmed === '+') return 'Plus';
  if (lower === 'comma' || trimmed === ',') return ',';
  if (lower === 'del') return 'Delete';
  if (lower === 'ins') return 'Insert';
  if (lower === 'esc') return 'Escape';
  if (trimmed.length === 1) return trimmed.toUpperCase();
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

function splitCombo(raw: string): string[] {
  const replaced = raw.replace(/\+\+/g, '+Plus');
  const tokens = replaced.split('+').map((p) => p.trim()).filter(Boolean);
  if (tokens.length === 0 && raw.trim() === '+') return ['Plus'];
  return tokens;
}

export function normalizeShortcutString(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const parts = splitCombo(raw);
  if (parts.length === 0) return '';
  const mods: string[] = [];
  let mainKey = '';

  for (const p of parts) {
    const lower = p.toLowerCase();
    if (lower === 'ctrl' || lower === 'control') {
      if (!mods.includes('Ctrl')) mods.push('Ctrl');
    } else if (lower === 'alt' || lower === 'option') {
      if (!mods.includes('Alt')) mods.push('Alt');
    } else if (lower === 'shift') {
      if (!mods.includes('Shift')) mods.push('Shift');
    } else {
      mainKey = canonicalMainKey(p);
    }
  }

  if (!mainKey) return '';
  const ordered = ['Ctrl', 'Alt', 'Shift'].filter((m) => mods.includes(m));
  return [...ordered, mainKey].join('+');
}

function extractMainKeyFromEvent(e: KeyboardEvent): string {
  if (e.key === ' ' || e.code === 'Space') return 'Space';
  if (e.key === '+' || e.code === 'NumpadAdd') return 'Plus';
  if (e.key === ',' || e.code === 'Comma') return ',';
  if (/^f([1-9]|1[0-2])$/i.test(e.key)) return e.key.toUpperCase();
  if (/^Key[A-Z]$/.test(e.code)) return e.code.slice(3);
  if (/^Digit[0-9]$/.test(e.code)) return e.code.slice(5);
  if (/^Numpad[0-9]$/.test(e.code)) return e.code;
  if (e.key && e.key.length === 1) return e.key.toUpperCase();
  if (e.key && e.key !== 'Unidentified' && e.key !== 'Process') return canonicalMainKey(e.key);
  if (e.code) return canonicalMainKey(e.code);
  return '';
}

export function formatKeyboardEventCombo(e: KeyboardEvent): string | null {
  if (MODIFIER_KEYS.has(e.key)) return null;
  if (e.metaKey) return null;

  const mainKey = extractMainKeyFromEvent(e);
  if (!mainKey) return null;

  if (!e.ctrlKey && !e.altKey && !e.shiftKey && RESERVED_BARE_KEYS.has(mainKey)) {
    return null;
  }

  const isAltGraph = typeof e.getModifierState === 'function' && e.getModifierState('AltGraph');
  const parts: string[] = [];
  if (e.ctrlKey && !isAltGraph) parts.push('Ctrl');
  if (e.altKey || isAltGraph) parts.push('Alt');
  if (e.shiftKey) parts.push('Shift');
  parts.push(mainKey);
  return parts.join('+');
}

export function isPlainSingleKeyCombo(combo: string | undefined | null): boolean {
  const target = normalizeShortcutString(combo);
  if (!target) return false;
  const parts = target.split('+');
  const hasCtrlOrAlt = parts.includes('Ctrl') || parts.includes('Alt');
  if (hasCtrlOrAlt) return false;
  const mainKey = parts[parts.length - 1];
  if (/^F([1-9]|1[0-2])$/.test(mainKey)) return false;
  if (['Insert', 'Pause'].includes(mainKey)) return false;
  return true;
}

export function matchesShortcut(e: KeyboardEvent, combo: string | undefined | null): boolean {
  const target = normalizeShortcutString(combo);
  if (!target) return false;
  const parts = target.split('+');
  const wantCtrl = parts.includes('Ctrl');
  const wantAlt = parts.includes('Alt');
  const wantShift = parts.includes('Shift');
  const mainKey = parts[parts.length - 1];

  const isAltGraph = typeof e.getModifierState === 'function' && e.getModifierState('AltGraph');
  const hasCtrl = Boolean(e.ctrlKey && !isAltGraph);
  const hasAlt = Boolean(e.altKey || isAltGraph);
  const hasShift = Boolean(e.shiftKey);

  if (hasCtrl !== wantCtrl) return false;
  if (hasAlt !== wantAlt) return false;
  if (hasShift !== wantShift) return false;
  if (e.metaKey) return false;

  const pressedKey = extractMainKeyFromEvent(e);
  return pressedKey.toLowerCase() === mainKey.toLowerCase();
}

export function formatShortcutDisplay(combo: string | undefined | null): string {
  const norm = normalizeShortcutString(combo);
  if (!norm) return '';
  return norm.replace(/\bPlus\b/g, '+');
}

export function mergeShortcuts(input?: Partial<Record<string, unknown>> | null): ShortcutMap {
  const result: ShortcutMap = { ...DEFAULT_SHORTCUTS };
  if (!input || typeof input !== 'object') return result;
  for (const def of SHORTCUT_DEFINITIONS) {
    const norm = normalizeShortcutString(input[def.key]);
    if (norm) {
      result[def.key] = norm;
    }
  }
  return result;
}

export function findShortcutConflicts(map: ShortcutMap): Record<string, ShortcutActionKey[]> {
  const byCombo = new Map<string, ShortcutActionKey[]>();
  for (const def of SHORTCUT_DEFINITIONS) {
    const combo = normalizeShortcutString(map[def.key]).toLowerCase();
    if (!combo) continue;
    const list = byCombo.get(combo) ?? [];
    list.push(def.key);
    byCombo.set(combo, list);
  }
  const conflicts: Record<string, ShortcutActionKey[]> = {};
  for (const [combo, list] of byCombo.entries()) {
    if (list.length > 1) {
      conflicts[combo] = list;
    }
  }
  return conflicts;
}

export function isShortcutKeyRegistered(e: KeyboardEvent, map: ShortcutMap): boolean {
  return SHORTCUT_DEFINITIONS.some((def) => matchesShortcut(e, map[def.key]));
}
