<svelte:head>
    <title>POSTdinus | Layar Pelanggan (Customer Display)</title>
</svelte:head>

<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { auth } from '../stores/auth.svelte';
  import { formatNumber } from '../utils/format';
  import { Monitor, ShoppingBag, Award, QrCode, CheckCircle2, Sparkles } from 'lucide-svelte';

  interface DisplayItem {
    nama_barang: string;
    qty: number;
    satuan?: string;
    harga_jual: number;
    diskon_item?: number;
    subtotal: number;
  }

  interface DisplayState {
    mode: 'idle' | 'cart' | 'payment' | 'done';
    items: DisplayItem[];
    subtotal: number;
    diskon_total: number;
    poin_discount?: number;
    total: number;
    member?: { nama: string; level: string; poin: number } | null;
    payment_method?: string;
    qris_payload?: string;
    paid_amount?: number;
    change_amount?: number;
    no_struk?: string;
    updated_at?: number;
  }

  const STORAGE_KEY = 'postdinus_customer_display_state';

  let state = $state<DisplayState>({
    mode: 'idle',
    items: [],
    subtotal: 0,
    diskon_total: 0,
    total: 0,
    member: null,
  });

  let nowStr = $state(new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
  let channel: BroadcastChannel | null = null;
  let timer: any = null;

  function applyPayload(data: any) {
    if (!data || typeof data !== 'object') return;
    state = {
      mode: data.mode || (Array.isArray(data.items) && data.items.length > 0 ? 'cart' : 'idle'),
      items: Array.isArray(data.items) ? data.items : [],
      subtotal: Number(data.subtotal || 0),
      diskon_total: Number(data.diskon_total || 0),
      poin_discount: Number(data.poin_discount || 0),
      total: Number(data.total || 0),
      member: data.member || null,
      payment_method: data.payment_method || '',
      qris_payload: data.qris_payload || '',
      paid_amount: Number(data.paid_amount || 0),
      change_amount: Number(data.change_amount || 0),
      no_struk: data.no_struk || '',
      updated_at: data.updated_at || Date.now(),
    };
  }

  onMount(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) applyPayload(JSON.parse(saved));
    } catch {}

    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel('postdinus_customer_display');
      channel.onmessage = (ev) => applyPayload(ev.data);
    }

    const onStorage = (ev: StorageEvent) => {
      if (ev.key === STORAGE_KEY && ev.newValue) {
        try {
          applyPayload(JSON.parse(ev.newValue));
        } catch {}
      }
    };
    window.addEventListener('storage', onStorage);

    timer = setInterval(() => {
      nowStr = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    }, 1000);

    return () => {
      window.removeEventListener('storage', onStorage);
    };
  });

  onDestroy(() => {
    if (channel) channel.close();
    if (timer) clearInterval(timer);
  });

  const storeName = $derived(auth.publicInfo.store_name || auth.publicInfo.name || 'POSTdinus Supermarket');
  const storeAddress = $derived(auth.publicInfo.store_address || auth.publicInfo.address || '');
</script>

<div class="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col">
  <!-- Header -->
  <header class="px-6 py-4 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-between gap-4">
    <div class="flex items-center gap-3">
      <div class="w-11 h-11 rounded-2xl bg-[var(--accent-primary)] text-white flex items-center justify-center shadow-sm">
        <Monitor class="w-6 h-6" />
      </div>
      <div>
        <h1 class="text-xl font-bold tracking-tight">{storeName}</h1>
        {#if storeAddress}
          <p class="text-xs text-[var(--text-muted)]">{storeAddress}</p>
        {:else}
          <p class="text-xs text-[var(--text-muted)]">Layar Informasi Belanja Pelanggan</p>
        {/if}
      </div>
    </div>
    <div class="text-right">
      <div class="text-lg font-mono font-bold text-[var(--accent-primary)]">{nowStr}</div>
      <div class="text-xs text-[var(--text-muted)]">Terima kasih telah berbelanja</div>
    </div>
  </header>

  <!-- Main Content -->
  <main class="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-6 p-6 max-w-7xl w-full mx-auto">
    <!-- Left: Items -->
    <section class="lg:col-span-7 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-5 flex flex-col min-h-[420px]">
      <div class="flex items-center justify-between pb-3 mb-3 border-b border-[var(--border-subtle)]">
        <div class="flex items-center gap-2 font-semibold text-base">
          <ShoppingBag class="w-5 h-5 text-[var(--accent-primary)]" />
          <span>Daftar Belanja Anda</span>
        </div>
        <span class="text-sm text-[var(--text-muted)]">{state.items.length} item</span>
      </div>

      {#if state.mode === 'done'}
        <div class="flex-1 flex flex-col items-center justify-center text-center py-10">
          <div class="w-20 h-20 rounded-full bg-emerald-500/15 text-emerald-500 flex items-center justify-center mb-4">
            <CheckCircle2 class="w-12 h-12" />
          </div>
          <h2 class="text-2xl font-bold mb-1">Pembayaran Berhasil!</h2>
          {#if state.no_struk}
            <p class="text-sm text-[var(--text-muted)] mb-4">No. Struk: <span class="font-mono font-semibold">{state.no_struk}</span></p>
          {/if}
          {#if (state.change_amount || 0) > 0}
            <div class="px-6 py-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30">
              <div class="text-xs text-[var(--text-muted)]">Kembalian</div>
              <div class="text-3xl font-bold text-emerald-500">Rp {formatNumber((state.change_amount || 0) / 100)}</div>
            </div>
          {/if}
        </div>
      {:else if state.items.length === 0}
        <div class="flex-1 flex flex-col items-center justify-center text-center py-12">
          <div class="w-16 h-16 rounded-2xl bg-[var(--accent-primary)]/10 text-[var(--accent-primary)] flex items-center justify-center mb-4">
            <Sparkles class="w-8 h-8" />
          </div>
          <h2 class="text-2xl font-bold mb-2">Selamat Datang</h2>
          <p class="text-sm text-[var(--text-muted)] max-w-md">
            Silakan letakkan barang belanjaan Anda di meja kasir. Daftar item dan total belanja akan tampil otomatis di layar ini.
          </p>
        </div>
      {:else}
        <div class="flex-1 overflow-y-auto divide-y divide-[var(--border-subtle)] pr-1">
          {#each state.items as item, idx}
            <div class="py-3 flex items-center justify-between gap-4">
              <div class="min-w-0">
                <div class="font-semibold text-base truncate">{idx + 1}. {item.nama_barang}</div>
                <div class="text-xs text-[var(--text-muted)]">
                  {item.qty} {item.satuan || 'pcs'} × Rp {formatNumber(item.harga_jual / 100)}
                  {#if (item.diskon_item || 0) > 0}
                    <span class="ml-2 text-emerald-500 font-medium">(-Rp {formatNumber((item.diskon_item || 0) / 100)})</span>
                  {/if}
                </div>
              </div>
              <div class="text-right font-bold text-base whitespace-nowrap">
                Rp {formatNumber(item.subtotal / 100)}
              </div>
            </div>
          {/each}
        </div>
      {/if}
    </section>

    <!-- Right: Total & Member & QRIS -->
    <aside class="lg:col-span-5 flex flex-col gap-4">
      {#if state.member}
        <div class="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-4 flex items-center justify-between">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-500 flex items-center justify-center">
              <Award class="w-5 h-5" />
            </div>
            <div>
              <div class="text-xs text-[var(--text-muted)]">Member Terdaftar</div>
              <div class="font-bold">{state.member.nama}</div>
            </div>
          </div>
          <div class="text-right">
            <div class="text-xs font-semibold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-500">{state.member.level}</div>
            <div class="text-xs text-[var(--text-muted)] mt-1">{formatNumber(state.member.poin)} poin</div>
          </div>
        </div>
      {/if}

      <div class="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-6 flex flex-col gap-3">
        <div class="flex justify-between text-sm text-[var(--text-muted)]">
          <span>Subtotal</span>
          <span>Rp {formatNumber(state.subtotal / 100)}</span>
        </div>
        {#if state.diskon_total > 0}
          <div class="flex justify-between text-sm text-emerald-500">
            <span>Total Diskon / Promo</span>
            <span>- Rp {formatNumber(state.diskon_total / 100)}</span>
          </div>
        {/if}
        {#if (state.poin_discount || 0) > 0}
          <div class="flex justify-between text-sm text-amber-500">
            <span>Potongan Poin</span>
            <span>- Rp {formatNumber((state.poin_discount || 0) / 100)}</span>
          </div>
        {/if}
        <div class="pt-4 mt-2 border-t border-[var(--border-subtle)]">
          <div class="text-xs uppercase tracking-wider text-[var(--text-muted)] mb-1">Total Belanja</div>
          <div class="text-4xl lg:text-5xl font-extrabold tracking-tight text-[var(--accent-primary)]">
            Rp {formatNumber(state.total / 100)}
          </div>
        </div>
      </div>

      {#if state.mode === 'payment' && state.payment_method === 'qris'}
        <div class="bg-[var(--bg-surface)] border border-[var(--accent-primary)]/40 rounded-2xl p-6 text-center flex flex-col items-center gap-3">
          <div class="flex items-center gap-2 font-bold text-[var(--accent-primary)]">
            <QrCode class="w-5 h-5" />
            <span>Silakan Scan QRIS untuk Membayar</span>
          </div>
          <div class="p-4 bg-white rounded-2xl border border-slate-200 inline-flex flex-col items-center">
            <QrCode class="w-36 h-36 text-slate-900" />
            <span class="text-[11px] font-mono text-slate-600 mt-1">QRIS • Rp {formatNumber(state.total / 100)}</span>
          </div>
          <p class="text-xs text-[var(--text-muted)]">Pembayaran non-tunai diproses aman melalui kasir</p>
        </div>
      {/if}
    </aside>
  </main>
</div>
