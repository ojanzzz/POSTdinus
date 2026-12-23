<svelte:head>
    <title>POSTdinus | Hutang Supplier</title>
</svelte:head>

<script lang="ts">
  import { onMount } from 'svelte';
  import { api } from '../../api/api';
  import { toast } from '../../stores/toast.svelte';
  import { formatRupiah, formatIDR, parseIDR } from '../../utils/format';
  import Button from '../../components/ui/Button.svelte';
  import Modal from '../../components/ui/Modal.svelte';
  import Badge from '../../components/ui/Badge.svelte';
  import { Wallet, Banknote } from 'lucide-svelte';

  let list = $state<any[]>([]);
  let loading = $state(true);
  let statusFilter = $state<'all' | 'belum_lunas' | 'sebagian' | 'overdue' | 'lunas'>('all');

  let payModal = $state(false);
  let targetDebt = $state<any | null>(null);
  let payRaw = $state('');
  let payMethod = $state('cash');
  let payNote = $state('');

  async function loadAll() {
    loading = true;
    try {
      const res = await api.get<any[]>('/api/hutang_supplier');
      list = Array.isArray(res) ? res : [];
    } catch {
      toast.error('Gagal memuat data hutang supplier.');
    } finally {
      loading = false;
    }
  }

  onMount(loadAll);

  const filtered = $derived(
    list.filter((d) => {
      if (statusFilter === 'all') return true;
      if (statusFilter === 'overdue') return d.is_overdue;
      return d.status === statusFilter;
    })
  );

  function openPay(d: any) {
    targetDebt = d;
    payRaw = formatIDR(d.sisa_hutang);
    payMethod = 'cash';
    payNote = '';
    payModal = true;
  }

  async function submitPay() {
    if (!targetDebt) return;
    const amt = parseIDR(payRaw);
    if (amt <= 0) {
      toast.warning('Masukkan nominal pembayaran yang valid.');
      return;
    }
    try {
      await api.post('/api/hutang_supplier', {
        hutang_id: targetDebt.id,
        jumlah_bayar: amt,
        metode_bayar: payMethod,
        catatan: payNote
      });
      payModal = false;
      toast.success('Pembayaran hutang dicatat dan masuk ke pengeluaran kas!');
      await loadAll();
    } catch {
      toast.error('Gagal mencatat pembayaran hutang.');
    }
  }
</script>

<div class="space-y-5">
  <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
    <div>
      <h1 class="text-xl font-bold text-[var(--md-sys-color-on-surface)] flex items-center gap-2">
        <Wallet class="w-5 h-5 text-[var(--md-sys-color-primary)]" />
        Hutang Dagang Supplier (Tempo)
      </h1>
      <p class="text-xs text-[var(--md-sys-color-on-surface-variant)] mt-0.5">
        Pantau faktur pembelian tempo, cicilan pembayaran, dan pengingat jatuh tempo.
      </p>
    </div>

    <div class="flex flex-wrap gap-1.5">
      {#each [['all', 'Semua'], ['belum_lunas', 'Belum Lunas'], ['sebagian', 'Sebagian'], ['overdue', 'Jatuh Tempo'], ['lunas', 'Lunas']] as [val, label]}
        <button
          type="button"
          onclick={() => statusFilter = val as any}
          class="px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer border {statusFilter === val ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] border-transparent' : 'border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-high)]'}"
        >
          {label}
        </button>
      {/each}
    </div>
  </div>

  <div class="rounded-3xl border border-[var(--md-sys-color-outline-variant)]/40 bg-[var(--md-sys-color-surface)] overflow-hidden shadow-xs">
    <div class="overflow-x-auto">
      <table class="w-full text-left text-xs">
        <thead class="bg-[var(--md-sys-color-surface-container-high)]/60 border-b border-[var(--md-sys-color-outline-variant)]/40 text-[11px] font-bold uppercase text-[var(--md-sys-color-on-surface-variant)]">
          <tr>
            <th class="py-3 px-4">No. Faktur</th>
            <th class="py-3 px-4">Supplier</th>
            <th class="py-3 px-4">Jatuh Tempo</th>
            <th class="py-3 px-4 text-right">Total Hutang</th>
            <th class="py-3 px-4 text-right">Sudah Dibayar</th>
            <th class="py-3 px-4 text-right">Sisa Hutang</th>
            <th class="py-3 px-4 text-center">Status</th>
            <th class="py-3 px-4 text-center">Aksi</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-[var(--md-sys-color-outline-variant)]/30">
          {#if loading}
            <tr><td colspan="8" class="py-8 text-center text-[var(--md-sys-color-on-surface-variant)]">Memuat data...</td></tr>
          {:else if filtered.length === 0}
            <tr><td colspan="8" class="py-8 text-center text-[var(--md-sys-color-on-surface-variant)]">Tidak ada data hutang supplier.</td></tr>
          {:else}
            {#each filtered as d}
              <tr>
                <td class="py-3 px-4 font-mono font-bold">{d.no_faktur}</td>
                <td class="py-3 px-4 font-semibold">{d.nama_perusahaan || `Supplier #${d.supplier_id}`}</td>
                <td class="py-3 px-4 font-mono {d.is_overdue ? 'text-rose-600 font-bold' : ''}">{d.jatuh_tempo}</td>
                <td class="py-3 px-4 text-right tabular-nums">{formatRupiah(d.total_hutang)}</td>
                <td class="py-3 px-4 text-right tabular-nums text-emerald-600">{formatRupiah(d.sudah_dibayar)}</td>
                <td class="py-3 px-4 text-right font-bold tabular-nums">{formatRupiah(d.sisa_hutang)}</td>
                <td class="py-3 px-4 text-center">
                  {#if d.status === 'lunas'}
                    <Badge variant="success" size="sm">Lunas</Badge>
                  {:else if d.is_overdue}
                    <Badge variant="danger" size="sm">Jatuh Tempo</Badge>
                  {:else if d.status === 'sebagian'}
                    <Badge variant="warning" size="sm">Cicilan</Badge>
                  {:else}
                    <Badge variant="danger" size="sm">Belum Lunas</Badge>
                  {/if}
                </td>
                <td class="py-3 px-4 text-center">
                  {#if d.status !== 'lunas'}
                    <Button variant="primary" size="sm" onclick={() => openPay(d)} class="rounded-full">
                      <Banknote class="w-3.5 h-3.5" /> Bayar
                    </Button>
                  {:else}
                    <span class="text-[11px] text-emerald-600 font-bold">Selesai</span>
                  {/if}
                </td>
              </tr>
            {/each}
          {/if}
        </tbody>
      </table>
    </div>
  </div>
</div>

<Modal bind:open={payModal} title="Bayar Cicilan / Pelunasan Hutang" size="sm">
  {#if targetDebt}
    <div class="space-y-3 text-xs">
      <div class="p-3 rounded-2xl bg-[var(--md-sys-color-surface-container)]">
        <p class="font-bold">{targetDebt.nama_perusahaan} • {targetDebt.no_faktur}</p>
        <p class="text-[var(--md-sys-color-on-surface-variant)] mt-0.5">Sisa Hutang: <strong class="text-rose-600">{formatRupiah(targetDebt.sisa_hutang)}</strong></p>
      </div>
      <div>
        <label for="pay-amt" class="block font-bold mb-1">Nominal Bayar (Rp, 2 digit terakhir = sen)</label>
        <input
          id="pay-amt"
          type="text"
          value={payRaw}
          oninput={(e) => {
            const num = parseIDR((e.target as HTMLInputElement).value.replace(/[^0-9]/g, ''));
            payRaw = num === 0 ? '' : formatIDR(num);
          }}
          class="w-full h-10 px-3 rounded-xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-high)] font-bold tabular-nums"
        />
      </div>
      <div>
        <label for="pay-note" class="block font-bold mb-1">Catatan (Opsional)</label>
        <input id="pay-note" type="text" bind:value={payNote} placeholder="Transfer BCA / Tunai Kasir" class="w-full h-10 px-3 rounded-xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-high)]" />
      </div>
    </div>
  {/if}
  {#snippet footer()}
    <Button variant="secondary" size="sm" onclick={() => payModal = false}>Batal</Button>
    <Button variant="primary" size="sm" onclick={submitPay}>Bayar & Catat Pengeluaran</Button>
  {/snippet}
</Modal>
