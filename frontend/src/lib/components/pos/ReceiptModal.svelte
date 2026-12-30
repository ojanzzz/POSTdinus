<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import Modal from '../ui/Modal.svelte';
  import Button from '../ui/Button.svelte';
  import { auth } from '../../stores/auth.svelte';
  import { api } from '../../api/api';
  import { sse } from '../../stores/sse.svelte';
  import { dialog } from '../../stores/dialog.svelte';
  import { renderReceiptHtml, printReceiptFast, autoResizeReceiptIframe, type StoreInfo } from '../../utils/receipt';
  import { Printer, Check, ArrowLeft, RefreshCw, AlertCircle } from 'lucide-svelte';
  import type { ReceiptData } from './PaymentModal.svelte';

  interface Props {
    open?: boolean;
    data?: ReceiptData | null;
    closeLabel?: string;
    isReceiptEnabled?: boolean;
    onclose?: () => void;
  }

  let {
    open = $bindable(false),
    data = null,
    closeLabel = 'Transaksi Baru (Esc)',
    isReceiptEnabled: propReceiptEnabled,
    onclose
  }: Props = $props();

  let strukTemplate = $state<string | null>(null);
  let receiptEnabledState = $state(true);
  let strukCompactMode = $state(false);
  let strukSilentPrint = $state(true);
  let strukPaperWidth = $state<'58mm' | '80mm'>('58mm');
  let strukPrinterName = $state('');

  let isReceiptEnabled = $derived(propReceiptEnabled !== undefined ? propReceiptEnabled : receiptEnabledState);

  let sseUnsub: (() => void) | null = null;

  async function handlePrint() {
    if (!isReceiptEnabled) return;
    const htmlToPrint = receiptHtml;
    const paperWidth = strukPaperWidth;
    const printerName = strukPrinterName;
    handleClose();
    await printReceiptFast(htmlToPrint, { silentPrint: strukSilentPrint, paperWidth, printerName });
  }

  function handleClose() {
    open = false;
    onclose?.();
  }

  function handleKeydown(e: KeyboardEvent) {
    if (!open || dialog.isOpen) return;

    if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      if (isReceiptEnabled) {
        handlePrint();
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      handleClose();
    }
  }

  const storeInfo = $derived<StoreInfo>({
    name: auth.publicInfo?.name?.trim() || auth.publicInfo?.store_name?.trim() || 'EXAMPLE MART',
    desc: auth.publicInfo?.desc?.trim() || auth.publicInfo?.description?.trim() || auth.publicInfo?.store_desc?.trim() || '',
    address: auth.publicInfo?.address?.trim() || auth.publicInfo?.store_address?.trim() || '',
    phone_num: auth.publicInfo?.phone_num?.trim() || auth.publicInfo?.no_phone?.trim() || auth.publicInfo?.store_phone_num?.trim() || '',
    logo: auth.publicInfo?.logo || auth.publicInfo?.store_logo || null,
  });

  const receiptHtml = $derived(
    renderReceiptHtml(strukTemplate, data, storeInfo, {
      compact_mode: strukCompactMode,
      paper_width: strukPaperWidth,
    })
  );

  async function loadStrukTemplate() {
    try {
      const res = await api.get<{
        store_struk?: string | null;
        content?: string | null;
        enabled?: boolean | string | null;
        compact_mode?: boolean | string | null;
        silent_print?: boolean | string | null;
        paper_width?: string | null;
        printer_name?: string | null;
      }>('/api/settings/struk');
      if (res && res.enabled !== undefined && res.enabled !== null) {
        receiptEnabledState = String(res.enabled).toLowerCase() === 'true' || res.enabled === true;
      }
      if (res?.compact_mode !== undefined && res.compact_mode !== null) {
        strukCompactMode = String(res.compact_mode).toLowerCase() === 'true' || res.compact_mode === true;
      }
      if (res?.silent_print !== undefined && res.silent_print !== null) {
        strukSilentPrint = String(res.silent_print).toLowerCase() === 'true' || res.silent_print === true;
      }
      if (res?.paper_width === '80mm' || res?.paper_width === '58mm') {
        strukPaperWidth = res.paper_width;
      }
      if (typeof res?.printer_name === 'string') {
        strukPrinterName = res.printer_name;
      }
      const val = res?.store_struk ?? res?.content;
      if (val && val.trim()) {
        strukTemplate = val;
      }
    } catch {
      // use default template
    }
  }

  onMount(() => {
    loadStrukTemplate();
    auth.fetchPublicInfo();

    sseUnsub = sse.subscribe((event) => {
      if (event?.code === 'UPDATE_STRUK_SETTING') {
        if (event?.data?.enabled !== undefined) {
          receiptEnabledState = String(event.data.enabled).toLowerCase() === 'true' || event.data.enabled === true;
        }
        if (event?.data?.content) {
          strukTemplate = event.data.content;
        }
        if (event?.data?.compact_mode !== undefined) {
          strukCompactMode = String(event.data.compact_mode).toLowerCase() === 'true' || event.data.compact_mode === true;
        }
        if (event?.data?.silent_print !== undefined) {
          strukSilentPrint = String(event.data.silent_print).toLowerCase() === 'true' || event.data.silent_print === true;
        }
        if (event?.data?.paper_width === '80mm' || event?.data?.paper_width === '58mm') {
          strukPaperWidth = event.data.paper_width;
        }
        if (typeof event?.data?.printer_name === 'string') {
          strukPrinterName = event.data.printer_name;
        }
      }
    });
  });

  onDestroy(() => {
    if (sseUnsub) sseUnsub();
  });

  $effect(() => {
    if (open) {
      loadStrukTemplate();
      auth.fetchPublicInfo();
    }
  });
</script>

<svelte:window onkeydown={handleKeydown} />

<Modal
  bind:open
  title={data?.isReprint ? 'Cetak Ulang Struk [COPY / CETAK ULANG]' : 'Struk Penjualan'}
  size="md"
  enterConfirm={false}
>
  <div class="space-y-4">
    {#if !isReceiptEnabled}
      <div class="flex items-center gap-2 p-3 text-xs rounded-lg border border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300">
        <AlertCircle class="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
        <span>Fitur cetak struk dinonaktifkan di Pengaturan. Tombol cetak struk dinonaktifkan.</span>
      </div>
    {/if}

    <!-- Receipt Thermal Paper Container via Isolated Iframe -->
    <div class="bg-[var(--bg-subtle)] p-2 sm:p-4 rounded-lg border border-neutral-200 dark:border-neutral-800 flex justify-center overflow-x-auto">
      <div
        class="bg-white rounded shadow-sm border border-neutral-300 dark:border-neutral-700 overflow-hidden w-full transition-all duration-150 {strukPaperWidth === '80mm' ? 'max-w-[340px]' : 'max-w-[260px]'}"
      >
        <!-- Render Dynamic HTML Receipt Content in Isolated Iframe -->
        <iframe
          title="Struk Penjualan"
          srcdoc={receiptHtml}
          class="w-full min-h-[320px] h-[480px] border-0 bg-white block"
          sandbox="allow-same-origin"
          onload={(e) => autoResizeReceiptIframe(e.currentTarget as HTMLIFrameElement, 300, 1400)}
        ></iframe>
      </div>
    </div>
  </div>

  {#snippet footer()}
    <Button variant="secondary" size="sm" onclick={handleClose}>
      {#if closeLabel.includes('Transaksi')}
        <RefreshCw class="w-3.5 h-3.5" />
      {:else}
        <ArrowLeft class="w-3.5 h-3.5" />
      {/if}
      <span>{closeLabel}</span>
    </Button>
    <Button
      variant="primary"
      size="sm"
      disabled={!isReceiptEnabled}
      onclick={handlePrint}
      title={isReceiptEnabled ? 'Cetak Struk (Enter)' : 'Fitur cetak struk dinonaktifkan di Pengaturan'}
    >
      <Printer class="w-3.5 h-3.5" />
      <span>Cetak Struk (Enter)</span>
    </Button>
  {/snippet}
</Modal>
