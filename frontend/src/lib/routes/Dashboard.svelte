<svelte:head>
    <title>POSTdinus | Dashboard</title>
</svelte:head>

<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { api } from '../api/api';
  import { sse } from '../stores/sse.svelte';
  import { auth, Permissions } from '../stores/auth.svelte';
  import { router } from '../stores/router.svelte';
  import Card from '../components/ui/Card.svelte';
  import Button from '../components/ui/Button.svelte';
  import Badge from '../components/ui/Badge.svelte';
  import Skeleton from '../components/ui/Skeleton.svelte';
  import QuickExpenseModal from '../components/pos/QuickExpenseModal.svelte';
  import Rupiah from '../components/ui/Rupiah.svelte';
  import DatePicker from '../components/ui/DatePicker.svelte';
  import TablePagination from '../components/ui/TablePagination.svelte';
  import Input from '../components/ui/Input.svelte';
  import { formatRupiah, formatNumber, formatDate } from '../utils/format';
  import {
    LayoutDashboard,
    ShoppingBag,
    TrendingUp,
    TrendingDown,
    DollarSign,
    PackageX,
    Calendar,
    ArrowUpRight,
    RefreshCw,
    Plus,
    Search,
    Wallet,
    Percent,
    Layers,
    ArrowRight,
    ChevronDown,
    Check
  } from 'lucide-svelte';

  interface TotalInfo {
    total_barang: number | null;
    total_harga_modal: number | null;
    total_harga_jual: number | null;
    jumlah_uang: number | null; // Pengeluaran
  }

  interface BarangKosong {
    id?: number;
    nama_barang: string;
    stok_barang?: number;
  }

  interface BarangTerjualItem {
    nama_barang: string;
    jumlah: number;
  }

  let loading = $state(true);
  let refreshing = $state(false);
  let lastSyncedTime = $state<string>('');

  let totalInfo = $state<TotalInfo>({
    total_barang: 0,
    total_harga_modal: 0,
    total_harga_jual: 0,
    jumlah_uang: 0,
  });

  let barangKosong = $state<BarangKosong[]>([]);
  let barangTerjualList = $state<BarangTerjualItem[]>([]);
  let stokAlerts = $state<{ low_stock: any[]; expiring_soon: any[]; due_debts?: any[] }>({ low_stock: [], expiring_soon: [], due_debts: [] });
  let filterBarangKosongQuery = $state('');
  let filterTerjualQuery = $state('');

  const canSeeProfit = $derived(
    auth.can(Permissions.ADMINISTRATOR) || auth.can(Permissions.MANAGE_PEMBUKUAN)
  );

  // Date range filter for sales breakdown
  const todayDate = new Date();
  const todayStr = formatDate(todayDate);
  let startDate = $state(todayStr);
  let endDate = $state(todayStr);
  let activePreset = $state<'today' | 'week' | 'month' | 'custom'>('today');
  let loadingSalesDate = $state(false);

  // Quick Expense Modal
  let expenseModalOpen = $state(false);

  // Financial Overview toggle state (persisted)
  let showFinancialOverview = $state(true);

  function toggleFinancialOverview() {
    showFinancialOverview = !showFinancialOverview;
    try {
      localStorage.setItem('postdinus_dashboard_overview_visible', String(showFinancialOverview));
    } catch {}
  }

  // Derived financial computations
  let omzet = $derived(totalInfo.total_harga_jual ?? 0);
  let totalModal = $derived(totalInfo.total_harga_modal ?? 0);
  let pengeluaran = $derived(totalInfo.jumlah_uang ?? 0);
  let labaKotor = $derived(omzet - totalModal);
  let labaBersih = $derived(labaKotor - pengeluaran);
  let marginPersen = $derived(omzet > 0 ? ((labaKotor / omzet) * 100).toFixed(1) : '0.0');


  // Filtered lists
  let filteredBarangKosong = $derived(
    barangKosong.filter((item) =>
      item.nama_barang.toLowerCase().includes(filterBarangKosongQuery.toLowerCase())
    )
  );

  let filteredBarangTerjual = $derived(
    barangTerjualList.filter((item) =>
      item.nama_barang.toLowerCase().includes(filterTerjualQuery.toLowerCase())
    )
  );

  let totalBarangTerjualPeriode = $derived(
    barangTerjualList.reduce((acc, curr) => acc + (Number(curr.jumlah) || 0), 0)
  );

  let terjualPage = $state(1);
  let terjualPageSize = $state(5);
  let paginatedBarangTerjual = $derived(
    filteredBarangTerjual.slice((terjualPage - 1) * terjualPageSize, terjualPage * terjualPageSize)
  );

  $effect(() => {
    void filterTerjualQuery;
    void startDate;
    void endDate;
    terjualPage = 1;
  });

  function getTodayKey(): number {
    const d = new Date();
    return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
  }

  function dateToKey(dateStr: string): number {
    const cleaned = dateStr.replaceAll('-', '');
    return Number(cleaned) || getTodayKey();
  }

  async function fetchTotalInfo() {
    try {
      const key = getTodayKey();
      const res = await api.get<TotalInfo>(`/api/info_total?tanggal_key=${key}`);
      totalInfo = res;
    } catch (err) {
      console.error('Error fetching total info:', err);
    }
  }

  async function fetchBarangKosong() {
    try {
      const res = await api.get<BarangKosong[]>('/api/barang_kosong');
      barangKosong = Array.isArray(res) ? res : [];
    } catch (err) {
      console.error('Error fetching barang kosong:', err);
    }
  }

  async function fetchBarangTerjualTanggal() {
    loadingSalesDate = true;
    try {
      const startKey = dateToKey(startDate);
      const endKey = dateToKey(endDate);
      const res = await api.get<BarangTerjualItem[]>(
        `/api/penjualan_item_tanggal?tanggal_start=${startKey}&tanggal_end=${endKey}`
      );
      barangTerjualList = Array.isArray(res) ? res : [];
    } catch (err) {
      console.error('Error fetching barang terjual tanggal:', err);
    } finally {
      loadingSalesDate = false;
    }
  }

  function setDatePreset(preset: 'today' | 'week' | 'month') {
    activePreset = preset;
    const now = new Date();
    const end = formatDate(now);
    endDate = end;

    if (preset === 'today') {
      startDate = end;
    } else if (preset === 'week') {
      const past = new Date();
      past.setDate(past.getDate() - 6);
      startDate = formatDate(past);
    } else if (preset === 'month') {
      const past = new Date(now.getFullYear(), now.getMonth(), 1);
      startDate = formatDate(past);
    }
    fetchBarangTerjualTanggal();
  }

  async function loadAll() {
    refreshing = true;
    await Promise.all([
      fetchTotalInfo(),
      fetchBarangKosong(),
      fetchBarangTerjualTanggal(),
      api.get<{ low_stock: any[]; expiring_soon: any[] }>('/api/stok_alerts').then((r) => {
        if (r) stokAlerts = r;
      }).catch(() => {}),
    ]);
    const now = new Date();
    lastSyncedTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
    loading = false;
    refreshing = false;
  }

  let unsubscribeSse: (() => void) | null = null;

  onMount(() => {
    try {
      const saved = localStorage.getItem('postdinus_dashboard_overview_visible');
      if (saved !== null) {
        showFinancialOverview = saved === 'true';
      }
    } catch {}

    loadAll();

    // Listen to real-time events from SSE
    unsubscribeSse = sse.subscribe((event) => {
      // type 4 = TAMBAH_PENJUALAN (kasir), type 5 = TAMBAH_PENGELUARAN
      if (event.type === 4 || event.type === 5) {
        fetchTotalInfo();
        fetchBarangTerjualTanggal();
        const now = new Date();
        lastSyncedTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
      } else if (event.type === 2) {
        // type 2 = TAMBAH/UPDATE/DELETE_BARANG
        fetchBarangKosong();
      }
    });
  });

  onDestroy(() => {
    unsubscribeSse?.();
  });
</script>

<div class="space-y-4 sm:space-y-6">
  <!-- Top Bar / Page Header -->
  <div class="flex items-center justify-between gap-2.5 sm:gap-4 border-b border-[var(--md-sys-color-outline-variant)]/40 pb-3 sm:pb-4">
    <div class="min-w-0">
      <div class="flex items-center gap-2.5">
        <div class="w-9 h-9 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] flex items-center justify-center shadow-xs shrink-0">
          <LayoutDashboard class="w-4 h-4 sm:w-5 sm:h-5" />
        </div>
        <div class="min-w-0">
          <h1 class="text-base sm:text-xl font-bold tracking-tight text-[var(--md-sys-color-on-surface)] truncate">
            Dashboard Analitik
          </h1>
          {#if lastSyncedTime}
            <p class="text-[11px] sm:text-xs text-[var(--md-sys-color-on-surface-variant)] truncate">
              Disinkron: <strong class="font-semibold text-[var(--md-sys-color-on-surface)]">{lastSyncedTime}</strong>
            </p>
          {/if}
        </div>
      </div>
    </div>

    <!-- Quick Action Controls -->
    <div class="flex items-center gap-1.5 sm:gap-2 shrink-0">
      {#if auth.can(Permissions.MANAGE_PEMBUKUAN)}
        <Button
          variant="secondary"
          size="sm"
          onclick={() => (expenseModalOpen = true)}
        >
          <Plus class="w-4 h-4" />
          <span class="hidden sm:inline">Pengeluaran</span>
          <span class="sm:hidden">Biaya</span>
        </Button>
      {/if}
      <Button
        variant="tonal"
        size="sm"
        onclick={loadAll}
        loading={refreshing}
        aria-label="Refresh data"
      >
        <RefreshCw class="w-3.5 h-3.5" />
        <span class="hidden sm:inline">Refresh Data</span>
      </Button>
    </div>
  </div>

  <!-- Financial Overview Section -->
  <div>
    <div class="flex items-center justify-between mb-3 px-1">
      <div class="flex items-center gap-2">
        <h2 class="text-xs font-bold text-[var(--md-sys-color-primary)] uppercase tracking-wider">
          Ringkasan Finansial Hari Ini
        </h2>
      </div>

      <button
        type="button"
        onclick={toggleFinancialOverview}
        class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] bg-[var(--md-sys-color-surface-container)] hover:bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)]/60 shadow-2xs transition-all cursor-pointer"
        aria-expanded={showFinancialOverview}
      >
        <span>{showFinancialOverview ? 'Sembunyikan' : 'Tampilkan'}</span>
        <ChevronDown class="w-3.5 h-3.5 transition-transform duration-150 {showFinancialOverview ? 'rotate-180' : ''}" />
      </button>
    </div>

    {#if showFinancialOverview}
      <!-- M3 Tonal Stat Cards Grid (2x2 on mobile for above-the-fold clarity) -->
      <div class="grid grid-cols-2 {canSeeProfit ? 'lg:grid-cols-4' : 'lg:grid-cols-1'} gap-2.5 sm:gap-4">
        {#if canSeeProfit}
        <!-- 1. Laba Bersih (Featured Emerald Card) -->
        <div class="rounded-2xl sm:rounded-3xl p-3.5 sm:p-5 border border-emerald-500/25 bg-emerald-500/10 dark:bg-emerald-950/30 flex flex-col justify-between shadow-xs transition-all hover:shadow-md overflow-hidden min-w-0">
          <div class="flex items-start justify-between gap-1.5 mb-2 sm:mb-3">
            <span class="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300 leading-tight">Laba Bersih</span>
            <div class="w-7 h-7 sm:w-9 sm:h-9 rounded-full bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
              <Wallet class="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </div>
          </div>
          <div class="min-w-0">
            {#if loading}
              <Skeleton class="h-6 sm:h-8 w-24 sm:w-32 mb-1" />
            {:else}
              <div class="text-base min-[390px]:text-lg sm:text-2xl xl:text-3xl font-extrabold tabular-nums tracking-tight truncate {labaBersih >= 0 ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-600 dark:text-rose-400'}">
                <Rupiah value={labaBersih} />
              </div>
            {/if}
            <p class="hidden sm:block text-[11px] text-emerald-800/80 dark:text-emerald-300/80 mt-1">
              Setelah dikurangi beban pengeluaran
            </p>
            <p class="sm:hidden text-[10px] text-emerald-800/75 dark:text-emerald-300/75 mt-0.5 truncate">
              Bersih hari ini
            </p>
          </div>
        </div>
        {/if}

        <!-- 2. Total Omzet (Primary Container Card) -->
        <div class="rounded-2xl sm:rounded-3xl p-3.5 sm:p-5 border border-[var(--md-sys-color-primary)]/20 bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] flex flex-col justify-between shadow-xs transition-all hover:shadow-md overflow-hidden min-w-0">
          <div class="flex items-start justify-between gap-1.5 mb-2 sm:mb-3">
            <span class="text-[10px] sm:text-xs font-bold uppercase tracking-wider opacity-90 leading-tight">Total Omzet</span>
            <div class="w-7 h-7 sm:w-9 sm:h-9 rounded-full bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] flex items-center justify-center shrink-0 shadow-2xs">
              <DollarSign class="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </div>
          </div>
          <div class="min-w-0">
            {#if loading}
              <Skeleton class="h-6 sm:h-8 w-24 sm:w-32 mb-1" />
            {:else}
              <div class="text-base min-[390px]:text-lg sm:text-2xl xl:text-3xl font-extrabold tabular-nums tracking-tight truncate">
                <Rupiah value={omzet} />
              </div>
            {/if}
            <p class="hidden sm:block text-[11px] opacity-80 mt-1">
              Penerimaan kotor seluruh transaksi kasir
            </p>
            <p class="sm:hidden text-[10px] opacity-75 mt-0.5 truncate">
              Penjualan kotor
            </p>
          </div>
        </div>

        {#if canSeeProfit}
        <!-- 3. Laba Kotor (Secondary Container Card) -->
        <div class="rounded-2xl sm:rounded-3xl p-3.5 sm:p-5 border border-[var(--md-sys-color-secondary)]/20 bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)] flex flex-col justify-between shadow-xs transition-all hover:shadow-md overflow-hidden min-w-0">
          <div class="flex items-start justify-between gap-1.5 mb-2 sm:mb-3">
            <div class="flex flex-col sm:flex-row sm:items-center gap-1">
              <span class="text-[10px] sm:text-xs font-bold uppercase tracking-wider opacity-90 leading-tight">Laba Kotor</span>
              <span class="inline-flex w-fit items-center px-1.5 sm:px-2 py-0.5 rounded-full text-[9px] sm:text-[10px] font-bold bg-white/60 dark:bg-black/20 text-current tabular-nums">
                {marginPersen}%
              </span>
            </div>
            <div class="w-7 h-7 sm:w-9 sm:h-9 rounded-full bg-[var(--md-sys-color-secondary)]/20 flex items-center justify-center shrink-0">
              <TrendingUp class="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </div>
          </div>
          <div class="min-w-0">
            {#if loading}
              <Skeleton class="h-6 sm:h-8 w-24 sm:w-32 mb-1" />
            {:else}
              <div class="text-base min-[390px]:text-lg sm:text-2xl xl:text-3xl font-extrabold tabular-nums tracking-tight truncate">
                <Rupiah value={labaKotor} />
              </div>
            {/if}
            <p class="hidden sm:block text-[11px] opacity-80 mt-1">
              Omzet dikurangi HPP (harga modal)
            </p>
            <p class="sm:hidden text-[10px] opacity-75 mt-0.5 truncate">
              Omzet − HPP
            </p>
          </div>
        </div>

        <!-- 4. Pengeluaran Toko (Rose / Error Container Card) -->
        <div class="rounded-2xl sm:rounded-3xl p-3.5 sm:p-5 border border-rose-500/25 bg-rose-500/10 dark:bg-rose-950/30 text-rose-800 dark:text-rose-200 flex flex-col justify-between shadow-xs transition-all hover:shadow-md overflow-hidden min-w-0">
          <div class="flex items-start justify-between gap-1.5 mb-2 sm:mb-3">
            <span class="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-rose-800 dark:text-rose-300 leading-tight">Pengeluaran</span>
            <div class="w-7 h-7 sm:w-9 sm:h-9 rounded-full bg-rose-500/20 text-rose-700 dark:text-rose-300 flex items-center justify-center shrink-0">
              <TrendingDown class="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </div>
          </div>
          <div class="min-w-0">
            {#if loading}
              <Skeleton class="h-6 sm:h-8 w-24 sm:w-32 mb-1" />
            {:else}
              <div class="text-base min-[390px]:text-lg sm:text-2xl xl:text-3xl font-extrabold tabular-nums tracking-tight text-rose-700 dark:text-rose-300 truncate">
                <Rupiah value={pengeluaran} />
              </div>
            {/if}
            <p class="hidden sm:block text-[11px] text-rose-800/80 dark:text-rose-300/80 mt-1">
              Operasional kas & beban toko hari ini
            </p>
            <p class="sm:hidden text-[10px] text-rose-800/75 dark:text-rose-300/75 mt-0.5 truncate">
              Beban hari ini
            </p>
          </div>
        </div>
        {/if}
      </div>

      <!-- Volume Strip Banner -->
      <div class="mt-3 sm:mt-4 rounded-2xl px-3.5 sm:px-5 py-2.5 sm:py-3 border border-[var(--md-sys-color-outline-variant)]/50 bg-[var(--md-sys-color-surface-container)] flex items-center justify-between gap-2">
        <div class="flex items-center gap-3">
          <div class="w-8 h-8 rounded-full bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] flex items-center justify-center shrink-0">
            <ShoppingBag class="w-4 h-4" />
          </div>
          <div>
            <span class="text-xs font-semibold text-[var(--md-sys-color-on-surface)]">Volume Produk Terjual</span>
            <span class="text-[11px] text-[var(--md-sys-color-on-surface-variant)] hidden sm:inline ml-1.5">&bull; Total unit barang yang laku terjual hari ini</span>
          </div>
        </div>
        <div class="text-right">
          {#if loading}
            <Skeleton class="h-6 w-16" />
          {:else}
            <div class="text-base sm:text-lg font-bold text-[var(--md-sys-color-on-surface)] tabular-nums">
              {formatNumber(totalInfo.total_barang ?? 0)} <span class="text-xs font-normal text-[var(--md-sys-color-on-surface-variant)]">unit</span>
            </div>
          {/if}
        </div>
      </div>
    {/if}
  </div>

  <!-- Peringatan Stok Minimum, Expired Date & Hutang Supplier Jatuh Tempo -->
  {#if stokAlerts.low_stock.length > 0 || stokAlerts.expiring_soon.length > 0 || (canSeeProfit && (stokAlerts.due_debts?.length || 0) > 0)}
    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      {#if stokAlerts.low_stock.length > 0}
        <div class="rounded-3xl p-4 border border-amber-500/30 bg-amber-500/10 dark:bg-amber-950/30 space-y-2">
          <div class="flex items-center justify-between">
            <span class="text-xs font-bold text-amber-800 dark:text-amber-300 uppercase">Peringatan Stok Minimum ({stokAlerts.low_stock.length})</span>
            <Badge variant="warning" size="sm">Reorder Point</Badge>
          </div>
          <div class="space-y-1.5 max-h-36 overflow-y-auto text-xs">
            {#each stokAlerts.low_stock.slice(0, 6) as item}
              <div class="flex justify-between items-center py-1 border-b border-amber-500/15 last:border-0">
                <span class="font-semibold text-[var(--md-sys-color-on-surface)]">{item.nama_barang}</span>
                <span class="font-bold tabular-nums text-amber-700 dark:text-amber-300">Sisa {formatNumber(item.stok_barang)} {item.satuan || 'pcs'} (Min {item.stok_minimum})</span>
              </div>
            {/each}
          </div>
        </div>
      {/if}

      {#if stokAlerts.expiring_soon.length > 0}
        <div class="rounded-3xl p-4 border border-rose-500/30 bg-rose-500/10 dark:bg-rose-950/30 space-y-2">
          <div class="flex items-center justify-between">
            <span class="text-xs font-bold text-rose-800 dark:text-rose-300 uppercase">Peringatan Expired Date ({stokAlerts.expiring_soon.length})</span>
            <Badge variant="danger" size="sm">&le; 30 Hari</Badge>
          </div>
          <div class="space-y-1.5 max-h-36 overflow-y-auto text-xs">
            {#each stokAlerts.expiring_soon.slice(0, 6) as item}
              <div class="flex justify-between items-center py-1 border-b border-rose-500/15 last:border-0">
                <span class="font-semibold text-[var(--md-sys-color-on-surface)]">{item.nama_barang}</span>
                <span class="font-bold tabular-nums text-rose-700 dark:text-rose-300">
                  {item.is_expired ? 'SUDAH EXPIRED' : `${item.days_left} hari lagi`} ({item.expired_date})
                </span>
              </div>
            {/each}
          </div>
        </div>
      {/if}

      {#if canSeeProfit && (stokAlerts.due_debts?.length || 0) > 0}
        <div class="rounded-3xl p-4 border border-violet-500/30 bg-violet-500/10 dark:bg-violet-950/30 space-y-2">
          <div class="flex items-center justify-between">
            <span class="text-xs font-bold text-violet-800 dark:text-violet-300 uppercase">Hutang Supplier Jatuh Tempo ({stokAlerts.due_debts?.length})</span>
            <Badge variant="primary" size="sm">H-7 / Overdue</Badge>
          </div>
          <div class="space-y-1.5 max-h-36 overflow-y-auto text-xs">
            {#each (stokAlerts.due_debts || []).slice(0, 6) as d}
              <div class="flex justify-between items-center py-1 border-b border-violet-500/15 last:border-0">
                <span class="font-semibold text-[var(--md-sys-color-on-surface)]">{d.nama_perusahaan || d.no_faktur}</span>
                <span class="font-bold tabular-nums text-violet-700 dark:text-violet-300">
                  {formatRupiah(d.sisa_hutang)} ({d.is_overdue ? 'LEWAT' : `${d.days_left}h`})
                </span>
              </div>
            {/each}
          </div>
        </div>
      {/if}
    </div>
  {/if}

  <!-- Content Split: Stock Alert & Date Range Explorer -->
  <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
    <!-- Left 1 Col: Peringatan Stok Habis -->
    <div class="lg:col-span-1">
      <Card
        title="Stok Habis"
      >
        {#snippet actions()}
          <Badge variant={barangKosong.length > 0 ? 'danger' : 'success'} class="whitespace-nowrap shrink-0">
            {barangKosong.length} Produk
          </Badge>
        {/snippet}

        <!-- Search input if items exist -->
        {#if barangKosong.length > 4}
          <div class="mb-3">
            <Input
              id="search-barang-kosong-input"
              bind:value={filterBarangKosongQuery}
              placeholder="Cari barang kosong…"
              clearable
              class="h-8 text-xs"
            >
              {#snippet prefix()}
                <Search class="w-3.5 h-3.5 text-neutral-400" />
              {/snippet}
            </Input>
          </div>
        {/if}

        {#if loading}
          <div class="space-y-2 py-2">
            <Skeleton class="h-10 w-full" />
            <Skeleton class="h-10 w-full" />
            <Skeleton class="h-10 w-full" />
          </div>
        {:else if barangKosong.length === 0}
          <div class="text-center py-10 px-4">
            <div class="w-10 h-10 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 dark:border-emerald-500/50 shadow-2xs mx-auto flex items-center justify-center font-bold text-sm mb-2.5">
              <Check class="w-5 h-5 stroke-[2.5]" />
            </div>
            <p class="text-xs font-semibold text-neutral-800 dark:text-neutral-200">Tidak Ada Barang Habis</p>
            <p class="text-[11px] text-neutral-500 dark:text-neutral-400 mt-1 max-w-[200px] mx-auto leading-relaxed">
              Semua produk masih tersedia.
            </p>
          </div>
        {:else}
          <div class="rounded-2xl border border-[var(--md-sys-color-outline-variant)]/50 bg-[var(--md-sys-color-surface)] overflow-hidden">
            <div class="overflow-x-auto max-h-[360px] overflow-y-auto">
              <table class="w-full text-xs border-collapse">
                <thead class="bg-[var(--md-sys-color-surface-container)] border-b border-[var(--md-sys-color-outline-variant)]/40 text-[var(--md-sys-color-on-surface-variant)] font-semibold text-[11px] sticky top-0 z-10">
                  <tr>
                    <th class="py-2.5 px-3 text-center w-10 font-medium">#</th>
                    <th class="py-2.5 px-3 text-left font-medium">Nama Produk</th>
                    <th class="py-2.5 px-3 text-center font-medium w-16">Stok</th>
                    <th class="py-2.5 px-3 text-center font-medium w-24">Aksi</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-[var(--md-sys-color-outline-variant)]/30">
                  {#if filteredBarangKosong.length === 0}
                    <tr>
                      <td colspan="4" class="py-8 px-3 text-center text-neutral-400">
                        <p class="text-xs">Tidak ditemukan produk kosong</p>
                      </td>
                    </tr>
                  {:else}
                    {#each filteredBarangKosong as item, idx}
                      <tr class="hover:bg-[var(--md-sys-color-surface-container-high)]/60 transition-colors">
                        <td class="py-2.5 px-3 text-center tabular-nums text-neutral-400 text-xs">
                          {idx + 1}
                        </td>
                        <td class="py-2.5 px-3 font-medium text-neutral-900 dark:text-neutral-100 text-xs">
                          <span class="line-clamp-1" title={item.nama_barang}>{item.nama_barang}</span>
                        </td>
                        <td class="py-2.5 px-3 text-center">
                          <span class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
                            {item.stok_barang ?? 0}
                          </span>
                        </td>
                        <td class="py-2.5 px-3 text-center">
                          {#if auth.can(Permissions.MANAGE_BARANG)}
                            <button
                              type="button"
                              onclick={() => router.navigate('/barang/barang_masuk')}
                              class="px-2.5 py-1 rounded-full border border-[var(--md-sys-color-outline-variant)] text-[11px] font-medium text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-high)] transition-colors inline-flex items-center gap-1 shrink-0 cursor-pointer"
                              title="Restock barang masuk"
                            >
                              <span>Restock</span>
                              <ArrowUpRight class="w-3 h-3" />
                            </button>
                          {/if}
                        </td>
                      </tr>
                    {/each}
                  {/if}
                </tbody>
              </table>
            </div>
          </div>
        {/if}

        {#snippet footer()}
          <span class="text-[11px] text-neutral-500">
            {barangKosong.length} barang butuh restock
          </span>
          {#if auth.can(Permissions.MANAGE_BARANG)}
            <button
              type="button"
              onclick={() => router.navigate('/barang/daftar_barang')}
              class="text-xs font-semibold text-[var(--md-sys-color-primary)] hover:underline flex items-center gap-1"
            >
              <span>Katalog Barang</span>
              <ArrowRight class="w-3 h-3" />
            </button>
          {/if}
        {/snippet}
      </Card>
    </div>

    <!-- Right 2 Cols: Analitik Penjualan Produk (Date Range) -->
    <div class="lg:col-span-2">
      <Card
        title="Analitik Penjualan Produk"
      >
        {#snippet actions()}
          <!-- Authentic M3 Segmented Buttons for Date Presets -->
          <div class="inline-flex items-center p-1 rounded-full bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)]/40 gap-1">
            <button
              type="button"
              onclick={() => setDatePreset('today')}
              class="px-3 py-1 rounded-full text-xs font-medium transition-all
                {activePreset === 'today'
                  ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] font-semibold shadow-xs'
                  : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'}"
            >
              Hari Ini
            </button>
            <button
              type="button"
              onclick={() => setDatePreset('week')}
              class="px-3 py-1 rounded-full text-xs font-medium transition-all
                {activePreset === 'week'
                  ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] font-semibold shadow-xs'
                  : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'}"
            >
              7 Hari
            </button>
            <button
              type="button"
              onclick={() => setDatePreset('month')}
              class="px-3 py-1 rounded-full text-xs font-medium transition-all
                {activePreset === 'month'
                  ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] font-semibold shadow-xs'
                  : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'}"
            >
              Bulan Ini
            </button>
          </div>
        {/snippet}

        <!-- Custom Date Range Pickers & Filter -->
        <div class="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 mb-4 pb-3 border-b border-[var(--md-sys-color-outline-variant)]/40">
          <div class="flex items-center gap-2 text-xs">
            <div class="flex items-center gap-1.5 flex-wrap">
              <DatePicker
                bind:value={startDate}
                align="left"
                onchange={() => { activePreset = 'custom'; fetchBarangTerjualTanggal(); }}
              />
              <span class="text-neutral-400 text-xs">s/d</span>
              <DatePicker
                bind:value={endDate}
                align="right"
                onchange={() => { activePreset = 'custom'; fetchBarangTerjualTanggal(); }}
              />
            </div>
          </div>

          <div class="w-full sm:w-64 md:w-72 lg:w-80 shrink-0 relative">
            <Input
              id="search-terjual-input"
              bind:value={filterTerjualQuery}
              placeholder="Cari produk…"
              clearable
              class="h-8 text-xs"
            >
              {#snippet prefix()}
                <Search class="w-3.5 h-3.5 text-neutral-400" />
              {/snippet}
            </Input>
          </div>
        </div>

        {#if loadingSalesDate}
          <div class="space-y-2 py-4">
            <Skeleton class="h-9 w-full" />
            <Skeleton class="h-9 w-full" />
            <Skeleton class="h-9 w-full" />
            <Skeleton class="h-9 w-full" />
          </div>
        {:else if filteredBarangTerjual.length === 0}
          <div class="text-center py-12 px-4">
            <Calendar class="w-8 h-8 text-neutral-300 dark:text-neutral-700 mx-auto mb-2" />
            <p class="text-xs font-semibold text-neutral-800 dark:text-neutral-200">Tidak Ada Transaksi Produk</p>
            <p class="text-[11px] text-neutral-500 dark:text-neutral-400 mt-1 max-w-sm mx-auto">
              {#if filterTerjualQuery}
                Tidak ditemukan produk yang cocok dengan kata kunci "{filterTerjualQuery}".
              {:else}
                Tidak ada riwayat penjualan produk.
              {/if}
            </p>
          </div>
        {:else}
          <div class="rounded-2xl border border-[var(--md-sys-color-outline-variant)]/50 bg-[var(--md-sys-color-surface)] overflow-hidden">
            <div class="overflow-x-auto">
              <table class="w-full text-left text-xs border-collapse min-w-[500px]">
                <thead class="bg-[var(--md-sys-color-surface-container)] border-b border-[var(--md-sys-color-outline-variant)]/40 text-[var(--md-sys-color-on-surface-variant)] font-semibold text-[11px]">
                  <tr>
                    <th class="py-2.5 px-4 text-center w-12 font-medium">#</th>
                    <th class="py-2.5 px-4 text-left font-medium">Nama Produk</th>
                    <th class="py-2.5 px-4 text-right font-medium w-36">Volume Terjual</th>
                    <th class="py-2.5 px-4 text-right font-medium w-36">Kontribusi</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-[var(--md-sys-color-outline-variant)]/30">
                  {#each paginatedBarangTerjual as row, idx}
                    {@const rowJumlah = Number(row.jumlah) || 0}
                    {@const sharePct = totalBarangTerjualPeriode > 0 ? ((rowJumlah / totalBarangTerjualPeriode) * 100).toFixed(1) : '0.0'}
                    <tr class="hover:bg-[var(--md-sys-color-surface-container-high)]/60 transition-colors">
                      <td class="py-2.5 px-4 text-center tabular-nums text-neutral-400 text-xs">
                        {(terjualPage - 1) * terjualPageSize + idx + 1}
                      </td>
                      <td class="py-2.5 px-4 font-medium text-neutral-900 dark:text-neutral-100 text-xs">
                        {row.nama_barang}
                      </td>
                      <td class="py-2.5 px-4 text-right tabular-nums font-semibold text-neutral-800 dark:text-neutral-200 text-xs">
                        {formatNumber(rowJumlah)} <span class="text-[11px] font-normal text-neutral-500">item</span>
                      </td>
                      <td class="py-2.5 px-4 text-right tabular-nums text-neutral-500 text-xs">
                        <div class="flex items-center justify-end gap-1.5">
                          <span class="font-medium">{sharePct}%</span>
                          <div class="w-14 h-2 rounded-full bg-[var(--md-sys-color-surface-container-highest)] overflow-hidden shrink-0">
                            <div class="h-full bg-[var(--md-sys-color-primary)] rounded-full" style:width={`${sharePct}%`}></div>
                          </div>
                        </div>
                      </td>
                    </tr>
                  {/each}
                </tbody>
              </table>
            </div>

            <!-- Pagination with Limit -->
            <TablePagination
              bind:currentPage={terjualPage}
              bind:pageSize={terjualPageSize}
              totalItems={filteredBarangTerjual.length}
              currentItemsCount={paginatedBarangTerjual.length}
              itemLabel="produk"
              storageKey="dashboard_terjual_limit"
            />
          </div>
        {/if}

        {#snippet footer()}
          <span class="text-[11px] text-neutral-500 tabular-nums">
            Total Produk Terjual: <strong>{formatNumber(totalBarangTerjualPeriode)} item</strong>
          </span>
          {#if auth.can(Permissions.MANAGE_PEMBUKUAN)}
            <button
              type="button"
              onclick={() => router.navigate('/pembukuan/penjualan')}
              class="text-xs font-semibold text-[var(--md-sys-color-primary)] hover:underline flex items-center gap-1"
            >
              <span>Riwayat Penjualan Lengkap</span>
              <ArrowRight class="w-3 h-3" />
            </button>
          {/if}
        {/snippet}
      </Card>
    </div>
  </div>
</div>

<!-- Quick Expense Modal -->
<QuickExpenseModal
  bind:open={expenseModalOpen}
  onsuccess={() => {
    fetchTotalInfo();
  }}
/>
