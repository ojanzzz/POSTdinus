<svelte:head>
    <title>POSTdinus | Audit & Shift Kasir</title>
</svelte:head>

<script lang="ts">
  import { onMount } from 'svelte';
  import { api } from '../../api/api';
  import { toast } from '../../stores/toast.svelte';
  import { formatRupiah, formatNumber, formatDateTime } from '../../utils/format';
  import { cycleTabByArrow } from '../../utils/tabs';
  import Badge from '../../components/ui/Badge.svelte';
  import { ShieldAlert, Clock, Lock } from 'lucide-svelte';

  let activeTab = $state<'audit' | 'shifts'>('audit');
  let auditLogs = $state<any[]>([]);
  let shifts = $state<any[]>([]);
  let loading = $state(true);

  async function loadData() {
    loading = true;
    try {
      const [a, s] = await Promise.all([
        api.get<any[]>('/api/audit_hapus'),
        api.get<any[]>('/api/shift?mode=all')
      ]);
      auditLogs = Array.isArray(a) ? a : [];
      shifts = Array.isArray(s) ? s : [];
    } catch {
      toast.error('Gagal memuat data audit & shift.');
    } finally {
      loading = false;
    }
  }

  onMount(loadData);
</script>

<svelte:window
  onkeydown={(e) =>
    cycleTabByArrow(e, ['audit', 'shifts'] as const, activeTab, (t) => {
      activeTab = t;
    })}
/>

<div class="space-y-5">
  <div>
    <h1 class="text-xl font-bold text-[var(--md-sys-color-on-surface)] flex items-center gap-2">
      <ShieldAlert class="w-5 h-5 text-[var(--md-sys-color-primary)]" />
      Audit Anti-Fraud & Shift Kasir
    </h1>
    <p class="text-xs text-[var(--md-sys-color-on-surface-variant)] mt-0.5">
      Pantau riwayat penghapusan item / pembatalan keranjang kasir serta rekonsiliasi uang fisik setiap shift.
    </p>
  </div>

  <div class="flex gap-1.5 p-1.5 rounded-2xl bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)]/50 w-fit">
    <button type="button" onclick={() => activeTab = 'audit'} class="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer {activeTab === 'audit' ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]' : 'text-[var(--md-sys-color-on-surface-variant)]'}">
      <ShieldAlert class="w-3.5 h-3.5" /> Audit Hapus & Void ({auditLogs.length})
    </button>
    <button type="button" onclick={() => activeTab = 'shifts'} class="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer {activeTab === 'shifts' ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]' : 'text-[var(--md-sys-color-on-surface-variant)]'}">
      <Clock class="w-3.5 h-3.5" /> Riwayat Shift Kasir ({shifts.length})
    </button>
  </div>

  <div class="rounded-3xl border border-[var(--md-sys-color-outline-variant)]/40 bg-[var(--md-sys-color-surface)] overflow-hidden shadow-xs">
    <div class="overflow-x-auto">
      {#if loading}
        <p class="py-10 text-center text-xs text-[var(--md-sys-color-on-surface-variant)]">Memuat data...</p>
      {:else if activeTab === 'audit'}
        <table class="w-full text-left text-xs">
          <thead class="bg-[var(--md-sys-color-surface-container-high)]/60 border-b border-[var(--md-sys-color-outline-variant)]/40 text-[11px] font-bold uppercase text-[var(--md-sys-color-on-surface-variant)]">
            <tr>
              <th class="py-3 px-4">Waktu</th>
              <th class="py-3 px-4">Kasir</th>
              <th class="py-3 px-4">Aksi</th>
              <th class="py-3 px-4">Barang / Deskripsi</th>
              <th class="py-3 px-4 text-right">Qty</th>
              <th class="py-3 px-4 text-right">Nilai</th>
              <th class="py-3 px-4">Alasan</th>
              <th class="py-3 px-4 text-center">PIN</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-[var(--md-sys-color-outline-variant)]/30">
            {#each auditLogs as log}
              <tr>
                <td class="py-3 px-4 text-[var(--md-sys-color-on-surface-variant)]">{formatDateTime(log.created_ms)}</td>
                <td class="py-3 px-4 font-bold">{log.kasir_nama}</td>
                <td class="py-3 px-4">
                  <Badge variant={log.tipe_aksi === 'void_keranjang' ? 'danger' : 'warning'} size="sm">{log.tipe_aksi}</Badge>
                </td>
                <td class="py-3 px-4 font-semibold">{log.nama_barang}</td>
                <td class="py-3 px-4 text-right tabular-nums">{formatNumber(log.qty)}</td>
                <td class="py-3 px-4 text-right font-bold tabular-nums">{formatRupiah(log.total_nilai)}</td>
                <td class="py-3 px-4">{log.alasan || '-'}</td>
                <td class="py-3 px-4 text-center">
                  {#if log.supervisor_pin_used}
                    <span class="inline-flex items-center gap-0.5 text-emerald-600 font-bold"><Lock class="w-3 h-3" /> Ya</span>
                  {:else}
                    <span class="text-[var(--md-sys-color-on-surface-variant)]">-</span>
                  {/if}
                </td>
              </tr>
            {:else}
              <tr><td colspan="8" class="py-8 text-center text-[var(--md-sys-color-on-surface-variant)]">Belum ada catatan penghapusan/void.</td></tr>
            {/each}
          </tbody>
        </table>
      {:else}
        <table class="w-full text-left text-xs">
          <thead class="bg-[var(--md-sys-color-surface-container-high)]/60 border-b border-[var(--md-sys-color-outline-variant)]/40 text-[11px] font-bold uppercase text-[var(--md-sys-color-on-surface-variant)]">
            <tr>
              <th class="py-3 px-4">Kasir</th>
              <th class="py-3 px-4">Buka / Tutup</th>
              <th class="py-3 px-4 text-right">Modal Awal</th>
              <th class="py-3 px-4 text-right">Tunai Sistem</th>
              <th class="py-3 px-4 text-right">QRIS + Kartu</th>
              <th class="py-3 px-4 text-right">Uang Fisik</th>
              <th class="py-3 px-4 text-right">Selisih</th>
              <th class="py-3 px-4 text-center">Status</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-[var(--md-sys-color-outline-variant)]/30">
            {#each shifts as s}
              <tr>
                <td class="py-3 px-4 font-bold">{s.full_name} ({s.username})</td>
                <td class="py-3 px-4 text-[11px]">
                  <div>Buka: {formatDateTime(s.opened_ms)}</div>
                  {#if s.closed_ms}<div class="text-[var(--md-sys-color-on-surface-variant)]">Tutup: {formatDateTime(s.closed_ms)}</div>{/if}
                </td>
                <td class="py-3 px-4 text-right tabular-nums">{formatRupiah(s.modal_awal)}</td>
                <td class="py-3 px-4 text-right tabular-nums">{formatRupiah(s.total_tunai_sistem)}</td>
                <td class="py-3 px-4 text-right tabular-nums">{formatRupiah((s.total_qris_sistem || 0) + (s.total_kartu_sistem || 0))}</td>
                <td class="py-3 px-4 text-right font-bold tabular-nums">{s.uang_fisik_akhir !== null ? formatRupiah(s.uang_fisik_akhir) : '-'}</td>
                <td class="py-3 px-4 text-right font-extrabold tabular-nums {s.selisih === 0 ? 'text-emerald-600' : (s.selisih || 0) < 0 ? 'text-rose-600' : 'text-amber-600'}">
                  {s.selisih !== null ? formatRupiah(s.selisih) : '-'}
                </td>
                <td class="py-3 px-4 text-center">
                  <Badge variant={s.status === 'open' ? 'success' : 'secondary'} size="sm">{s.status}</Badge>
                </td>
              </tr>
            {:else}
              <tr><td colspan="8" class="py-8 text-center text-[var(--md-sys-color-on-surface-variant)]">Belum ada riwayat shift.</td></tr>
            {/each}
          </tbody>
        </table>
      {/if}
    </div>
  </div>
</div>
