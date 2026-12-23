<svelte:head>
    <title>POSTdinus | Master Supplier</title>
</svelte:head>

<script lang="ts">
  import { onMount } from 'svelte';
  import { api } from '../../api/api';
  import { toast } from '../../stores/toast.svelte';
  import { confirmDialog } from '../../stores/dialog.svelte';
  import Button from '../../components/ui/Button.svelte';
  import Modal from '../../components/ui/Modal.svelte';
  import Badge from '../../components/ui/Badge.svelte';
  import { Truck, Plus, Pencil, Trash2 } from 'lucide-svelte';

  let suppliers = $state<any[]>([]);
  let loading = $state(true);
  let modalOpen = $state(false);
  let editingId = $state<number | null>(null);

  let namaPerusahaan = $state('');
  let namaSales = $state('');
  let noHp = $state('');
  let alamat = $state('');
  let kodeDivisi = $state('');
  let terminTempo = $state(30);

  async function loadAll() {
    loading = true;
    try {
      const res = await api.get<any[]>('/api/supplier');
      suppliers = Array.isArray(res) ? res : [];
    } catch {
      toast.error('Gagal memuat daftar supplier.');
    } finally {
      loading = false;
    }
  }

  onMount(loadAll);

  function openAdd() {
    editingId = null;
    namaPerusahaan = '';
    namaSales = '';
    noHp = '';
    alamat = '';
    kodeDivisi = '';
    terminTempo = 30;
    modalOpen = true;
  }

  function openEdit(s: any) {
    editingId = s.id;
    namaPerusahaan = s.nama_perusahaan;
    namaSales = s.nama_sales || '';
    noHp = s.no_hp || '';
    alamat = s.alamat || '';
    kodeDivisi = s.kode_divisi || '';
    terminTempo = s.termin_tempo_hari ?? 30;
    modalOpen = true;
  }

  async function saveSupplier() {
    if (!namaPerusahaan.trim()) {
      toast.warning('Nama perusahaan supplier wajib diisi.');
      return;
    }
    const payload = {
      id: editingId,
      nama_perusahaan: namaPerusahaan.trim(),
      nama_sales: namaSales.trim(),
      no_hp: noHp.trim(),
      alamat: alamat.trim(),
      kode_divisi: kodeDivisi.trim().toUpperCase(),
      termin_tempo_hari: Number(terminTempo) || 30
    };
    try {
      if (editingId) await api.patch('/api/supplier', payload);
      else await api.post('/api/supplier', payload);
      modalOpen = false;
      toast.success('Data supplier berhasil disimpan!');
      await loadAll();
    } catch {
      toast.error('Gagal menyimpan supplier.');
    }
  }

  async function removeSupplier(s: any) {
    const ok = await confirmDialog.show({
      title: 'Hapus Supplier?',
      message: `Hapus supplier "${s.nama_perusahaan}"?`,
      variant: 'danger'
    });
    if (!ok) return;
    await fetch('/api/supplier', {
      method: 'DELETE',
      headers: { token: localStorage.getItem('token') || '', 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ id: String(s.id) })
    });
    toast.success('Supplier dihapus.');
    await loadAll();
  }
</script>

<div class="space-y-5">
  <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
    <div>
      <h1 class="text-xl font-bold text-[var(--md-sys-color-on-surface)] flex items-center gap-2">
        <Truck class="w-5 h-5 text-[var(--md-sys-color-primary)]" />
        Master Supplier & Distributor
      </h1>
      <p class="text-xs text-[var(--md-sys-color-on-surface-variant)] mt-0.5">
        Kelola data pemasok barang, sales, divisi (BM/SM/BB), dan termin jatuh tempo default.
      </p>
    </div>
    <Button variant="primary" size="sm" onclick={openAdd} class="rounded-full">
      <Plus class="w-4 h-4" />
      <span>Tambah Supplier</span>
    </Button>
  </div>

  <div class="rounded-3xl border border-[var(--md-sys-color-outline-variant)]/40 bg-[var(--md-sys-color-surface)] overflow-hidden shadow-xs">
    <div class="overflow-x-auto">
      <table class="w-full text-left text-xs">
        <thead class="bg-[var(--md-sys-color-surface-container-high)]/60 border-b border-[var(--md-sys-color-outline-variant)]/40 text-[11px] font-bold uppercase text-[var(--md-sys-color-on-surface-variant)]">
          <tr>
            <th class="py-3 px-4">Perusahaan</th>
            <th class="py-3 px-4">Sales / Kontak</th>
            <th class="py-3 px-4">Divisi</th>
            <th class="py-3 px-4 text-center">Tempo Default</th>
            <th class="py-3 px-4">Alamat</th>
            <th class="py-3 px-4 text-center">Aksi</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-[var(--md-sys-color-outline-variant)]/30">
          {#if loading}
            <tr><td colspan="6" class="py-8 text-center text-[var(--md-sys-color-on-surface-variant)]">Memuat data...</td></tr>
          {:else if suppliers.length === 0}
            <tr><td colspan="6" class="py-8 text-center text-[var(--md-sys-color-on-surface-variant)]">Belum ada data supplier.</td></tr>
          {:else}
            {#each suppliers as s}
              <tr class="hover:bg-[var(--md-sys-color-surface-container-low)]">
                <td class="py-3 px-4 font-bold">{s.nama_perusahaan}</td>
                <td class="py-3 px-4">{s.nama_sales || '-'} {s.no_hp ? `(${s.no_hp})` : ''}</td>
                <td class="py-3 px-4">{#if s.kode_divisi}<Badge variant="primary" size="sm">{s.kode_divisi}</Badge>{:else}-{/if}</td>
                <td class="py-3 px-4 text-center font-semibold">{s.termin_tempo_hari} hari</td>
                <td class="py-3 px-4">{s.alamat || '-'}</td>
                <td class="py-3 px-4 text-center">
                  <div class="inline-flex gap-1">
                    <button type="button" onclick={() => openEdit(s)} class="p-1.5 rounded-full hover:bg-[var(--md-sys-color-surface-container-high)] cursor-pointer"><Pencil class="w-3.5 h-3.5" /></button>
                    <button type="button" onclick={() => removeSupplier(s)} class="p-1.5 rounded-full text-rose-500 hover:bg-rose-500/10 cursor-pointer"><Trash2 class="w-3.5 h-3.5" /></button>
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

<Modal bind:open={modalOpen} title={editingId ? 'Edit Supplier' : 'Tambah Supplier Baru'} size="md">
  <div class="space-y-3 text-xs">
    <div>
      <label for="sup-nama" class="block font-bold mb-1">Nama Perusahaan <span class="text-rose-500">*</span></label>
      <input id="sup-nama" type="text" bind:value={namaPerusahaan} placeholder="PT Sumber Makmur Jaya" class="w-full h-10 px-3 rounded-xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-high)]" />
    </div>
    <div class="grid grid-cols-2 gap-3">
      <div>
        <label for="sup-sales" class="block font-bold mb-1">Nama Sales</label>
        <input id="sup-sales" type="text" bind:value={namaSales} placeholder="Budi Santoso" class="w-full h-10 px-3 rounded-xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-high)]" />
      </div>
      <div>
        <label for="sup-hp" class="block font-bold mb-1">No. HP / WhatsApp</label>
        <input id="sup-hp" type="text" bind:value={noHp} placeholder="08123456789" class="w-full h-10 px-3 rounded-xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-high)]" />
      </div>
    </div>
    <div class="grid grid-cols-2 gap-3">
      <div>
        <label for="sup-div" class="block font-bold mb-1">Kode Divisi Sales</label>
        <input id="sup-div" type="text" bind:value={kodeDivisi} placeholder="BM / SM / BB" class="w-full h-10 px-3 rounded-xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-high)] uppercase" />
      </div>
      <div>
        <label for="sup-tempo" class="block font-bold mb-1">Termin Tempo (Hari)</label>
        <input id="sup-tempo" type="number" bind:value={terminTempo} class="w-full h-10 px-3 rounded-xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-high)]" />
      </div>
    </div>
    <div>
      <label for="sup-alamat" class="block font-bold mb-1">Alamat</label>
      <input id="sup-alamat" type="text" bind:value={alamat} placeholder="Jl. Gudang Industri No. 12" class="w-full h-10 px-3 rounded-xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-high)]" />
    </div>
  </div>
  {#snippet footer()}
    <Button variant="secondary" size="sm" onclick={() => modalOpen = false}>Batal</Button>
    <Button variant="primary" size="sm" onclick={saveSupplier}>Simpan Supplier</Button>
  {/snippet}
</Modal>
