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

const MODIFIER_KEYS = new Set(['Control', 'Alt', 'Shift', 'Meta']);
const RESERVED_KEYS = new Set(['Enter', 'Escape', 'Tab', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Backspace']);

export function normalizeShortcutString(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const parts = raw.split('+').map((p) => p.trim()).filter(Boolean);
  if (parts.length === 0) return '';
  const mods: string[] = [];
  let mainKey = '';

  for (const p of parts) {
    const lower = p.toLowerCase();
    if (lower === 'ctrl' || lower === 'control') {
      if (!mods.includes('Ctrl')) mods.push('Ctrl');
    } else if (lower === 'alt') {
      if (!mods.includes('Alt')) mods.push('Alt');
    } else if (lower === 'shift') {
      if (!mods.includes('Shift')) mods.push('Shift');
    } else if (/^f([1-9]|1[0-2])$/i.test(p)) {
      mainKey = p.toUpperCase();
    } else if (lower === 'space' || p === ' ') {
      mainKey = 'Space';
    } else if (p.length === 1) {
      mainKey = p.toUpperCase();
    } else {
      mainKey = p.charAt(0).toUpperCase() + p.slice(1);
    }
  }

  if (!mainKey) return '';
  const ordered = ['Ctrl', 'Alt', 'Shift'].filter((m) => mods.includes(m));
  return [...ordered, mainKey].join('+');
}

export function formatKeyboardEventCombo(e: KeyboardEvent): string | null {
  if (MODIFIER_KEYS.has(e.key)) return null;
  if (e.metaKey) return null;

  let mainKey = '';
  if (e.key === ' ' || e.code === 'Space') {
    mainKey = 'Space';
  } else if (/^f([1-9]|1[0-2])$/i.test(e.key)) {
    mainKey = e.key.toUpperCase();
  } else if (e.key.length === 1) {
    // Use letter/number consistently even when Shift/Alt transforms character
    if (/^Key[A-Z]$/.test(e.code)) {
      mainKey = e.code.slice(3);
    } else if (/^Digit[0-9]$/.test(e.code)) {
      mainKey = e.code.slice(5);
    } else {
      mainKey = e.key.toUpperCase();
    }
  } else if (RESERVED_KEYS.has(e.key) && !e.ctrlKey && !e.altKey) {
    return null;
  } else {
    mainKey = e.key.charAt(0).toUpperCase() + e.key.slice(1);
  }

  if (!mainKey) return null;

  // Reject plain single printable letters/digits without Ctrl/Alt so normal typing keeps working
  const isPlainPrintable = /^[A-Z0-9]$/.test(mainKey) && !e.ctrlKey && !e.altKey;
  if (isPlainPrintable || (mainKey === 'Space' && !e.ctrlKey && !e.altKey)) {
    return null;
  }

  const parts: string[] = [];
  if (e.ctrlKey) parts.push('Ctrl');
  if (e.altKey) parts.push('Alt');
  if (e.shiftKey && !/^F([1-9]|1[0-2])$/.test(mainKey)) parts.push('Shift');
  else if (e.shiftKey) parts.push('Shift');
  parts.push(mainKey);
  return parts.join('+');
}

export function matchesShortcut(e: KeyboardEvent, combo: string | undefined | null): boolean {
  const target = normalizeShortcutString(combo);
  if (!target) return false;
  const parts = target.split('+');
  const wantCtrl = parts.includes('Ctrl');
  const wantAlt = parts.includes('Alt');
  const wantShift = parts.includes('Shift');
  const mainKey = parts[parts.length - 1];

  if (Boolean(e.ctrlKey) !== wantCtrl) return false;
  if (Boolean(e.altKey) !== wantAlt) return false;
  if (Boolean(e.shiftKey) !== wantShift) return false;
  if (e.metaKey) return false;

  let pressedKey = '';
  if (e.key === ' ' || e.code === 'Space') {
    pressedKey = 'Space';
  } else if (/^f([1-9]|1[0-2])$/i.test(e.key)) {
    pressedKey = e.key.toUpperCase();
  } else if (e.key.length === 1) {
    if (/^Key[A-Z]$/.test(e.code)) pressedKey = e.code.slice(3);
    else if (/^Digit[0-9]$/.test(e.code)) pressedKey = e.code.slice(5);
    else pressedKey = e.key.toUpperCase();
  } else {
    pressedKey = e.key.charAt(0).toUpperCase() + e.key.slice(1);
  }

  return pressedKey.toLowerCase() === mainKey.toLowerCase();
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
