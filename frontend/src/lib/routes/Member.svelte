<svelte:head>
    <title>POSTdinus | Pelanggan & Member Poin</title>
</svelte:head>

<script lang="ts">
  import { onMount } from 'svelte';
  import { api } from '../api/api';
  import { toast } from '../stores/toast.svelte';
  import { confirmDialog } from '../stores/dialog.svelte';
  import { formatNumber, formatRupiah, formatDateTime } from '../utils/format';
  import { generateQRCodeDataUrl } from '../utils/qris';
  import Button from '../components/ui/Button.svelte';
  import Modal from '../components/ui/Modal.svelte';
  import Badge from '../components/ui/Badge.svelte';
  import { Award, Plus, Pencil, Trash2, Search, Eye, Printer, History, X } from 'lucide-svelte';

  let members = $state<any[]>([]);
  let loading = $state(true);

  // Search, Filter, Sort
  let searchQuery = $state('');
  let filterLevel = $state('all');
  let filterStatus = $state('all');
  let sortBy = $state<'terbaru' | 'poin_desc' | 'belanja_desc' | 'nama_asc'>('terbaru');

  // Create / Edit modal
  let modalOpen = $state(false);
  let editingId = $state<number | null>(null);
  let kodeMember = $state('');
  let nama = $state('');
  let noHp = $state('');
  let alamat = $state('');
  let tanggalLahir = $state('');
  let catatan = $state('');
  let level = $state('Reguler');
  let status = $state('aktif');
  let poin = $state(0);
  let diskonPersen = $state(0);

  // Detail modal
  let detailOpen = $state(false);
  let detailLoading = $state(false);
  let detailData = $state<{ member: any; transactions: any[]; poin_logs: any[] } | null>(null);
  let detailTab = $state<'transaksi' | 'poin'>('transaksi');
  let koreksiDelta = $state(0);
  let koreksiAlasan = $state('');
  let savingKoreksi = $state(false);

  async function loadAll() {
    loading = true;
    try {
      const res = await api.get<any[]>('/api/member');
      members = Array.isArray(res) ? res : [];
    } catch {
      toast.error('Gagal memuat daftar member.');
    } finally {
      loading = false;
    }
  }

  onMount(loadAll);

  const filteredMembers = $derived.by(() => {
    const q = searchQuery.toLowerCase().trim();
    const list = members.filter((m) => {
      if (filterLevel !== 'all' && m.level !== filterLevel) return false;
      if (filterStatus !== 'all' && (m.status || 'aktif') !== filterStatus) return false;
      if (!q) return true;
      return (
        String(m.nama || '').toLowerCase().includes(q) ||
        String(m.kode_member || '').toLowerCase().includes(q) ||
        String(m.no_hp || '').toLowerCase().includes(q)
      );
    });

    list.sort((a, b) => {
      if (sortBy === 'poin_desc') return Number(b.poin || 0) - Number(a.poin || 0);
      if (sortBy === 'belanja_desc') return Number(b.total_belanja || 0) - Number(a.total_belanja || 0);
      if (sortBy === 'nama_asc') return String(a.nama || '').localeCompare(String(b.nama || ''));
      return Number(b.created_ms || 0) - Number(a.created_ms || 0);
    });
    return list;
  });

  function openAdd() {
    editingId = null;
    const now = new Date();
    kodeMember = `MBR-${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}-${String(Date.now()).slice(-4)}`;
    nama = '';
    noHp = '';
    alamat = '';
    tanggalLahir = '';
    catatan = '';
    level = 'Reguler';
    status = 'aktif';
    poin = 0;
    diskonPersen = 0;
    modalOpen = true;
  }

  function openEdit(m: any) {
    editingId = m.id;
    kodeMember = m.kode_member;
    nama = m.nama;
    noHp = m.no_hp || '';
    alamat = m.alamat || '';
    tanggalLahir = m.tanggal_lahir || '';
    catatan = m.catatan || '';
    level = m.level || 'Reguler';
    status = m.status || 'aktif';
    poin = m.poin || 0;
    diskonPersen = m.diskon_persen || 0;
    modalOpen = true;
  }

  async function saveMember() {
    if (!nama.trim() || !kodeMember.trim()) {
      toast.warning('Kode dan nama member wajib diisi.');
      return;
    }
    const payload = {
      id: editingId,
      kode_member: kodeMember.trim().toUpperCase(),
      nama: nama.trim(),
      no_hp: noHp.trim(),
      alamat: alamat.trim(),
      tanggal_lahir: tanggalLahir.trim(),
      catatan: catatan.trim(),
      level,
      status,
      poin: Number(poin) || 0,
      diskon_persen: Number(diskonPersen) || 0,
    };
    try {
      if (editingId) await api.patch('/api/member', payload);
      else await api.post('/api/member', payload);
      modalOpen = false;
      toast.success('Data member disimpan!');
      await loadAll();
    } catch (e: any) {
      toast.error(e?.message || 'Gagal menyimpan member.');
    }
  }

  async function removeMember(m: any) {
    const ok = await confirmDialog.show({
      title: 'Hapus Member?',
      message: `Hapus member "${m.nama}"?`,
      variant: 'danger'
    });
    if (!ok) return;
    await fetch('/api/member', {
      method: 'DELETE',
      headers: { token: localStorage.getItem('token') || '', 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ id: String(m.id) })
    });
    toast.success('Member dihapus.');
    await loadAll();
  }

  async function openDetail(m: any) {
    detailOpen = true;
    detailLoading = true;
    detailTab = 'transaksi';
    koreksiDelta = 0;
    koreksiAlasan = '';
    try {
      detailData = await api.get(`/api/member_detail?id=${m.id}`);
    } catch {
      toast.error('Gagal memuat detail member.');
      detailOpen = false;
    } finally {
      detailLoading = false;
    }
  }

  async function submitKoreksi() {
    if (!detailData?.member || !koreksiDelta || !koreksiAlasan.trim()) {
      toast.warning('Isi jumlah perubahan poin dan alasan koreksi.');
      return;
    }
    savingKoreksi = true;
    try {
      await api.post('/api/member_poin_koreksi', {
        member_id: detailData.member.id,
        poin_delta: Number(koreksiDelta),
        alasan: koreksiAlasan.trim(),
      });
      toast.success('Koreksi poin berhasil dicatat.');
      await openDetail(detailData.member);
      await loadAll();
    } catch (e: any) {
      toast.error(e?.message || 'Gagal mengoreksi poin.');
    } finally {
      savingKoreksi = false;
    }
  }

  async function printMemberCard(m: any) {
    let qrImg = '';
    try {
      qrImg = await generateQRCodeDataUrl(m.kode_member, 160);
    } catch {}
    const win = window.open('', '_blank', 'width=520,height=420');
    if (!win) return;
    win.document.write(`
      <html><head><title>Kartu Member ${m.kode_member}</title></head>
      <body style="font-family:sans-serif;display:flex;justify-content:center;align-items:center;min-height:100vh;background:#f4f4f5;margin:0;">
        <div style="width:360px;padding:24px;border-radius:18px;background:linear-gradient(135deg,#0f172a,#1e293b);color:#fff;box-shadow:0 12px 30px rgba(0,0,0,0.2);">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;">
            <span style="font-weight:800;font-size:16px;letter-spacing:0.5px;">POSTdinus MEMBER</span>
            <span style="padding:3px 10px;border-radius:999px;background:rgba(255,255,255,0.16);font-size:11px;font-weight:700;">${m.level}</span>
          </div>
          <div style="display:flex;gap:16px;align-items:center;">
            ${qrImg ? `<img src="${qrImg}" style="width:92px;height:92px;border-radius:10px;background:#fff;padding:4px;" />` : ''}
            <div>
              <div style="font-size:18px;font-weight:700;margin-bottom:4px;">${m.nama}</div>
              <div style="font-family:monospace;font-size:13px;color:#94a3b8;">${m.kode_member}</div>
              <div style="font-size:12px;color:#cbd5e1;margin-top:4px;">${m.no_hp || '-'}</div>
            </div>
          </div>
        </div>
      </body></html>
    `);
    win.document.close();
    win.focus();
    win.print();
  }
</script>

<div class="space-y-5">
  <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
    <div>
      <h1 class="text-xl font-bold text-[var(--md-sys-color-on-surface)] flex items-center gap-2">
        <Award class="w-5 h-5 text-[var(--md-sys-color-primary)]" />
        Pelanggan / Member & Poin
      </h1>
      <p class="text-xs text-[var(--md-sys-color-on-surface-variant)] mt-0.5">
        Kelola pelanggan setia, level member, diskon khusus, riwayat belanja, dan mutasi poin.
      </p>
    </div>
    <Button variant="primary" size="sm" onclick={openAdd} class="rounded-full">
      <Plus class="w-4 h-4" />
      <span>Tambah Member</span>
    </Button>
  </div>

  <!-- Search, Filter & Sort Toolbar -->
  <div class="flex flex-col md:flex-row gap-2.5">
    <div class="relative flex-1">
      <Search class="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
      <input
        type="text"
        bind:value={searchQuery}
        placeholder="Cari nama, kode member, atau nomor HP..."
        class="w-full h-10 pl-10 pr-9 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs"
      />
      {#if searchQuery}
        <button type="button" onclick={() => (searchQuery = '')} class="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)]">
          <X class="w-4 h-4" />
        </button>
      {/if}
    </div>
    <select bind:value={filterLevel} class="h-10 px-3 py-0 leading-normal rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs">
      <option value="all">Semua Level</option>
      <option value="Reguler">Reguler</option>
      <option value="Silver">Silver</option>
      <option value="Gold">Gold</option>
      <option value="Platinum">Platinum</option>
    </select>
    <select bind:value={filterStatus} class="h-10 px-3 py-0 leading-normal rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs">
      <option value="all">Semua Status</option>
      <option value="aktif">Aktif</option>
      <option value="nonaktif">Nonaktif</option>
    </select>
    <select bind:value={sortBy} class="h-10 px-3 py-0 leading-normal rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs">
      <option value="terbaru">Terbaru</option>
      <option value="poin_desc">Poin Tertinggi</option>
      <option value="belanja_desc">Total Belanja Tertinggi</option>
      <option value="nama_asc">Nama A-Z</option>
    </select>
  </div>

  <div class="rounded-3xl border border-[var(--md-sys-color-outline-variant)]/40 bg-[var(--md-sys-color-surface)] overflow-hidden shadow-xs">
    <div class="overflow-x-auto">
      <table class="w-full text-left text-xs">
        <thead class="bg-[var(--md-sys-color-surface-container-high)]/60 border-b border-[var(--md-sys-color-outline-variant)]/40 text-[11px] font-bold uppercase text-[var(--md-sys-color-on-surface-variant)]">
          <tr>
            <th class="py-3 px-4">Kode Member</th>
            <th class="py-3 px-4">Nama Pelanggan</th>
            <th class="py-3 px-4">No. HP</th>
            <th class="py-3 px-4 text-center">Level</th>
            <th class="py-3 px-4 text-right">Total Belanja</th>
            <th class="py-3 px-4 text-right">Saldo Poin</th>
            <th class="py-3 px-4 text-center">Status</th>
            <th class="py-3 px-4 text-center">Aksi</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-[var(--md-sys-color-outline-variant)]/30">
          {#if loading}
            <tr><td colspan="8" class="py-8 text-center text-[var(--text-muted)]">Memuat daftar member...</td></tr>
          {:else if filteredMembers.length === 0}
            <tr><td colspan="8" class="py-10 text-center text-[var(--text-muted)]">Tidak ada member yang cocok.</td></tr>
          {:else}
            {#each filteredMembers as m}
              <tr class="hover:bg-[var(--md-sys-color-surface-container-low)]/60">
                <td class="py-3 px-4 font-mono font-semibold">{m.kode_member}</td>
                <td class="py-3 px-4 font-bold">{m.nama}</td>
                <td class="py-3 px-4">{m.no_hp || '-'}</td>
                <td class="py-3 px-4 text-center">
                  <Badge variant={m.level === 'Platinum' ? 'primary' : m.level === 'Gold' ? 'warning' : 'info'}>{m.level}</Badge>
                </td>
                <td class="py-3 px-4 text-right tabular-nums">{formatRupiah(Number(m.total_belanja || 0))}</td>
                <td class="py-3 px-4 text-right font-bold tabular-nums text-emerald-600 dark:text-emerald-400">{formatNumber(m.poin)} pts</td>
                <td class="py-3 px-4 text-center">
                  <Badge variant={(m.status || 'aktif') === 'aktif' ? 'success' : 'danger'}>{m.status || 'aktif'}</Badge>
                </td>
                <td class="py-3 px-4">
                  <div class="flex items-center justify-center gap-1">
                    <button type="button" onclick={() => openDetail(m)} title="Detail & Mutasi Poin" class="p-1.5 rounded-lg hover:bg-[var(--bg-muted)] text-sky-500">
                      <Eye class="w-4 h-4" />
                    </button>
                    <button type="button" onclick={() => printMemberCard(m)} title="Cetak Kartu Member" class="p-1.5 rounded-lg hover:bg-[var(--bg-muted)] text-amber-500">
                      <Printer class="w-4 h-4" />
                    </button>
                    <button type="button" onclick={() => openEdit(m)} title="Edit" class="p-1.5 rounded-lg hover:bg-[var(--bg-muted)] text-[var(--md-sys-color-primary)]">
                      <Pencil class="w-4 h-4" />
                    </button>
                    <button type="button" onclick={() => removeMember(m)} title="Hapus" class="p-1.5 rounded-lg hover:bg-[var(--bg-muted)] text-rose-500">
                      <Trash2 class="w-4 h-4" />
                    </button>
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

<!-- Modal Tambah / Edit Member -->
<Modal bind:open={modalOpen} title={editingId ? 'Edit Member' : 'Tambah Member Baru'} size="lg">
  <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
    <div>
      <label class="block font-semibold mb-1">Kode Member</label>
      <input type="text" bind:value={kodeMember} class="w-full h-10 px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] font-mono" />
    </div>
    <div>
      <label class="block font-semibold mb-1">Nama Lengkap *</label>
      <input type="text" bind:value={nama} placeholder="Nama pelanggan" class="w-full h-10 px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]" />
    </div>
    <div>
      <label class="block font-semibold mb-1">No. HP / WhatsApp</label>
      <input type="text" bind:value={noHp} placeholder="0812..." class="w-full h-10 px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]" />
    </div>
    <div>
      <label class="block font-semibold mb-1">Tanggal Lahir</label>
      <input type="date" bind:value={tanggalLahir} class="w-full h-10 px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]" />
    </div>
    <div>
      <label class="block font-semibold mb-1">Level Member</label>
      <select bind:value={level} class="w-full h-10 px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
        <option value="Reguler">Reguler</option>
        <option value="Silver">Silver</option>
        <option value="Gold">Gold</option>
        <option value="Platinum">Platinum</option>
      </select>
    </div>
    <div>
      <label class="block font-semibold mb-1">Status</label>
      <select bind:value={status} class="w-full h-10 px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
        <option value="aktif">Aktif</option>
        <option value="nonaktif">Nonaktif</option>
      </select>
    </div>
    <div>
      <label class="block font-semibold mb-1">Diskon Khusus (%)</label>
      <input type="number" min="0" max="100" step="0.5" bind:value={diskonPersen} class="w-full h-10 px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]" />
    </div>
    <div>
      <label class="block font-semibold mb-1">Saldo Poin</label>
      <input type="number" min="0" bind:value={poin} class="w-full h-10 px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]" />
    </div>
    <div class="sm:col-span-2">
      <label class="block font-semibold mb-1">Alamat</label>
      <input type="text" bind:value={alamat} placeholder="Alamat lengkap..." class="w-full h-10 px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]" />
    </div>
    <div class="sm:col-span-2">
      <label class="block font-semibold mb-1">Catatan</label>
      <input type="text" bind:value={catatan} placeholder="Opsional..." class="w-full h-10 px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]" />
    </div>
  </div>
  <div class="flex justify-end gap-2 mt-4">
    <Button variant="secondary" onclick={() => (modalOpen = false)}>Batal</Button>
    <Button onclick={saveMember}>Simpan Member</Button>
  </div>
</Modal>

<!-- Modal Detail Member (Riwayat Belanja, Mutasi Poin, Koreksi Poin) -->
<Modal bind:open={detailOpen} title={detailData?.member ? `Detail Member: ${detailData.member.nama}` : 'Detail Member'} size="lg">
  {#if detailLoading}
    <div class="py-10 text-center text-xs text-[var(--text-muted)]">Memuat detail member...</div>
  {:else if detailData?.member}
    {@const mem = detailData.member}
    <div class="space-y-4 text-xs">
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div class="p-3 rounded-xl bg-[var(--bg-muted)]/50">
          <div class="text-[var(--text-muted)]">Kode</div>
          <div class="font-mono font-bold mt-0.5">{mem.kode_member}</div>
        </div>
        <div class="p-3 rounded-xl bg-[var(--bg-muted)]/50">
          <div class="text-[var(--text-muted)]">Level</div>
          <div class="font-bold mt-0.5">{mem.level} ({mem.diskon_persen}%)</div>
        </div>
        <div class="p-3 rounded-xl bg-[var(--bg-muted)]/50">
          <div class="text-[var(--text-muted)]">Saldo Poin</div>
          <div class="font-bold text-emerald-500 mt-0.5">{formatNumber(mem.poin)} pts</div>
        </div>
        <div class="p-3 rounded-xl bg-[var(--bg-muted)]/50">
          <div class="text-[var(--text-muted)]">Total Belanja</div>
          <div class="font-bold mt-0.5">{formatRupiah(Number(mem.total_belanja || 0))}</div>
        </div>
      </div>

      <div class="flex gap-2 border-b border-[var(--border-subtle)] pb-2">
        <button
          type="button"
          onclick={() => (detailTab = 'transaksi')}
          class="px-3 py-1.5 rounded-lg font-semibold {detailTab === 'transaksi' ? 'bg-[var(--accent-primary)] text-white' : 'text-[var(--text-muted)]'}"
        >
          Riwayat Belanja ({detailData.transactions.length})
        </button>
        <button
          type="button"
          onclick={() => (detailTab = 'poin')}
          class="px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1 {detailTab === 'poin' ? 'bg-[var(--accent-primary)] text-white' : 'text-[var(--text-muted)]'}"
        >
          <History class="w-3.5 h-3.5" /> Mutasi & Koreksi Poin ({detailData.poin_logs.length})
        </button>
      </div>

      {#if detailTab === 'transaksi'}
        <div class="max-h-64 overflow-y-auto border border-[var(--border-subtle)] rounded-xl">
          <table class="w-full text-left">
            <thead class="bg-[var(--bg-muted)]/40 text-[10px] uppercase text-[var(--text-muted)]">
              <tr>
                <th class="p-2.5">No. Struk</th>
                <th class="p-2.5">Tanggal</th>
                <th class="p-2.5">Metode</th>
                <th class="p-2.5 text-right">Total Belanja</th>
                <th class="p-2.5 text-right">Poin</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[var(--border-subtle)]">
              {#if detailData.transactions.length === 0}
                <tr><td colspan="5" class="p-6 text-center text-[var(--text-muted)]">Belum ada transaksi.</td></tr>
              {:else}
                {#each detailData.transactions as tx}
                  <tr>
                    <td class="p-2.5 font-mono font-semibold">{tx.no_struk}</td>
                    <td class="p-2.5">{formatDateTime(tx.created_ms)}</td>
                    <td class="p-2.5 uppercase">{tx.payment_method}</td>
                    <td class="p-2.5 text-right font-bold">{formatRupiah(tx.total_harga_jual)}</td>
                    <td class="p-2.5 text-right text-emerald-500">+{tx.poin_earned || 0} / -{tx.poin_redeemed || 0}</td>
                  </tr>
                {/each}
              {/if}
            </tbody>
          </table>
        </div>
      {:else}
        <div class="p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/20 space-y-2">
          <div class="font-semibold">Koreksi Poin Manual (Admin)</div>
          <div class="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <input type="number" bind:value={koreksiDelta} placeholder="+/- Poin (mis. 50 atau -20)" class="sm:col-span-3 h-9 px-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]" />
            <input type="text" bind:value={koreksiAlasan} placeholder="Alasan koreksi wajib diisi..." class="sm:col-span-6 h-9 px-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]" />
            <Button size="sm" class="sm:col-span-3" onclick={submitKoreksi} disabled={savingKoreksi}>
              {savingKoreksi ? 'Menyimpan...' : 'Simpan Koreksi'}
            </Button>
          </div>
        </div>

        <div class="max-h-56 overflow-y-auto border border-[var(--border-subtle)] rounded-xl">
          <table class="w-full text-left">
            <thead class="bg-[var(--bg-muted)]/40 text-[10px] uppercase text-[var(--text-muted)]">
              <tr>
                <th class="p-2.5">Waktu</th>
                <th class="p-2.5">Tipe</th>
                <th class="p-2.5">Keterangan</th>
                <th class="p-2.5 text-right">Perubahan</th>
                <th class="p-2.5 text-right">Saldo Akhir</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[var(--border-subtle)]">
              {#if detailData.poin_logs.length === 0}
                <tr><td colspan="5" class="p-6 text-center text-[var(--text-muted)]">Belum ada mutasi poin.</td></tr>
              {:else}
                {#each detailData.poin_logs as log}
                  <tr>
                    <td class="p-2.5">{formatDateTime(log.created_ms)}</td>
                    <td class="p-2.5 uppercase font-semibold">{log.tipe}</td>
                    <td class="p-2.5">{log.keterangan || '-'}</td>
                    <td class="p-2.5 text-right font-bold {log.poin_delta >= 0 ? 'text-emerald-500' : 'text-rose-500'}">
                      {log.poin_delta >= 0 ? `+${log.poin_delta}` : log.poin_delta}
                    </td>
                    <td class="p-2.5 text-right font-semibold">{log.saldo_akhir}</td>
                  </tr>
                {/each}
              {/if}
            </tbody>
          </table>
        </div>
      {/if}
    </div>
  {/if}
</Modal>
