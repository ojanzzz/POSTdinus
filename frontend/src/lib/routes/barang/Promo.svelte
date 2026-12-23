<svelte:head>
    <title>POSTdinus | Promo Supermarket</title>
</svelte:head>

<script lang="ts">
  import { onMount } from 'svelte';
  import { api } from '../../api/api';
  import { toast } from '../../stores/toast.svelte';
  import { confirmDialog } from '../../stores/dialog.svelte';
  import { formatRupiah } from '../../utils/format';
  import Button from '../../components/ui/Button.svelte';
  import Modal from '../../components/ui/Modal.svelte';
  import Badge from '../../components/ui/Badge.svelte';
  import { Percent, Plus, Pencil, Trash2, Calendar, Tag } from 'lucide-svelte';

  let promos = $state<any[]>([]);
  let barangList = $state<any[]>([]);
  let kategoriList = $state<any[]>([]);
  let loading = $state(true);

  let modalOpen = $state(false);
  let editingId = $state<number | null>(null);
  let namaPromo = $state('');
  let tipe = $state<'diskon_persen' | 'diskon_nominal' | 'buy_x_get_y' | 'bundling'>('diskon_persen');
  let barangId = $state<string>('');
  let kategoriId = $state<string>('');
  let minQty = $state(1);
  let nilaiDiskon = $state(0);
  let bonusBarangId = $state<string>('');
  let bonusQty = $state(1);
  let hargaBundling = $state(0);
  let startDate = $state(new Date().toISOString().slice(0, 10));
  let endDate = $state(new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10));
  let isActive = $state(true);

  async function loadAll() {
    loading = true;
    try {
      const [p, b, k] = await Promise.all([
        api.get<any[]>('/api/promo'),
        api.get<any[]>('/api/barang'),
        api.get<any[]>('/api/kategori_barang')
      ]);
      promos = Array.isArray(p) ? p : [];
      barangList = Array.isArray(b) ? b : [];
      kategoriList = Array.isArray(k) ? k : [];
    } catch {
      toast.error('Gagal memuat data promo.');
    } finally {
      loading = false;
    }
  }

  onMount(loadAll);

  function openAdd() {
    editingId = null;
    namaPromo = '';
    tipe = 'diskon_persen';
    barangId = '';
    kategoriId = '';
    minQty = 1;
    nilaiDiskon = 10;
    bonusBarangId = '';
    bonusQty = 1;
    hargaBundling = 0;
    startDate = new Date().toISOString().slice(0, 10);
    endDate = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
    isActive = true;
    modalOpen = true;
  }

  function openEdit(p: any) {
    editingId = p.id;
    namaPromo = p.nama_promo;
    tipe = p.tipe;
    barangId = p.barang_id ? String(p.barang_id) : '';
    kategoriId = p.kategori_id ? String(p.kategori_id) : '';
    minQty = p.min_qty || 1;
    nilaiDiskon = p.nilai_diskon || 0;
    bonusBarangId = p.bonus_barang_id ? String(p.bonus_barang_id) : '';
    bonusQty = p.bonus_qty || 1;
    hargaBundling = p.harga_bundling || 0;
    startDate = p.start_date;
    endDate = p.end_date;
    isActive = p.is_active === 1;
    modalOpen = true;
  }

  async function savePromo() {
    if (!namaPromo.trim()) {
      toast.warning('Nama promo wajib diisi.');
      return;
    }
    const payload = {
      id: editingId,
      nama_promo: namaPromo.trim(),
      tipe,
      barang_id: barangId ? Number(barangId) : null,
      kategori_id: kategoriId ? Number(kategoriId) : null,
      min_qty: Number(minQty) || 1,
      nilai_diskon: Number(nilaiDiskon) || 0,
      bonus_barang_id: bonusBarangId ? Number(bonusBarangId) : null,
      bonus_qty: Number(bonusQty) || 0,
      harga_bundling: hargaBundling ? Number(hargaBundling) : null,
      start_date: startDate,
      end_date: endDate,
      is_active: isActive ? 1 : 0
    };
    try {
      if (editingId) await api.patch('/api/promo', payload);
      else await api.post('/api/promo', payload);
      modalOpen = false;
      toast.success('Promo berhasil disimpan!');
      await loadAll();
    } catch {
      toast.error('Gagal menyimpan promo.');
    }
  }

  async function removePromo(p: any) {
    const ok = await confirmDialog.confirm({
      title: 'Hapus Promo',
      message: `Hapus promo "${p.nama_promo}"?`,
      variant: 'danger'
    });
    if (!ok) return;
    await fetch('/api/promo', {
      method: 'DELETE',
      headers: { token: localStorage.getItem('token') || '', 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ id: String(p.id) })
    });
    toast.success('Promo dihapus.');
    await loadAll();
  }

  function getTargetName(p: any) {
    if (p.barang_id) {
      return barangList.find((b) => b.id === p.barang_id)?.nama_barang || `Produk #${p.barang_id}`;
    }
    if (p.kategori_id) {
      return 'Kategori: ' + (kategoriList.find((k) => k.id === p.kategori_id)?.nama_kategori || `#${p.kategori_id}`);
    }
    return 'Semua Produk';
  }
</script>

<div class="space-y-5">
  <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
    <div>
      <h1 class="text-xl font-bold text-[var(--md-sys-color-on-surface)] flex items-center gap-2">
        <Percent class="w-5 h-5 text-[var(--md-sys-color-primary)]" />
        Promo & Diskon Supermarket
      </h1>
      <p class="text-xs text-[var(--md-sys-color-on-surface-variant)] mt-0.5">
        Atur promo diskon persen/nominal, bundling, atau Buy X Get Y dengan masa berlaku otomatis.
      </p>
    </div>
    <Button variant="primary" size="sm" onclick={openAdd} class="rounded-full">
      <Plus class="w-4 h-4" />
      <span>Tambah Promo</span>
    </Button>
  </div>

  <div class="rounded-3xl border border-[var(--md-sys-color-outline-variant)]/40 bg-[var(--md-sys-color-surface)] overflow-hidden shadow-xs">
    <div class="overflow-x-auto">
      <table class="w-full text-left text-xs">
        <thead class="bg-[var(--md-sys-color-surface-container-high)]/60 border-b border-[var(--md-sys-color-outline-variant)]/40 text-[11px] font-bold uppercase text-[var(--md-sys-color-on-surface-variant)]">
          <tr>
            <th class="py-3 px-4">Nama Promo</th>
            <th class="py-3 px-4">Tipe & Benefit</th>
            <th class="py-3 px-4">Target Produk / Kategori</th>
            <th class="py-3 px-4">Masa Berlaku</th>
            <th class="py-3 px-4 text-center">Status</th>
            <th class="py-3 px-4 text-center">Aksi</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-[var(--md-sys-color-outline-variant)]/30">
          {#if loading}
            <tr><td colspan="6" class="py-8 text-center text-[var(--md-sys-color-on-surface-variant)]">Memuat promo...</td></tr>
          {:else if promos.length === 0}
            <tr><td colspan="6" class="py-8 text-center text-[var(--md-sys-color-on-surface-variant)]">Belum ada promo terdaftar.</td></tr>
          {:else}
            {#each promos as p}
              <tr class="hover:bg-[var(--md-sys-color-surface-container-low)]">
                <td class="py-3 px-4 font-bold text-[var(--md-sys-color-on-surface)]">{p.nama_promo}</td>
                <td class="py-3 px-4">
                  {#if p.tipe === 'diskon_persen'}
                    <Badge variant="primary" size="sm">Diskon {p.nilai_diskon}% (Min {p.min_qty})</Badge>
                  {:else if p.tipe === 'diskon_nominal'}
                    <Badge variant="primary" size="sm">Potongan {formatRupiah(p.nilai_diskon)}</Badge>
                  {:else if p.tipe === 'bundling'}
                    <Badge variant="warning" size="sm">Bundling {p.min_qty} pcs = {formatRupiah(p.harga_bundling || 0)}</Badge>
                  {:else}
                    <Badge variant="success" size="sm">Buy {p.min_qty} Get {p.bonus_qty}</Badge>
                  {/if}
                </td>
                <td class="py-3 px-4">{getTargetName(p)}</td>
                <td class="py-3 px-4 font-mono text-[11px]">{p.start_date} s/d {p.end_date}</td>
                <td class="py-3 px-4 text-center">
                  <Badge variant={p.is_active ? 'success' : 'secondary'} size="sm">{p.is_active ? 'Aktif' : 'Nonaktif'}</Badge>
                </td>
                <td class="py-3 px-4 text-center">
                  <div class="inline-flex items-center gap-1">
                    <button type="button" onclick={() => openEdit(p)} class="p-1.5 rounded-full hover:bg-[var(--md-sys-color-surface-container-high)] cursor-pointer"><Pencil class="w-3.5 h-3.5" /></button>
                    <button type="button" onclick={() => removePromo(p)} class="p-1.5 rounded-full text-rose-500 hover:bg-rose-500/10 cursor-pointer"><Trash2 class="w-3.5 h-3.5" /></button>
                  </div>
                </td>
              </tr>
            {/each}
          {/if}
        </tbody>
      </table>
    </div>
  </div>
</div>

<Modal bind:open={modalOpen} title={editingId ? 'Edit Promo' : 'Tambah Promo Baru'} size="md">
  <div class="space-y-3 text-xs">
    <div>
      <label for="p-nama" class="block font-bold mb-1">Nama Promo</label>
      <input id="p-nama" type="text" bind:value={namaPromo} placeholder="Misal: Promo Akhir Pekan -10%" class="w-full h-10 px-3 rounded-xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-high)]" />
    </div>
    <div class="grid grid-cols-2 gap-3">
      <div>
        <label for="p-tipe" class="block font-bold mb-1">Tipe Promo</label>
        <select id="p-tipe" bind:value={tipe} class="w-full h-10 px-3 rounded-xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-high)]">
          <option value="diskon_persen">Diskon Persen (%)</option>
          <option value="diskon_nominal">Diskon Nominal (Sen/Rp)</option>
          <option value="bundling">Paket Bundling</option>
          <option value="buy_x_get_y">Buy X Get Y</option>
        </select>
      </div>
      <div>
        <label for="p-minqty" class="block font-bold mb-1">Minimal Qty Beli</label>
        <input id="p-minqty" type="number" step="0.01" bind:value={minQty} class="w-full h-10 px-3 rounded-xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-high)]" />
      </div>
    </div>

    {#if tipe === 'diskon_persen' || tipe === 'diskon_nominal'}
      <div>
        <label for="p-nilai" class="block font-bold mb-1">{tipe === 'diskon_persen' ? 'Persentase Diskon (%)' : 'Nominal Diskon (Sen, misal 500000 = Rp 5.000)'}</label>
        <input id="p-nilai" type="number" bind:value={nilaiDiskon} class="w-full h-10 px-3 rounded-xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-high)]" />
      </div>
    {:else if tipe === 'bundling'}
      <div>
        <label for="p-bundle" class="block font-bold mb-1">Harga Paket Bundling (Sen)</label>
        <input id="p-bundle" type="number" bind:value={hargaBundling} class="w-full h-10 px-3 rounded-xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-high)]" />
      </div>
    {:else}
      <div>
        <label for="p-bonus" class="block font-bold mb-1">Jumlah Bonus Gratis (Y)</label>
        <input id="p-bonus" type="number" bind:value={bonusQty} class="w-full h-10 px-3 rounded-xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-high)]" />
      </div>
    {/if}

    <div class="grid grid-cols-2 gap-3">
      <div>
        <label for="p-barang" class="block font-bold mb-1">Target Produk (Opsional)</label>
        <select id="p-barang" bind:value={barangId} class="w-full h-10 px-3 rounded-xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-high)]">
          <option value="">-- Pilih Produk --</option>
          {#each barangList as b}<option value={String(b.id)}>{b.nama_barang}</option>{/each}
        </select>
      </div>
      <div>
        <label for="p-kat" class="block font-bold mb-1">Atau Kategori (Opsional)</label>
        <select id="p-kat" bind:value={kategoriId} class="w-full h-10 px-3 rounded-xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-high)]">
          <option value="">-- Pilih Kategori --</option>
          {#each kategoriList as k}<option value={String(k.id)}>{k.nama_kategori}</option>{/each}
        </select>
      </div>
    </div>

    <div class="grid grid-cols-2 gap-3">
      <div>
        <label for="p-start" class="block font-bold mb-1">Tanggal Mulai</label>
        <input id="p-start" type="date" bind:value={startDate} class="w-full h-10 px-3 rounded-xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-high)]" />
      </div>
      <div>
        <label for="p-end" class="block font-bold mb-1">Tanggal Berakhir</label>
        <input id="p-end" type="date" bind:value={endDate} class="w-full h-10 px-3 rounded-xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-high)]" />
      </div>
    </div>

    <label class="inline-flex items-center gap-2 pt-1 cursor-pointer">
      <input type="checkbox" bind:checked={isActive} class="rounded" />
      <span class="font-bold">Promo Aktif</span>
    </label>
  </div>
  {#snippet footer()}
    <Button variant="secondary" size="sm" onclick={() => modalOpen = false}>Batal</Button>
    <Button variant="primary" size="sm" onclick={savePromo}>Simpan Promo</Button>
  {/snippet}
</Modal>
