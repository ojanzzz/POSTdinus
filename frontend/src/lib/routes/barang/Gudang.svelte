<svelte:head>
    <title>POSTdinus | Multi-Gudang & Transfer Stok</title>
</svelte:head>

<script lang="ts">
  import { onMount } from 'svelte';
  import { api } from '../../api/api';
  import { toast } from '../../stores/toast.svelte';
  import Button from '../../components/ui/Button.svelte';
  import Modal from '../../components/ui/Modal.svelte';
  import Badge from '../../components/ui/Badge.svelte';
  import { Warehouse, Plus, ArrowLeftRight, CheckCircle2 } from 'lucide-svelte';

  let tab = $state<'gudang' | 'transfer'>('gudang');
  let warehouses = $state<any[]>([]);
  let stockRows = $state<any[]>([]);
  let transfers = $state<any[]>([]);
  let products = $state<any[]>([]);
  let loading = $state(true);

  let gudangModal = $state(false);
  let kodeGudang = $state('');
  let namaGudang = $state('');
  let alamatGudang = $state('');

  let transferModal = $state(false);
  let dariGudangId = $state('');
  let keGudangId = $state('');
  let trfCatatan = $state('');
  let trfBarangId = $state('');
  let trfQty = $state(1);

  async function loadAll() {
    loading = true;
    try {
      const [gRes, tRes, bRes] = await Promise.all([
        api.get<{ gudang: any[]; stok: any[] }>('/api/gudang'),
        api.get<any[]>('/api/transfer_stok'),
        api.get<any[]>('/api/barang'),
      ]);
      warehouses = gRes?.gudang || [];
      stockRows = gRes?.stok || [];
      transfers = Array.isArray(tRes) ? tRes : [];
      products = Array.isArray(bRes) ? bRes : [];
    } catch {
      toast.error('Gagal memuat data gudang.');
    } finally {
      loading = false;
    }
  }

  onMount(loadAll);

  async function submitGudang() {
    if (!kodeGudang.trim() || !namaGudang.trim()) {
      toast.warning('Kode dan nama gudang wajib diisi.');
      return;
    }
    try {
      await api.post('/api/gudang', {
        kode_gudang: kodeGudang.trim(),
        nama_gudang: namaGudang.trim(),
        alamat: alamatGudang.trim(),
      });
      toast.success('Gudang baru ditambahkan.');
      gudangModal = false;
      kodeGudang = '';
      namaGudang = '';
      alamatGudang = '';
      await loadAll();
    } catch {
      toast.error('Gagal menyimpan gudang.');
    }
  }

  async function submitTransfer() {
    if (!dariGudangId || !keGudangId || dariGudangId === keGudangId || !trfBarangId || trfQty <= 0) {
      toast.warning('Pilih gudang asal, tujuan berbeda, barang, dan qty valid.');
      return;
    }
    try {
      await api.post('/api/transfer_stok', {
        action: 'create',
        dari_gudang_id: Number(dariGudangId),
        ke_gudang_id: Number(keGudangId),
        catatan: trfCatatan,
        items: [{ barang_id: Number(trfBarangId), qty: Number(trfQty) }],
      });
      toast.success('Transfer stok berhasil dikirim.');
      transferModal = false;
      trfCatatan = '';
      trfQty = 1;
      await loadAll();
    } catch (e: any) {
      toast.error(e?.message || 'Gagal membuat transfer stok.');
    }
  }

  async function receiveTransfer(id: number) {
    try {
      await api.post('/api/transfer_stok', { action: 'receive', transfer_id: id });
      toast.success('Transfer stok diterima di gudang tujuan.');
      await loadAll();
    } catch {
      toast.error('Gagal menerima transfer.');
    }
  }
</script>

<div class="space-y-6">
  <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
    <div>
      <h1 class="text-2xl font-bold text-[var(--text-primary)] flex items-center gap-2">
        <Warehouse class="w-6 h-6 text-[var(--accent-primary)]" />
        Multi-Gudang & Transfer Stok
      </h1>
      <p class="text-sm text-[var(--text-muted)]">Kelola lokasi penyimpanan dan mutasi stok antar gudang / toko.</p>
    </div>
    <div class="flex gap-2">
      <Button variant="secondary" onclick={() => (gudangModal = true)}>
        <Plus class="w-4 h-4 mr-1" /> Tambah Gudang
      </Button>
      <Button onclick={() => (transferModal = true)}>
        <ArrowLeftRight class="w-4 h-4 mr-1.5" /> Transfer Stok
      </Button>
    </div>
  </div>

  <div class="flex gap-2 border-b border-[var(--border-subtle)] pb-2">
    <button
      class="px-4 py-2 rounded-xl text-sm font-semibold {tab === 'gudang' ? 'bg-[var(--accent-primary)] text-white' : 'text-[var(--text-muted)] hover:bg-[var(--bg-muted)]'}"
      onclick={() => (tab = 'gudang')}
    >
      Master Gudang ({warehouses.length})
    </button>
    <button
      class="px-4 py-2 rounded-xl text-sm font-semibold {tab === 'transfer' ? 'bg-[var(--accent-primary)] text-white' : 'text-[var(--text-muted)] hover:bg-[var(--bg-muted)]'}"
      onclick={() => (tab = 'transfer')}
    >
      Riwayat Transfer ({transfers.length})
    </button>
  </div>

  {#if loading}
    <div class="p-8 text-center text-sm text-[var(--text-muted)]">Memuat data...</div>
  {:else if tab === 'gudang'}
    <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
      {#each warehouses as w}
        {@const itemsInW = stockRows.filter((s) => Number(s.gudang_id) === Number(w.id))}
        <div class="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-5 space-y-2">
          <div class="flex items-center justify-between">
            <span class="text-xs font-mono px-2 py-0.5 rounded bg-[var(--bg-muted)]">{w.kode_gudang}</span>
            {#if w.is_utama}
              <Badge variant="success">Gudang Utama</Badge>
            {/if}
          </div>
          <h3 class="text-lg font-bold">{w.nama_gudang}</h3>
          <p class="text-xs text-[var(--text-muted)]">{w.alamat || 'Alamat belum diatur'}</p>
          <div class="pt-2 border-t border-[var(--border-subtle)] text-xs text-[var(--text-muted)]">
            {itemsInW.length} SKU tercatat di gudang ini
          </div>
        </div>
      {/each}
    </div>
  {:else}
    <div class="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl overflow-x-auto">
      <table class="w-full text-sm text-left">
        <thead class="bg-[var(--bg-muted)]/50 text-xs uppercase text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
          <tr>
            <th class="px-4 py-3">No. Transfer</th>
            <th class="px-4 py-3">Dari</th>
            <th class="px-4 py-3">Ke</th>
            <th class="px-4 py-3">Item</th>
            <th class="px-4 py-3">Status</th>
            <th class="px-4 py-3 text-right">Aksi</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-[var(--border-subtle)]">
          {#each transfers as tr}
            <tr>
              <td class="px-4 py-3 font-mono font-semibold">{tr.no_transfer}</td>
              <td class="px-4 py-3">{tr.dari_gudang_nama}</td>
              <td class="px-4 py-3">{tr.ke_gudang_nama}</td>
              <td class="px-4 py-3 text-xs">
                {#each tr.items || [] as it}
                  <div>{it.nama_barang} ({it.qty} {it.satuan})</div>
                {/each}
              </td>
              <td class="px-4 py-3">
                <Badge variant={tr.status === 'diterima' ? 'success' : 'warning'}>{tr.status}</Badge>
              </td>
              <td class="px-4 py-3 text-right">
                {#if tr.status === 'dikirim'}
                  <Button size="sm" onclick={() => receiveTransfer(tr.id)}>
                    <CheckCircle2 class="w-3.5 h-3.5 mr-1" /> Terima
                  </Button>
                {/if}
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
</div>

<Modal bind:open={gudangModal} title="Tambah Gudang Baru">
  <div class="space-y-3">
    <div>
      <label class="block text-xs font-medium mb-1">Kode Gudang</label>
      <input type="text" bind:value={kodeGudang} placeholder="GDG-02" class="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm" />
    </div>
    <div>
      <label class="block text-xs font-medium mb-1">Nama Gudang</label>
      <input type="text" bind:value={namaGudang} placeholder="Gudang Belakang / Cabang" class="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm" />
    </div>
    <div>
      <label class="block text-xs font-medium mb-1">Alamat / Lokasi</label>
      <input type="text" bind:value={alamatGudang} placeholder="Opsional" class="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm" />
    </div>
    <div class="flex justify-end gap-2 pt-2">
      <Button variant="secondary" onclick={() => (gudangModal = false)}>Batal</Button>
      <Button onclick={submitGudang}>Simpan</Button>
    </div>
  </div>
</Modal>

<Modal bind:open={transferModal} title="Buat Transfer Stok Antar Gudang">
  <div class="space-y-3">
    <div class="grid grid-cols-2 gap-3">
      <div>
        <label class="block text-xs font-medium mb-1">Dari Gudang</label>
        <select bind:value={dariGudangId} class="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm">
          <option value="">-- Pilih --</option>
          {#each warehouses as w}
            <option value={String(w.id)}>{w.nama_gudang}</option>
          {/each}
        </select>
      </div>
      <div>
        <label class="block text-xs font-medium mb-1">Ke Gudang</label>
        <select bind:value={keGudangId} class="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm">
          <option value="">-- Pilih --</option>
          {#each warehouses as w}
            <option value={String(w.id)}>{w.nama_gudang}</option>
          {/each}
        </select>
      </div>
    </div>
    <div class="grid grid-cols-3 gap-2">
      <div class="col-span-2">
        <label class="block text-xs font-medium mb-1">Barang</label>
        <select bind:value={trfBarangId} class="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm">
          <option value="">-- Pilih Barang --</option>
          {#each products as p}
            <option value={String(p.id)}>{p.nama_barang} ({p.satuan})</option>
          {/each}
        </select>
      </div>
      <div>
        <label class="block text-xs font-medium mb-1">Qty</label>
        <input type="number" min="0.1" step="0.1" bind:value={trfQty} class="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm" />
      </div>
    </div>
    <div>
      <label class="block text-xs font-medium mb-1">Catatan</label>
      <input type="text" bind:value={trfCatatan} placeholder="Opsional" class="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm" />
    </div>
    <div class="flex justify-end gap-2 pt-2">
      <Button variant="secondary" onclick={() => (transferModal = false)}>Batal</Button>
      <Button onclick={submitTransfer}>Kirim Transfer</Button>
    </div>
  </div>
</Modal>
