<svelte:head>
    <title>POSTdinus | Purchase Order (PO)</title>
</svelte:head>

<script lang="ts">
  import { onMount } from 'svelte';
  import { api } from '../../api/api';
  import { toast } from '../../stores/toast.svelte';
  import { formatNumber } from '../../utils/format';
  import Button from '../../components/ui/Button.svelte';
  import Modal from '../../components/ui/Modal.svelte';
  import Badge from '../../components/ui/Badge.svelte';
  import { ClipboardList, Plus, PackageCheck, Printer, Trash2, XCircle } from 'lucide-svelte';

  let pos = $state<any[]>([]);
  let suppliers = $state<any[]>([]);
  let products = $state<any[]>([]);
  let loading = $state(true);

  // Create PO state
  let createOpen = $state(false);
  let supplierId = $state('');
  let metodeBayar = $state<'tunai' | 'tempo'>('tunai');
  let jatuhTempo = $state('');
  let catatan = $state('');
  let poItems = $state<Array<{ barang_id: string; qty_pesan: number; harga_beli_rp: number; satuan: string }>>([
    { barang_id: '', qty_pesan: 1, harga_beli_rp: 0, satuan: 'pcs' }
  ]);
  let saving = $state(false);

  // Receive PO state
  let receiveOpen = $state(false);
  let activePo = $state<any>(null);
  let receiveQtyMap = $state<Record<number, number>>({});
  let receiveFaktur = $state('');
  let receiving = $state(false);

  async function loadAll() {
    loading = true;
    try {
      const [poRes, supRes, brgRes] = await Promise.all([
        api.get<any[]>('/api/purchase_order'),
        api.get<any[]>('/api/supplier'),
        api.get<any[]>('/api/barang'),
      ]);
      pos = Array.isArray(poRes) ? poRes : [];
      suppliers = Array.isArray(supRes) ? supRes : [];
      products = Array.isArray(brgRes) ? brgRes : [];
    } catch {
      toast.error('Gagal memuat data Purchase Order.');
    } finally {
      loading = false;
    }
  }

  onMount(loadAll);

  function addRow() {
    poItems = [...poItems, { barang_id: '', qty_pesan: 1, harga_beli_rp: 0, satuan: 'pcs' }];
  }

  function removeRow(idx: number) {
    if (poItems.length <= 1) return;
    poItems = poItems.filter((_, i) => i !== idx);
  }

  function onSelectProduct(idx: number, bid: string) {
    const prod = products.find((p) => String(p.id) === bid);
    poItems[idx].barang_id = bid;
    if (prod) {
      poItems[idx].harga_beli_rp = Math.round(Number(prod.harga_modal || 0) / 100);
      poItems[idx].satuan = prod.satuan || 'pcs';
    }
  }

  async function submitCreate() {
    if (!supplierId) {
      toast.warning('Pilih supplier terlebih dahulu.');
      return;
    }
    const validItems = poItems
      .filter((it) => it.barang_id && it.qty_pesan > 0)
      .map((it) => ({
        barang_id: Number(it.barang_id),
        qty_pesan: Number(it.qty_pesan),
        harga_beli: Math.round(Number(it.harga_beli_rp) * 100),
        satuan: it.satuan || 'pcs',
      }));
    if (validItems.length === 0) {
      toast.warning('Tambahkan minimal 1 barang.');
      return;
    }
    saving = true;
    try {
      await api.post('/api/purchase_order', {
        action: 'create',
        supplier_id: Number(supplierId),
        metode_bayar: metodeBayar,
        jatuh_tempo: metodeBayar === 'tempo' ? jatuhTempo : null,
        catatan,
        items: validItems,
      });
      toast.success('Purchase Order berhasil dibuat.');
      createOpen = false;
      poItems = [{ barang_id: '', qty_pesan: 1, harga_beli_rp: 0, satuan: 'pcs' }];
      catatan = '';
      await loadAll();
    } catch (e: any) {
      toast.error(e?.message || 'Gagal membuat PO.');
    } finally {
      saving = false;
    }
  }

  function openReceive(po: any) {
    activePo = po;
    receiveFaktur = '';
    const map: Record<number, number> = {};
    for (const it of po.items || []) {
      const sisa = Math.max(0, Number(it.qty_pesan) - Number(it.qty_diterima));
      map[Number(it.id)] = sisa;
    }
    receiveQtyMap = map;
    receiveOpen = true;
  }

  async function submitReceive() {
    if (!activePo) return;
    const items = Object.entries(receiveQtyMap)
      .map(([id, qty_terima]) => ({ id: Number(id), qty_terima: Number(qty_terima) }))
      .filter((x) => x.qty_terima > 0);
    if (items.length === 0) {
      toast.warning('Masukkan jumlah barang yang diterima.');
      return;
    }
    receiving = true;
    try {
      await api.post('/api/purchase_order', {
        action: 'receive',
        po_id: activePo.id,
        no_faktur: receiveFaktur,
        items,
      });
      toast.success('Penerimaan barang dicatat & stok otomatis bertambah.');
      receiveOpen = false;
      await loadAll();
    } catch (e: any) {
      toast.error(e?.message || 'Gagal memproses penerimaan.');
    } finally {
      receiving = false;
    }
  }

  async function cancelPo(poId: number) {
    try {
      await api.post('/api/purchase_order', { action: 'cancel', po_id: poId });
      toast.info('PO dibatalkan.');
      await loadAll();
    } catch {
      toast.error('Gagal membatalkan PO.');
    }
  }

  function printPo(po: any) {
    const win = window.open('', '_blank', 'width=800,height=650');
    if (!win) return;
    const rowsHtml = (po.items || [])
      .map(
        (it: any, i: number) =>
          `<tr><td style="padding:6px;border:1px solid #ddd;">${i + 1}</td><td style="padding:6px;border:1px solid #ddd;">${it.nama_barang}</td><td style="padding:6px;border:1px solid #ddd;">${it.qty_pesan} ${it.satuan}</td><td style="padding:6px;border:1px solid #ddd;text-align:right;">Rp ${formatNumber(it.harga_beli / 100)}</td></tr>`
      )
      .join('');
    win.document.write(`
      <html><head><title>PO ${po.no_po}</title></head><body style="font-family:sans-serif;padding:24px;">
      <h2>PURCHASE ORDER: ${po.no_po}</h2>
      <p><b>Supplier:</b> ${po.nama_supplier || '-'}<br/><b>Metode Bayar:</b> ${po.metode_bayar.toUpperCase()}<br/><b>Status:</b> ${po.status.toUpperCase()}</p>
      <table style="width:100%;border-collapse:collapse;margin-top:12px;">
        <thead><tr><th style="padding:6px;border:1px solid #ddd;">No</th><th style="padding:6px;border:1px solid #ddd;">Barang</th><th style="padding:6px;border:1px solid #ddd;">Qty Pesan</th><th style="padding:6px;border:1px solid #ddd;">Harga Beli</th></tr></thead>
        <tbody>${rowsHtml}</tbody>
      </table>
      <h3 style="text-align:right;margin-top:16px;">Total Estimasi: Rp ${formatNumber(po.total_estimasi / 100)}</h3>
      </body></html>
    `);
    win.document.close();
    win.focus();
    win.print();
  }
</script>

<div class="space-y-6">
  <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
    <div>
      <h1 class="text-2xl font-bold text-[var(--text-primary)] flex items-center gap-2">
        <ClipboardList class="w-6 h-6 text-[var(--accent-primary)]" />
        Purchase Order (PO)
      </h1>
      <p class="text-sm text-[var(--text-muted)]">Buat pesanan ke supplier, cetak PO, dan catat penerimaan barang parsial/penuh.</p>
    </div>
    <Button onclick={() => (createOpen = true)}>
      <Plus class="w-4 h-4 mr-1.5" /> Buat PO Baru
    </Button>
  </div>

  <div class="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl overflow-hidden">
    {#if loading}
      <div class="p-8 text-center text-sm text-[var(--text-muted)]">Memuat Purchase Order...</div>
    {:else if pos.length === 0}
      <div class="p-10 text-center text-sm text-[var(--text-muted)]">Belum ada Purchase Order. Klik "Buat PO Baru" untuk memulai.</div>
    {:else}
      <div class="overflow-x-auto">
        <table class="w-full text-sm text-left">
          <thead class="bg-[var(--bg-muted)]/50 text-xs uppercase text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
            <tr>
              <th class="px-4 py-3">No. PO</th>
              <th class="px-4 py-3">Supplier</th>
              <th class="px-4 py-3">Item</th>
              <th class="px-4 py-3">Metode</th>
              <th class="px-4 py-3 text-right">Estimasi</th>
              <th class="px-4 py-3">Status</th>
              <th class="px-4 py-3 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-[var(--border-subtle)]">
            {#each pos as po}
              <tr class="hover:bg-[var(--bg-muted)]/30">
                <td class="px-4 py-3 font-mono font-semibold">{po.no_po}</td>
                <td class="px-4 py-3">{po.nama_supplier || '-'}</td>
                <td class="px-4 py-3 text-xs text-[var(--text-muted)]">{(po.items || []).length} item</td>
                <td class="px-4 py-3 uppercase text-xs">{po.metode_bayar}</td>
                <td class="px-4 py-3 text-right font-semibold">Rp {formatNumber(po.total_estimasi / 100)}</td>
                <td class="px-4 py-3">
                  <Badge variant={po.status === 'diterima' ? 'success' : po.status === 'sebagian' ? 'warning' : po.status === 'batal' ? 'danger' : 'info'}>
                    {po.status}
                  </Badge>
                </td>
                <td class="px-4 py-3 text-right">
                  <div class="inline-flex items-center gap-1.5">
                    {#if po.status === 'dipesan' || po.status === 'sebagian'}
                      <Button size="sm" variant="primary" onclick={() => openReceive(po)}>
                        <PackageCheck class="w-3.5 h-3.5 mr-1" /> Terima
                      </Button>
                    {/if}
                    <Button size="sm" variant="secondary" onclick={() => printPo(po)}>
                      <Printer class="w-3.5 h-3.5" />
                    </Button>
                    {#if po.status === 'dipesan'}
                      <Button size="sm" variant="danger" onclick={() => cancelPo(po.id)}>
                        <XCircle class="w-3.5 h-3.5" />
                      </Button>
                    {/if}
                  </div>
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}
  </div>
</div>

<!-- Modal Buat PO -->
<Modal bind:open={createOpen} title="Buat Purchase Order Baru" size="lg">
  <div class="space-y-4">
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <div>
        <label class="block text-xs font-medium mb-1">Supplier</label>
        <select bind:value={supplierId} class="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm">
          <option value="">-- Pilih Supplier --</option>
          {#each suppliers as sup}
            <option value={String(sup.id)}>{sup.nama_supplier}</option>
          {/each}
        </select>
      </div>
      <div>
        <label class="block text-xs font-medium mb-1">Metode Pembayaran</label>
        <select bind:value={metodeBayar} class="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm">
          <option value="tunai">Tunai / COD</option>
          <option value="tempo">Tempo (Hutang Supplier)</option>
        </select>
      </div>
    </div>

    {#if metodeBayar === 'tempo'}
      <div>
        <label class="block text-xs font-medium mb-1">Jatuh Tempo</label>
        <input type="date" bind:value={jatuhTempo} class="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm" />
      </div>
    {/if}

    <div class="space-y-2">
      <div class="flex items-center justify-between">
        <span class="text-xs font-semibold uppercase text-[var(--text-muted)]">Item Pesanan</span>
        <Button size="sm" variant="secondary" onclick={addRow}><Plus class="w-3.5 h-3.5 mr-1" /> Tambah Baris</Button>
      </div>
      {#each poItems as item, idx}
        <div class="grid grid-cols-12 gap-2 items-center">
          <select
            value={item.barang_id}
            onchange={(e) => onSelectProduct(idx, (e.currentTarget as HTMLSelectElement).value)}
            class="col-span-6 px-2.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-xs"
          >
            <option value="">-- Pilih Barang --</option>
            {#each products as p}
              <option value={String(p.id)}>{p.nama_barang} ({p.satuan})</option>
            {/each}
          </select>
          <input type="number" step="0.1" min="0.1" bind:value={item.qty_pesan} placeholder="Qty" class="col-span-2 px-2.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-xs" />
          <input type="number" min="0" bind:value={item.harga_beli_rp} placeholder="Harga Beli (Rp)" class="col-span-3 px-2.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-xs" />
          <button type="button" onclick={() => removeRow(idx)} class="col-span-1 text-rose-500 flex justify-center">
            <Trash2 class="w-4 h-4" />
          </button>
        </div>
      {/each}
    </div>

    <div>
      <label class="block text-xs font-medium mb-1">Catatan</label>
      <input type="text" bind:value={catatan} placeholder="Opsional..." class="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm" />
    </div>

    <div class="flex justify-end gap-2 pt-2">
      <Button variant="secondary" onclick={() => (createOpen = false)}>Batal</Button>
      <Button onclick={submitCreate} disabled={saving}>{saving ? 'Menyimpan...' : 'Simpan PO'}</Button>
    </div>
  </div>
</Modal>

<!-- Modal Receiving PO -->
<Modal bind:open={receiveOpen} title={`Penerimaan Barang - ${activePo?.no_po || ''}`} size="lg">
  {#if activePo}
    <div class="space-y-4">
      <div>
        <label class="block text-xs font-medium mb-1">No. Faktur / Surat Jalan Supplier</label>
        <input type="text" bind:value={receiveFaktur} placeholder="Contoh: INV-2026-001" class="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm" />
      </div>
      <div class="space-y-2 max-h-72 overflow-y-auto">
        {#each activePo.items || [] as it}
          {@const sisa = Math.max(0, Number(it.qty_pesan) - Number(it.qty_diterima))}
          <div class="p-3 rounded-xl border border-[var(--border-subtle)] flex items-center justify-between gap-3">
            <div>
              <div class="font-semibold text-sm">{it.nama_barang}</div>
              <div class="text-xs text-[var(--text-muted)]">Pesan: {it.qty_pesan} {it.satuan} • Sudah terima: {it.qty_diterima} • Sisa: {sisa}</div>
            </div>
            <input
              type="number"
              min="0"
              max={sisa}
              step="0.1"
              bind:value={receiveQtyMap[it.id]}
              disabled={sisa <= 0}
              class="w-24 px-2.5 py-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm text-right"
            />
          </div>
        {/each}
      </div>
      <div class="flex justify-end gap-2 pt-2">
        <Button variant="secondary" onclick={() => (receiveOpen = false)}>Batal</Button>
        <Button onclick={submitReceive} disabled={receiving}>{receiving ? 'Memproses...' : 'Konfirmasi Terima Stok'}</Button>
      </div>
    </div>
  {/if}
</Modal>
