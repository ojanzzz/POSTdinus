<svelte:head>
    <title>POSTdinus | Analitik & Pareto ABC</title>
</svelte:head>

<script lang="ts">
  import { onMount } from 'svelte';
  import { api } from '../../api/api';
  import { toast } from '../../stores/toast.svelte';
  import { formatRupiah, formatNumber } from '../../utils/format';
  import { exportToExcel } from '../../utils/excel';
  import { cycleTabByArrow } from '../../utils/tabs';
  import Button from '../../components/ui/Button.svelte';
  import Badge from '../../components/ui/Badge.svelte';
  import { TrendingUp, Award, AlertOctagon, Layers, FileSpreadsheet, RefreshCw } from 'lucide-svelte';

  let activeTab = $state<'best' | 'slow' | 'pareto' | 'divisi'>('best');
  let loading = $state(true);
  let data = $state<any>({
    grand_total_omzet: 0,
    best_sellers: [],
    slow_dead_stock: [],
    pareto_abc: [],
    divisions: []
  });

  const today = new Date();
  let startDate = $state(new Date(today.getFullYear(), today.getMonth(), 1).toISOString().slice(0, 10));
  let endDate = $state(today.toISOString().slice(0, 10));
  let kodeDivisi = $state('');

  function toKey(iso: string) {
    return iso.replaceAll('-', '');
  }

  async function loadAnalytics() {
    loading = true;
    try {
      const qs = new URLSearchParams({
        start_key: toKey(startDate),
        end_key: toKey(endDate),
        ...(kodeDivisi ? { kode_divisi: kodeDivisi } : {})
      });
      data = await api.get(`/api/analitik?${qs.toString()}`);
    } catch {
      toast.error('Gagal memuat data analitik supermarket.');
    } finally {
      loading = false;
    }
  }

  onMount(loadAnalytics);

  function setPeriod(mode: 'today' | 'month') {
    const now = new Date();
    if (mode === 'today') {
      const iso = now.toISOString().slice(0, 10);
      startDate = iso;
      endDate = iso;
    } else {
      startDate = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
      endDate = now.toISOString().slice(0, 10);
    }
    loadAnalytics();
  }

  function handleExportExcel() {
    if (activeTab === 'pareto') {
      exportToExcel({
        filename: `Analitik_Pareto_ABC_${startDate}_${endDate}.xlsx`,
        sheetName: 'Pareto ABC',
        columns: [
          { header: 'Kelas', key: 'kelas', width: 10 },
          { header: 'Nama Produk', key: 'nama_barang', width: 32 },
          { header: 'Divisi', key: 'kode_divisi', width: 12 },
          { header: 'Qty Terjual', key: 'total_qty', width: 14 },
          { header: 'Omzet (Rp)', key: 'total_omzet', width: 18 },
          { header: 'Kontribusi (%)', key: 'share_pct', width: 15 },
          { header: 'Kumulatif (%)', key: 'cumulative_pct', width: 15 },
        ],
        data: data.pareto_abc
      });
    } else if (activeTab === 'best') {
      exportToExcel({
        filename: `Produk_Best_Seller_${startDate}_${endDate}.xlsx`,
        sheetName: 'Best Seller',
        columns: [
          { header: 'Nama Produk', key: 'nama_barang', width: 32 },
          { header: 'Kategori', key: 'nama_kategori', width: 20 },
          { header: 'Divisi', key: 'kode_divisi', width: 12 },
          { header: 'Qty Terjual', key: 'total_qty', width: 14 },
          { header: 'Omzet', key: 'total_omzet', width: 18 },
          { header: 'Laba Kotor', key: 'total_laba', width: 18 },
        ],
        data: data.best_sellers
      });
    } else {
      exportToExcel({
        filename: `Slow_Dead_Stock_${startDate}_${endDate}.xlsx`,
        sheetName: 'Slow & Dead Stock',
        columns: [
          { header: 'Nama Produk', key: 'nama_barang', width: 32 },
          { header: 'Stok Tersisa', key: 'stok_barang', width: 14 },
          { header: 'Terjual', key: 'total_qty', width: 14 },
        ],
        data: data.slow_dead_stock
      });
    }
  }
</script>

<svelte:window
  onkeydown={(e) =>
    cycleTabByArrow(e, ['best', 'slow', 'pareto', 'divisi'] as const, activeTab, (t) => {
      activeTab = t;
    })}
/>

<div class="space-y-5">
  <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
    <div>
      <h1 class="text-xl font-bold text-[var(--md-sys-color-on-surface)] flex items-center gap-2">
        <TrendingUp class="w-5 h-5 text-[var(--md-sys-color-primary)]" />
        Analitik Supermarket & Pareto ABC
      </h1>
      <p class="text-xs text-[var(--md-sys-color-on-surface-variant)] mt-0.5">
        Analisis produk terlaris, dead stock, klasifikasi Pareto 80/15/5, serta performa per divisi sales.
      </p>
    </div>

    <div class="flex flex-wrap items-center gap-2">
      <Button variant="secondary" size="sm" onclick={() => setPeriod('today')} class="rounded-full">Hari Ini</Button>
      <Button variant="secondary" size="sm" onclick={() => setPeriod('month')} class="rounded-full">Bulan Ini</Button>
      <input type="date" bind:value={startDate} onchange={loadAnalytics} class="h-9 px-3 rounded-full border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-high)] text-xs" />
      <input type="date" bind:value={endDate} onchange={loadAnalytics} class="h-9 px-3 rounded-full border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-high)] text-xs" />
      <input type="text" bind:value={kodeDivisi} placeholder="Filter Divisi (BM/SM/BB)" onchange={loadAnalytics} class="h-9 w-40 px-3 rounded-full border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-high)] text-xs uppercase" />
      <Button variant="primary" size="sm" onclick={handleExportExcel} class="rounded-full">
        <FileSpreadsheet class="w-3.5 h-3.5" />
        <span>Export Excel</span>
      </Button>
    </div>
  </div>

  <!-- Sub-Navigation Tabs -->
  <div class="flex flex-wrap gap-1.5 p-1.5 rounded-2xl bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)]/50 w-fit">
    <button type="button" onclick={() => activeTab = 'best'} class="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer {activeTab === 'best' ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]' : 'text-[var(--md-sys-color-on-surface-variant)]'}">
      <Award class="w-3.5 h-3.5" /> Best Seller ({data.best_sellers.length})
    </button>
    <button type="button" onclick={() => activeTab = 'slow'} class="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer {activeTab === 'slow' ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]' : 'text-[var(--md-sys-color-on-surface-variant)]'}">
      <AlertOctagon class="w-3.5 h-3.5" /> Slow & Dead Stock ({data.slow_dead_stock.length})
    </button>
    <button type="button" onclick={() => activeTab = 'pareto'} class="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer {activeTab === 'pareto' ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]' : 'text-[var(--md-sys-color-on-surface-variant)]'}">
      <TrendingUp class="w-3.5 h-3.5" /> Pareto ABC
    </button>
    <button type="button" onclick={() => activeTab = 'divisi'} class="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer {activeTab === 'divisi' ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]' : 'text-[var(--md-sys-color-on-surface-variant)]'}">
      <Layers class="w-3.5 h-3.5" /> Divisi Sales ({data.divisions.length})
    </button>
  </div>

  <div class="rounded-3xl border border-[var(--md-sys-color-outline-variant)]/40 bg-[var(--md-sys-color-surface)] overflow-hidden shadow-xs">
    <div class="overflow-x-auto">
      {#if loading}
        <p class="py-10 text-center text-xs text-[var(--md-sys-color-on-surface-variant)]">Menghitung analitik penjualan...</p>
      {:else if activeTab === 'best'}
        <table class="w-full text-left text-xs">
          <thead class="bg-[var(--md-sys-color-surface-container-high)]/60 border-b border-[var(--md-sys-color-outline-variant)]/40 text-[11px] font-bold uppercase text-[var(--md-sys-color-on-surface-variant)]">
            <tr>
              <th class="py-3 px-4">#</th>
              <th class="py-3 px-4">Produk</th>
              <th class="py-3 px-4">Kategori / Divisi</th>
              <th class="py-3 px-4 text-right">Volume Terjual</th>
              <th class="py-3 px-4 text-right">Total Omzet</th>
              <th class="py-3 px-4 text-right">Laba Kotor</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-[var(--md-sys-color-outline-variant)]/30">
            {#each data.best_sellers as item, i}
              <tr>
                <td class="py-3 px-4 font-bold text-[var(--md-sys-color-primary)]">#{i + 1}</td>
                <td class="py-3 px-4 font-bold">{item.nama_barang}</td>
                <td class="py-3 px-4">{item.nama_kategori} {item.kode_divisi ? `(${item.kode_divisi})` : ''}</td>
                <td class="py-3 px-4 text-right font-bold tabular-nums">{formatNumber(item.total_qty)} {item.satuan || 'pcs'}</td>
                <td class="py-3 px-4 text-right font-bold tabular-nums">{formatRupiah(item.total_omzet)}</td>
                <td class="py-3 px-4 text-right font-bold text-emerald-600 tabular-nums">{formatRupiah(item.total_laba)}</td>
              </tr>
            {:else}
              <tr><td colspan="6" class="py-8 text-center text-[var(--md-sys-color-on-surface-variant)]">Belum ada data penjualan pada rentang tanggal ini.</td></tr>
            {/each}
          </tbody>
        </table>
      {:else if activeTab === 'slow'}
        <table class="w-full text-left text-xs">
          <thead class="bg-[var(--md-sys-color-surface-container-high)]/60 border-b border-[var(--md-sys-color-outline-variant)]/40 text-[11px] font-bold uppercase text-[var(--md-sys-color-on-surface-variant)]">
            <tr>
              <th class="py-3 px-4">Produk</th>
              <th class="py-3 px-4">Kategori / Divisi</th>
              <th class="py-3 px-4 text-right">Stok Tersisa</th>
              <th class="py-3 px-4 text-right">Terjual di Periode</th>
              <th class="py-3 px-4 text-center">Status</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-[var(--md-sys-color-outline-variant)]/30">
            {#each data.slow_dead_stock as item}
              <tr>
                <td class="py-3 px-4 font-bold">{item.nama_barang}</td>
                <td class="py-3 px-4">{item.nama_kategori} {item.kode_divisi ? `(${item.kode_divisi})` : ''}</td>
                <td class="py-3 px-4 text-right font-semibold tabular-nums">{formatNumber(item.stok_barang)} {item.satuan || 'pcs'}</td>
                <td class="py-3 px-4 text-right font-bold tabular-nums">{formatNumber(item.total_qty)}</td>
                <td class="py-3 px-4 text-center">
                  <Badge variant={item.total_qty === 0 ? 'danger' : 'warning'} size="sm">
                    {item.total_qty === 0 ? 'Dead Stock (0 Terjual)' : 'Slow Moving'}
                  </Badge>
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      {:else if activeTab === 'pareto'}
        <table class="w-full text-left text-xs">
          <thead class="bg-[var(--md-sys-color-surface-container-high)]/60 border-b border-[var(--md-sys-color-outline-variant)]/40 text-[11px] font-bold uppercase text-[var(--md-sys-color-on-surface-variant)]">
            <tr>
              <th class="py-3 px-4 text-center">Kelas ABC</th>
              <th class="py-3 px-4">Produk</th>
              <th class="py-3 px-4 text-right">Omzet</th>
              <th class="py-3 px-4 text-right">Kontribusi</th>
              <th class="py-3 px-4 text-right">Kumulatif</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-[var(--md-sys-color-outline-variant)]/30">
            {#each data.pareto_abc as item}
              <tr>
                <td class="py-3 px-4 text-center">
                  <Badge variant={item.kelas === 'A' ? 'success' : item.kelas === 'B' ? 'warning' : 'secondary'} size="sm">
                    Kelas {item.kelas}
                  </Badge>
                </td>
                <td class="py-3 px-4 font-bold">{item.nama_barang}</td>
                <td class="py-3 px-4 text-right font-bold tabular-nums">{formatRupiah(item.total_omzet)}</td>
                <td class="py-3 px-4 text-right tabular-nums">{item.share_pct}%</td>
                <td class="py-3 px-4 text-right font-semibold tabular-nums">{item.cumulative_pct}%</td>
              </tr>
            {/each}
          </tbody>
        </table>
      {:else}
        <table class="w-full text-left text-xs">
          <thead class="bg-[var(--md-sys-color-surface-container-high)]/60 border-b border-[var(--md-sys-color-outline-variant)]/40 text-[11px] font-bold uppercase text-[var(--md-sys-color-on-surface-variant)]">
            <tr>
              <th class="py-3 px-4">Kode Divisi / Sales</th>
              <th class="py-3 px-4 text-right">Jumlah SKU</th>
              <th class="py-3 px-4 text-right">Total Qty Terjual</th>
              <th class="py-3 px-4 text-right">Total Omzet</th>
              <th class="py-3 px-4 text-right">Total Laba Kotor</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-[var(--md-sys-color-outline-variant)]/30">
            {#each data.divisions as div}
              <tr>
                <td class="py-3 px-4 font-extrabold text-[var(--md-sys-color-primary)]">{div.kode_divisi}</td>
                <td class="py-3 px-4 text-right tabular-nums">{div.total_produk}</td>
                <td class="py-3 px-4 text-right tabular-nums">{formatNumber(div.total_qty)}</td>
                <td class="py-3 px-4 text-right font-bold tabular-nums">{formatRupiah(div.total_omzet)}</td>
                <td class="py-3 px-4 text-right font-bold text-emerald-600 tabular-nums">{formatRupiah(div.total_laba)}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      {/if}
    </div>
  </div>
</div>
