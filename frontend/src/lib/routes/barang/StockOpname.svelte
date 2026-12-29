<svelte:head>
    <title>POSTdinus | Stock Opname & Penyesuaian</title>
</svelte:head>

<script lang="ts">
  import { onMount } from 'svelte';
  import { api } from '../../api/api';
  import { toast } from '../../stores/toast.svelte';
  import { confirmDialog } from '../../stores/dialog.svelte';
  import { formatRupiah, formatNumber, formatDateTime } from '../../utils/format';
  import { cycleTabByArrow } from '../../utils/tabs';
  import Button from '../../components/ui/Button.svelte';
  import Modal from '../../components/ui/Modal.svelte';
  import Badge from '../../components/ui/Badge.svelte';
  import { ClipboardCheck, Plus, AlertTriangle, CheckCircle2, Save } from 'lucide-svelte';

  let activeTab = $state<'opname' | 'shrinkage'>('opname');
  let sessions = $state<any[]>([]);
  let adjustments = $state<any[]>([]);
  let barangList = $state<any[]>([]);
  let kategoriList = $state<any[]>([]);
  let loading = $state(true);

  // Create SO Modal
  let createSoModal = $state(false);
  let soCakupan = $state<'semua' | 'kategori' | 'divisi'>('semua');
  let soFilterValue = $state('');
  let soCatatan = $state('');

  // Active SO Detail Modal
  let activeSession = $state<any | null>(null);
  let activeItems = $state<any[]>([]);
  let soDetailModal = $state(false);
  let isSavingSo = $state(false);

  // Shrinkage Modal
  let shrinkModal = $state(false);
  let shrinkBarangId = $state('');
  let shrinkQty = $state(1);
  let shrinkAlasan = $state<'rusak' | 'expired' | 'hilang' | 'lainnya'>('rusak');
  let shrinkCatatan = $state('');

  async function loadAll() {
    loading = true;
    try {
      const [s, a, b, k] = await Promise.all([
        api.get<any[]>('/api/stock_opname'),
        api.get<any[]>('/api/stock_adjustment'),
        api.get<any[]>('/api/barang'),
        api.get<any[]>('/api/kategori_barang')
      ]);
      sessions = Array.isArray(s) ? s : [];
      adjustments = Array.isArray(a) ? a : [];
      barangList = Array.isArray(b) ? b : [];
      kategoriList = Array.isArray(k) ? k : [];
    } catch {
      toast.error('Gagal memuat data Stock Opname.');
    } finally {
      loading = false;
    }
  }

  onMount(loadAll);

  async function handleCreateSo() {
    try {
      const created = await api.post<any>('/api/stock_opname', {
        action: 'create',
        cakupan: soCakupan,
        filter_value: soFilterValue,
        catatan: soCatatan
      });
      createSoModal = false;
      toast.success(`Sesi ${created.kode_so} dibuat.`);
      await loadAll();
      openSession(created.id);
    } catch {
      toast.error('Gagal membuat sesi Stock Opname.');
    }
  }

  async function openSession(id: number) {
    try {
      const res = await api.get<any>(`/api/stock_opname?session_id=${id}`);
      activeSession = res.session;
      activeItems = res.items || [];
      soDetailModal = true;
    } catch {
      toast.error('Gagal membuka detail Stock Opname.');
    }
  }

  async function saveSo(finalize: boolean) {
    if (!activeSession) return;
    if (finalize) {
      const ok = await confirmDialog.show({
        title: 'Finalisasi Stock Opname?',
        message: 'Stok seluruh barang pada sesi ini akan diperbarui sesuai Stok Fisik yang diinput dan tidak dapat dibatalkan.',
        confirmLabel: 'Finalisasi & Update Stok',
        variant: 'primary'
      });
      if (!ok) return;
    }

    isSavingSo = true;
    try {
      await api.post('/api/stock_opname', {
        action: finalize ? 'finalize' : 'save_counts',
        session_id: activeSession.id,
        items: activeItems.map((i) => ({ id: i.id, stok_fisik: Number(i.stok_fisik) || 0 }))
      });
      toast.success(finalize ? 'Stock Opname difinalisasi & stok diperbarui!' : 'Draft Stock Opname tersimpan.');
      soDetailModal = false;
      await loadAll();
    } catch {
      toast.error('Gagal menyimpan Stock Opname.');
    } finally {
      isSavingSo = false;
    }
  }

  async function handleSaveShrinkage() {
    if (!shrinkBarangId || shrinkQty <= 0) {
      toast.warning('Pilih barang dan jumlah yang valid.');
      return;
    }
    try {
      await api.post('/api/stock_adjustment', {
        barang_id: Number(shrinkBarangId),
        qty: Number(shrinkQty),
        alasan: shrinkAlasan,
        catatan: shrinkCatatan
      });
      shrinkModal = false;
      toast.success('Penyesuaian stok (Shrinkage) berhasil dicatat!');
      await loadAll();
    } catch {
      toast.error('Gagal menyimpan penyesuaian stok.');
    }
  }
</script>

<svelte:window
  onkeydown={(e) =>
    cycleTabByArrow(e, ['opname', 'shrinkage'] as const, activeTab, (t) => {
      activeTab = t;
    })}
/>

<div class="space-y-5">
  <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
    <div>
      <h1 class="text-xl font-bold text-[var(--md-sys-color-on-surface)] flex items-center gap-2">
        <ClipboardCheck class="w-5 h-5 text-[var(--md-sys-color-primary)]" />
        Stock Opname (SO) & Penyesuaian Stok
      </h1>
      <p class="text-xs text-[var(--md-sys-color-on-surface-variant)] mt-0.5">
        Bandingkan stok sistem vs fisik secara periodik dan catat penyusutan/kerusakan barang.
      </p>
    </div>
    <div class="flex flex-wrap gap-2">
      <Button variant="secondary" size="sm" onclick={() => { shrinkBarangId = barangList[0]?.id ? String(barangList[0].id) : ''; shrinkQty = 1; shrinkCatatan = ''; shrinkModal = true; }} class="rounded-full">
        <AlertTriangle class="w-3.5 h-3.5 text-amber-500" />
        <span>Catat Shrinkage</span>
      </Button>
      <Button variant="primary" size="sm" onclick={() => { soCakupan = 'semua'; soFilterValue = ''; soCatatan = ''; createSoModal = true; }} class="rounded-full">
        <Plus class="w-4 h-4" />
        <span>Buat Sesi SO</span>
      </Button>
    </div>
  </div>

  <div class="flex gap-1.5 p-1.5 rounded-2xl bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)]/50 w-fit">
    <button type="button" onclick={() => activeTab = 'opname'} class="px-4 py-2 rounded-xl text-xs font-bold cursor-pointer {activeTab === 'opname' ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]' : 'text-[var(--md-sys-color-on-surface-variant)]'}">
      Sesi Stock Opname ({sessions.length})
    </button>
    <button type="button" onclick={() => activeTab = 'shrinkage'} class="px-4 py-2 rounded-xl text-xs font-bold cursor-pointer {activeTab === 'shrinkage' ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]' : 'text-[var(--md-sys-color-on-surface-variant)]'}">
      Riwayat Shrinkage ({adjustments.length})
    </button>
  </div>

  <div class="rounded-3xl border border-[var(--md-sys-color-outline-variant)]/40 bg-[var(--md-sys-color-surface)] overflow-hidden shadow-xs">
    <div class="overflow-x-auto">
      {#if loading}
        <p class="py-10 text-center text-xs text-[var(--md-sys-color-on-surface-variant)]">Memuat data...</p>
      {:else if activeTab === 'opname'}
        <table class="w-full text-left text-xs">
          <thead class="bg-[var(--md-sys-color-surface-container-high)]/60 border-b border-[var(--md-sys-color-outline-variant)]/40 text-[11px] font-bold uppercase text-[var(--md-sys-color-on-surface-variant)]">
            <tr>
              <th class="py-3 px-4">Kode SO</th>
              <th class="py-3 px-4">Tanggal</th>
              <th class="py-3 px-4">Cakupan</th>
              <th class="py-3 px-4 text-right">Selisih Qty</th>
              <th class="py-3 px-4 text-right">Selisih Nilai HPP</th>
              <th class="py-3 px-4 text-center">Status</th>
              <th class="py-3 px-4 text-center">Aksi</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-[var(--md-sys-color-outline-variant)]/30">
            {#each sessions as s}
              <tr>
                <td class="py-3 px-4 font-mono font-bold">{s.kode_so}</td>
                <td class="py-3 px-4">{formatDateTime(s.created_ms)}</td>
                <td class="py-3 px-4 uppercase">{s.cakupan} {s.filter_value ? `(${s.filter_value})` : ''}</td>
                <td class="py-3 px-4 text-right font-bold tabular-nums">{formatNumber(s.total_selisih_qty)}</td>
                <td class="py-3 px-4 text-right font-bold tabular-nums {s.total_selisih_hpp < 0 ? 'text-rose-600' : 'text-emerald-600'}">{formatRupiah(s.total_selisih_hpp)}</td>
                <td class="py-3 px-4 text-center">
                  <Badge variant={s.status === 'final' ? 'success' : 'warning'} size="sm">{s.status === 'final' ? 'Final' : 'Draft'}</Badge>
                </td>
                <td class="py-3 px-4 text-center">
                  <Button variant="secondary" size="sm" onclick={() => openSession(s.id)}>{s.status === 'final' ? 'Lihat' : 'Input Fisik'}</Button>
                </td>
              </tr>
            {:else}
              <tr><td colspan="7" class="py-8 text-center text-[var(--md-sys-color-on-surface-variant)]">Belum ada sesi Stock Opname.</td></tr>
            {/each}
          </tbody>
        </table>
      {:else}
        <table class="w-full text-left text-xs">
          <thead class="bg-[var(--md-sys-color-surface-container-high)]/60 border-b border-[var(--md-sys-color-outline-variant)]/40 text-[11px] font-bold uppercase text-[var(--md-sys-color-on-surface-variant)]">
            <tr>
              <th class="py-3 px-4">Waktu</th>
              <th class="py-3 px-4">Barang</th>
              <th class="py-3 px-4 text-right">Qty</th>
              <th class="py-3 px-4">Alasan</th>
              <th class="py-3 px-4 text-right">Kerugian HPP</th>
              <th class="py-3 px-4">Catatan</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-[var(--md-sys-color-outline-variant)]/30">
            {#each adjustments as adj}
              <tr>
                <td class="py-3 px-4">{formatDateTime(adj.created_ms)}</td>
                <td class="py-3 px-4 font-bold">{adj.nama_barang}</td>
                <td class="py-3 px-4 text-right font-bold tabular-nums">-{formatNumber(adj.qty)} {adj.satuan}</td>
                <td class="py-3 px-4 uppercase"><Badge variant="danger" size="sm">{adj.alasan}</Badge></td>
                <td class="py-3 px-4 text-right font-bold text-rose-600 tabular-nums">{formatRupiah(adj.kerugian_hpp)}</td>
                <td class="py-3 px-4">{adj.catatan || '-'}</td>
              </tr>
            {:else}
              <tr><td colspan="6" class="py-8 text-center text-[var(--md-sys-color-on-surface-variant)]">Belum ada catatan penyusutan/kerusakan.</td></tr>
            {/each}
          </tbody>
        </table>
      {/if}
    </div>
  </div>
</div>

<!-- Create SO Modal -->
<Modal bind:open={createSoModal} title="Buat Sesi Stock Opname Baru" size="sm">
  <div class="space-y-3 text-xs">
    <div>
      <label for="so-cakupan" class="block font-bold mb-1">Cakupan Barang</label>
      <select id="so-cakupan" bind:value={soCakupan} class="w-full h-10 px-3 rounded-xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-high)]">
        <option value="semua">Semua Barang</option>
        <option value="kategori">Per Kategori</option>
        <option value="divisi">Per Divisi Sales (BM / SM / BB)</option>
      </select>
    </div>
    {#if soCakupan === 'kategori'}
      <div>
        <label for="so-kat" class="block font-bold mb-1">Pilih Kategori</label>
        <select id="so-kat" bind:value={soFilterValue} class="w-full h-10 px-3 rounded-xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-high)]">
          {#each kategoriList as k}<option value={String(k.id)}>{k.nama_kategori}</option>{/each}
        </select>
      </div>
    {:else if soCakupan === 'divisi'}
      <div>
        <label for="so-div" class="block font-bold mb-1">Kode Divisi</label>
        <input id="so-div" type="text" bind:value={soFilterValue} placeholder="Contoh: BM, SM, BB" class="w-full h-10 px-3 rounded-xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-high)] uppercase" />
      </div>
    {/if}
    <div>
      <label for="so-catatan" class="block font-bold mb-1">Catatan (Opsional)</label>
      <input id="so-catatan" type="text" bind:value={soCatatan} placeholder="SO Bulanan Rak Depan" class="w-full h-10 px-3 rounded-xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-high)]" />
    </div>
  </div>
  {#snippet footer()}
    <Button variant="secondary" size="sm" onclick={() => createSoModal = false}>Batal</Button>
    <Button variant="primary" size="sm" onclick={handleCreateSo}>Buat Sesi</Button>
  {/snippet}
</Modal>

<!-- SO Detail / Input Physical Counts Modal -->
<Modal bind:open={soDetailModal} title={activeSession ? `Stock Opname: ${activeSession.kode_so}` : 'Detail Stock Opname'} size="xl">
  <div class="max-h-[60vh] overflow-y-auto border border-[var(--md-sys-color-outline-variant)]/40 rounded-2xl">
    <table class="w-full text-left text-xs">
      <thead class="bg-[var(--md-sys-color-surface-container-high)] text-[11px] font-bold uppercase sticky top-0">
        <tr>
          <th class="py-2.5 px-3">Produk</th>
          <th class="py-2.5 px-3 text-right">Stok Sistem</th>
          <th class="py-2.5 px-3 text-center w-32">Stok Fisik</th>
          <th class="py-2.5 px-3 text-right">Selisih Qty</th>
          <th class="py-2.5 px-3 text-right">Selisih HPP</th>
        </tr>
      </thead>
      <tbody class="divide-y divide-[var(--md-sys-color-outline-variant)]/30">
        {#each activeItems as item}
          {@const diff = Number(((Number(item.stok_fisik) || 0) - item.stok_sistem).toFixed(3))}
          {@const diffHpp = Math.round(diff * item.harga_modal)}
          <tr>
            <td class="py-2 px-3 font-semibold">{item.nama_barang} <span class="text-[10px] text-[var(--md-sys-color-on-surface-variant)]">({item.satuan})</span></td>
            <td class="py-2 px-3 text-right tabular-nums">{formatNumber(item.stok_sistem)}</td>
            <td class="py-2 px-3">
              <input
                type="number"
                step="0.001"
                disabled={activeSession?.status === 'final'}
                bind:value={item.stok_fisik}
                class="w-full h-8 px-2 text-center rounded-lg border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-high)] font-bold tabular-nums"
              />
            </td>
            <td class="py-2 px-3 text-right font-bold tabular-nums {diff < 0 ? 'text-rose-600' : diff > 0 ? 'text-emerald-600' : ''}">{diff > 0 ? '+' : ''}{formatNumber(diff)}</td>
            <td class="py-2 px-3 text-right font-bold tabular-nums {diffHpp < 0 ? 'text-rose-600' : diffHpp > 0 ? 'text-emerald-600' : ''}">{formatRupiah(diffHpp)}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
  {#snippet footer()}
    <Button variant="secondary" size="sm" onclick={() => soDetailModal = false}>Tutup</Button>
    {#if activeSession?.status !== 'final'}
      <Button variant="secondary" size="sm" loading={isSavingSo} onclick={() => saveSo(false)}><Save class="w-3.5 h-3.5" /> Simpan Draft</Button>
      <Button variant="primary" size="sm" loading={isSavingSo} onclick={() => saveSo(true)}><CheckCircle2 class="w-3.5 h-3.5" /> Finalisasi & Update Stok</Button>
    {/if}
  {/snippet}
</Modal>

<!-- Shrinkage Modal -->
<Modal bind:open={shrinkModal} title="Penyesuaian Stok Cepat (Shrinkage)" size="sm">
  <div class="space-y-3 text-xs">
    <div>
      <label for="sh-barang" class="block font-bold mb-1">Pilih Barang</label>
      <select id="sh-barang" bind:value={shrinkBarangId} class="w-full h-10 px-3 rounded-xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-high)]">
        {#each barangList as b}<option value={String(b.id)}>{b.nama_barang} (Stok: {formatNumber(b.stok_barang)} {b.satuan || 'pcs'})</option>{/each}
      </select>
    </div>
    <div class="grid grid-cols-2 gap-3">
      <div>
        <label for="sh-qty" class="block font-bold mb-1">Qty Berkurang</label>
        <input id="sh-qty" type="number" step="0.001" min="0.001" bind:value={shrinkQty} class="w-full h-10 px-3 rounded-xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-high)]" />
      </div>
      <div>
        <label for="sh-alasan" class="block font-bold mb-1">Alasan</label>
        <select id="sh-alasan" bind:value={shrinkAlasan} class="w-full h-10 px-3 rounded-xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-high)]">
          <option value="rusak">Rusak / Pecah</option>
          <option value="expired">Kadaluarsa (Expired)</option>
          <option value="hilang">Hilang / Selisih</option>
          <option value="lainnya">Lainnya</option>
        </select>
      </div>
    </div>
    <div>
      <label for="sh-note" class="block font-bold mb-1">Catatan (Opsional)</label>
      <input id="sh-note" type="text" bind:value={shrinkCatatan} placeholder="Keterangan tambahan..." class="w-full h-10 px-3 rounded-xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-high)]" />
    </div>
  </div>
  {#snippet footer()}
    <Button variant="secondary" size="sm" onclick={() => shrinkModal = false}>Batal</Button>
    <Button variant="danger" size="sm" onclick={handleSaveShrinkage}>Potong Stok & Catat Kerugian</Button>
  {/snippet}
</Modal>
