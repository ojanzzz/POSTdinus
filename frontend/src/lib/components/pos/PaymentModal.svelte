<script lang="ts">
  import Modal from '../ui/Modal.svelte';
  import Button from '../ui/Button.svelte';
  import Rupiah from '../ui/Rupiah.svelte';
  import { cart, type CartItem } from '../../stores/cart.svelte';
  import { auth } from '../../stores/auth.svelte';
  import { sse } from '../../stores/sse.svelte';
  import { dialog } from '../../stores/dialog.svelte';
  import { toast } from '../../stores/toast.svelte';
  import { api } from '../../api/api';
  import { formatRupiah, formatIDR, parseIDR } from '../../utils/format';
  import { convertToDynamicQRIS, generateQRCodeDataUrl, extractMerchantName } from '../../utils/qris';
  import { triggerCashDrawer, shouldOpenCashDrawer } from '../../utils/cashdrawer';
  import { cycleTabByArrow } from '../../utils/tabs';
  import { DEFAULT_SHORTCUTS, matchesShortcut, formatShortcutDisplay, type ShortcutMap } from '../../utils/shortcuts';
  import {
    CheckCircle2,
    AlertCircle,
    Banknote,
    QrCode,
    CreditCard,
    Split,
    Zap,
    Loader2,
    Printer
  } from 'lucide-svelte';

  export interface PaymentDetailEntry {
    method: 'cash' | 'qris' | 'debit' | 'kredit';
    amount: number;
    bank?: string;
    ref_code?: string;
  }

  export interface ReceiptData {
    receiptNo: string;
    timestamp: string;
    cashierName: string;
    items: CartItem[];
    totalItems: number;
    totalAmount: number;
    diskonTotal?: number;
    cashPaid: number;
    changeAmount: number;
    paymentMethod: 'cash' | 'qris' | 'debit' | 'kredit' | 'split';
    paymentDetails?: { methods: PaymentDetailEntry[] } | null;
    isReprint?: boolean;
  }

  interface Props {
    open?: boolean;
    shiftId?: number | null;
    member?: any | null;
    supervisorPin?: string;
    shortcuts?: ShortcutMap;
    onsuccess?: (receiptData: ReceiptData, shouldPrint: boolean) => void;
    onclose?: () => void;
  }

  let { open = $bindable(false), shiftId = null, member = null, supervisorPin = '', shortcuts = DEFAULT_SHORTCUTS, onsuccess, onclose }: Props = $props();

  function handleModalClose() {
    open = false;
    onclose?.();
  }

  type PayTab = 'cash' | 'qris' | 'card' | 'split';
  let activeTab = $state<PayTab>('cash');

  // Toggle Cetak Nota / Tanpa Nota & Redeem Poin Member
  let cetakNota = $state(true);
  let redeemPoints = $state(0);
  const poinExchangeRate = $derived(Number((auth.publicInfo as any)?.member?.nilai_tukar_poin) || 500);
  const poinDiscount = $derived(Math.min(cart.totalAmount, redeemPoints * poinExchangeRate * 100));

  // QRIS Configuration State
  let qrisEnabled = $state(false);
  let qrisPayload = $state('');
  let qrisMerchantName = $state('');
  let qrisMode = $state<'dynamic' | 'static'>('dynamic');
  let qrisQrDataUrl = $state('');
  let isGeneratingQr = $state(false);

  const isQrisAvailable = $derived(qrisEnabled && qrisPayload.trim().length > 0);

  // Cash Form State
  let tunaiRaw = $state('');
  let isSubmitting = $state(false);
  let errorMsg = $state<string | null>(null);
  let inputElement = $state<HTMLInputElement | null>(null);

  // Card (Debit/Kredit) Form State
  let cardType = $state<'debit' | 'kredit'>('debit');
  let cardBank = $state('');
  let cardRefCode = $state('');

  // Split Payment State (2 Methods)
  let splitMethod1 = $state<'cash' | 'qris' | 'debit' | 'kredit'>('cash');
  let splitAmount1Raw = $state('');
  let splitMethod2 = $state<'cash' | 'qris' | 'debit' | 'kredit'>('qris');
  let splitBank = $state('');
  let splitRefCode = $state('');

  const tunaiNum = $derived(parseIDR(tunaiRaw));
  const totalAmount = $derived(Math.max(0, cart.totalAmount - poinDiscount));
  const totalItems = $derived(cart.totalItems);
  const kembalian = $derived(tunaiNum - totalAmount);
  const isSufficient = $derived(tunaiNum >= totalAmount && totalAmount > 0);
  const kekurangan = $derived(Math.max(0, totalAmount - tunaiNum));

  const splitAmount1 = $derived(parseIDR(splitAmount1Raw));
  const splitAmount2 = $derived(Math.max(0, totalAmount - splitAmount1));
  const isSplitValid = $derived(
    totalAmount > 0 &&
    splitAmount1 > 0 &&
    splitAmount1 < totalAmount &&
    splitMethod1 !== splitMethod2
  );

  const presets = [1000000, 2000000, 5000000, 10000000, 20000000, 50000000];

  function setPreset(amount: number) {
    tunaiRaw = formatIDR(amount);
    errorMsg = null;
    focusInput();
  }

  function setUangPas() {
    tunaiRaw = formatIDR(totalAmount);
    errorMsg = null;
    focusInput();
  }

  function handleInput(e: Event) {
    const target = e.target as HTMLInputElement;
    const numeric = target.value.replace(/[^0-9]/g, '');
    const num = parseIDR(numeric);
    tunaiRaw = num === 0 ? '' : formatIDR(num);
    errorMsg = null;
  }

  function handleSplitInput(e: Event) {
    const target = e.target as HTMLInputElement;
    const numeric = target.value.replace(/[^0-9]/g, '');
    const num = parseIDR(numeric);
    splitAmount1Raw = num === 0 ? '' : formatIDR(num);
    errorMsg = null;
  }

  function focusInput() {
    setTimeout(() => {
      inputElement?.focus();
      inputElement?.select();
    }, 50);
  }

  async function loadQrisSettings() {
    try {
      const publicQris = (auth.publicInfo as any)?.qris;
      if (publicQris) {
        qrisEnabled = !!publicQris.qris_enabled;
        qrisPayload = publicQris.qris_payload || '';
        qrisMerchantName = publicQris.qris_merchant_name || '';
        qrisMode = publicQris.qris_mode === 'static' ? 'static' : 'dynamic';
      }
      const res = await api.get<any>('/api/settings/qris').catch(() => null);
      if (res) {
        qrisEnabled = res.qris_enabled === true || res.qris_enabled === 'true';
        qrisPayload = res.qris_payload || '';
        qrisMerchantName = res.qris_merchant_name || extractMerchantName(res.qris_payload || '') || '';
        qrisMode = res.qris_mode === 'static' ? 'static' : 'dynamic';
      }
    } catch {}
  }

  async function prepareQrisCode(amountCents: number = totalAmount) {
    if (!qrisPayload || amountCents <= 0) {
      qrisQrDataUrl = '';
      return;
    }

    isGeneratingQr = true;
    try {
      let finalPayload = qrisPayload.trim();
      if (qrisMode === 'dynamic') {
        const rupiahNominal = Math.round(amountCents / 100);
        finalPayload = convertToDynamicQRIS(finalPayload, rupiahNominal);
      }
      qrisQrDataUrl = await generateQRCodeDataUrl(finalPayload, 260);
    } catch {
      try {
        qrisQrDataUrl = await generateQRCodeDataUrl(qrisPayload.trim(), 260);
      } catch {}
    } finally {
      isGeneratingQr = false;
    }
  }

  $effect(() => {
    if (open) {
      activeTab = 'cash';
      tunaiRaw = '';
      cardType = 'debit';
      cardBank = '';
      cardRefCode = '';
      splitMethod1 = 'cash';
      splitAmount1Raw = '';
      splitMethod2 = isQrisAvailable ? 'qris' : 'debit';
      splitBank = '';
      splitRefCode = '';
      cetakNota = true;
      redeemPoints = 0;
      errorMsg = null;
      isSubmitting = false;
      loadQrisSettings().then(() => {
        focusInput();
      });
    }
  });

  $effect(() => {
    if (open && activeTab === 'qris' && qrisPayload) {
      prepareQrisCode(totalAmount);
    }
    if (open) {
      try {
        const payload = {
          mode: 'payment',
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
          poin_discount: poinDiscount,
          total: totalAmount,
          member: member ? { nama: member.nama, level: member.level, poin: member.poin } : null,
          payment_method: activeTab,
          updated_at: Date.now(),
        };
        localStorage.setItem('postdinus_customer_display_state', JSON.stringify(payload));
        if (typeof BroadcastChannel !== 'undefined') {
          const ch = new BroadcastChannel('postdinus_customer_display');
          ch.postMessage(payload);
          ch.close();
        }
      } catch {}
    }
  });

  async function handlePay() {
    if (cart.items.length === 0) {
      errorMsg = 'Keranjang belanja masih kosong.';
      return;
    }

    let finalMethod: 'cash' | 'qris' | 'debit' | 'kredit' | 'split' = 'cash';
    let paymentDetails: { methods: PaymentDetailEntry[] } | null = null;
    let cashPaidVal = totalAmount;
    let changeVal = 0;

    if (activeTab === 'cash') {
      if (tunaiNum <= 0) {
        errorMsg = 'Nominal pembayaran tunai wajib diisi.';
        return;
      }
      if (!isSufficient) {
        errorMsg = `Uang tunai kurang ${formatRupiah(kekurangan)}.`;
        return;
      }
      finalMethod = 'cash';
      cashPaidVal = tunaiNum;
      changeVal = kembalian;
    } else if (activeTab === 'qris') {
      finalMethod = 'qris';
      paymentDetails = { methods: [{ method: 'qris', amount: totalAmount }] };
    } else if (activeTab === 'card') {
      finalMethod = cardType;
      paymentDetails = {
        methods: [{
          method: cardType,
          amount: totalAmount,
          bank: cardBank.trim() || undefined,
          ref_code: cardRefCode.trim() || undefined
        }]
      };
    } else if (activeTab === 'split') {
      if (!isSplitValid) {
        errorMsg = 'Nominal split payment harus antara Rp 1 dan total tagihan, dengan 2 metode berbeda.';
        return;
      }
      finalMethod = 'split';
      paymentDetails = {
        methods: [
          {
            method: splitMethod1,
            amount: splitAmount1,
            bank: (splitMethod1 === 'debit' || splitMethod1 === 'kredit') ? splitBank.trim() || undefined : undefined,
            ref_code: (splitMethod1 === 'debit' || splitMethod1 === 'kredit') ? splitRefCode.trim() || undefined : undefined,
          },
          {
            method: splitMethod2,
            amount: splitAmount2,
            bank: (splitMethod2 === 'debit' || splitMethod2 === 'kredit') ? splitBank.trim() || undefined : undefined,
            ref_code: (splitMethod2 === 'debit' || splitMethod2 === 'kredit') ? splitRefCode.trim() || undefined : undefined,
          }
        ]
      };
    }

    if (sse.status !== 'online') {
      toast.warning('Server sedang terputus (SSE offline). Pembayaran tidak dapat diproses.');
      return;
    }

    isSubmitting = true;
    errorMsg = null;

    try {
      const payload = {
        payment_method: finalMethod,
        payment_details: paymentDetails,
        diskon_total: cart.diskonTotal,
        cetak_nota: cetakNota,
        shift_id: shiftId,
        member_id: member?.id ?? null,
        poin_redeemed: redeemPoints,
        poin_discount: poinDiscount,
        supervisor_pin: supervisorPin || undefined,
        items: cart.items.map((item) => ({
          id: item.id,
          jumlah_barang: item.jumlah_barang,
          konversi_qty: item.konversi_qty || 1,
          harga_modal: item.harga_modal,
          harga_jual: item.harga_jual,
          diskon_item: item.diskon_item || 0,
          satuan: item.satuan || 'pcs',
          nama_barang: item.nama_barang,
        })),
      };

      const res = await fetch('/masuk_ke_pembukuan', {
        method: 'POST',
        headers: {
          token: localStorage.getItem('token') || '',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      if (res.status === 200) {
        let serverRes: any = {};
        try { serverRes = await res.json(); } catch {}

        const receiptData: ReceiptData = {
          receiptNo: serverRes.no_struk || `TRX-${Date.now()}`,
          timestamp: new Date().toISOString(),
          cashierName: auth.user?.full_name || auth.user?.username || 'Kasir',
          items: cart.items.map((i) => ({ ...i })),
          totalItems,
          totalAmount,
          diskonTotal: cart.diskonTotal,
          cashPaid: cashPaidVal,
          changeAmount: changeVal,
          paymentMethod: finalMethod,
          paymentDetails,
        };

        cart.clear();
        open = false;

        const cdConfig = auth.publicInfo?.cashdrawer;
        const cashUsed = finalMethod === 'cash' || (finalMethod === 'split' && paymentDetails?.methods.some((m) => m.method === 'cash'));
        if (cdConfig && shouldOpenCashDrawer(cashUsed ? 'cash' : 'qris', cdConfig)) {
          triggerCashDrawer(cdConfig).catch(() => {});
        }

        try {
          const donePayload = {
            mode: 'done',
            items: [],
            subtotal: 0,
            diskon_total: 0,
            total: totalAmount,
            no_struk: receiptData.receiptNo,
            change_amount: changeVal,
            updated_at: Date.now(),
          };
          localStorage.setItem('postdinus_customer_display_state', JSON.stringify(donePayload));
          if (typeof BroadcastChannel !== 'undefined') {
            const ch = new BroadcastChannel('postdinus_customer_display');
            ch.postMessage(donePayload);
            ch.close();
          }
        } catch {}

        toast.success(`Transaksi (${finalMethod.toUpperCase()}) berhasil disimpan!`);
        onsuccess?.(receiptData, cetakNota);
      } else {
        const errText = await res.text();
        let parsedMsg = '';
        try {
          const parsedErr = JSON.parse(errText);
          parsedMsg = parsedErr?.message || '';
        } catch {}
        if (errText === '1') {
          errorMsg = 'Stok barang tidak mencukupi untuk menyelesaikan transaksi ini.';
          toast.error(errorMsg);
        } else if (errText === '0') {
          errorMsg = 'Anda tidak memiliki hak akses kasir untuk memproses transaksi.';
          toast.error(errorMsg);
        } else if (parsedMsg) {
          errorMsg = parsedMsg;
          toast.error(errorMsg);
        } else {
          errorMsg = `Gagal memproses transaksi (Status: ${res.status}).`;
          toast.error(errorMsg);
        }
      }
    } catch (err: any) {
      errorMsg = err?.message || 'Terjadi kesalahan jaringan saat memproses transaksi.';
      toast.error(errorMsg);
    } finally {
      isSubmitting = false;
    }
  }

  function handleKeydown(e: KeyboardEvent) {
    if (!open || dialog.isOpen) return;
    if (sse.status !== 'online') return;

    const availableTabs: Array<'cash' | 'qris' | 'card' | 'split'> = isQrisAvailable
      ? ['cash', 'qris', 'card', 'split']
      : ['cash', 'card', 'split'];
    if (cycleTabByArrow(e, availableTabs, activeTab, (t) => (activeTab = t))) {
      return;
    }

    if (matchesShortcut(e, shortcuts.toggle_receipt)) {
      e.preventDefault();
      cetakNota = !cetakNota;
      return;
    }

    if (matchesShortcut(e, shortcuts.pay_cash)) {
      e.preventDefault();
      activeTab = 'cash';
      errorMsg = null;
      focusInput();
      return;
    }
    if (isQrisAvailable && matchesShortcut(e, shortcuts.pay_qris)) {
      e.preventDefault();
      activeTab = 'qris';
      errorMsg = null;
      return;
    }
    if (matchesShortcut(e, shortcuts.pay_card)) {
      e.preventDefault();
      activeTab = 'card';
      errorMsg = null;
      return;
    }
    if (matchesShortcut(e, shortcuts.pay_split)) {
      e.preventDefault();
      activeTab = 'split';
      errorMsg = null;
      return;
    }

    if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'SELECT' || target.tagName === 'BUTTON' || target.tagName === 'A' || target.tagName === 'TEXTAREA' || target.closest('[role="button"]'))) return;
      e.preventDefault();
      if (!isSubmitting) {
        if (activeTab === 'cash' && isSufficient) handlePay();
        else if (activeTab === 'qris' && qrisQrDataUrl) handlePay();
        else if (activeTab === 'card') handlePay();
        else if (activeTab === 'split' && isSplitValid) handlePay();
      }
    }
  }
</script>

<svelte:window onkeydown={handleKeydown} />

<Modal
  bind:open
  title="Pembayaran Transaksi Kasir"
  size="lg"
  enterConfirm={false}
  onclose={handleModalClose}
>
  <div class="space-y-4">
    <!-- Grand Total Highlight Card -->
    <div class="p-4 sm:p-5 rounded-2xl border border-[var(--md-sys-color-outline-variant)]/50 bg-[var(--md-sys-color-surface-container)] text-center shadow-xs">
      <p class="text-[11px] font-bold uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">Total Tagihan Belanja</p>
      <div class="mt-1 flex items-baseline justify-center gap-1 text-[var(--md-sys-color-on-surface)] flex-wrap">
        <Rupiah
          value={totalAmount}
          class="text-3xl sm:text-4xl font-extrabold tracking-tight tabular-nums break-all"
          prefixClass="text-base sm:text-lg font-semibold opacity-60 tracking-normal mr-1"
        />
      </div>
      <p class="text-xs text-[var(--md-sys-color-on-surface-variant)] mt-1">
        {totalItems} total item di keranjang
        {#if cart.diskonTotal > 0}
          <span class="ml-1.5 text-emerald-600 dark:text-emerald-400 font-semibold">(Hemat {formatRupiah(cart.diskonTotal)})</span>
        {/if}
      </p>
    </div>

    <!-- 4-Way Payment Method Tabs (M3 Segmented Pill Switcher) -->
    <div class="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1.5 rounded-2xl sm:rounded-full bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)]/60">
      <button
        type="button"
        onclick={() => { activeTab = 'cash'; errorMsg = null; focusInput(); }}
        title={`Metode Tunai (${formatShortcutDisplay(shortcuts.pay_cash)})`}
        class="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl sm:rounded-full text-xs font-semibold transition-all cursor-pointer {activeTab === 'cash' ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] shadow-xs' : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'}"
      >
        <Banknote class="w-4 h-4" />
        <span>Tunai</span>
        <span class="hidden md:inline text-[10px] opacity-70 font-mono">{formatShortcutDisplay(shortcuts.pay_cash)}</span>
      </button>

      {#if isQrisAvailable}
        <button
          type="button"
          onclick={() => { activeTab = 'qris'; errorMsg = null; }}
          title={`Metode QRIS (${formatShortcutDisplay(shortcuts.pay_qris)})`}
          class="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl sm:rounded-full text-xs font-semibold transition-all cursor-pointer {activeTab === 'qris' ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] shadow-xs' : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'}"
        >
          <QrCode class="w-4 h-4" />
          <span>QRIS</span>
          <span class="hidden md:inline text-[10px] opacity-70 font-mono">{formatShortcutDisplay(shortcuts.pay_qris)}</span>
        </button>
      {/if}

      <button
        type="button"
        onclick={() => { activeTab = 'card'; errorMsg = null; }}
        title={`Metode Kartu EDC (${formatShortcutDisplay(shortcuts.pay_card)})`}
        class="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl sm:rounded-full text-xs font-semibold transition-all cursor-pointer {activeTab === 'card' ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] shadow-xs' : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'}"
      >
        <CreditCard class="w-4 h-4" />
        <span>Kartu EDC</span>
        <span class="hidden md:inline text-[10px] opacity-70 font-mono">{formatShortcutDisplay(shortcuts.pay_card)}</span>
      </button>

      <button
        type="button"
        onclick={() => { activeTab = 'split'; errorMsg = null; }}
        title={`Metode Split Bayar (${formatShortcutDisplay(shortcuts.pay_split)})`}
        class="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl sm:rounded-full text-xs font-semibold transition-all cursor-pointer {activeTab === 'split' ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] shadow-xs' : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'}"
      >
        <Split class="w-4 h-4" />
        <span>Split Bayar</span>
        <span class="hidden md:inline text-[10px] opacity-70 font-mono">{formatShortcutDisplay(shortcuts.pay_split)}</span>
      </button>
    </div>

    <!-- Error Alert -->
    {#if errorMsg}
      <div class="p-3.5 rounded-2xl border border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300 text-xs flex items-start gap-2.5">
        <AlertCircle class="w-4 h-4 shrink-0 mt-0.5" />
        <span class="font-medium leading-relaxed">{errorMsg}</span>
      </div>
    {/if}

    {#if activeTab === 'cash'}
      <!-- TAB 1: TUNAI -->
      <div class="space-y-4">
        <div>
          <label for="tunai-input" class="block text-xs font-bold text-[var(--md-sys-color-on-surface)] mb-1">
            Nominal Uang Tunai Diterima <span class="text-rose-500">*</span>
          </label>
          <p class="text-[11px] text-[var(--md-sys-color-on-surface-variant)] mb-2">Dua digit terakhir dianggap sebagai sen.</p>
          <div class="relative flex items-center">
            <span class="absolute left-4 text-[var(--md-sys-color-primary)] font-bold text-xs pointer-events-none">Rp</span>
            <input
              id="tunai-input"
              bind:this={inputElement}
              type="text"
              inputmode="numeric"
              placeholder="0,00"
              value={tunaiRaw}
              oninput={handleInput}
              class="w-full h-12 pl-12 pr-4 rounded-full border text-lg font-bold tabular-nums transition-all
                {errorMsg ? 'border-rose-500' : 'border-[var(--md-sys-color-outline-variant)]/70'}
                bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]
                focus:border-[var(--md-sys-color-primary)] focus:bg-[var(--md-sys-color-surface)] focus:outline-none focus:ring-2 focus:ring-[var(--md-sys-color-primary)]/20"
            />
          </div>
        </div>

        <div>
          <p class="text-[11px] font-bold text-[var(--md-sys-color-on-surface-variant)] mb-2">Pilihan Cepat Nominal:</p>
          <div class="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
            <button
              type="button"
              class="px-3 py-2 rounded-full border text-xs font-bold tabular-nums transition-all cursor-pointer border-[var(--md-sys-color-primary)]/50 bg-[var(--md-sys-color-primary-container)]/30 text-[var(--md-sys-color-primary)] hover:bg-[var(--md-sys-color-primary-container)]/60 active:scale-95"
              onclick={setUangPas}
            >
              Uang Pas
            </button>
            {#each presets as amount}
              <button
                type="button"
                class="px-3 py-2 rounded-full border text-xs font-semibold tabular-nums transition-all cursor-pointer border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface)] hover:border-[var(--md-sys-color-primary)] active:scale-95"
                onclick={() => setPreset(amount)}
              >
                {formatIDR(amount)}
              </button>
            {/each}
          </div>
        </div>

        <div class="p-4 sm:p-5 rounded-3xl border border-[var(--md-sys-color-outline-variant)]/40 bg-[var(--md-sys-color-surface-container)] flex items-center justify-between">
          <div>
            <p class="text-[11px] font-bold uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
              {#if isSufficient}KEMBALIAN TUNAI{:else if tunaiNum > 0}KURANG BAYAR{:else}STATUS PEMBAYARAN{/if}
            </p>
            <p class="text-xs text-[var(--md-sys-color-on-surface-variant)] opacity-80 mt-0.5">
              {#if isSufficient}Kembalian untuk pembeli{:else if tunaiNum > 0}Nominal belum mencukupi{:else}Masukkan nominal tunai{/if}
            </p>
          </div>
          <div class="text-right">
            {#if isSufficient}
              <Rupiah value={kembalian} class="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums" />
            {:else if tunaiNum > 0}
              <Rupiah value={-kekurangan} class="text-xl font-extrabold text-rose-600 dark:text-rose-400 tabular-nums" />
            {:else}
              <span class="text-sm font-semibold text-[var(--md-sys-color-on-surface-variant)] tabular-nums">Rp 0,00</span>
            {/if}
          </div>
        </div>
      </div>

    {:else if activeTab === 'qris'}
      <!-- TAB 2: QRIS -->
      <div class="flex flex-col items-center justify-center p-4 sm:p-5 rounded-3xl border border-[var(--md-sys-color-outline-variant)]/40 bg-[var(--md-sys-color-surface-container)] space-y-3">
        <div class="text-center space-y-1">
          <div class="flex items-center justify-center gap-2">
            <h3 class="text-base font-bold text-[var(--md-sys-color-on-surface)] uppercase">
              {qrisMerchantName || auth.publicInfo?.name || 'MERCHANT QRIS'}
            </h3>
            <span class="inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
              <Zap class="w-3 h-3" />
              {qrisMode === 'dynamic' ? 'Nominal Otomatis' : 'QRIS Statis'}
            </span>
          </div>
          <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">Pindai melalui m-Banking atau e-Wallet</p>
        </div>

        <div class="p-3 bg-white rounded-3xl shadow-sm border border-neutral-200 flex items-center justify-center min-w-[220px] min-h-[220px]">
          {#if isGeneratingQr}
            <Loader2 class="w-8 h-8 text-[var(--md-sys-color-primary)] animate-spin" />
          {:else if qrisQrDataUrl}
            <img src={qrisQrDataUrl} alt="QRIS Code" class="w-[220px] h-[220px] object-contain rounded-2xl" />
          {:else}
            <span class="text-xs text-neutral-500">QRIS belum dikonfigurasi</span>
          {/if}
        </div>
      </div>

    {:else if activeTab === 'card'}
      <!-- TAB 3: KARTU DEBIT / KREDIT (EDC) -->
      <div class="p-4 sm:p-5 rounded-3xl border border-[var(--md-sys-color-outline-variant)]/40 bg-[var(--md-sys-color-surface-container)] space-y-4">
        <div class="grid grid-cols-2 gap-2">
          <button
            type="button"
            onclick={() => cardType = 'debit'}
            class="py-2.5 px-4 rounded-2xl border text-xs font-bold transition-all cursor-pointer {cardType === 'debit' ? 'border-[var(--md-sys-color-primary)] bg-[var(--md-sys-color-primary-container)]/40 text-[var(--md-sys-color-primary)]' : 'border-[var(--md-sys-color-outline-variant)]/50 bg-[var(--md-sys-color-surface)] text-[var(--md-sys-color-on-surface-variant)]'}"
          >
            Kartu Debit
          </button>
          <button
            type="button"
            onclick={() => cardType = 'kredit'}
            class="py-2.5 px-4 rounded-2xl border text-xs font-bold transition-all cursor-pointer {cardType === 'kredit' ? 'border-[var(--md-sys-color-primary)] bg-[var(--md-sys-color-primary-container)]/40 text-[var(--md-sys-color-primary)]' : 'border-[var(--md-sys-color-outline-variant)]/50 bg-[var(--md-sys-color-surface)] text-[var(--md-sys-color-on-surface-variant)]'}"
          >
            Kartu Kredit
          </button>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label for="card-bank" class="block text-xs font-bold text-[var(--md-sys-color-on-surface)] mb-1">
              Nama Bank / Penerbit (Opsional)
            </label>
            <input
              id="card-bank"
              type="text"
              bind:value={cardBank}
              placeholder="Contoh: BCA, Mandiri, BRI, BNI"
              class="w-full h-10 px-3.5 rounded-xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface)] text-xs text-[var(--md-sys-color-on-surface)] focus:outline-none focus:border-[var(--md-sys-color-primary)]"
            />
          </div>
          <div>
            <label for="card-ref" class="block text-xs font-bold text-[var(--md-sys-color-on-surface)] mb-1">
              No. Referensi / Approval Code EDC (Opsional)
            </label>
            <input
              id="card-ref"
              type="text"
              bind:value={cardRefCode}
              placeholder="Contoh: 123456"
              class="w-full h-10 px-3.5 rounded-xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface)] text-xs text-[var(--md-sys-color-on-surface)] focus:outline-none focus:border-[var(--md-sys-color-primary)]"
            />
          </div>
        </div>
      </div>

    {:else if activeTab === 'split'}
      <!-- TAB 4: SPLIT PAYMENT -->
      <div class="p-4 sm:p-5 rounded-3xl border border-[var(--md-sys-color-outline-variant)]/40 bg-[var(--md-sys-color-surface-container)] space-y-4">
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div class="space-y-2 p-3.5 rounded-2xl bg-[var(--md-sys-color-surface)] border border-[var(--md-sys-color-outline-variant)]/40">
            <label for="split-m1" class="block text-[11px] font-bold uppercase text-[var(--md-sys-color-on-surface-variant)]">Metode Pembayaran 1</label>
            <select
              id="split-m1"
              bind:value={splitMethod1}
              class="w-full h-9 px-3 rounded-xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-high)] text-xs font-semibold text-[var(--md-sys-color-on-surface)]"
            >
              <option value="cash">Tunai (Cash)</option>
              {#if isQrisAvailable}<option value="qris">QRIS</option>{/if}
              <option value="debit">Kartu Debit</option>
              <option value="kredit">Kartu Kredit</option>
            </select>
            <input
              type="text"
              inputmode="numeric"
              placeholder="Nominal 1 (misal 5000000)"
              value={splitAmount1Raw}
              oninput={handleSplitInput}
              class="w-full h-10 px-3 rounded-xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-high)] text-sm font-bold tabular-nums text-[var(--md-sys-color-on-surface)]"
            />
          </div>

          <div class="space-y-2 p-3.5 rounded-2xl bg-[var(--md-sys-color-surface)] border border-[var(--md-sys-color-outline-variant)]/40">
            <label for="split-m2" class="block text-[11px] font-bold uppercase text-[var(--md-sys-color-on-surface-variant)]">Metode Pembayaran 2 (Sisa)</label>
            <select
              id="split-m2"
              bind:value={splitMethod2}
              class="w-full h-9 px-3 rounded-xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-high)] text-xs font-semibold text-[var(--md-sys-color-on-surface)]"
            >
              <option value="cash">Tunai (Cash)</option>
              {#if isQrisAvailable}<option value="qris">QRIS</option>{/if}
              <option value="debit">Kartu Debit</option>
              <option value="kredit">Kartu Kredit</option>
            </select>
            <div class="h-10 px-3 rounded-xl border border-[var(--md-sys-color-outline-variant)]/40 bg-[var(--md-sys-color-surface-container)] flex items-center justify-between">
              <span class="text-[11px] text-[var(--md-sys-color-on-surface-variant)]">Sisa:</span>
              <Rupiah value={splitAmount2} class="text-sm font-extrabold text-[var(--md-sys-color-primary)] tabular-nums" />
            </div>
          </div>
        </div>

        {#if splitMethod1 === 'debit' || splitMethod1 === 'kredit' || splitMethod2 === 'debit' || splitMethod2 === 'kredit'}
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <input
              type="text"
              bind:value={splitBank}
              placeholder="Nama Bank EDC (Opsional)"
              class="h-9 px-3 rounded-xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface)] text-xs text-[var(--md-sys-color-on-surface)]"
            />
            <input
              type="text"
              bind:value={splitRefCode}
              placeholder="Kode Approval EDC (Opsional)"
              class="h-9 px-3 rounded-xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface)] text-xs text-[var(--md-sys-color-on-surface)]"
            />
          </div>
        {/if}
      </div>
    {/if}

    <!-- Tukar Poin Member (jika Member dipilih dan punya poin) -->
    {#if member && member.poin > 0}
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-2.5 rounded-2xl border border-amber-500/30 bg-amber-500/10 text-xs">
        <div>
          <p class="font-bold text-amber-800 dark:text-amber-300">Tukar Poin Member: {member.nama} ({member.poin} pts)</p>
          <p class="text-[11px] text-[var(--md-sys-color-on-surface-variant)]">1 Poin = Rp {poinExchangeRate.toLocaleString('id-ID')} • Potongan: {formatRupiah(poinDiscount)}</p>
        </div>
        <div class="flex items-center gap-2">
          <input
            type="number"
            min="0"
            max={member.poin}
            bind:value={redeemPoints}
            class="w-24 h-8 px-2.5 rounded-lg border border-amber-500/40 bg-[var(--md-sys-color-surface)] font-bold text-center tabular-nums"
          />
          <span class="text-[11px] font-semibold">pts</span>
        </div>
      </div>
    {/if}

    <!-- Toggle Cetak Nota / Tanpa Nota -->
    <div class="flex items-center justify-between px-4 py-2.5 rounded-2xl border border-[var(--md-sys-color-outline-variant)]/40 bg-[var(--md-sys-color-surface-container-low)]">
      <div class="flex items-center gap-2">
        <Printer class="w-4 h-4 text-[var(--md-sys-color-primary)]" />
        <div>
          <p class="text-xs font-bold text-[var(--md-sys-color-on-surface)]">Opsi Cetak Nota / Struk ({formatShortcutDisplay(shortcuts.toggle_receipt)})</p>
          <p class="text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
            {cetakNota ? 'Buka pratinjau cetak struk setelah selesai' : 'Tanpa Nota (hemat kertas, transaksi tetap tersimpan)'}
          </p>
        </div>
      </div>
      <div class="inline-flex rounded-full p-1 bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)]/50">
        <button
          type="button"
          onclick={() => cetakNota = true}
          class="px-3 py-1 rounded-full text-[11px] font-bold transition-all cursor-pointer {cetakNota ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]' : 'text-[var(--md-sys-color-on-surface-variant)]'}"
        >
          Cetak Nota
        </button>
        <button
          type="button"
          onclick={() => cetakNota = false}
          class="px-3 py-1 rounded-full text-[11px] font-bold transition-all cursor-pointer {!cetakNota ? 'bg-neutral-700 text-white' : 'text-[var(--md-sys-color-on-surface-variant)]'}"
        >
          Tanpa Nota
        </button>
      </div>
    </div>
  </div>

  {#snippet footer()}
    <Button variant="secondary" size="sm" onclick={handleModalClose} disabled={isSubmitting}>
      Batal (Esc)
    </Button>

    <Button
      variant="primary"
      size="sm"
      loading={isSubmitting}
      disabled={
        isSubmitting ||
        totalAmount <= 0 ||
        (activeTab === 'cash' && !isSufficient) ||
        (activeTab === 'qris' && !qrisQrDataUrl) ||
        (activeTab === 'split' && !isSplitValid)
      }
      onclick={handlePay}
      class="font-semibold"
    >
      <CheckCircle2 class="w-4 h-4" />
      <span>Selesaikan Pembayaran (Enter)</span>
    </Button>
  {/snippet}
</Modal>
