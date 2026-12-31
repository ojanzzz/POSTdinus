<svelte:head>
    <title>POSTdinus | Kasir</title>
</svelte:head>

<script lang="ts">
  import { onMount, onDestroy, tick } from 'svelte';
  import { cart, type CartItem } from '../stores/cart.svelte';
  import { auth } from '../stores/auth.svelte';
  import { sse } from '../stores/sse.svelte';
  import { toast } from '../stores/toast.svelte';
  import { confirmDialog, dialog } from '../stores/dialog.svelte';
  import { shortcutsStore } from '../stores/shortcuts.svelte';
  import { isAndroidApk, openCustomerDisplayPopup } from '../utils/platform';
  import { api } from '../api/api';
  import { formatRupiah, formatNumber, formatIDR, parseIDR, formatDateTime } from '../utils/format';
  import Button from '../components/ui/Button.svelte';
  import Badge from '../components/ui/Badge.svelte';
  import Rupiah from '../components/ui/Rupiah.svelte';
  import BarcodeSearchModal from '../components/pos/BarcodeSearchModal.svelte';
  import PaymentModal, { type ReceiptData } from '../components/pos/PaymentModal.svelte';
  import ReceiptModal from '../components/pos/ReceiptModal.svelte';
  import TablePagination from '../components/ui/TablePagination.svelte';
  import Modal from '../components/ui/Modal.svelte';
  import { triggerCashDrawer, DEFAULT_CASHDRAWER_CONFIG } from '../utils/cashdrawer';
  import { renderReceiptHtml, printReceiptFast, type StoreInfo } from '../utils/receipt';
  import { DEFAULT_SHORTCUTS, mergeShortcuts, matchesShortcut, isShortcutKeyRegistered, isPlainSingleKeyCombo, formatShortcutDisplay, type ShortcutMap } from '../utils/shortcuts';
  import {
    ShoppingBag,
    ScanBarcode,
    Search,
    Trash2,
    Plus,
    Minus,
    ShoppingCart,
    CreditCard,
    RotateCcw,
    CornerDownLeft,
    Keyboard,
    AlertTriangle,
    PackageOpen,
    Banknote,
    Coins,
    Check,
    PauseCircle,
    PlayCircle,
    Clock,
    Lock,
    Printer,
    Receipt,
    Scale,
    Percent,
    Edit3,
    ShieldCheck,
    UserPlus,
    Award,
    Monitor,
    Undo2,
    Usb,
    X
  } from 'lucide-svelte';

  let searchQuery = $state('');
  let isSearching = $state(false);
  let searchResults = $state<any[]>([]);
  let searchModalOpen = $state(false);
  let paymentModalOpen = $state(false);
  let receiptModalOpen = $state(false);
  let lastReceiptData = $state<ReceiptData | null>(null);

  let searchInputElement = $state<HTMLInputElement | null>(null);

  // Barcode Scanner Hardware Integration
  let barcodeBuffer = '';
  let lastKeyTime = 0;
  let isScanningActive = $state(false);

  // Selected Cart Item Index for Keyboard Shortcuts (F2, Del/F4)
  let selectedItemId = $state<number | null>(null);

  // Pagination & Page Size Limit for Cart Items
  const LIMIT_OPTIONS = [5, 10, 100];
  let pageSize = $state(5);
  let currentPage = $state(1);
  const totalPages = $derived(Math.ceil(cart.items.length / pageSize) || 1);

  $effect(() => {
    if (currentPage > totalPages) currentPage = totalPages;
    if (currentPage < 1) currentPage = 1;
  });

  const paginatedCartItems = $derived(
    cart.items.slice((currentPage - 1) * pageSize, currentPage * pageSize)
  );

  // Shift Management State
  let activeShift = $state<any | null>(null);
  let isShiftLoading = $state(true);
  let openShiftModalOpen = $state(false);
  let closeShiftModalOpen = $state(false);
  let modalAwalRaw = $state('');
  let uangFisikRaw = $state('');
  let shiftNote = $state('');
  let closedShiftSummary = $state<any | null>(null);

  // Pending / Hold Transaksi State
  let pendingList = $state<any[]>([]);
  let holdModalOpen = $state(false);
  let pendingListModalOpen = $state(false);
  let holdQueueName = $state('');
  let holdNote = $state('');
  let isHoldingCart = $state(false);
  let isPendingActionBusy = $state(false);
  let selectedPendingIdx = $state(0);

  // Kasir Shift Sales & Reprint State (No HPP/Profit)
  let shiftReportModalOpen = $state(false);
  let shiftSalesData = $state<any | null>(null);
  let isLoadingShiftSales = $state(false);

  // Edit Qty Modal (F2 - supports decimal for scale items)
  let qtyModalOpen = $state(false);
  let qtyTargetItem = $state<CartItem | null>(null);
  let qtyInputVal = $state('');

  // Manual Discount Modal
  let discountModalOpen = $state(false);
  let discountRaw = $state('');
  let verifiedDiscountPin = $state('');

  // Live Suggest Produk
  let liveSuggestions = $state<any[]>([]);
  let showLiveSuggest = $state(false);
  let suggestActiveIdx = $state(-1);
  let liveSuggestTimer: any = null;

  function onProductSearchInput(val: string) {
    clearTimeout(liveSuggestTimer);
    const q = val.trim();
    if (!q) {
      liveSuggestions = [];
      showLiveSuggest = false;
      suggestActiveIdx = -1;
      return;
    }
    liveSuggestTimer = setTimeout(async () => {
      try {
        const res = await api.get<any[]>(`/api/cari_barang?barang=${encodeURIComponent(q)}&limit=10`);
        liveSuggestions = Array.isArray(res) ? res : [];
        showLiveSuggest = liveSuggestions.length > 0;
        suggestActiveIdx = liveSuggestions.length > 0 ? 0 : -1;
      } catch {
        liveSuggestions = [];
        showLiveSuggest = false;
      }
    }, 180);
  }

  function pickLiveSuggestion(item: any) {
    showLiveSuggest = false;
    liveSuggestions = [];
    handleSearchSelect(item);
    searchQuery = '';
    focusSearchInput();
  }

  // Member / Pelanggan State (Smart Search + Quick Add + Klaim)
  let memberSearchQuery = $state('');
  let memberSearchInputEl = $state<HTMLInputElement | null>(null);
  let selectedMember = $state<any | null>(null);
  let memberResults = $state<any[]>([]);
  let memberSearchedOnce = $state(false);
  let memberSuggestTimer: any = null;

  let quickMemberModalOpen = $state(false);
  let quickMemberNama = $state('');
  let quickMemberHp = $state('');
  let quickMemberCatatan = $state('');
  let quickMemberSaving = $state(false);
  let quickMemberDuplicate = $state<any | null>(null);

  let claimModalOpen = $state(false);
  let claimTargetTx = $state<any | null>(null);
  let claimMemberQuery = $state('');
  let claimMemberResults = $state<any[]>([]);
  let claimSubmitting = $state(false);

  // Refund / Retur Struk State
  let refundModalOpen = $state(false);
  let refundStrukQuery = $state('');
  let refundLoading = $state(false);
  let refundData = $state<{ transaksi: any; items: any[] } | null>(null);
  let refundQtyMap = $state<Record<number, number>>({});
  let refundAlasan = $state('');
  let refundMetode = $state<'cash' | 'non_tunai'>('cash');
  let refundPin = $state('');
  let refundRequirePin = $state(false);
  let refundSubmitting = $state(false);

  // Live Digital Scale (Web Serial API)
  let scaleConnected = $state(false);
  let scaleLiveWeight = $state<number | null>(null);
  let scalePort: any = null;

  async function connectDigitalScale() {
    if (typeof navigator === 'undefined' || !('serial' in navigator)) {
      toast.warning('Browser ini tidak mendukung Web Serial API untuk timbangan USB.');
      return;
    }
    try {
      if (scaleConnected && scalePort) {
        try { await scalePort.close(); } catch {}
        scalePort = null;
        scaleConnected = false;
        scaleLiveWeight = null;
        toast.info('Timbangan USB diputuskan.');
        return;
      }
      const port = await (navigator as any).serial.requestPort();
      await port.open({ baudRate: 9600 });
      scalePort = port;
      scaleConnected = true;
      toast.success('Timbangan USB terhubung.');

      const decoder = new TextDecoderStream();
      port.readable.pipeTo(decoder.writable).catch(() => {});
      const reader = decoder.readable.getReader();
      let buf = '';
      while (scaleConnected) {
        const { value, done } = await reader.read();
        if (done) break;
        if (value) {
          buf += value;
          const lines = buf.split(/[\r\n]+/);
          buf = lines.pop() || '';
          for (const line of lines) {
            const match = line.match(/(\d+(?:\.\d+)?)/);
            if (match) {
              const w = Number(match[1]);
              if (!Number.isNaN(w) && w >= 0) {
                scaleLiveWeight = w;
                const target = cart.items.find((i) => i.id === selectedItemId) || cart.items[cart.items.length - 1];
                if (target && (target.is_timbangan || ['kg', 'ons', 'gr'].includes((target.satuan || '').toLowerCase()))) {
                  cart.updateQuantity(target.id, w);
                }
              }
            }
          }
        }
      }
    } catch (e: any) {
      scaleConnected = false;
      if (e?.name !== 'NotFoundError') {
        toast.error('Gagal menghubungkan timbangan USB.');
      }
    }
  }

  // Customer Display Realtime Broadcast
  $effect(() => {
    if (paymentModalOpen) return;
    try {
      const payload = {
        mode: cart.items.length > 0 ? 'cart' : 'idle',
        items: cart.items.map((i) => ({
          nama_barang: i.nama_barang,
          qty: i.jumlah_barang,
          satuan: i.satuan || 'pcs',
          harga_jual: i.harga_jual,
          diskon_item: i.diskon_item || 0,
          subtotal: Math.round(i.harga_jual * i.jumlah_barang) - (i.diskon_item || 0),
        })),
        subtotal: cart.subtotalAmount,
        diskon_total: cart.diskonTotal,
        poin_discount: 0,
        total: cart.totalAmount,
        member: selectedMember ? { nama: selectedMember.nama, level: selectedMember.level, poin: selectedMember.poin } : null,
        updated_at: Date.now(),
      };
      localStorage.setItem('postdinus_customer_display_state', JSON.stringify(payload));
      if (typeof BroadcastChannel !== 'undefined') {
        const ch = new BroadcastChannel('postdinus_customer_display');
        ch.postMessage(payload);
        ch.close();
      }
    } catch {}
  });

  function onMemberInput(val: string) {
    clearTimeout(memberSuggestTimer);
    const q = val.trim();
    if (!q) {
      memberResults = [];
      memberSearchedOnce = false;
      return;
    }
    memberSuggestTimer = setTimeout(async () => {
      try {
        const res = await api.get<any[]>(`/api/member?q=${encodeURIComponent(q)}`);
        memberResults = Array.isArray(res) ? res : [];
        memberSearchedOnce = true;
      } catch {
        memberResults = [];
      }
    }, 180);
  }

  async function searchMember() {
    if (!memberSearchQuery.trim()) {
      memberResults = [];
      memberSearchedOnce = false;
      return;
    }
    try {
      const res = await api.get<any[]>(`/api/member?q=${encodeURIComponent(memberSearchQuery.trim())}`);
      memberResults = Array.isArray(res) ? res : [];
      memberSearchedOnce = true;
      if (memberResults.length === 1) {
        selectMember(memberResults[0]);
      }
    } catch {}
  }

  function openQuickAddMember(prefill = '') {
    const clean = prefill.trim();
    const isPhone = /^[0-9+]+$/.test(clean);
    quickMemberNama = isPhone ? '' : clean;
    quickMemberHp = isPhone ? clean : '';
    quickMemberCatatan = '';
    quickMemberDuplicate = null;
    quickMemberModalOpen = true;
  }

  async function submitQuickMember() {
    if (!quickMemberNama.trim() || !quickMemberHp.trim()) {
      toast.warning('Nama dan No. HP wajib diisi.');
      return;
    }
    quickMemberSaving = true;
    quickMemberDuplicate = null;
    try {
      const res = await fetch('/api/member', {
        method: 'POST',
        headers: {
          token: localStorage.getItem('token') || '',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          nama: quickMemberNama.trim(),
          no_hp: quickMemberHp.trim(),
          catatan: quickMemberCatatan.trim(),
        }),
      });
      const data = await res.json();
      if (res.status === 409 && data.duplicate) {
        quickMemberDuplicate = data.existing;
        toast.warning(data.message || 'No. HP sudah terdaftar.');
        return;
      }
      if (!res.ok) {
        toast.error(data.message || 'Gagal mendaftarkan member.');
        return;
      }
      selectMember(data);
      quickMemberModalOpen = false;
      toast.success(`Member baru ${data.nama} terdaftar & dipilih!`);
    } catch {
      toast.error('Gagal mendaftarkan member.');
    } finally {
      quickMemberSaving = false;
    }
  }

  async function searchClaimMember() {
    if (!claimMemberQuery.trim()) return;
    try {
      const res = await api.get<any[]>(`/api/member?q=${encodeURIComponent(claimMemberQuery.trim())}`);
      claimMemberResults = Array.isArray(res) ? res : [];
    } catch {}
  }

  async function submitClaimMember(memberObj: any) {
    if (!claimTargetTx) return;
    claimSubmitting = true;
    try {
      const res: any = await api.post('/api/klaim_member', {
        penjualan_id: claimTargetTx.id,
        member_id: memberObj.id,
      });
      toast.success(`+${res.poin_earned || 0} poin berhasil diklaim untuk ${memberObj.nama}!`);
      claimModalOpen = false;
      openShiftReport();
    } catch (e: any) {
      toast.error(e?.message || 'Gagal klaim poin member.');
    } finally {
      claimSubmitting = false;
    }
  }

  async function searchRefundStruk() {
    if (!refundStrukQuery.trim()) return;
    refundLoading = true;
    refundData = null;
    refundRequirePin = false;
    try {
      const res: any = await api.get(`/api/refund_struk?no_struk=${encodeURIComponent(refundStrukQuery.trim())}`);
      refundData = res;
      const qMap: Record<number, number> = {};
      for (const it of res.items || []) {
        qMap[Number(it.barang_id)] = 0;
      }
      refundQtyMap = qMap;
    } catch {
      toast.error('Struk tidak ditemukan.');
    } finally {
      refundLoading = false;
    }
  }

  async function submitRefund() {
    if (!refundData?.transaksi || !refundAlasan.trim()) {
      toast.warning('Isi alasan retur/refund.');
      return;
    }
    const items = Object.entries(refundQtyMap)
      .map(([barang_id, qty]) => ({ barang_id: Number(barang_id), qty: Number(qty) }))
      .filter((x) => x.qty > 0);
    if (items.length === 0) {
      toast.warning('Pilih minimal 1 barang untuk diretur.');
      return;
    }
    refundSubmitting = true;
    try {
      const res = await fetch('/api/refund_struk', {
        method: 'POST',
        headers: {
          token: localStorage.getItem('token') || '',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          penjualan_id: refundData.transaksi.id,
          alasan: refundAlasan.trim(),
          metode_refund: refundMetode,
          supervisor_pin: refundPin.trim() || undefined,
          items,
        }),
      });
      const data = await res.json();
      if (res.status === 403 && data.require_pin) {
        refundRequirePin = true;
        toast.warning(data.message || 'Masukkan PIN Supervisor.');
        return;
      }
      if (!res.ok) {
        toast.error(data.message || 'Gagal memproses refund.');
        return;
      }
      toast.success(`Refund ${data.no_struk} berhasil (${formatRupiah(data.total_refund)}). Stok dikembalikan.`);
      refundModalOpen = false;
      refundData = null;
      refundAlasan = '';
      refundMetode = 'cash';
      refundPin = '';
      refundRequirePin = false;
    } catch {
      toast.error('Gagal memproses refund.');
    } finally {
      refundSubmitting = false;
    }
  }

  function selectMember(m: any) {
    selectedMember = m;
    memberResults = [];
    memberSearchedOnce = false;
    memberSearchQuery = '';
    if (m.diskon_persen > 0 && cart.subtotalAmount > 0) {
      cart.setDiskonTotal(Math.round((cart.subtotalAmount * m.diskon_persen) / 100));
    }
    toast.success(`Member: ${m.nama} (${m.poin} pts) dipilih.`);
  }

  // Delete / Void Audit & Supervisor PIN Modal
  let auditModalOpen = $state(false);
  let auditActionType = $state<'hapus_item' | 'void_keranjang' | 'diskon_manual'>('hapus_item');
  let auditTargetItem = $state<CartItem | null>(null);
  let auditReason = $state('Salah Scan');
  let auditCustomReason = $state('');
  let supervisorPinInput = $state('');
  let supervisorPinError = $state('');
  let pendingManualDiscount = $state(0);

  const supervisorPinEnabled = $derived(Boolean((auth.publicInfo as any)?.supervisor?.pin_enabled));
  const supervisorPinThreshold = $derived(Number((auth.publicInfo as any)?.supervisor?.pin_threshold) || 50000);

  const needsSupervisorPin = $derived.by(() => {
    if (!supervisorPinEnabled) return false;
    if (auditActionType === 'diskon_manual') return true;
    if (auditActionType === 'void_keranjang') return cart.totalAmount >= supervisorPinThreshold;
    if (auditActionType === 'hapus_item' && auditTargetItem) {
      return (auditTargetItem.harga_jual * auditTargetItem.jumlah_barang) >= supervisorPinThreshold;
    }
    return false;
  });

  function setPageSize(newSize: number) {
    pageSize = newSize;
    currentPage = 1;
    try { localStorage.setItem('kasir_table_limit', String(newSize)); } catch (_) {}
  }

  function jumpToItem(id: number) {
    selectedItemId = id;
    tick().then(() => {
      const idx = cart.items.findIndex((item) => item.id === id);
      if (idx !== -1) currentPage = Math.floor(idx / pageSize) + 1;
    });
  }

  function focusSearchInput() {
    if (sse.status !== 'online' || dialog.isOpen) return;
    if (openShiftModalOpen || closeShiftModalOpen || holdModalOpen || pendingListModalOpen || shiftReportModalOpen || qtyModalOpen || auditModalOpen || discountModalOpen || paymentModalOpen || receiptModalOpen || searchModalOpen || quickMemberModalOpen || claimModalOpen || refundModalOpen) return;
    tick().then(() => {
      searchInputElement?.focus();
      searchInputElement?.select();
    });
  }

  let isReceiptEnabled = $state(true);
  let strukTemplate = $state<string | null>(null);
  let strukAutoPrint = $state(false);
  let strukSilentPrint = $state(true);
  let strukCompactMode = $state(false);
  let strukPaperWidth = $state<'58mm' | '80mm'>('58mm');
  let strukPrinterName = $state('');
  const shortcuts = $derived(shortcutsStore.map);
  let sseUnsub: (() => void) | null = null;

  async function loadShortcuts() {
    await shortcutsStore.refresh();
  }

  async function checkReceiptSetting() {
    try {
      const res = await api.get<{
        enabled?: boolean | string | null;
        content?: string | null;
        store_struk?: string | null;
        auto_print?: boolean | string | null;
        silent_print?: boolean | string | null;
        compact_mode?: boolean | string | null;
        paper_width?: string | null;
        printer_name?: string | null;
      }>('/api/settings/struk');
      if (res && res.enabled !== undefined && res.enabled !== null) {
        isReceiptEnabled = String(res.enabled).toLowerCase() === 'true' || res.enabled === true;
      }
      if (res?.auto_print !== undefined && res.auto_print !== null) {
        strukAutoPrint = String(res.auto_print).toLowerCase() === 'true' || res.auto_print === true;
      }
      if (res?.silent_print !== undefined && res.silent_print !== null) {
        strukSilentPrint = String(res.silent_print).toLowerCase() === 'true' || res.silent_print === true;
      }
      if (res?.compact_mode !== undefined && res.compact_mode !== null) {
        strukCompactMode = String(res.compact_mode).toLowerCase() === 'true' || res.compact_mode === true;
      }
      if (res?.paper_width === '80mm' || res?.paper_width === '58mm') {
        strukPaperWidth = res.paper_width;
      }
      if (typeof res?.printer_name === 'string') {
        strukPrinterName = res.printer_name;
      }
      const val = res?.store_struk ?? res?.content;
      if (val && val.trim()) {
        strukTemplate = val;
      }
    } catch {}
  }

  async function loadShiftStatus() {
    isShiftLoading = true;
    try {
      const res = await api.get<{ active: any | null }>('/api/shift');
      activeShift = res?.active || null;
      if (!activeShift) {
        openShiftModalOpen = true;
      }
    } catch {} finally {
      isShiftLoading = false;
    }
  }

  async function loadPendingTransaksi() {
    try {
      const res = await api.get<any[]>('/api/pending_transaksi');
      pendingList = Array.isArray(res) ? res : [];
      if (selectedPendingIdx >= pendingList.length) {
        selectedPendingIdx = Math.max(0, pendingList.length - 1);
      }
    } catch {}
  }

  onMount(() => {
    focusSearchInput();
    checkReceiptSetting();
    loadShortcuts();
    auth.fetchPublicInfo();
    loadShiftStatus();
    loadPendingTransaksi();

    const savedLimit = localStorage.getItem('kasir_table_limit');
    if (savedLimit && LIMIT_OPTIONS.includes(Number(savedLimit))) {
      pageSize = Number(savedLimit);
    }

    sseUnsub = sse.subscribe((event) => {
      if (event?.code === 'UPDATE_STRUK_SETTING' && event?.data) {
        if (event.data.enabled !== undefined) {
          isReceiptEnabled = String(event.data.enabled).toLowerCase() === 'true' || event.data.enabled === true;
        }
        if (event.data.auto_print !== undefined) {
          strukAutoPrint = String(event.data.auto_print).toLowerCase() === 'true' || event.data.auto_print === true;
        }
        if (event.data.silent_print !== undefined) {
          strukSilentPrint = String(event.data.silent_print).toLowerCase() === 'true' || event.data.silent_print === true;
        }
        if (event.data.compact_mode !== undefined) {
          strukCompactMode = String(event.data.compact_mode).toLowerCase() === 'true' || event.data.compact_mode === true;
        }
        if (event.data.paper_width === '80mm' || event.data.paper_width === '58mm') {
          strukPaperWidth = event.data.paper_width;
        }
        if (typeof event.data.printer_name === 'string') {
          strukPrinterName = event.data.printer_name;
        }
        if (event.data.content) {
          strukTemplate = event.data.content;
        }
      }
      if (event?.code === 'UPDATE_SHORTCUTS_SETTING' && event?.data) {
        shortcutsStore.apply(event.data);
      }
      if (event?.code === 'UPDATE_SUPERVISOR_SETTINGS' || event?.code === 'UPDATE_MEMBER_SETTINGS') {
        auth.fetchPublicInfo();
      }
      if (event?.code === 'UPDATE_PENDING_TRANSAKSI' || event?.code === 'OK') {
        loadPendingTransaksi();
      }
    });
  });

  onDestroy(() => {
    if (sseUnsub) sseUnsub();
  });

  function playScanBeep(success = true) {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = success ? 'sine' : 'sawtooth';
      osc.frequency.setValueAtTime(success ? 1760 : 220, ctx.currentTime);
      gain.gain.setValueAtTime(success ? 0.15 : 0.12, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + (success ? 0.09 : 0.18));
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + (success ? 0.09 : 0.18));
    } catch {}
  }

  async function handleBarcodeDirectInput(code: string) {
    if (sse.status !== 'online') {
      toast.warning('Server sedang terputus (SSE offline).');
      return;
    }
    if (!activeShift) {
      openShiftModalOpen = true;
      toast.warning('Silakan buka shift kasir terlebih dahulu.');
      return;
    }

    const query = code.trim();
    if (!query) return;

    isSearching = true;
    try {
      const res = await api.get<any[]>(`/api/cari_barang?barang=${encodeURIComponent(query)}`);
      if (!Array.isArray(res) || res.length === 0) {
        playScanBeep(false);
        toast.error(`Produk barcode "${query}" tidak ditemukan.`);
        searchQuery = '';
        focusSearchInput();
        return;
      }

      if (res.length === 1) {
        const item = res[0];
        const qtyToAdd = item.scanned_qty ? Number(item.scanned_qty) : 1;
        const addRes = cart.addItem(item, qtyToAdd);
        if (addRes.success) {
          playScanBeep(true);
          isScanningActive = true;
          setTimeout(() => { isScanningActive = false; }, 1200);
          jumpToItem(item.id);
          toast.success(`Ditambahkan: ${item.nama_barang} (${formatNumber(qtyToAdd)} ${item.satuan || 'pcs'})`);
        } else {
          toast.error(addRes.message || 'Gagal menambahkan produk');
        }
        searchQuery = '';
        focusSearchInput();
      } else {
        playScanBeep(true);
        searchResults = res;
        searchModalOpen = true;
      }
    } catch (err: any) {
      toast.error(err?.message || 'Gagal mencari produk barcode');
      focusSearchInput();
    } finally {
      isSearching = false;
    }
  }

  async function handleSearch() {
    if (sse.status !== 'online') {
      toast.warning('Server sedang terputus (SSE offline).');
      return;
    }
    if (!activeShift) {
      openShiftModalOpen = true;
      toast.warning('Silakan buka shift kasir terlebih dahulu.');
      return;
    }

    const query = searchQuery.trim();
    if (!query) {
      toast.warning('Silakan masukkan barcode atau nama produk terlebih dahulu.');
      focusSearchInput();
      return;
    }

    isSearching = true;
    try {
      const res = await api.get<any[]>(`/api/cari_barang?barang=${encodeURIComponent(query)}`);
      if (!Array.isArray(res) || res.length === 0) {
        playScanBeep(false);
        toast.error(`Produk "${query}" tidak ditemukan atau stok habis.`);
        focusSearchInput();
        return;
      }

      if (res.length === 1) {
        const item = res[0];
        const qtyToAdd = item.scanned_qty ? Number(item.scanned_qty) : 1;
        const addRes = cart.addItem(item, qtyToAdd);
        if (addRes.success) {
          playScanBeep(true);
          isScanningActive = true;
          setTimeout(() => { isScanningActive = false; }, 1200);
          jumpToItem(item.id);
          toast.success(`Ditambahkan: ${item.nama_barang}`);
          searchQuery = '';
        } else {
          toast.error(addRes.message || 'Gagal menambahkan produk');
        }
        focusSearchInput();
      } else {
        searchResults = res;
        searchModalOpen = true;
      }
    } catch (err: any) {
      toast.error(err?.message || 'Gagal mencari produk');
    } finally {
      isSearching = false;
    }
  }

  function handleSearchSelect(product: any) {
    const qtyToAdd = product.scanned_qty ? Number(product.scanned_qty) : 1;
    const addRes = cart.addItem(product, qtyToAdd);
    if (addRes.success) {
      jumpToItem(product.id);
      toast.success(`Ditambahkan: ${product.nama_barang}`);
      searchQuery = '';
      searchModalOpen = false;
      focusSearchInput();
    } else {
      toast.error(addRes.message || 'Gagal menambahkan produk');
    }
  }

  function handleSearchKeydown(e: KeyboardEvent) {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleSearch();
    } else if (e.key === 'Escape') {
      searchQuery = '';
    }
  }

  // Shift Handlers
  async function handleOpenShift() {
    const modalNum = parseIDR(modalAwalRaw);
    try {
      const created = await api.post<any>('/api/shift', { modal_awal: modalNum, catatan: shiftNote.trim() });
      activeShift = created;
      openShiftModalOpen = false;
      modalAwalRaw = '';
      shiftNote = '';
      toast.success('Shift kasir berhasil dibuka!');
      focusSearchInput();
    } catch (e: any) {
      toast.error(e?.message || 'Gagal membuka shift');
    }
  }

  async function handleCloseShift() {
    const fisikNum = parseIDR(uangFisikRaw);
    try {
      const closed = await api.patch<any>('/api/shift', { uang_fisik_akhir: fisikNum, catatan: shiftNote.trim() });
      closedShiftSummary = closed;
      activeShift = null;
      uangFisikRaw = '';
      shiftNote = '';
      toast.success('Shift kasir berhasil ditutup!');
    } catch (e: any) {
      toast.error(e?.message || 'Gagal menutup shift');
    }
  }

  // Pending / Hold Handlers
  function openPendingListModal() {
    selectedPendingIdx = 0;
    pendingListModalOpen = true;
    loadPendingTransaksi();
  }

  function openHoldModal() {
    if (cart.items.length === 0) {
      openPendingListModal();
      return;
    }
    holdQueueName = `Antrean #${pendingList.length + 1}`;
    holdNote = '';
    holdModalOpen = true;
  }

  async function confirmHoldCart() {
    if (isHoldingCart) return;
    if (sse.status !== 'online') {
      toast.warning('Server sedang terputus (SSE offline).');
      return;
    }
    if (cart.items.length === 0) {
      holdModalOpen = false;
      return;
    }
    isHoldingCart = true;
    try {
      await api.post('/api/pending_transaksi', {
        nama_antrean: holdQueueName.trim() || `Antrean #${pendingList.length + 1}`,
        catatan: holdNote.trim(),
        items: cart.items,
        total_amount: cart.totalAmount
      });
      cart.clear();
      selectedItemId = null;
      holdModalOpen = false;
      await loadPendingTransaksi();
      toast.success('Transaksi berhasil diparkir sementara.');
      focusSearchInput();
    } catch (e: any) {
      toast.error(e?.message || 'Gagal memarkir transaksi');
    } finally {
      isHoldingCart = false;
    }
  }

  async function resumePendingCart(pending: any) {
    if (!pending || isPendingActionBusy) return;
    if (sse.status !== 'online') {
      toast.warning('Server sedang terputus (SSE offline).');
      return;
    }

    let items: CartItem[];
    try {
      const parsed = JSON.parse(pending.items_json);
      if (!Array.isArray(parsed) || parsed.length === 0) {
        toast.error('Data transaksi pending tidak valid atau kosong.');
        return;
      }
      items = parsed as CartItem[];
    } catch {
      toast.error('Gagal membaca item transaksi pending.');
      return;
    }

    if (cart.items.length > 0) {
      const ok = await confirmDialog({
        title: 'Ganti Isi Keranjang?',
        message: `Keranjang saat ini masih berisi ${cart.items.length} jenis barang. Ganti dengan antrean "${pending.nama_antrean}"?`,
        confirmText: 'Ganti Keranjang',
        cancelText: 'Batal',
        variant: 'warning',
      });
      if (!ok) return;
    }

    isPendingActionBusy = true;
    try {
      await api.delete('/api/pending_transaksi', new URLSearchParams({ id: String(pending.id) }));
      cart.loadParkedItems(items);
      selectedItemId = items[items.length - 1]?.id ?? null;
      currentPage = 1;
      pendingListModalOpen = false;
      await loadPendingTransaksi();
      toast.success(`Transaksi "${pending.nama_antrean}" dilanjutkan.`);
      focusSearchInput();
    } catch (e: any) {
      await loadPendingTransaksi();
      if (e?.status === 404) {
        toast.warning('Transaksi pending sudah dilanjutkan atau dihapus di perangkat lain.');
      } else {
        toast.error(e?.message || 'Gagal melanjutkan transaksi pending.');
      }
    } finally {
      isPendingActionBusy = false;
    }
  }

  async function deletePendingCart(id: number) {
    if (isPendingActionBusy) return;
    const target = pendingList.find((p) => p.id === id);
    const ok = await confirmDialog({
      title: 'Hapus Transaksi Pending?',
      message: `Antrean "${target?.nama_antrean || '#' + id}" akan dihapus permanen.`,
      confirmText: 'Hapus',
      cancelText: 'Batal',
      variant: 'danger',
    });
    if (!ok) return;

    isPendingActionBusy = true;
    try {
      await api.delete('/api/pending_transaksi', new URLSearchParams({ id: String(id) }));
      await loadPendingTransaksi();
      toast.info('Transaksi pending dihapus.');
    } catch (e: any) {
      await loadPendingTransaksi();
      if (e?.status === 404) {
        toast.warning('Transaksi pending sudah tidak ada.');
      } else {
        toast.error(e?.message || 'Gagal menghapus transaksi pending.');
      }
    } finally {
      isPendingActionBusy = false;
    }
  }

  function handlePendingModalKeydown(e: KeyboardEvent) {
    if (!pendingListModalOpen || dialog.isOpen) return;
    if (pendingList.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      selectedPendingIdx = Math.min(pendingList.length - 1, selectedPendingIdx + 1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      selectedPendingIdx = Math.max(0, selectedPendingIdx - 1);
    } else if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'BUTTON' || target.tagName === 'A' || target.closest('button'))) return;
      e.preventDefault();
      const item = pendingList[selectedPendingIdx];
      if (item) resumePendingCart(item);
    }
  }

  // Qty Edit Modal (F2)
  function openQtyEdit(item: CartItem) {
    qtyTargetItem = item;
    qtyInputVal = String(item.jumlah_barang);
    qtyModalOpen = true;
  }

  function submitQtyEdit() {
    if (!qtyTargetItem) return;
    const val = Number(qtyInputVal.replace(',', '.'));
    if (Number.isNaN(val) || val <= 0) {
      toast.error('Masukkan jumlah yang valid (> 0).');
      return;
    }
    const res = cart.updateQuantity(qtyTargetItem.id, val);
    if (res.success) {
      qtyModalOpen = false;
      focusSearchInput();
    } else {
      toast.error(res.message || 'Stok tidak mencukupi.');
    }
  }

  // Audit & Supervisor PIN Flow for Delete Item / Void Cart / Manual Discount
  function requestRemoveItem(item: CartItem) {
    auditActionType = 'hapus_item';
    auditTargetItem = item;
    auditReason = 'Salah Scan';
    auditCustomReason = '';
    supervisorPinInput = '';
    supervisorPinError = '';
    auditModalOpen = true;
  }

  function requestVoidCart() {
    if (cart.items.length === 0) return;
    auditActionType = 'void_keranjang';
    auditTargetItem = null;
    auditReason = 'Pelanggan Batal';
    auditCustomReason = '';
    supervisorPinInput = '';
    supervisorPinError = '';
    auditModalOpen = true;
  }

  function openManualDiscountModal() {
    if (cart.items.length === 0) return;
    discountRaw = cart.diskonTotal > 0 ? formatIDR(cart.diskonTotal) : '';
    discountModalOpen = true;
  }

  function proceedManualDiscount() {
    const disc = parseIDR(discountRaw);
    if (supervisorPinEnabled && disc > 0) {
      pendingManualDiscount = disc;
      discountModalOpen = false;
      auditActionType = 'diskon_manual';
      auditTargetItem = null;
      auditReason = 'Diskon Manual Kasir';
      auditCustomReason = '';
      supervisorPinInput = '';
      supervisorPinError = '';
      auditModalOpen = true;
    } else {
      verifiedDiscountPin = '';
      cart.setDiskonTotal(disc);
      discountModalOpen = false;
      toast.success('Diskon transaksi diterapkan.');
      focusSearchInput();
    }
  }

  async function confirmAuditAction() {
    if (needsSupervisorPin) {
      if (!supervisorPinInput.trim()) {
        supervisorPinError = 'PIN Supervisor wajib diisi.';
        return;
      }
      try {
        const res = await fetch('/api/verify_supervisor_pin', {
          method: 'POST',
          headers: { token: localStorage.getItem('token') || '', 'Content-Type': 'application/json' },
          body: JSON.stringify({ pin: supervisorPinInput.trim() })
        });
        if (!res.ok) {
          supervisorPinError = 'PIN Supervisor salah!';
          return;
        }
      } catch {
        supervisorPinError = 'Gagal verifikasi PIN.';
        return;
      }
    }

    const finalReason = auditReason === 'Lainnya' ? (auditCustomReason.trim() || 'Lainnya') : auditReason;

    try {
      if (auditActionType === 'hapus_item' && auditTargetItem) {
        await api.post('/api/audit_hapus', {
          tipe_aksi: 'hapus_item',
          barang_id: auditTargetItem.id,
          nama_barang: auditTargetItem.nama_barang,
          qty: auditTargetItem.jumlah_barang,
          harga: auditTargetItem.harga_jual,
          total_nilai: Math.round(auditTargetItem.harga_jual * auditTargetItem.jumlah_barang),
          alasan: finalReason,
          supervisor_pin_used: needsSupervisorPin
        });
        cart.removeItem(auditTargetItem.id);
        toast.info(`Item "${auditTargetItem.nama_barang}" dihapus.`);
      } else if (auditActionType === 'void_keranjang') {
        await api.post('/api/audit_hapus', {
          tipe_aksi: 'void_keranjang',
          nama_barang: `Void Keranjang (${cart.items.length} item)`,
          qty: cart.totalItems,
          harga: cart.totalAmount,
          total_nilai: cart.totalAmount,
          alasan: finalReason,
          supervisor_pin_used: needsSupervisorPin
        });
        verifiedDiscountPin = '';
        cart.clear();
        toast.info('Keranjang dibatalkan (Void).');
      } else if (auditActionType === 'diskon_manual') {
        await api.post('/api/audit_hapus', {
          tipe_aksi: 'diskon_manual',
          nama_barang: 'Diskon Manual Transaksi',
          qty: 1,
          harga: pendingManualDiscount,
          total_nilai: pendingManualDiscount,
          alasan: finalReason,
          supervisor_pin_used: true
        });
        verifiedDiscountPin = supervisorPinInput.trim();
        cart.setDiskonTotal(pendingManualDiscount);
        toast.success('Diskon manual diterapkan dengan otorisasi Supervisor.');
      }
    } catch {}

    auditModalOpen = false;
    focusSearchInput();
  }

  // Shift Report & Reprint Modal
  async function openShiftReport() {
    shiftReportModalOpen = true;
    isLoadingShiftSales = true;
    try {
      shiftSalesData = await api.get<any>('/api/kasir_penjualan');
    } catch {
      toast.error('Gagal memuat laporan penjualan shift.');
    } finally {
      isLoadingShiftSales = false;
    }
  }

  function reprintTransaction(tx: any) {
    lastReceiptData = {
      receiptNo: tx.no_struk,
      timestamp: new Date(tx.created_ms).toISOString(),
      cashierName: auth.user?.full_name || auth.user?.username || 'Kasir',
      items: (tx.items || []).map((i: any) => ({
        id: i.barang_id,
        nama_barang: i.nama_barang,
        harga_modal: 0,
        harga_asli: i.harga_jual,
        harga_jual: i.harga_jual,
        jumlah_barang: i.jumlah,
        stok_barang: 0,
        satuan: i.satuan || 'pcs',
        is_timbangan: false,
        diskon_item: i.diskon_item || 0
      })),
      totalItems: tx.total_barang,
      totalAmount: tx.total_harga_jual,
      diskonTotal: tx.diskon_total || 0,
      cashPaid: tx.total_harga_jual,
      changeAmount: 0,
      paymentMethod: tx.payment_method || 'cash',
      paymentDetails: tx.payment_details || null,
      isReprint: true
    };
    shiftReportModalOpen = false;
    receiptModalOpen = true;
  }

  function openPayment() {
    if (sse.status !== 'online') {
      toast.warning('Server sedang terputus (SSE offline).');
      return;
    }
    if (!activeShift) {
      openShiftModalOpen = true;
      toast.warning('Buka shift kasir terlebih dahulu sebelum memproses pembayaran.');
      return;
    }
    if (cart.items.length === 0) {
      toast.warning('Keranjang belanja masih kosong.');
      focusSearchInput();
      return;
    }
    paymentModalOpen = true;
  }

  async function handlePaymentSuccess(receiptData: ReceiptData, shouldPrint: boolean) {
    lastReceiptData = receiptData;
    loadShiftStatus();
    if (shouldPrint && isReceiptEnabled) {
      if (strukAutoPrint) {
        const storeInfo: StoreInfo = {
          name: auth.publicInfo?.name?.trim() || auth.publicInfo?.store_name?.trim() || 'EXAMPLE MART',
          desc: auth.publicInfo?.desc?.trim() || auth.publicInfo?.description?.trim() || auth.publicInfo?.store_desc?.trim() || '',
          address: auth.publicInfo?.address?.trim() || auth.publicInfo?.store_address?.trim() || '',
          phone_num: auth.publicInfo?.phone_num?.trim() || auth.publicInfo?.no_phone?.trim() || auth.publicInfo?.store_phone_num?.trim() || '',
          logo: auth.publicInfo?.logo || auth.publicInfo?.store_logo || null,
        };
        const html = renderReceiptHtml(strukTemplate, receiptData, storeInfo, {
          compact_mode: strukCompactMode,
          paper_width: strukPaperWidth,
        });
        focusSearchInput();
        const ok = await printReceiptFast(html, {
          silentPrint: strukSilentPrint,
          paperWidth: strukPaperWidth,
          printerName: strukPrinterName,
        });
        if (ok) toast.success('Struk otomatis dicetak!');
        else toast.error('Gagal mencetak struk otomatis. Periksa printer Anda.');
        return;
      }
      receiptModalOpen = true;
    } else {
      focusSearchInput();
    }
  }

  function handleReceiptClose() {
    receiptModalOpen = false;
    focusSearchInput();
  }

  async function handleManualCashDrawer() {
    const cdConfig = auth.publicInfo?.cashdrawer || DEFAULT_CASHDRAWER_CONFIG;
    if (!cdConfig.enabled) {
      toast.info('Cash Drawer belum diaktifkan di Pengaturan.');
      return;
    }
    const ok = await triggerCashDrawer(cdConfig);
    if (ok) toast.success('Perintah buka laci kasir berhasil dikirim.');
    else toast.error('Gagal membuka laci kasir.');
    focusSearchInput();
  }

  function handleGlobalKeydown(e: KeyboardEvent) {
    if (dialog.isOpen) return;

    const anyModalOpen = searchModalOpen || paymentModalOpen || receiptModalOpen || openShiftModalOpen || closeShiftModalOpen || holdModalOpen || pendingListModalOpen || shiftReportModalOpen || qtyModalOpen || auditModalOpen || discountModalOpen || quickMemberModalOpen || claimModalOpen || refundModalOpen;
    if (anyModalOpen || shortcutsStore.helpOpen) return;

    const activeEl = document.activeElement as HTMLElement | null;
    const isTypingInField = Boolean(
      activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA' || activeEl.tagName === 'SELECT' || activeEl.isContentEditable)
    );
    const hasFieldText = Boolean(isTypingInField && ((activeEl as HTMLInputElement).value?.length ?? 0) > 0);

    const canFire = (combo: string) => {
      if (isTypingInField && isPlainSingleKeyCombo(combo)) return false;
      return matchesShortcut(e, combo);
    };

    const isRegisteredShortcut = isShortcutKeyRegistered(e, shortcuts);
    const wouldFireRegisteredShortcut =
      canFire(shortcuts.member_search) ||
      canFire(shortcuts.quick_member) ||
      canFire(shortcuts.pending_list) ||
      canFire(shortcuts.search) ||
      canFire(shortcuts.edit_qty) ||
      canFire(shortcuts.discount) ||
      canFire(shortcuts.remove_item) ||
      canFire(shortcuts.void_cart) ||
      canFire(shortcuts.hold_pending) ||
      canFire(shortcuts.cash_drawer) ||
      canFire(shortcuts.shift_report) ||
      canFire(shortcuts.refund_struk) ||
      canFire(shortcuts.shift_toggle) ||
      canFire(shortcuts.customer_display) ||
      canFire(shortcuts.pay) ||
      canFire(shortcuts.pay_alt);

    if (sse.status !== 'online') {
      if (wouldFireRegisteredShortcut) {
        e.preventDefault();
        toast.warning('Server sedang terputus (SSE offline).');
      }
      return;
    }

    // Hardware Barcode Scanner Wedge
    if (!e.ctrlKey && !e.altKey && !e.metaKey) {
      const isSearchInput = activeEl === searchInputElement;
      const isOtherInput = !isSearchInput && isTypingInField;

      if (!isOtherInput) {
        const now = Date.now();
        const timeDiff = now - lastKeyTime;
        lastKeyTime = now;

        if (e.key === 'Enter' && barcodeBuffer.length >= 4 && timeDiff <= 100) {
          e.preventDefault();
          const scannedCode = barcodeBuffer;
          barcodeBuffer = '';
          searchQuery = '';
          handleBarcodeDirectInput(scannedCode);
          return;
        }

        if (e.key.length === 1 && /^[a-zA-Z0-9\-_.*]$/.test(e.key)) {
          if (timeDiff > 65) barcodeBuffer = e.key;
          else barcodeBuffer += e.key;
        } else if (e.key !== 'Shift') {
          barcodeBuffer = '';
        }
      }
    }

    // Fast Checkout Keyboard Shortcuts (Dynamic / Configurable by Admin)

    if (canFire(shortcuts.member_search)) {
      e.preventDefault();
      if (memberSearchInputEl) {
        memberSearchInputEl.focus();
        memberSearchInputEl.select();
      } else if (selectedMember) {
        toast.info(`Member aktif: ${selectedMember.nama} (${selectedMember.poin} pts)`);
      }
    } else if (canFire(shortcuts.quick_member)) {
      e.preventDefault();
      openQuickAddMember(memberSearchQuery);
    } else if (canFire(shortcuts.pending_list)) {
      e.preventDefault();
      openPendingListModal();
    } else if (canFire(shortcuts.search)) {
      e.preventDefault();
      focusSearchInput();
    } else if (canFire(shortcuts.edit_qty)) {
      e.preventDefault();
      const target = cart.items.find((i) => i.id === selectedItemId) || cart.items[cart.items.length - 1];
      if (target) openQtyEdit(target);
      else toast.info('Keranjang masih kosong.');
    } else if (canFire(shortcuts.discount)) {
      e.preventDefault();
      if (cart.items.length > 0) openManualDiscountModal();
      else toast.info('Keranjang masih kosong.');
    } else if (canFire(shortcuts.remove_item)) {
      e.preventDefault();
      const target = cart.items.find((i) => i.id === selectedItemId) || cart.items[cart.items.length - 1];
      if (target) requestRemoveItem(target);
      else toast.info('Keranjang masih kosong.');
    } else if (canFire(shortcuts.void_cart)) {
      e.preventDefault();
      if (cart.items.length > 0) requestVoidCart();
      else toast.info('Keranjang masih kosong.');
    } else if (canFire(shortcuts.hold_pending)) {
      e.preventDefault();
      if (cart.items.length > 0) {
        openHoldModal();
      } else {
        openPendingListModal();
      }
    } else if (canFire(shortcuts.cash_drawer)) {
      e.preventDefault();
      handleManualCashDrawer();
    } else if (canFire(shortcuts.shift_report)) {
      e.preventDefault();
      openShiftReport();
    } else if (canFire(shortcuts.refund_struk)) {
      e.preventDefault();
      refundModalOpen = true;
      refundData = null;
      refundStrukQuery = '';
    } else if (canFire(shortcuts.shift_toggle)) {
      e.preventDefault();
      if (activeShift) {
        closedShiftSummary = null;
        uangFisikRaw = '';
        shiftNote = '';
        closeShiftModalOpen = true;
      } else {
        openShiftModalOpen = true;
      }
    } else if (canFire(shortcuts.customer_display) && !isAndroidApk()) {
      e.preventDefault();
      openCustomerDisplayPopup();
    } else if (canFire(shortcuts.pay) || canFire(shortcuts.pay_alt)) {
      e.preventDefault();
      openPayment();
    } else if (e.key === 'Delete' && !hasFieldText && !isRegisteredShortcut) {
      const target = cart.items.find((i) => i.id === selectedItemId) || cart.items[cart.items.length - 1];
      if (target) {
        e.preventDefault();
        requestRemoveItem(target);
      }
    } else if (e.key === ' ' && !isRegisteredShortcut) {
      if (!activeEl || (activeEl.tagName !== 'INPUT' && activeEl.tagName !== 'TEXTAREA' && activeEl.tagName !== 'SELECT' && activeEl.tagName !== 'BUTTON' && activeEl.tagName !== 'A' && !activeEl.isContentEditable && !activeEl.closest('[role="button"]'))) {
        e.preventDefault();
        openPayment();
      }
    } else if (e.key === 'Escape') {
      if (memberResults.length > 0 || memberSearchedOnce) {
        memberResults = [];
        memberSearchedOnce = false;
      }
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!isTypingInField && cart.items.length > 0) {
        e.preventDefault();
        const idx = cart.items.findIndex((i) => i.id === selectedItemId);
        const nextIdx = e.key === 'ArrowDown'
          ? Math.min(cart.items.length - 1, idx + 1)
          : Math.max(0, idx <= 0 ? 0 : idx - 1);
        jumpToItem(cart.items[nextIdx].id);
      }
    }
  }
</script>

<svelte:window onkeydown={(e) => { handlePendingModalKeydown(e); handleGlobalKeydown(e); }} />

<div class="space-y-4">
  <!-- Header & Shift / Pending Controls -->
  <div class="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
    <div>
      <h1 class="text-xl font-bold text-[var(--md-sys-color-on-surface)] tracking-tight flex items-center gap-2">
        <ShoppingBag class="w-5 h-5 text-[var(--md-sys-color-primary)]" />
        Kasir Point of Sale
      </h1>
      <p class="text-xs text-[var(--md-sys-color-on-surface-variant)] mt-0.5">
        Supermarket POS • Mode Cepat Keyboard & Scanner
      </p>
    </div>

    <!-- Operational Action Pills -->
    <div class="flex flex-wrap items-center gap-2">
      <!-- Shift Status Pill -->
      {#if activeShift}
        <button
          type="button"
          onclick={() => { closedShiftSummary = null; uangFisikRaw = ''; shiftNote = ''; closeShiftModalOpen = true; }}
          class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 transition-all cursor-pointer"
          title="Klik untuk Tutup Shift Kasir"
        >
          <span class="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
          <span>Shift Aktif • Tutup Kasir</span>
        </button>
      {:else if !isShiftLoading}
        <button
          type="button"
          onclick={() => openShiftModalOpen = true}
          class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border border-amber-500/50 bg-amber-500/15 text-amber-800 dark:text-amber-300 animate-pulse cursor-pointer"
        >
          <Clock class="w-3.5 h-3.5" />
          <span>Buka Shift Kasir</span>
        </button>
      {/if}

      <!-- Antrean Pending -->
      <button
        type="button"
        onclick={openPendingListModal}
        title={`Daftar Transaksi Pending (${formatShortcutDisplay(shortcuts.hold_pending)} saat keranjang kosong / ${formatShortcutDisplay(shortcuts.pending_list)})`}
        class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)] hover:border-[var(--md-sys-color-primary)] transition-all cursor-pointer"
      >
        <PlayCircle class="w-3.5 h-3.5 text-[var(--md-sys-color-primary)]" />
        <span>Pending ({pendingList.length})</span>
      </button>

      <!-- Rekap Shift & Reprint Nota -->
      <button
        type="button"
        onclick={openShiftReport}
        class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)] hover:border-[var(--md-sys-color-primary)] transition-all cursor-pointer"
      >
        <Receipt class="w-3.5 h-3.5 text-[var(--md-sys-color-primary)]" />
        <span>Riwayat & Reprint</span>
      </button>

      <!-- Cash Drawer F7 -->
      {#if auth.publicInfo?.cashdrawer?.enabled}
        <button
          type="button"
          onclick={handleManualCashDrawer}
          class="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)]/60 text-[var(--md-sys-color-on-surface)] hover:border-[var(--md-sys-color-primary)] transition-all cursor-pointer"
          title={`Buka Laci Kasir (${formatShortcutDisplay(shortcuts.cash_drawer)})`}
        >
          <Coins class="w-3.5 h-3.5 text-amber-500" />
          <span>{formatShortcutDisplay(shortcuts.cash_drawer)} Laci</span>
        </button>
      {/if}

      <!-- Refund Struk -->
      <button
        type="button"
        onclick={() => { refundModalOpen = true; refundData = null; refundStrukQuery = ''; }}
        class="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)]/60 text-[var(--md-sys-color-on-surface)] hover:border-rose-400 transition-all cursor-pointer"
      >
        <Undo2 class="w-3.5 h-3.5 text-rose-500" />
        <span>Refund Struk</span>
      </button>

      <!-- Live Digital Scale USB -->
      <button
        type="button"
        onclick={connectDigitalScale}
        class="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold border transition-all cursor-pointer {scaleConnected ? 'border-emerald-500 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300' : 'bg-[var(--md-sys-color-surface-container-high)] border-[var(--md-sys-color-outline-variant)]/60 text-[var(--md-sys-color-on-surface)]'}"
        title="Hubungkan Timbangan Digital USB/Serial"
      >
        <Usb class="w-3.5 h-3.5" />
        <span>{scaleConnected ? (scaleLiveWeight !== null ? `Timbangan: ${scaleLiveWeight}` : 'Timbangan Aktif') : 'Timbangan USB'}</span>
      </button>

      <!-- Customer Display (disembunyikan di APK Android) -->
      {#if !isAndroidApk()}
        <button
          type="button"
          onclick={() => openCustomerDisplayPopup()}
          class="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)]/60 text-[var(--md-sys-color-on-surface)] hover:border-[var(--md-sys-color-primary)] transition-all cursor-pointer"
          title="Buka Layar Pelanggan (Jendela Popup / Dual Monitor)"
        >
          <Monitor class="w-3.5 h-3.5 text-sky-500" />
          <span>Layar Pelanggan</span>
        </button>
      {/if}
    </div>
  </div>

  <!-- Compact Keyboard Shortcut Bar -->
  <div class="hidden sm:flex flex-wrap items-center gap-2 px-3 py-2 rounded-2xl bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)]/40 text-[11px] text-[var(--md-sys-color-on-surface-variant)] select-none">
    <span class="font-bold text-[var(--md-sys-color-on-surface)] flex items-center gap-1"><Keyboard class="w-3.5 h-3.5" /> Pintasan:</span>
    <span><kbd class="px-1.5 py-0.5 rounded bg-[var(--md-sys-color-surface-container-high)] font-mono font-bold">{formatShortcutDisplay(shortcuts.search)}</kbd> Cari</span>
    <span><kbd class="px-1.5 py-0.5 rounded bg-[var(--md-sys-color-surface-container-high)] font-mono font-bold">{formatShortcutDisplay(shortcuts.edit_qty)}</kbd> Qty</span>
    <span><kbd class="px-1.5 py-0.5 rounded bg-[var(--md-sys-color-surface-container-high)] font-mono font-bold">{formatShortcutDisplay(shortcuts.discount)}</kbd> Diskon</span>
    <span><kbd class="px-1.5 py-0.5 rounded bg-[var(--md-sys-color-surface-container-high)] font-mono font-bold">Del/{formatShortcutDisplay(shortcuts.remove_item)}</kbd> Hapus</span>
    <span><kbd class="px-1.5 py-0.5 rounded bg-[var(--md-sys-color-surface-container-high)] font-mono font-bold">{formatShortcutDisplay(shortcuts.void_cart)}</kbd> Void</span>
    <span><kbd class="px-1.5 py-0.5 rounded bg-[var(--md-sys-color-surface-container-high)] font-mono font-bold">{formatShortcutDisplay(shortcuts.hold_pending)}</kbd> {cart.items.length > 0 ? 'Hold' : 'Pending'}</span>
    <span><kbd class="px-1.5 py-0.5 rounded bg-[var(--md-sys-color-surface-container-high)] font-mono font-bold">{formatShortcutDisplay(shortcuts.pending_list)}</kbd> Antrean</span>
    {#if auth.publicInfo?.cashdrawer?.enabled}
      <span><kbd class="px-1.5 py-0.5 rounded bg-[var(--md-sys-color-surface-container-high)] font-mono font-bold">{formatShortcutDisplay(shortcuts.cash_drawer)}</kbd> Laci</span>
    {/if}
    <span><kbd class="px-1.5 py-0.5 rounded bg-[var(--md-sys-color-surface-container-high)] font-mono font-bold">{formatShortcutDisplay(shortcuts.pay_alt)}/{formatShortcutDisplay(shortcuts.pay)}</kbd> Bayar</span>
    <span><kbd class="px-1.5 py-0.5 rounded bg-[var(--md-sys-color-surface-container-high)] font-mono font-bold">{formatShortcutDisplay(shortcuts.member_search)}</kbd> Member</span>
    <span><kbd class="px-1.5 py-0.5 rounded bg-[var(--md-sys-color-surface-container-high)] font-mono font-bold">{formatShortcutDisplay(shortcuts.refund_struk)}</kbd> Refund</span>
    <span><kbd class="px-1.5 py-0.5 rounded bg-[var(--md-sys-color-surface-container-high)] font-mono font-bold">{formatShortcutDisplay(shortcuts.shift_report)}</kbd> Riwayat</span>
    <button type="button" onclick={() => shortcutsStore.openHelp()} class="ml-auto text-[11px] font-semibold text-[var(--md-sys-color-primary)] hover:underline cursor-pointer">
      Semua Shortcut ({formatShortcutDisplay(shortcuts.shortcut_help)})
    </button>
  </div>

  <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
    <!-- Left Column (Span 8): Search & Cart Items -->
    <div class="lg:col-span-8 space-y-4">
      <!-- Fast Barcode & Search Bar -->
      <div class="sticky top-14 lg:static z-20 -mx-4 sm:mx-0 px-4 sm:px-0 py-2 sm:py-0 bg-[var(--bg-canvas)]/95 lg:bg-transparent backdrop-blur-md lg:backdrop-blur-none border-b sm:border-b-0 border-[var(--md-sys-color-outline-variant)]/40">
        <div class="flex items-center px-2 mb-1.5 text-[11px] select-none text-[var(--md-sys-color-on-surface-variant)]">
          {#if isScanningActive}
            <span class="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-bold animate-pulse">
              <Check class="w-3.5 h-3.5" />
              <span>Barcode Terdeteksi!</span>
            </span>
          {:else}
            <span class="inline-flex items-center gap-1.5 text-neutral-500 dark:text-neutral-400">
              <span class="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
              <span class="font-medium">Scanner Barcode Siap (Mendukung Barcode Timbangan & Retail)</span>
            </span>
          {/if}
        </div>

        <div class="relative flex items-center">
          <div class="absolute left-3.5 flex items-center pointer-events-none text-[var(--md-sys-color-primary)] {isScanningActive ? 'text-emerald-500 animate-pulse' : ''}">
            <ScanBarcode class="w-5 h-5" />
          </div>

          <input
            bind:this={searchInputElement}
            type="text"
            bind:value={searchQuery}
            oninput={(e) => onProductSearchInput((e.currentTarget as HTMLInputElement).value)}
            onkeydown={(e) => {
              if (showLiveSuggest && liveSuggestions.length > 0) {
                if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  e.stopPropagation();
                  suggestActiveIdx = Math.min(liveSuggestions.length - 1, suggestActiveIdx + 1);
                  return;
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  e.stopPropagation();
                  suggestActiveIdx = Math.max(0, suggestActiveIdx - 1);
                  return;
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  e.stopPropagation();
                  showLiveSuggest = false;
                  return;
                } else if (e.key === 'Enter' && suggestActiveIdx >= 0 && !/^\d{6,}$/.test(searchQuery.trim())) {
                  e.preventDefault();
                  e.stopPropagation();
                  pickLiveSuggestion(liveSuggestions[suggestActiveIdx]);
                  return;
                }
              }
              handleSearchKeydown(e);
            }}
            placeholder={`Scan barcode atau ketik nama produk… (${formatShortcutDisplay(shortcuts.search)} / Enter)`}
            aria-label="Scan barcode atau ketik nama produk"
            class="w-full h-12 pl-12 pr-28 rounded-full border text-xs sm:text-sm font-medium transition-all duration-150
              border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)] shadow-2xs focus:border-[var(--md-sys-color-primary)] focus:bg-[var(--md-sys-color-surface)] focus:ring-2 focus:ring-[var(--md-sys-color-primary)]/20 focus:outline-none {isScanningActive ? 'border-emerald-500 ring-2 ring-emerald-500/30' : ''}"
            autocomplete="off"
          />

          <div class="absolute right-2 flex items-center gap-1">
            {#if searchQuery}
              <button type="button" onclick={() => { searchQuery = ''; liveSuggestions = []; showLiveSuggest = false; focusSearchInput(); }} class="p-1.5 rounded-full text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container)]">
                <X class="w-4 h-4" />
              </button>
            {/if}
            <Button variant="primary" size="sm" loading={isSearching} onclick={handleSearch} class="rounded-full px-4">
              <Search class="w-3.5 h-3.5" />
              <span class="hidden sm:inline">Cari</span>
            </Button>
          </div>

          {#if showLiveSuggest && liveSuggestions.length > 0}
            <div class="absolute left-0 right-0 top-14 z-30 rounded-2xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface)] shadow-2xl max-h-72 overflow-y-auto divide-y divide-[var(--md-sys-color-outline-variant)]/30">
              {#each liveSuggestions as sg, sIdx}
                <button
                  type="button"
                  onclick={() => pickLiveSuggestion(sg)}
                  class="w-full text-left px-4 py-2.5 flex items-center justify-between gap-3 text-xs transition-colors {sIdx === suggestActiveIdx ? 'bg-[var(--md-sys-color-primary-container)]/50' : 'hover:bg-[var(--md-sys-color-surface-container-low)]'}"
                >
                  <div class="min-w-0">
                    <div class="font-bold text-[var(--md-sys-color-on-surface)] truncate">{sg.nama_barang}</div>
                    <div class="text-[11px] text-[var(--md-sys-color-on-surface-variant)] font-mono">
                      {sg.barcode_barang || '-'} • Stok {sg.stok_barang} {sg.satuan || 'pcs'}
                    </div>
                  </div>
                  <div class="text-right font-extrabold text-[var(--md-sys-color-primary)] whitespace-nowrap">
                    {formatRupiah(sg.harga_jual)}
                  </div>
                </button>
              {/each}
            </div>
          {/if}
        </div>
      </div>

      <!-- Cart Card -->
      <div class="rounded-3xl border border-[var(--md-sys-color-outline-variant)]/40 bg-[var(--md-sys-color-surface)] overflow-hidden shadow-xs">
        {#if cart.items.length === 0}
          <div class="p-10 sm:p-14 text-center flex flex-col items-center justify-center">
            <div class="w-16 h-16 rounded-full bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-primary)] flex items-center justify-center mb-3.5 shadow-2xs">
              <PackageOpen class="w-8 h-8" />
            </div>
            <h3 class="text-sm font-bold text-[var(--md-sys-color-on-surface)]">Keranjang Belanja Kosong</h3>
            <p class="text-xs text-[var(--md-sys-color-on-surface-variant)] max-w-sm mt-1">
              Scan barcode produk, ketik nama barang di atas, atau tekan <kbd class="px-1.5 py-0.5 rounded bg-[var(--md-sys-color-surface-container)] font-mono">{formatShortcutDisplay(shortcuts.search)}</kbd>.
            </p>
          </div>
        {:else}
          <div class="overflow-x-auto">
            <table class="w-full text-left border-collapse">
              <thead>
                <tr class="border-b border-[var(--md-sys-color-outline-variant)]/40 bg-[var(--md-sys-color-surface-container-high)]/60 text-[11px] font-bold uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
                  <th class="py-3 px-4">Produk</th>
                  <th class="py-3 px-4 text-right">Harga Satuan</th>
                  <th class="py-3 px-4 text-center">Jumlah</th>
                  <th class="py-3 px-4 text-right">Subtotal</th>
                  <th class="py-3 px-4 text-center w-16">Aksi</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-[var(--md-sys-color-outline-variant)]/30 text-sm">
                {#each paginatedCartItems as item (item.id)}
                  {@const itemSubtotal = Math.max(0, Math.round(item.harga_jual * item.jumlah_barang) - (item.diskon_item || 0))}
                  {@const isSelected = selectedItemId === item.id}
                  <tr
                    onclick={() => selectedItemId = item.id}
                    class="transition-colors cursor-pointer {isSelected ? 'bg-[var(--md-sys-color-primary-container)]/25' : 'hover:bg-[var(--md-sys-color-surface-container-low)]'}"
                  >
                    <td class="py-3 px-4">
                      <div class="font-bold text-[var(--md-sys-color-on-surface)] flex items-center gap-1.5">
                        <span>{item.nama_barang}</span>
                        {#if item.is_timbangan}
                          <span class="inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-sky-500/15 text-sky-700 dark:text-sky-300">
                            <Scale class="w-2.5 h-2.5" /> {item.satuan}
                          </span>
                        {/if}
                      </div>
                      <div class="flex flex-wrap items-center gap-1.5 mt-1">
                        {#if item.barcode_barang}
                          <span class="text-[11px] font-mono text-[var(--md-sys-color-on-surface-variant)]">{item.barcode_barang}</span>
                        {/if}
                        {#if item.applied_promo_label}
                          <span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                            {item.applied_promo_label}
                          </span>
                        {/if}
                        {#if item.multi_satuan && item.multi_satuan.length > 0}
                          <select
                            value={item.satuan}
                            onclick={(e) => e.stopPropagation()}
                            onchange={(e) => cart.switchUnit(item.id, item.satuan, (e.target as HTMLSelectElement).value)}
                            class="text-[10px] font-bold px-1.5 py-0.5 rounded-full border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-high)] cursor-pointer"
                          >
                            <option value={item.satuan_dasar}>{item.satuan_dasar}</option>
                            {#each item.multi_satuan as ms}
                              <option value={ms.nama_satuan}>{ms.nama_satuan} (×{ms.konversi})</option>
                            {/each}
                          </select>
                        {/if}
                        <span class="text-[10px] text-[var(--md-sys-color-on-surface-variant)]">Stok: {formatNumber(item.stok_barang)} {item.satuan_dasar || item.satuan}</span>
                      </div>
                    </td>
                    <td class="py-3 px-4 text-right tabular-nums">
                      {#if item.harga_jual < item.harga_asli}
                        <div class="text-[10px] line-through text-[var(--md-sys-color-on-surface-variant)]">{formatRupiah(item.harga_asli)}</div>
                      {/if}
                      <Rupiah value={item.harga_jual} class="font-semibold text-[var(--md-sys-color-on-surface)]" />
                    </td>
                    <td class="py-3 px-4">
                      <div class="flex items-center justify-center gap-1">
                        <button
                          type="button"
                          onclick={(e) => { e.stopPropagation(); cart.decrement(item.id); }}
                          class="w-7 h-7 rounded-full border border-[var(--md-sys-color-outline-variant)]/60 flex items-center justify-center hover:bg-[var(--md-sys-color-surface-container-high)] cursor-pointer"
                        >
                          <Minus class="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onclick={(e) => { e.stopPropagation(); openQtyEdit(item); }}
                          class="min-w-[3.2rem] px-2 py-1 rounded-full bg-[var(--md-sys-color-surface-container-high)] hover:bg-[var(--md-sys-color-primary-container)]/50 text-xs font-bold tabular-nums text-center cursor-pointer"
                          title={`Klik atau tekan ${formatShortcutDisplay(shortcuts.edit_qty)} untuk ubah qty / timbangan`}
                        >
                          {formatNumber(item.jumlah_barang)} {item.satuan !== 'pcs' ? item.satuan : ''}
                        </button>
                        <button
                          type="button"
                          onclick={(e) => { e.stopPropagation(); const r = cart.increment(item.id); if (!r.success && r.message) toast.error(r.message); }}
                          class="w-7 h-7 rounded-full border border-[var(--md-sys-color-outline-variant)]/60 flex items-center justify-center hover:bg-[var(--md-sys-color-surface-container-high)] cursor-pointer"
                        >
                          <Plus class="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                    <td class="py-3 px-4 text-right tabular-nums">
                      {#if item.diskon_item > 0}
                        <div class="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">-{formatRupiah(item.diskon_item)}</div>
                      {/if}
                      <Rupiah value={itemSubtotal} class="font-bold text-[var(--md-sys-color-on-surface)]" />
                    </td>
                    <td class="py-3 px-4 text-center">
                      <button
                        type="button"
                        onclick={(e) => { e.stopPropagation(); requestRemoveItem(item); }}
                        class="p-1.5 rounded-full text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
                        title={`Hapus Item (Del / ${formatShortcutDisplay(shortcuts.remove_item)})`}
                      >
                        <Trash2 class="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                {/each}
              </tbody>
            </table>
          </div>

          <TablePagination
            {currentPage}
            {totalPages}
            totalItems={cart.items.length}
            {pageSize}
            limitOptions={LIMIT_OPTIONS}
            onPageChange={(p) => currentPage = p}
            onPageSizeChange={setPageSize}
          />
        {/if}
      </div>
    </div>

    <!-- Right Column (Span 4): Summary & Checkout Panel (Zero Profit / HPP) -->
    <div class="lg:col-span-4 space-y-4 lg:sticky lg:top-20">
      <div class="p-5 sm:p-6 rounded-3xl border border-[var(--md-sys-color-outline-variant)]/40 bg-[var(--md-sys-color-surface)] shadow-xs space-y-5">
        <div class="flex items-center justify-between">
          <h2 class="text-sm font-bold text-[var(--md-sys-color-on-surface)] flex items-center gap-2">
            <ShoppingCart class="w-4 h-4 text-[var(--md-sys-color-primary)]" />
            Ringkasan Belanja
          </h2>
          <Badge variant="primary" size="sm">{cart.totalItems} item</Badge>
        </div>

        <!-- Member / Pelanggan Selector -->
        <div class="p-3 rounded-2xl bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)]/40 space-y-2">
          {#if selectedMember}
            <div class="flex items-center justify-between text-xs">
              <div>
                <p class="font-bold text-[var(--md-sys-color-on-surface)]">{selectedMember.nama} <span class="text-[10px] px-1.5 py-0.5 rounded-full bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-primary)]">{selectedMember.level}</span></p>
                <p class="text-[11px] text-emerald-600 font-semibold">{selectedMember.poin} poin • Diskon {selectedMember.diskon_persen}%</p>
              </div>
              <button type="button" onclick={() => { selectedMember = null; cart.setDiskonTotal(0); }} class="text-[11px] text-rose-500 font-bold cursor-pointer">Lepas</button>
            </div>
          {:else}
            <div class="flex gap-1.5">
              <input
                bind:this={memberSearchInputEl}
                type="text"
                bind:value={memberSearchQuery}
                oninput={(e) => onMemberInput((e.currentTarget as HTMLInputElement).value)}
                onkeydown={(e) => { if (e.key === 'Enter') { e.preventDefault(); searchMember(); } }}
                placeholder={`Cari Member (${formatShortcutDisplay(shortcuts.member_search)}) / No. HP...`}
                class="flex-1 h-8 px-3 rounded-full border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface)] text-[11px]"
              />
              <button type="button" onclick={searchMember} class="px-2.5 h-8 rounded-full bg-[var(--md-sys-color-surface-container-high)] text-[11px] font-bold cursor-pointer">Cari</button>
              <button type="button" onclick={() => openQuickAddMember(memberSearchQuery)} class="px-2.5 h-8 rounded-full bg-[var(--md-sys-color-primary)] text-white text-[11px] font-bold cursor-pointer inline-flex items-center gap-1" title="Daftar Member Baru">
                <UserPlus class="w-3 h-3" /> +Member
              </button>
            </div>
            {#if memberResults.length > 0}
              <div class="space-y-1 max-h-28 overflow-y-auto pt-1">
                {#each memberResults as m}
                  <button type="button" onclick={() => selectMember(m)} class="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-[var(--md-sys-color-surface)] text-[11px] flex justify-between items-center cursor-pointer">
                    <span><span class="font-bold">{m.nama}</span> <span class="text-[10px] text-[var(--md-sys-color-on-surface-variant)]">({m.no_hp || m.kode_member})</span></span>
                    <span class="font-semibold text-emerald-600">{m.poin} pts</span>
                  </button>
                {/each}
              </div>
            {:else if memberSearchedOnce && memberSearchQuery.trim()}
              <button type="button" onclick={() => openQuickAddMember(memberSearchQuery)} class="w-full text-left px-2.5 py-1.5 rounded-lg bg-[var(--md-sys-color-primary-container)]/40 text-[var(--md-sys-color-primary)] text-[11px] font-bold cursor-pointer">
                + Daftarkan "{memberSearchQuery.trim()}" sebagai Member Baru
              </button>
            {/if}
          {/if}
        </div>

        <div class="space-y-2.5 text-sm border-y border-[var(--md-sys-color-outline-variant)]/40 py-4">
          <div class="flex justify-between text-xs text-[var(--md-sys-color-on-surface-variant)]">
            <span>Subtotal Item</span>
            <Rupiah value={cart.subtotalAmount} class="font-semibold text-[var(--md-sys-color-on-surface)] tabular-nums" />
          </div>

          <div class="flex justify-between items-center text-xs text-[var(--md-sys-color-on-surface-variant)]">
            <button
              type="button"
              onclick={openManualDiscountModal}
              disabled={cart.items.length === 0}
              class="inline-flex items-center gap-1 text-[var(--md-sys-color-primary)] hover:underline font-semibold cursor-pointer disabled:opacity-40"
            >
              <Percent class="w-3 h-3" />
              <span>Diskon Tambahan</span>
            </button>
            <span class="font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
              -{formatRupiah(cart.diskonTotal)}
            </span>
          </div>

          <div class="flex justify-between items-baseline pt-2 border-t border-dashed border-[var(--md-sys-color-outline-variant)]/50">
            <span class="text-sm font-bold text-[var(--md-sys-color-on-surface)]">Total Tagihan</span>
            <Rupiah value={cart.totalAmount} class="text-2xl font-extrabold text-[var(--md-sys-color-primary)] tabular-nums" />
          </div>
        </div>

        <!-- Primary Action Buttons -->
        <div class="space-y-2.5">
          <Button
            variant="primary"
            size="lg"
            disabled={cart.items.length === 0 || sse.status !== 'online' || !activeShift}
            onclick={openPayment}
            class="w-full rounded-full font-bold shadow-sm"
          >
            <CreditCard class="w-4 h-4" />
            <span>Bayar Sekarang ({formatShortcutDisplay(shortcuts.pay)} / Space)</span>
          </Button>

          <div class="grid grid-cols-2 gap-2">
            {#if cart.items.length > 0}
              <Button
                variant="secondary"
                size="sm"
                onclick={openHoldModal}
                class="rounded-full"
                title={`Parkir transaksi saat ini (${formatShortcutDisplay(shortcuts.hold_pending)})`}
              >
                <PauseCircle class="w-3.5 h-3.5" />
                <span>Hold ({formatShortcutDisplay(shortcuts.hold_pending)})</span>
              </Button>
            {:else}
              <Button
                variant="secondary"
                size="sm"
                onclick={openPendingListModal}
                class="rounded-full {pendingList.length > 0 ? 'border-[var(--md-sys-color-primary)]/60 text-[var(--md-sys-color-primary)]' : ''}"
                title={`Lihat daftar transaksi pending (${formatShortcutDisplay(shortcuts.hold_pending)} / ${formatShortcutDisplay(shortcuts.pending_list)})`}
              >
                <PlayCircle class="w-3.5 h-3.5" />
                <span>Pending ({pendingList.length}) ({formatShortcutDisplay(shortcuts.hold_pending)})</span>
              </Button>
            {/if}

            <Button
              variant="secondary"
              size="sm"
              disabled={cart.items.length === 0}
              onclick={requestVoidCart}
              class="rounded-full text-rose-600 dark:text-rose-400 hover:bg-rose-500/10"
            >
              <RotateCcw class="w-3.5 h-3.5" />
              <span>Void / Batal</span>
            </Button>
          </div>
        </div>
      </div>
    </div>
  </div>
</div>

<!-- SEARCH MODAL -->
<BarcodeSearchModal
  bind:open={searchModalOpen}
  results={searchResults}
  onselect={handleSearchSelect}
  onclose={focusSearchInput}
/>

<!-- PAYMENT MODAL (Tunai / QRIS / EDC / Split + Cetak Nota Toggle) -->
<PaymentModal
  bind:open={paymentModalOpen}
  shiftId={activeShift?.id ?? null}
  member={selectedMember}
  supervisorPin={verifiedDiscountPin}
  {shortcuts}
  onsuccess={(r, p) => { selectedMember = null; verifiedDiscountPin = ''; handlePaymentSuccess(r, p); }}
  onclose={focusSearchInput}
/>

<!-- RECEIPT MODAL -->
<ReceiptModal
  bind:open={receiptModalOpen}
  data={lastReceiptData}
  isReceiptEnabled={isReceiptEnabled}
  onclose={handleReceiptClose}
/>

<!-- BUKA SHIFT MODAL -->
<Modal bind:open={openShiftModalOpen} title="Buka Shift Kasir" size="sm" onclose={focusSearchInput}>
  <div class="space-y-4">
    <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
      Masukkan jumlah <strong>Modal Awal</strong> uang tunai di laci kasir sebelum memulai transaksi.
    </p>
    <div>
      <label for="modal-awal" class="block text-xs font-bold mb-1.5">Modal Awal Kasir (Rp)</label>
      <input
        id="modal-awal"
        type="text"
        inputmode="numeric"
        placeholder="0,00"
        value={modalAwalRaw}
        oninput={(e) => {
          const num = parseIDR((e.target as HTMLInputElement).value.replace(/[^0-9]/g, ''));
          modalAwalRaw = num === 0 ? '' : formatIDR(num);
        }}
        class="w-full h-11 px-4 rounded-xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-high)] text-sm font-bold tabular-nums"
      />
    </div>
    <div>
      <label for="shift-note-open" class="block text-xs font-bold mb-1.5">Catatan Shift (Opsional)</label>
      <input
        id="shift-note-open"
        type="text"
        bind:value={shiftNote}
        placeholder="Contoh: Shift Pagi Kassa 1"
        class="w-full h-10 px-3.5 rounded-xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-high)] text-xs"
      />
    </div>
  </div>
  {#snippet footer()}
    <Button variant="primary" size="sm" onclick={handleOpenShift}>Buka Shift & Mulai Kasir</Button>
  {/snippet}
</Modal>

<!-- TUTUP SHIFT MODAL (Blind Count & Variance) -->
<Modal bind:open={closeShiftModalOpen} title="Tutup Shift Kasir (Blind Count)" size="md" onclose={focusSearchInput}>
  {#if closedShiftSummary}
    <div class="space-y-4">
      <div class="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-center">
        <p class="text-xs font-bold text-emerald-700 dark:text-emerald-300">Shift Berhasil Ditutup</p>
        <p class="text-[11px] text-[var(--md-sys-color-on-surface-variant)] mt-0.5">Berikut adalah hasil rekonsiliasi laci kasir:</p>
      </div>
      <div class="grid grid-cols-2 gap-3 text-xs">
        <div class="p-3 rounded-xl bg-[var(--md-sys-color-surface-container)]">
          <p class="text-[var(--md-sys-color-on-surface-variant)]">Modal Awal</p>
          <p class="font-bold tabular-nums mt-0.5">{formatRupiah(closedShiftSummary.modal_awal)}</p>
        </div>
        <div class="p-3 rounded-xl bg-[var(--md-sys-color-surface-container)]">
          <p class="text-[var(--md-sys-color-on-surface-variant)]">Penjualan Tunai Sistem</p>
          <p class="font-bold tabular-nums mt-0.5">{formatRupiah(closedShiftSummary.total_tunai_sistem)}</p>
        </div>
        <div class="p-3 rounded-xl bg-[var(--md-sys-color-surface-container)]">
          <p class="text-[var(--md-sys-color-on-surface-variant)]">Uang Fisik Dihitung</p>
          <p class="font-bold tabular-nums mt-0.5">{formatRupiah(closedShiftSummary.uang_fisik_akhir)}</p>
        </div>
        <div class="p-3 rounded-xl bg-[var(--md-sys-color-surface-container)]">
          <p class="text-[var(--md-sys-color-on-surface-variant)]">Selisih (Variance)</p>
          <p class="font-extrabold tabular-nums mt-0.5 {closedShiftSummary.selisih === 0 ? 'text-emerald-600' : closedShiftSummary.selisih < 0 ? 'text-rose-600' : 'text-amber-600'}">
            {closedShiftSummary.selisih > 0 ? '+' : ''}{formatRupiah(closedShiftSummary.selisih)}
          </p>
        </div>
      </div>
    </div>
    {#snippet footer()}
      <Button variant="primary" size="sm" onclick={() => { closeShiftModalOpen = false; openShiftModalOpen = true; }}>Selesai</Button>
    {/snippet}
  {:else}
    <div class="space-y-4">
      <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
        Hitung seluruh uang tunai fisik di laci kasir (termasuk modal awal) dan masukkan di bawah ini. Sistem akan menghitung selisih secara otomatis.
      </p>
      <div>
        <label for="uang-fisik" class="block text-xs font-bold mb-1.5">Total Uang Fisik di Laci (Rp)</label>
        <input
          id="uang-fisik"
          type="text"
          inputmode="numeric"
          placeholder="0,00"
          value={uangFisikRaw}
          oninput={(e) => {
            const num = parseIDR((e.target as HTMLInputElement).value.replace(/[^0-9]/g, ''));
            uangFisikRaw = num === 0 ? '' : formatIDR(num);
          }}
          class="w-full h-11 px-4 rounded-xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-high)] text-sm font-bold tabular-nums"
        />
      </div>
      <div>
        <label for="shift-note-close" class="block text-xs font-bold mb-1.5">Catatan Penutupan (Opsional)</label>
        <input
          id="shift-note-close"
          type="text"
          bind:value={shiftNote}
          placeholder="Catatan jika ada selisih..."
          class="w-full h-10 px-3.5 rounded-xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-high)] text-xs"
        />
      </div>
    </div>
    {#snippet footer()}
      <Button variant="secondary" size="sm" onclick={() => closeShiftModalOpen = false}>Batal</Button>
      <Button variant="primary" size="sm" onclick={handleCloseShift}>Simpan & Tutup Shift</Button>
    {/snippet}
  {/if}
</Modal>

<!-- HOLD / PARKIR TRANSAKSI MODAL -->
<Modal bind:open={holdModalOpen} title={`Parkir / Pending Transaksi (${formatShortcutDisplay(shortcuts.hold_pending)})`} size="sm" onclose={focusSearchInput}>
  <div class="space-y-3">
    <div>
      <label for="hold-name" class="block text-xs font-bold mb-1">Nama / Kode Antrean</label>
      <input
        id="hold-name"
        type="text"
        bind:value={holdQueueName}
        onfocus={(e) => (e.currentTarget as HTMLInputElement).select()}
        placeholder="Misal: Ibu Baju Biru / Antrean #1"
        class="w-full h-10 px-3.5 rounded-xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-high)] text-xs"
      />
    </div>
    <div>
      <label for="hold-note" class="block text-xs font-bold mb-1">Catatan (Opsional)</label>
      <input
        id="hold-note"
        type="text"
        bind:value={holdNote}
        placeholder="Misal: Ambil tambahan minyak goreng"
        class="w-full h-10 px-3.5 rounded-xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-high)] text-xs"
      />
    </div>
  </div>
  {#snippet footer()}
    <Button variant="secondary" size="sm" onclick={() => holdModalOpen = false}>Batal</Button>
    <Button variant="primary" size="sm" loading={isHoldingCart} onclick={confirmHoldCart}>Simpan Antrean</Button>
  {/snippet}
</Modal>

<!-- DAFTAR PENDING TRANSAKSI MODAL -->
<Modal bind:open={pendingListModalOpen} title={`Daftar Transaksi Pending (${pendingList.length})`} size="md" enterConfirm={false} onclose={focusSearchInput}>
  <div class="space-y-2.5 max-h-[60vh] overflow-y-auto">
    {#if pendingList.length === 0}
      <p class="text-xs text-center py-8 text-[var(--md-sys-color-on-surface-variant)]">Tidak ada transaksi yang sedang diparkir.</p>
    {:else}
      {#each pendingList as p, idx (p.id)}
        {@const isHighlighted = idx === selectedPendingIdx}
        <!-- svelte-ignore a11y_click_events_have_key_events -->
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <div
          onclick={() => (selectedPendingIdx = idx)}
          class="p-3.5 rounded-2xl border transition-colors flex items-center justify-between gap-3 {isHighlighted ? 'border-[var(--md-sys-color-primary)] bg-[var(--md-sys-color-primary-container)]/20' : 'border-[var(--md-sys-color-outline-variant)]/50 bg-[var(--md-sys-color-surface-container)]'}"
        >
          <div class="min-w-0">
            <p class="text-xs font-bold text-[var(--md-sys-color-on-surface)] truncate">{p.nama_antrean}</p>
            {#if p.catatan}
              <p class="text-[11px] text-[var(--md-sys-color-on-surface-variant)] truncate">{p.catatan}</p>
            {/if}
            <p class="text-[11px] font-semibold text-[var(--md-sys-color-primary)] mt-1 tabular-nums">
              {formatRupiah(p.total_amount)} • {formatDateTime(p.created_ms)}
            </p>
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            <Button variant="primary" size="sm" disabled={isPendingActionBusy} onclick={() => resumePendingCart(p)}>Lanjutkan</Button>
            <button type="button" disabled={isPendingActionBusy} onclick={() => deletePendingCart(p.id)} class="p-2 rounded-full text-rose-500 hover:bg-rose-500/10 cursor-pointer disabled:opacity-40" title="Hapus antrean pending">
              <Trash2 class="w-4 h-4" />
            </button>
          </div>
        </div>
      {/each}
      <p class="text-[10px] text-center text-[var(--md-sys-color-on-surface-variant)] pt-1">
        Gunakan <kbd class="px-1 py-0.5 rounded bg-[var(--md-sys-color-surface-container-high)] font-mono">↑/↓</kbd> pilih • <kbd class="px-1 py-0.5 rounded bg-[var(--md-sys-color-surface-container-high)] font-mono">Enter</kbd> lanjutkan • <kbd class="px-1 py-0.5 rounded bg-[var(--md-sys-color-surface-container-high)] font-mono">Esc</kbd> tutup
      </p>
    {/if}
  </div>
  {#snippet footer()}
    <Button variant="secondary" size="sm" onclick={() => (pendingListModalOpen = false)}>Tutup (Esc)</Button>
  {/snippet}
</Modal>

<!-- UBAH QTY MODAL (F2 - Supports Decimal) -->
<Modal bind:open={qtyModalOpen} title={`Ubah Jumlah / Berat (${formatShortcutDisplay(shortcuts.edit_qty)})`} size="sm" onclose={focusSearchInput}>
  {#if qtyTargetItem}
    <div class="space-y-3">
      <p class="text-xs font-bold text-[var(--md-sys-color-on-surface)]">{qtyTargetItem.nama_barang}</p>
      <p class="text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
        Satuan: <strong>{qtyTargetItem.satuan}</strong> • Stok tersedia: {formatNumber(qtyTargetItem.stok_barang)}
        {#if qtyTargetItem.is_timbangan} (Mendukung desimal, misal 0.25 atau 1.5){/if}
      </p>
      <input
        type="number"
        step={qtyTargetItem.is_timbangan ? '0.001' : '1'}
        min="0.001"
        bind:value={qtyInputVal}
        onfocus={(e) => (e.currentTarget as HTMLInputElement).select()}
        onkeydown={(e) => { if (e.key === 'Enter') { e.preventDefault(); submitQtyEdit(); } }}
        class="w-full h-11 px-4 rounded-xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-high)] text-base font-bold tabular-nums"
      />
    </div>
  {/if}
  {#snippet footer()}
    <Button variant="secondary" size="sm" onclick={() => qtyModalOpen = false}>Batal</Button>
    <Button variant="primary" size="sm" onclick={submitQtyEdit}>Simpan Qty</Button>
  {/snippet}
</Modal>

<!-- DISKON MANUAL MODAL -->
<Modal bind:open={discountModalOpen} title="Diskon Manual Transaksi" size="sm" onclose={focusSearchInput}>
  <div class="space-y-3">
    <label for="manual-disc" class="block text-xs font-bold">Nominal Diskon (Rp)</label>
    <input
      id="manual-disc"
      type="text"
      inputmode="numeric"
      placeholder="0,00"
      value={discountRaw}
      oninput={(e) => {
        const num = parseIDR((e.target as HTMLInputElement).value.replace(/[^0-9]/g, ''));
        discountRaw = num === 0 ? '' : formatIDR(num);
      }}
      class="w-full h-11 px-4 rounded-xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-high)] text-sm font-bold tabular-nums"
    />
  </div>
  {#snippet footer()}
    <Button variant="secondary" size="sm" onclick={() => discountModalOpen = false}>Batal</Button>
    <Button variant="primary" size="sm" onclick={proceedManualDiscount}>Terapkan Diskon</Button>
  {/snippet}
</Modal>

<!-- AUDIT ALASAN & OTORISASI PIN SUPERVISOR MODAL -->
<Modal bind:open={auditModalOpen} title="Konfirmasi & Audit Aksi Kasir" size="sm" autoFocusFirstInput={needsSupervisorPin} onclose={focusSearchInput}>
  <div class="space-y-3.5">
    <div class="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-800 dark:text-amber-300">
      {#if auditActionType === 'hapus_item' && auditTargetItem}
        Menghapus <strong>{auditTargetItem.nama_barang}</strong> ({formatNumber(auditTargetItem.jumlah_barang)} {auditTargetItem.satuan}) senilai {formatRupiah(auditTargetItem.harga_jual * auditTargetItem.jumlah_barang)}.
      {:else if auditActionType === 'void_keranjang'}
        Membatalkan seluruh keranjang belanja senilai <strong>{formatRupiah(cart.totalAmount)}</strong>.
      {:else}
        Menerapkan diskon manual senilai <strong>{formatRupiah(pendingManualDiscount)}</strong>.
      {/if}
    </div>

    <div>
      <label for="audit-reason" class="block text-xs font-bold mb-1">Alasan</label>
      <select
        id="audit-reason"
        bind:value={auditReason}
        class="w-full h-10 px-3 rounded-xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-high)] text-xs font-semibold"
      >
        <option value="Salah Scan">Salah Scan / Salah Input</option>
        <option value="Pelanggan Batal">Pelanggan Batal Beli</option>
        <option value="Ganti Barang">Pelanggan Ganti Barang</option>
        <option value="Barang Rusak">Barang Rusak / Expired</option>
        <option value="Diskon Manual Kasir">Promo / Kebijakan Toko</option>
        <option value="Lainnya">Lainnya...</option>
      </select>
    </div>

    {#if auditReason === 'Lainnya'}
      <input
        type="text"
        bind:value={auditCustomReason}
        placeholder="Tuliskan alasan spesifik..."
        class="w-full h-10 px-3 rounded-xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-high)] text-xs"
      />
    {/if}

    {#if needsSupervisorPin}
      <div class="pt-2 border-t border-[var(--md-sys-color-outline-variant)]/40 space-y-1.5">
        <label for="sup-pin" class="flex items-center gap-1.5 text-xs font-bold text-rose-600 dark:text-rose-400">
          <Lock class="w-3.5 h-3.5" />
          <span>Diperlukan PIN Otorisasi Supervisor</span>
        </label>
        <input
          id="sup-pin"
          type="password"
          autofocus
          bind:value={supervisorPinInput}
          placeholder="Masukkan PIN Supervisor"
          class="w-full h-10 px-3.5 rounded-xl border border-rose-400/60 bg-[var(--md-sys-color-surface-container-high)] text-sm font-mono tracking-widest"
        />
        {#if supervisorPinError}
          <p class="text-[11px] text-rose-600 font-semibold">{supervisorPinError}</p>
        {/if}
      </div>
    {/if}
  </div>
  {#snippet footer()}
    <Button variant="secondary" size="sm" onclick={() => auditModalOpen = false}>Batal</Button>
    <Button variant="danger" size="sm" onclick={confirmAuditAction}>Konfirmasi</Button>
  {/snippet}
</Modal>

<!-- RIWAYAT SHIFT KASIR & REPRINT NOTA (TANPA HPP / LABA) -->
<Modal bind:open={shiftReportModalOpen} title="Laporan Penjualan Shift & Reprint Nota" size="lg" onclose={focusSearchInput}>
  {#if isLoadingShiftSales}
    <p class="text-xs text-center py-8 text-[var(--md-sys-color-on-surface-variant)]">Memuat data penjualan shift...</p>
  {:else if shiftSalesData}
    <div class="space-y-4">
      <!-- Summary without any profit/HPP -->
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
        <div class="p-3 rounded-2xl bg-[var(--md-sys-color-surface-container)]">
          <p class="text-[11px] text-[var(--md-sys-color-on-surface-variant)]">Total Omzet</p>
          <p class="text-sm font-extrabold text-[var(--md-sys-color-primary)] tabular-nums mt-0.5">{formatRupiah(shiftSalesData.summary.total_omzet)}</p>
        </div>
        <div class="p-3 rounded-2xl bg-[var(--md-sys-color-surface-container)]">
          <p class="text-[11px] text-[var(--md-sys-color-on-surface-variant)]">Tunai</p>
          <p class="text-sm font-bold tabular-nums mt-0.5">{formatRupiah(shiftSalesData.summary.total_tunai)}</p>
        </div>
        <div class="p-3 rounded-2xl bg-[var(--md-sys-color-surface-container)]">
          <p class="text-[11px] text-[var(--md-sys-color-on-surface-variant)]">QRIS</p>
          <p class="text-sm font-bold tabular-nums mt-0.5">{formatRupiah(shiftSalesData.summary.total_qris)}</p>
        </div>
        <div class="p-3 rounded-2xl bg-[var(--md-sys-color-surface-container)]">
          <p class="text-[11px] text-[var(--md-sys-color-on-surface-variant)]">Kartu EDC</p>
          <p class="text-sm font-bold tabular-nums mt-0.5">{formatRupiah(shiftSalesData.summary.total_kartu)}</p>
        </div>
      </div>

      <!-- Transaction List with Reprint -->
      <div class="max-h-[45vh] overflow-y-auto border border-[var(--md-sys-color-outline-variant)]/40 rounded-2xl">
        <table class="w-full text-left text-xs">
          <thead class="bg-[var(--md-sys-color-surface-container-high)] text-[11px] font-bold uppercase text-[var(--md-sys-color-on-surface-variant)]">
            <tr>
              <th class="py-2.5 px-3">No. Struk</th>
              <th class="py-2.5 px-3">Waktu</th>
              <th class="py-2.5 px-3">Metode</th>
              <th class="py-2.5 px-3 text-right">Total</th>
              <th class="py-2.5 px-3 text-center">Reprint</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-[var(--md-sys-color-outline-variant)]/30">
            {#if shiftSalesData.transactions.length === 0}
              <tr><td colspan="5" class="py-6 text-center text-[var(--md-sys-color-on-surface-variant)]">Belum ada transaksi pada shift ini.</td></tr>
            {:else}
              {#each shiftSalesData.transactions as tx}
                <tr>
                  <td class="py-2.5 px-3 font-mono font-semibold">{tx.no_struk}</td>
                  <td class="py-2.5 px-3 text-[var(--md-sys-color-on-surface-variant)]">{formatDateTime(tx.created_ms)}</td>
                  <td class="py-2.5 px-3 uppercase font-bold text-[10px]">{tx.payment_method}</td>
                  <td class="py-2.5 px-3 text-right font-bold tabular-nums">{formatRupiah(tx.total_harga_jual)}</td>
                  <td class="py-2.5 px-3 text-center">
                    <div class="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onclick={() => reprintTransaction(tx)}
                        class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--md-sys-color-primary-container)]/50 text-[var(--md-sys-color-primary)] hover:bg-[var(--md-sys-color-primary-container)] text-[11px] font-bold cursor-pointer"
                      >
                        <Printer class="w-3 h-3" />
                        <span>Reprint</span>
                      </button>
                      {#if !tx.member_id}
                        <button
                          type="button"
                          onclick={() => { claimTargetTx = tx; claimMemberQuery = ''; claimMemberResults = []; claimModalOpen = true; }}
                          class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-300 hover:bg-amber-500/25 text-[11px] font-bold cursor-pointer"
                        >
                          <Award class="w-3 h-3" />
                          <span>Klaim Poin</span>
                        </button>
                      {/if}
                    </div>
                  </td>
                </tr>
              {/each}
            {/if}
          </tbody>
        </table>
      </div>
    </div>
  {/if}
</Modal>

<!-- QUICK ADD MEMBER MODAL -->
<Modal bind:open={quickMemberModalOpen} title="Daftar Member Baru Cepat" size="sm" onclose={focusSearchInput}>
  <div class="space-y-3 text-xs">
    <div>
      <label class="block font-bold mb-1">Nama Pelanggan *</label>
      <input type="text" bind:value={quickMemberNama} placeholder="Contoh: Ibu Siti" class="w-full h-10 px-3 rounded-xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-high)]" />
    </div>
    <div>
      <label class="block font-bold mb-1">No. HP / WhatsApp *</label>
      <input type="tel" bind:value={quickMemberHp} placeholder="0812..." class="w-full h-10 px-3 rounded-xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-high)]" />
    </div>
    <div>
      <label class="block font-bold mb-1">Alamat / Catatan (Opsional)</label>
      <input type="text" bind:value={quickMemberCatatan} placeholder="Opsional..." class="w-full h-10 px-3 rounded-xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-high)]" />
    </div>

    {#if quickMemberDuplicate}
      <div class="p-3 rounded-xl bg-amber-500/15 border border-amber-500/40 space-y-2">
        <p class="font-semibold text-amber-700 dark:text-amber-300">Nomor HP sudah terdaftar atas nama <b>{quickMemberDuplicate.nama}</b> ({quickMemberDuplicate.poin} pts).</p>
        <Button size="sm" variant="primary" onclick={() => { selectMember(quickMemberDuplicate); quickMemberModalOpen = false; }}>
          Gunakan Member Ini
        </Button>
      </div>
    {/if}

    <div class="flex justify-end gap-2 pt-2">
      <Button variant="secondary" size="sm" onclick={() => (quickMemberModalOpen = false)}>Batal</Button>
      <Button variant="primary" size="sm" loading={quickMemberSaving} onclick={submitQuickMember}>Simpan & Pilih</Button>
    </div>
  </div>
</Modal>

<!-- KLAIM POIN MEMBER SETELAH BAYAR MODAL -->
<Modal bind:open={claimModalOpen} title={`Klaim Poin Struk ${claimTargetTx?.no_struk || ''}`} size="sm">
  <div class="space-y-3 text-xs">
    <p class="text-[var(--md-sys-color-on-surface-variant)]">Cari member untuk mengklaim poin transaksi ini (maksimal 1x klaim per struk).</p>
    <div class="flex gap-1.5">
      <input type="text" bind:value={claimMemberQuery} onkeydown={(e) => { if (e.key === 'Enter') { e.preventDefault(); searchClaimMember(); } }} placeholder="Nama / No. HP / Kode Member..." class="flex-1 h-9 px-3 rounded-xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-high)]" />
      <Button size="sm" onclick={searchClaimMember}>Cari</Button>
    </div>
    <div class="max-h-48 overflow-y-auto divide-y divide-[var(--md-sys-color-outline-variant)]/30">
      {#each claimMemberResults as m}
        <button type="button" disabled={claimSubmitting} onclick={() => submitClaimMember(m)} class="w-full text-left py-2 px-2 hover:bg-[var(--md-sys-color-surface-container)] flex justify-between items-center rounded-lg">
          <span><b>{m.nama}</b> <span class="text-[var(--md-sys-color-on-surface-variant)]">({m.no_hp || m.kode_member})</span></span>
          <span class="text-emerald-600 font-bold">Pilih & Klaim</span>
        </button>
      {/each}
    </div>
  </div>
</Modal>

<!-- REFUND / RETUR STRUK PELANGGAN MODAL -->
<Modal bind:open={refundModalOpen} title="Refund / Retur Struk Pelanggan" size="lg" onclose={focusSearchInput}>
  <div class="space-y-4 text-xs">
    <div class="flex gap-2">
      <input type="text" bind:value={refundStrukQuery} onkeydown={(e) => { if (e.key === 'Enter') { e.preventDefault(); searchRefundStruk(); } }} placeholder="Masukkan No. Struk (contoh: TRX-...)" class="flex-1 h-10 px-3 rounded-xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-high)] font-mono" />
      <Button onclick={searchRefundStruk} loading={refundLoading}>Cari Struk</Button>
    </div>

    {#if refundData?.transaksi}
      <div class="p-3 rounded-xl bg-[var(--md-sys-color-surface-container)] flex justify-between items-center">
        <div>
          <div class="font-mono font-bold">{refundData.transaksi.no_struk}</div>
          <div class="text-[11px] text-[var(--md-sys-color-on-surface-variant)]">Kasir: {refundData.transaksi.kasir_nama || '-'} • {formatDateTime(refundData.transaksi.created_ms)}</div>
        </div>
        <div class="font-bold text-sm">{formatRupiah(refundData.transaksi.total_harga_jual)}</div>
      </div>

      <div class="max-h-56 overflow-y-auto border border-[var(--md-sys-color-outline-variant)]/40 rounded-xl divide-y divide-[var(--md-sys-color-outline-variant)]/30">
        {#each refundData.items as it}
          <div class="p-3 flex items-center justify-between gap-3">
            <div>
              <div class="font-bold">{it.nama_barang}</div>
              <div class="text-[11px] text-[var(--md-sys-color-on-surface-variant)]">Beli: {it.jumlah} {it.satuan} • Sisa bisa retur: {it.qty_sisa} • @ {formatRupiah(it.harga_satuan)}</div>
            </div>
            <input type="number" min="0" max={it.qty_sisa} step="0.1" bind:value={refundQtyMap[it.barang_id]} disabled={it.qty_sisa <= 0} class="w-24 h-9 px-2.5 rounded-lg border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface)] text-right font-bold" />
          </div>
        {/each}
      </div>

      <div>
        <label class="block font-bold mb-1">Metode Pengembalian Dana</label>
        <select bind:value={refundMetode} class="w-full h-10 px-3 rounded-xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-high)]">
          <option value="cash">Tunai (Kurangi Uang Laci Shift Aktif)</option>
          <option value="non_tunai">Transfer / Non-Tunai (Tidak Mengurangi Laci)</option>
        </select>
      </div>

      <div>
        <label class="block font-bold mb-1">Alasan Retur / Refund *</label>
        <input type="text" bind:value={refundAlasan} placeholder="Contoh: Barang rusak / salah beli / kadaluarsa" class="w-full h-10 px-3 rounded-xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-high)]" />
      </div>

      {#if refundRequirePin}
        <div>
          <label class="block font-bold mb-1 text-rose-500">PIN Supervisor Diperlukan</label>
          <input type="password" bind:value={refundPin} placeholder="Masukkan PIN Supervisor" class="w-full h-10 px-3 rounded-xl border border-rose-400 bg-[var(--md-sys-color-surface-container-high)]" />
        </div>
      {/if}

      <div class="flex justify-end gap-2">
        <Button variant="secondary" onclick={() => (refundModalOpen = false)}>Tutup</Button>
        <Button variant="danger" loading={refundSubmitting} onclick={submitRefund}>Proses Refund & Kembalikan Stok</Button>
      </div>
    {/if}
  </div>
</Modal>
