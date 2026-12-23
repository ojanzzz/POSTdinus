// Svelte 5 Rune-based POS Cart Store (Supermarket Edition)
export interface WholesaleTier {
  min_qty: number;
  harga: number;
}

export interface ProductPromo {
  id: number;
  nama_promo: string;
  tipe: 'diskon_persen' | 'diskon_nominal' | 'buy_x_get_y' | 'bundling';
  min_qty: number;
  nilai_diskon: number;
  bonus_barang_id?: number | null;
  bonus_qty?: number;
  harga_bundling?: number | null;
}

export interface MultiSatuanOption {
  id: number;
  nama_satuan: string;
  konversi: number;
  barcode?: string | null;
  harga_jual: number;
}

export interface CartItem {
  id: number;
  nama_barang: string;
  barcode_barang?: string | null;
  harga_modal: number;
  harga_asli: number;
  harga_jual: number;
  jumlah_barang: number;
  stok_barang: number;
  satuan: string;
  satuan_dasar: string;
  harga_dasar: number;
  konversi_qty: number;
  multi_satuan?: MultiSatuanOption[];
  is_timbangan: boolean;
  diskon_item: number;
  harga_grosir?: WholesaleTier[];
  promos?: ProductPromo[];
  applied_promo_label?: string | null;
}

function computeEffectivePricing(item: CartItem): { harga_jual: number; diskon_item: number; label: string | null } {
  let unitPrice = item.harga_asli;
  let diskonItem = 0;
  let label: string | null = null;
  const qty = item.jumlah_barang;

  // 1. Check Tiered Wholesale Price (Harga Bertingkat / Grosir)
  if (item.harga_grosir && item.harga_grosir.length > 0) {
    const sorted = [...item.harga_grosir].sort((a, b) => b.min_qty - a.min_qty);
    const tier = sorted.find((t) => qty >= t.min_qty && t.harga > 0);
    if (tier && tier.harga < unitPrice) {
      unitPrice = tier.harga;
      label = `Grosir ≥${tier.min_qty}`;
    }
  }

  // 2. Check Active Promos
  if (item.promos && item.promos.length > 0) {
    for (const p of item.promos) {
      if (qty >= (p.min_qty || 1)) {
        if (p.tipe === 'diskon_persen' && p.nilai_diskon > 0) {
          const disc = Math.round((unitPrice * qty * p.nilai_diskon) / 100);
          if (disc > diskonItem) {
            diskonItem = disc;
            label = `${p.nama_promo} (-${p.nilai_diskon}%)`;
          }
        } else if (p.tipe === 'diskon_nominal' && p.nilai_diskon > 0) {
          const disc = Math.round(p.nilai_diskon * 100); // stored in cents or Rp? Match product price unit
          const candidateDisc = Math.min(unitPrice * qty, p.nilai_diskon);
          if (candidateDisc > diskonItem) {
            diskonItem = candidateDisc;
            label = p.nama_promo;
          }
          void disc;
        } else if (p.tipe === 'bundling' && p.harga_bundling && p.min_qty > 0) {
          const bundles = Math.floor(qty / p.min_qty);
          if (bundles > 0) {
            const normalBundleCost = unitPrice * p.min_qty * bundles;
            const bundleCost = p.harga_bundling * bundles;
            const diff = Math.max(0, normalBundleCost - bundleCost);
            if (diff > diskonItem) {
              diskonItem = diff;
              label = `${p.nama_promo} (Bundle)`;
            }
          }
        } else if (p.tipe === 'buy_x_get_y') {
          label = `${p.nama_promo} (+${p.bonus_qty || 1} Bonus)`;
        }
      }
    }
  }

  return { harga_jual: unitPrice, diskon_item: Math.round(diskonItem), label };
}

class CartStore {
  items = $state<CartItem[]>([]);
  diskonTotal = $state<number>(0);

  totalItems = $derived(
    this.items.reduce((acc, item) => acc + (item.is_timbangan ? 1 : item.jumlah_barang), 0)
  );

  subtotalAmount = $derived(
    this.items.reduce((acc, item) => acc + Math.max(0, Math.round(item.harga_jual * item.jumlah_barang) - (item.diskon_item || 0)), 0)
  );

  totalAmount = $derived(
    Math.max(0, this.subtotalAmount - (this.diskonTotal || 0))
  );

  totalModal = $derived(
    this.items.reduce((acc, item) => acc + Math.round(item.harga_modal * item.jumlah_barang), 0)
  );

  private refreshItemPricing(item: CartItem) {
    const res = computeEffectivePricing(item);
    item.harga_jual = res.harga_jual;
    item.diskon_item = res.diskon_item;
    item.applied_promo_label = res.label;
  }

  addItem(product: {
    id: number;
    nama_barang: string;
    barcode_barang?: string | null;
    harga_modal?: number;
    harga_jual: number;
    stok_barang: number;
    satuan?: string;
    is_timbangan?: number | boolean;
    harga_grosir?: WholesaleTier[];
    promos?: ProductPromo[];
    multi_satuan?: MultiSatuanOption[];
    matched_satuan?: MultiSatuanOption;
  }, qty = 1): { success: boolean; message?: string } {
    const baseSatuan = product.satuan || 'pcs';
    const activeSatuan = product.matched_satuan?.nama_satuan || baseSatuan;
    const activeKonversi = product.matched_satuan?.konversi || 1;
    const activeHarga = product.matched_satuan?.harga_jual || product.harga_jual;
    const isTimbangan = Boolean(product.is_timbangan) || ['kg', 'ons', 'gr', 'gram', 'l', 'liter'].includes(activeSatuan.toLowerCase());
    const cleanQty = isTimbangan ? Number(qty.toFixed(3)) : Math.max(1, Math.round(qty));

    const existingIndex = this.items.findIndex((item) => item.id === product.id && item.satuan === activeSatuan);

    if (existingIndex !== -1) {
      const current = this.items[existingIndex];
      const newQty = Number((current.jumlah_barang + cleanQty).toFixed(3));

      if (newQty * current.konversi_qty > product.stok_barang) {
        return {
          success: false,
          message: `Stok produk "${product.nama_barang}" tidak mencukupi (sisa ${product.stok_barang} ${baseSatuan}).`,
        };
      }

      current.jumlah_barang = newQty;
      this.refreshItemPricing(current);
      return { success: true };
    } else {
      if (cleanQty * activeKonversi > product.stok_barang) {
        return {
          success: false,
          message: `Stok produk "${product.nama_barang}" habis atau tidak mencukupi (sisa ${product.stok_barang} ${baseSatuan}).`,
        };
      }

      const newItem: CartItem = {
        id: product.id,
        nama_barang: product.nama_barang,
        barcode_barang: product.barcode_barang,
        harga_modal: product.harga_modal || 0,
        harga_asli: activeHarga,
        harga_jual: activeHarga,
        jumlah_barang: cleanQty,
        stok_barang: product.stok_barang,
        satuan: activeSatuan,
        satuan_dasar: baseSatuan,
        harga_dasar: product.harga_jual,
        konversi_qty: activeKonversi,
        multi_satuan: product.multi_satuan || [],
        is_timbangan: isTimbangan,
        diskon_item: 0,
        harga_grosir: product.harga_grosir || [],
        promos: product.promos || [],
        applied_promo_label: null,
      };
      this.refreshItemPricing(newItem);
      this.items.push(newItem);

      return { success: true };
    }
  }

  switchUnit(id: number, currentSatuan: string, targetSatuan: string) {
    const item = this.items.find((i) => i.id === id && i.satuan === currentSatuan);
    if (!item) return;
    if (targetSatuan === item.satuan_dasar) {
      item.satuan = item.satuan_dasar;
      item.konversi_qty = 1;
      item.harga_asli = item.harga_dasar;
    } else {
      const opt = item.multi_satuan?.find((m) => m.nama_satuan === targetSatuan);
      if (!opt) return;
      item.satuan = opt.nama_satuan;
      item.konversi_qty = opt.konversi;
      item.harga_asli = opt.harga_jual;
    }
    item.is_timbangan = ['kg', 'ons', 'gr', 'gram', 'l', 'liter'].includes(item.satuan.toLowerCase());
    this.refreshItemPricing(item);
  }

  updateQuantity(id: number, qty: number): { success: boolean; message?: string } {
    const item = this.items.find((i) => i.id === id);
    if (!item) return { success: false, message: 'Barang tidak ada di keranjang' };

    const cleanQty = item.is_timbangan ? Number(qty.toFixed(3)) : Math.round(qty);

    if (cleanQty <= 0) {
      this.removeItem(id);
      return { success: true };
    }

    if (cleanQty > item.stok_barang) {
      return {
        success: false,
        message: `Jumlah melebihi stok tersedia (${item.stok_barang} ${item.satuan}).`,
      };
    }

    item.jumlah_barang = cleanQty;
    this.refreshItemPricing(item);
    return { success: true };
  }

  increment(id: number): { success: boolean; message?: string } {
    const item = this.items.find((i) => i.id === id);
    if (!item) return { success: false };
    const step = item.is_timbangan ? 0.25 : 1;
    return this.updateQuantity(id, Number((item.jumlah_barang + step).toFixed(3)));
  }

  decrement(id: number): { success: boolean; message?: string } {
    const item = this.items.find((i) => i.id === id);
    if (!item) return { success: false };
    const step = item.is_timbangan ? 0.25 : 1;
    return this.updateQuantity(id, Number((item.jumlah_barang - step).toFixed(3)));
  }

  removeItem(id: number) {
    this.items = this.items.filter((i) => i.id !== id);
  }

  loadParkedItems(parkedItems: CartItem[]) {
    this.items = parkedItems.map((i) => ({ ...i }));
    this.diskonTotal = 0;
  }

  setDiskonTotal(amount: number) {
    this.diskonTotal = Math.max(0, Math.round(amount));
  }

  clear() {
    this.items = [];
    this.diskonTotal = 0;
  }
}

export const cart = new CartStore();
