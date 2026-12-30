export type ShortcutActionKey =
  | 'search'
  | 'edit_qty'
  | 'remove_item'
  | 'hold_pending'
  | 'pending_list'
  | 'cash_drawer'
  | 'pay_alt'
  | 'pay'
  | 'member_search'
  | 'toggle_receipt';

export type ShortcutMap = Record<ShortcutActionKey, string>;

export interface ShortcutDefinition {
  key: ShortcutActionKey;
  label: string;
  description: string;
  scope: 'Kasir' | 'Pembayaran';
  defaultCombo: string;
}

export const SHORTCUT_DEFINITIONS: ShortcutDefinition[] = [
  {
    key: 'search',
    label: 'Fokus Cari / Scan Barcode',
    description: 'Memindahkan kursor langsung ke kolom scan barcode / cari barang.',
    scope: 'Kasir',
    defaultCombo: 'F1',
  },
  {
    key: 'edit_qty',
    label: 'Ubah Qty / Berat Item',
    description: 'Membuka modal ubah jumlah atau berat pada item yang dipilih.',
    scope: 'Kasir',
    defaultCombo: 'F2',
  },
  {
    key: 'remove_item',
    label: 'Hapus Item dari Keranjang',
    description: 'Membuka konfirmasi hapus pada item yang sedang dipilih.',
    scope: 'Kasir',
    defaultCombo: 'F4',
  },
  {
    key: 'hold_pending',
    label: 'Hold / Pending Transaksi',
    description: 'Memarkir transaksi jika keranjang terisi, atau membuka daftar Pending jika keranjang kosong.',
    scope: 'Kasir',
    defaultCombo: 'F6',
  },
  {
    key: 'pending_list',
    label: 'Buka Daftar Antrean Pending',
    description: 'Selalu membuka daftar transaksi yang sedang diparkir.',
    scope: 'Kasir',
    defaultCombo: 'Alt+P',
  },
  {
    key: 'cash_drawer',
    label: 'Buka Laci Kasir (Cash Drawer)',
    description: 'Mengirim sinyal pembuka laci uang kasir secara manual.',
    scope: 'Kasir',
    defaultCombo: 'F7',
  },
  {
    key: 'pay_alt',
    label: 'Bayar Transaksi (Alternatif)',
    description: 'Tombol pintasan bayar kedua untuk memudahkan alur kasir.',
    scope: 'Kasir',
    defaultCombo: 'F8',
  },
  {
    key: 'pay',
    label: 'Bayar Transaksi (Utama)',
    description: 'Membuka modal pembayaran transaksi kasir.',
    scope: 'Kasir',
    defaultCombo: 'F9',
  },
  {
    key: 'member_search',
    label: 'Fokus Cari Member',
    description: 'Memindahkan kursor ke kolom pencarian member / pelanggan.',
    scope: 'Kasir',
    defaultCombo: 'Alt+M',
  },
  {
    key: 'toggle_receipt',
    label: 'Toggle Cetak Struk',
    description: 'Mengaktifkan / menonaktifkan cetak nota saat di layar pembayaran.',
    scope: 'Pembayaran',
    defaultCombo: 'F10',
  },
];

export const DEFAULT_SHORTCUTS: ShortcutMap = {
  search: 'F1',
  edit_qty: 'F2',
  remove_item: 'F4',
  hold_pending: 'F6',
  pending_list: 'Alt+P',
  cash_drawer: 'F7',
  pay_alt: 'F8',
  pay: 'F9',
  member_search: 'Alt+M',
  toggle_receipt: 'F10',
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
  if (lower === 'del') return 'Delete';
  if (lower === 'ins') return 'Insert';
  if (lower === 'esc') return 'Escape';
  if (trimmed.length === 1) return trimmed.toUpperCase();
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

function splitCombo(raw: string): string[] {
  // Preserve trailing "+" or "++" (e.g., "Alt++") by tokenizing safely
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

  // Keep bare Escape / Enter / Tab / Arrow keys reserved for dialog/list navigation
  // (with Ctrl or Alt they CAN still be used as shortcuts, e.g. Ctrl+Enter, Alt+ArrowLeft)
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
  // Function keys and editing/nav keys work even inside inputs unless noted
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
