<svelte:head>
    <title>POSTdinus | Daftar Barang</title>
</svelte:head>

<script lang="ts">
  import { onMount, onDestroy, tick } from 'svelte';
  import { api } from '../../api/api';
  import { auth, Permissions } from '../../stores/auth.svelte';
  import { router } from '../../stores/router.svelte';
  import { toast } from '../../stores/toast.svelte';
  import { confirmDialog } from '../../stores/dialog.svelte';
  import { sse } from '../../stores/sse.svelte';
  import Button from '../../components/ui/Button.svelte';
  import Input from '../../components/ui/Input.svelte';
  import Select from '../../components/ui/Select.svelte';
  import Modal from '../../components/ui/Modal.svelte';
  import Badge from '../../components/ui/Badge.svelte';
  import Skeleton from '../../components/ui/Skeleton.svelte';
  import TablePagination from '../../components/ui/TablePagination.svelte';
  import {
    formatRupiah,
    formatRupiahInput,
    formatIDR,
    parseIDR,
    formatNumber,
    parseNumber,
    formatThousandSeparator,
    formatDateTime
  } from '../../utils/format';
  import {
    Package,
    Plus,
    Search,
    Filter,
    RefreshCw,
    History,
    Pencil,
    Trash2,
    Barcode,
    AlertTriangle,
    Tag,
    Boxes,
    DollarSign,
    TrendingUp,
    Sparkles,
    ArrowUpDown,
    ArrowUp,
    ArrowDown,
    CheckCircle2,
    Camera,
    Volume2,
    Check,
    Printer,
    Download,
    Upload,
    FileSpreadsheet
  } from 'lucide-svelte';

  export interface BarangItem {
    id: number;
    nama_barang: string;
    stok_barang: number;
    kategori_barang_id: number;
    harga_modal: number;
    harga_jual: number;
    barcode_barang: string | null;
    satuan?: string;
    is_timbangan?: number;
    stok_minimum?: number;
    expired_date?: string | null;
    harga_grosir_json?: string | null;
    berat?: number;
    barang_jasa?: number;
    diskon?: number;
    type_diskon?: number;
    jenis_harga?: string;
    letak_rak?: string | null;
    keterangan?: string | null;
    tampil_di_toko?: number;
    external_id?: string | null;
    multi_satuan?: Array<{ id: number; nama_satuan: string; konversi: number; barcode?: string | null; harga_jual: number }>;
    created_ms: number;
    modified_ms: number;
    nama_kategori?: string;
  }

  const canSeeProfit = $derived(
    auth.can(Permissions.ADMINISTRATOR) || auth.can(Permissions.MANAGE_PEMBUKUAN)
  );

  export interface KategoriItem {
    id: number;
    nama_kategori: string;
  }

  // State
  let barangList = $state<BarangItem[]>([]);
  let kategoriList = $state<KategoriItem[]>([]);
  let loading = $state(true);
  let isSubmitting = $state(false);

  // Filters & Search
  let searchQuery = $state('');
  let suggestItems = $state<any[]>([]);
  let showSuggest = $state(false);
  let suggestTimer: any = null;

  function onSearchInputSuggest(val: string) {
    clearTimeout(suggestTimer);
    const q = val.trim();
    if (!q) {
      suggestItems = [];
      showSuggest = false;
      return;
    }
    suggestTimer = setTimeout(async () => {
      try {
        const res = await api.get<any[]>(`/api/cari_barang?barang=${encodeURIComponent(q)}&limit=8`);
        suggestItems = Array.isArray(res) ? res : [];
        showSuggest = suggestItems.length > 0;
      } catch {
        suggestItems = [];
        showSuggest = false;
      }
    }, 180);
  }

  // Kartu Stok Modal
  let kartuStokOpen = $state(false);
  let kartuStokLoading = $state(false);
  let kartuStokData = $state<{ barang: any; ledger: any[] } | null>(null);

  async function openKartuStok(item: any) {
    kartuStokOpen = true;
    kartuStokLoading = true;
    kartuStokData = null;
    try {
      kartuStokData = await api.get(`/api/kartu_stok?barang_id=${item.id}`);
    } catch {
      toast.error('Gagal memuat kartu stok.');
      kartuStokOpen = false;
    } finally {
      kartuStokLoading = false;
    }
  }
  let selectedKategori = $state<number | 'all'>('all');
  let selectedStokStatus = $state<'all' | 'safe' | 'low' | 'out'>('all');
  let sortBy = $state<
    | 'nama_asc'
    | 'nama_desc'
    | 'stok_asc'
    | 'stok_desc'
    | 'margin_desc'
    | 'margin_asc'
    | 'recent'
    | 'harga_modal_asc'
    | 'harga_modal_desc'
    | 'harga_jual_asc'
    | 'harga_jual_desc'
    | 'barcode_asc'
    | 'barcode_desc'
    | 'kategori_asc'
    | 'kategori_desc'
  >('nama_asc');

  // Modal State
  let isModalOpen = $state(false);
  let isEditing = $state(false);
  let editingId = $state<number | null>(null);

  // Form Fields
  let formNama = $state('');
  let formBarcode = $state('');
  let formKategoriId = $state<number>(1);
  let formStok = $state<number | string>('');
  let formModal = $state<string>('');
  let formJual = $state<string>('');
  let formPersen = $state<string>('20,00');
  let formSatuan = $state<string>('pcs');
  let formIsTimbangan = $state<boolean>(false);
  let formStokMinimum = $state<number>(5);
  let formExpiredDate = $state<string>('');
  let formGrosirTiers = $state<Array<{ min_qty: number; harga_rp: number }>>([]);
  let formMultiSatuan = $state<Array<{ id?: number; nama_satuan: string; konversi: number; barcode: string; harga_jual_rp: number }>>([]);
  let newMsNama = $state('ons');
  let newMsKonversi = $state(100);
  let newMsBarcode = $state('');
  let newMsHargaRp = $state(0);

  // Kasir Pintar Compatible Fields
  let formBerat = $state<number>(0);
  let formBarangJasa = $state<number>(0);
  let formDiskon = $state<number>(0);
  let formTypeDiskon = $state<number>(0);
  let formJenisHarga = $state<string>('default');
  let formLetakRak = $state<string>('');
  let formKeterangan = $state<string>('');
  let formTampilDiToko = $state<number>(0);
  let formExternalId = $state<string>('');

  // Export / Import Modal State
  let exportImportOpen = $state(false);
  let importMode = $state<'upsert' | 'skip' | 'update'>('upsert');
  let importRows = $state<Record<string, any>[]>([]);
  let importFileName = $state('');
  let importLoading = $state(false);
  let importResult = $state<{ inserted: number; updated: number; skipped: number; categoriesCreated: number; total: number; errors: Array<{ row: number; name: string; error: string }> } | null>(null);

  function parseCsvText(src: string): Record<string, string>[] {
    let text = src.replace(/^\uFEFF/, '');
    if (text.startsWith('\\uFEFF')) text = text.slice(6);
    if (!text.includes('\n') && text.includes('\\r\\n')) {
      text = text.replaceAll('\\r\\n', '\n');
    }
    const rows: string[][] = [];
    let row: string[] = [];
    let field = '';
    let inQuotes = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (inQuotes) {
        if (ch === '"' && text[i + 1] === '"') {
          field += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          field += ch;
        }
      } else {
        if (ch === '"') {
          inQuotes = true;
        } else if (ch === ',' || (ch === ';' && rows.length === 0 && !text.includes(','))) {
          row.push(field);
          field = '';
        } else if (ch === '\n') {
          row.push(field);
          rows.push(row);
          row = [];
          field = '';
        } else if (ch !== '\r') {
          field += ch;
        }
      }
    }
    if (field.length > 0 || row.length > 0) {
      row.push(field);
      rows.push(row);
    }
    const nonEmpty = rows.filter((r) => r.some((c) => c.trim().length > 0));
    if (nonEmpty.length < 2) return [];
    const headers = nonEmpty[0].map((h) => h.trim().toLowerCase());
    return nonEmpty.slice(1).map((r) => {
      const obj: Record<string, string> = {};
      for (let i = 0; i < headers.length; i++) {
        obj[headers[i]] = (r[i] ?? '').trim();
      }
      return obj;
    });
  }

  async function handleExportData(format: 'csv' | 'json') {
    try {
      const res = await fetch(`/api/barang_export?format=${format}`, {
        credentials: 'include',
        headers: { token: localStorage.getItem('token') || '' },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const stamp = new Date().toISOString().slice(0, 10);
      a.download = `postdinus_produk_${stamp}.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success(`Data produk berhasil diekspor (${format.toUpperCase()}).`);
    } catch (err: any) {
      toast.error('Gagal mengekspor data: ' + (err?.message || ''));
    }
  }

  function handleDownloadTemplate() {
    const header = 'kode_barang,nama_barang,kategori,stok,stok_minimum,satuan,harga_beli,harga_jual,berat,barang_jasa,diskon,type_diskon,jenis_harga,letak_rak,expired_date,is_timbangan,tampil_di_toko,keterangan';
    const sample = '8991234567890,Contoh Produk A,minuman,20,5,pcs,10000,12500,250,0,0,0,default,Rak A1,,0,0,Catatan produk';
    const csv = '\uFEFF' + header + '\r\n' + sample + '\r\n';
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'template_import_postdinus.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  async function handleImportFileChange(e: Event) {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    importResult = null;
    if (!file) {
      importRows = [];
      importFileName = '';
      return;
    }
    importFileName = file.name;
    try {
      const text = await file.text();
      let parsed: Record<string, any>[] = [];
      if (file.name.toLowerCase().endsWith('.json') || text.trim().startsWith('[')) {
        const json = JSON.parse(text);
        parsed = Array.isArray(json) ? json : (Array.isArray(json?.data) ? json.data : []);
      } else {
        parsed = parseCsvText(text);
      }
      if (parsed.length === 0) {
        toast.warning('File kosong atau format kolom tidak dikenali.');
      }
      importRows = parsed;
    } catch (err: any) {
      importRows = [];
      toast.error('Gagal membaca file: ' + (err?.message || ''));
    }
  }

  async function handleExecuteImport() {
    if (importRows.length === 0) {
      toast.warning('Pilih file CSV/JSON yang valid terlebih dahulu.');
      return;
    }
    importLoading = true;
    importResult = null;
    try {
      const res = await api.post<any>('/api/barang_import', {
        rows: importRows,
        mode: importMode,
        price_unit: 'rupiah',
      });
      importResult = res;
      toast.success(`Impor selesai: ${res.inserted} baru, ${res.updated} diperbarui, ${res.skipped} dilewati.`);
      await loadData();
    } catch (err: any) {
      toast.error('Gagal mengimpor data: ' + (err?.message || ''));
    } finally {
      importLoading = false;
    }
  }

  // Bulk Label / Barcode Printing State
  let selectedIds = $state<number[]>([]);
  let printLabelModalOpen = $state(false);
  let printLabelMode = $state<'pricetag' | 'barcode'>('pricetag');

  function toggleSelect(id: number) {
    if (selectedIds.includes(id)) selectedIds = selectedIds.filter((x) => x !== id);
    else selectedIds = [...selectedIds, id];
  }

  function toggleSelectAll() {
    const pageIds = paginatedBarang.map((b) => b.id);
    const allSelected = pageIds.length > 0 && pageIds.every((id) => selectedIds.includes(id));
    if (allSelected) {
      selectedIds = selectedIds.filter((id) => !pageIds.includes(id));
    } else {
      selectedIds = Array.from(new Set([...selectedIds, ...pageIds]));
    }
  }

  function printSelectedLabels(mode: 'pricetag' | 'barcode') {
    if (selectedIds.length === 0) {
      toast.warning('Pilih minimal 1 barang dengan mencentang kotak di tabel.');
      return;
    }
    printLabelMode = mode;
    printLabelModalOpen = true;
  }

  function executePrintLabels() {
    const items = barangList.filter((b) => selectedIds.includes(b.id));
    const cards = items.map((item) => {
      const unitLabel = item.satuan ? `/${item.satuan}` : '/pcs';
      if (printLabelMode === 'pricetag') {
        return `<div style="border: 1.5px solid #111; border-radius: 6px; padding: 10px; display: flex; flex-direction: column; justify-content: space-between; page-break-inside: avoid;">
          <div style="font-size: 11px; font-weight: 700; line-height: 1.2; margin-bottom: 6px;">${item.nama_barang}</div>
          <div style="font-size: 18px; font-weight: 900; color: #000;">${formatRupiah(item.harga_jual)} <span style="font-size: 10px; font-weight: 600;">${unitLabel}</span></div>
          <div style="font-size: 9px; font-family: monospace; color: #555; margin-top: 4px;">${item.barcode_barang || 'NO-BARCODE'}</div>
        </div>`;
      } else {
        return `<div style="border: 1px dashed #666; border-radius: 4px; padding: 8px; text-align: center; page-break-inside: avoid;">
          <div style="font-size: 10px; font-weight: 700; margin-bottom: 4px;">${item.nama_barang}</div>
          <div style="font-size: 16px; font-family: monospace; letter-spacing: 2px; font-weight: 700; border-top: 2px solid #000; border-bottom: 2px solid #000; padding: 4px 0; margin: 4px 0;">${item.barcode_barang || `SKU-${item.id}`}</div>
          <div style="font-size: 11px; font-weight: 800;">${formatRupiah(item.harga_jual)} ${unitLabel}</div>
        </div>`;
      }
    }).join('');

    const win = window.open('', '_blank', 'width=800,height=600');
    if (win) {
      win.document.write(`<!DOCTYPE html><html><head><title>Cetak Label</title><style>body{font-family:sans-serif;padding:12px;} .grid{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;} @media print{body{padding:0;}}</style></head><body><div class="grid">${cards}</div><script>window.onload=()=>{window.print();}<\/script></body></html>`);
      win.document.close();
    }
  }

  let formErrorMessage = $state<string | null>(null);
  let fieldErrors = $state<Record<string, string>>({});

  // parseIDR membaca nilai dalam sen (integer)
  const previewModal = $derived(parseIDR(formModal));
  const previewJual = $derived(parseIDR(formJual));
  const previewLaba = $derived(previewJual - previewModal);
  const previewPct = $derived(previewModal > 0 ? ((previewLaba / previewModal) * 100).toFixed(2).replace('.', ',') : '0,00');

  // Inline Category Creation
  let isCreatingKategori = $state(false);
  let newKategoriName = $state('');
  let newKategoriError = $state<string | null>(null);

  // Pagination
  let currentPage = $state(1);
  let pageSize = $state(10);

  async function loadData() {
    loading = true;
    try {
      const [barangData, kategoriData] = await Promise.all([
        api.get<BarangItem[]>('/api/barang'),
        api.get<KategoriItem[]>('/api/kategori_barang'),
      ]);
      barangList = Array.isArray(barangData) ? barangData : [];
      kategoriList = Array.isArray(kategoriData) ? kategoriData : [];
      if (kategoriList.length > 0 && !formKategoriId) {
        formKategoriId = kategoriList[0].id;
      }
    } catch (err: any) {
      toast.error('Gagal memuat inventaris barang: ' + (err.message || ''));
    } finally {
      loading = false;
    }
  }

  // Reactive price & margin calculations

  // Ketika harga modal diinput: set harga_jual = harga_modal, reset persen ke 0,00
  function handleModalInput() {
    clearFieldError('harga_modal');
    if (!formModal) {
      formJual = '';
      formPersen = '0,00';
      return;
    }
    formJual = formModal;
    formPersen = '0,00';
  }

  // Ketika harga jual diinput: hitung persen dari selisih
  function handleJualInput() {
    clearFieldError('harga_jual');
    if (!canSeeProfit) return;
    if (!formModal) {
      formJual = '';
      toast.error('Harga modal harus dimasukkan terlebih dahulu.');
      return;
    }
    // parseIDR → nilai dalam sen
    const modalNum = parseIDR(formModal);
    const jualNum = parseIDR(formJual);
    if (modalNum > 0) {
      const persen = ((jualNum - modalNum) / modalNum) * 100;
      formPersen = formatPercentage(persen);
    }
  }

  function handlePersenKeydown(e: KeyboardEvent) {
    if (
      e.key === 'Tab' || e.key === 'Enter' || e.key === 'Escape' ||
      e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown' ||
      e.key === 'Home' || e.key === 'End' || e.key === 'Backspace' || e.key === 'Delete' ||
      e.ctrlKey || e.metaKey
    ) return;

    if (/^[0-9]$/.test(e.key)) return;

    if ((e.key === ',' || e.key === '.') && !formPersen.includes(',') && !formPersen.includes('.')) return;

    e.preventDefault();
  }

  function handlePersenBlur() {
    if (formPersen.trim()) {
      formPersen = formatPercentage(parsePercentage(formPersen));
    }
  }

  // Ketika persen diinput: filter karakter non-angka/desimal, lalu hitung harga_jual
  function handlePersenInput(val: string) {
    // Izinkan hanya digit dan satu tanda desimal (, atau .)
    let cleaned = val.replace(/[^\d.,]/g, '');

    // Normalisasi: ganti titik desimal jadi koma, cegah lebih dari satu tanda desimal
    const parts = cleaned.split(/[,.]/);
    if (parts.length > 2) {
      cleaned = parts[0] + ',' + parts.slice(1).join('');
    } else if (cleaned.includes('.')) {
      cleaned = cleaned.replace('.', ',');
    }

    formPersen = cleaned;

    // parseIDR → nilai dalam sen
    const modalNum = parseIDR(formModal);
    if (modalNum <= 0) {
      formPersen = '0,00';
      toast.error('Harga modal harus dimasukkan terlebih dahulu.');
      return;
    }

    const persenNum = parsePercentage(formPersen);
    if (isNaN(persenNum)) return;

    // Hitung harga jual dalam sen untuk formatIDR
    const calculatedJualSen = Math.round(modalNum + (modalNum * (persenNum / 100)));
    formJual = formatIDR(calculatedJualSen);
  }

  function calculateSellingPrice() {
    // Helper: hitung harga jual dari persen yang ada
    const modalNum = parseIDR(formModal);
    const persenNum = parsePercentage(formPersen);
    if (modalNum > 0) {
      const calculatedJualSen = Math.round(modalNum + (modalNum * (persenNum / 100)));
      formJual = formatIDR(calculatedJualSen);
    }
  }

  function parsePercentage(value: string): number {
    if (!value) return 0;
    const normalized = value.replace(',', '.');
    const parsed = Number(normalized);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  function formatPercentage(value: number): string {
    if (!Number.isFinite(value)) return '0,00';
    return value.toFixed(2).replace('.', ',');
  }

  function clearFieldError(field: string) {
    if (fieldErrors[field]) {
      const next = { ...fieldErrors };
      delete next[field];
      fieldErrors = next;
    }
  }

  function setFieldError(field: string, message: string) {
    fieldErrors = { ...fieldErrors, [field]: message };
  }

  // Barcode Scanner Integration
  let barcodeBuffer = '';
  let lastKeyTime = 0;
  let barcodeScanSuccess = $state(false);

  // Camera Scanner Modal State
  let isCameraModalOpen = $state(false);
  let videoStream = $state<MediaStream | null>(null);
  let videoElement = $state<HTMLVideoElement | null>(null);
  let cameraErrorMessage = $state<string | null>(null);
  let scanAnimationId = 0;

  function playScanBeep() {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1760, ctx.currentTime);
      gain.gain.setValueAtTime(0.12, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.1);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.1);
    } catch {}
  }

  function handleBarcodeSuccess(code: string) {
    formBarcode = code.trim();
    barcodeScanSuccess = true;
    playScanBeep();
    toast.success(`Barcode "${code.trim()}" berhasil dipindai!`);
    setTimeout(() => { barcodeScanSuccess = false; }, 2500);

    // Auto-focus field berikutnya (Nama Produk)
    tick().then(() => {
      const namaInput = document.getElementById('barang-nama') as HTMLInputElement | null;
      namaInput?.focus();
      namaInput?.select();
    });
  }

  function handleBarcodeKeydown(e: KeyboardEvent) {
    if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      const val = formBarcode.trim();
      if (val) {
        handleBarcodeSuccess(val);
      }
    }
  }

  function handleGlobalScannerKeydown(e: KeyboardEvent) {
    if (e.ctrlKey || e.altKey || e.metaKey || e.key === 'Escape') return;

    const now = Date.now();
    const timeDiff = now - lastKeyTime;
    lastKeyTime = now;

    if (e.key === 'Enter') {
      if (barcodeBuffer.length >= 3) {
        e.preventDefault();
        e.stopPropagation();
        const code = barcodeBuffer;
        barcodeBuffer = '';
        if (isModalOpen) {
          handleBarcodeSuccess(code);
        } else {
          searchQuery = code;
          loadData();
          playScanBeep();
          toast.info(`Menampilkan produk barcode: ${code}`);
        }
        return;
      }
      barcodeBuffer = '';
      return;
    }

    if (e.key.length === 1) {
      if (timeDiff > 70) {
        barcodeBuffer = e.key;
      } else {
        barcodeBuffer += e.key;
      }
    }
  }

  async function openCameraScanner() {
    isCameraModalOpen = true;
    cameraErrorMessage = null;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } }
      });
      videoStream = stream;
      tick().then(() => {
        if (videoElement) {
          videoElement.srcObject = stream;
          videoElement.play().catch(() => {});
          startCameraScanning();
        }
      });
    } catch (err: any) {
      cameraErrorMessage = 'Tidak dapat mengakses kamera: ' + (err.message || 'Izin kamera ditolak.');
    }
  }

  function closeCameraScanner() {
    cancelAnimationFrame(scanAnimationId);
    if (videoStream) {
      videoStream.getTracks().forEach((track) => track.stop());
      videoStream = null;
    }
    isCameraModalOpen = false;
  }

  function startCameraScanning() {
    const hasBarcodeDetector = 'BarcodeDetector' in window;
    let detector: any = null;
    if (hasBarcodeDetector) {
      try {
        detector = new (window as any).BarcodeDetector({
          formats: ['ean_13', 'ean_8', 'code_128', 'code_39', 'upc_a', 'upc_e', 'qr_code']
        });
      } catch {}
    }

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');

    const scanFrame = async () => {
      if (!isCameraModalOpen || !videoElement || videoElement.readyState < 2) {
        scanAnimationId = requestAnimationFrame(scanFrame);
        return;
      }

      if (detector) {
        try {
          const barcodes = await detector.detect(videoElement);
          if (barcodes && barcodes.length > 0) {
            const raw = barcodes[0].rawValue;
            if (raw) {
              handleBarcodeSuccess(raw);
              closeCameraScanner();
              return;
            }
          }
        } catch {}
      } else {
        try {
          const jsQRModule = await import('jsqr');
          const jsQR = (jsQRModule as any).default || jsQRModule;
          canvas.width = videoElement.videoWidth;
          canvas.height = videoElement.videoHeight;
          if (canvas.width > 0 && canvas.height > 0 && ctx) {
            ctx.drawImage(videoElement, 0, 0, canvas.width, canvas.height);
            const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const code = jsQR(imgData.data, imgData.width, imgData.height);
            if (code && code.data) {
              handleBarcodeSuccess(code.data);
              closeCameraScanner();
              return;
            }
          }
        } catch {}
      }

      scanAnimationId = requestAnimationFrame(scanFrame);
    };

    scanAnimationId = requestAnimationFrame(scanFrame);
  }

  function generateRandomBarcode() {
    const timestamp = Date.now().toString().slice(-6);
    const random = Math.floor(1000 + Math.random() * 9000);
    formBarcode = `899${timestamp}${random}`;
  }

  function openAddModal() {
    isEditing = false;
    editingId = null;
    formNama = '';
    formBarcode = '';
    formKategoriId = kategoriList.length > 0 ? kategoriList[0].id : 1;
    formStok = '';
    formModal = '';
    formJual = '';
    formPersen = '20,00';
    formSatuan = 'pcs';
    formIsTimbangan = false;
    formStokMinimum = 5;
    formExpiredDate = '';
    formGrosirTiers = [];
    formMultiSatuan = [];
    formBerat = 0;
    formBarangJasa = 0;
    formDiskon = 0;
    formTypeDiskon = 0;
    formJenisHarga = 'default';
    formLetakRak = '';
    formKeterangan = '';
    formTampilDiToko = 0;
    formExternalId = '';
    formErrorMessage = null;
    fieldErrors = {};
    isCreatingKategori = false;
    newKategoriName = '';
    newKategoriError = null;
    barcodeScanSuccess = false;
    isModalOpen = true;

    tick().then(() => {
      const barcodeEl = document.getElementById('barang-barcode') as HTMLInputElement | null;
      barcodeEl?.focus();
    });
  }

  function openEditModal(item: BarangItem) {
    isEditing = true;
    editingId = item.id;
    formNama = item.nama_barang;
    formBarcode = item.barcode_barang || '';
    formKategoriId = item.kategori_barang_id;
    formStok = formatThousandSeparator(item.stok_barang);
    // harga_modal dan harga_jual dari server adalah integer dalam sen
    formModal = formatIDR(item.harga_modal);
    formJual = formatIDR(item.harga_jual);
    formSatuan = item.satuan || 'pcs';
    formIsTimbangan = Boolean(item.is_timbangan);
    formStokMinimum = item.stok_minimum ?? 5;
    formExpiredDate = item.expired_date || '';
    formBerat = item.berat ?? 0;
    formBarangJasa = item.barang_jasa ?? 0;
    formDiskon = item.diskon ?? 0;
    formTypeDiskon = item.type_diskon ?? 0;
    formJenisHarga = item.jenis_harga || 'default';
    formLetakRak = item.letak_rak || '';
    formKeterangan = item.keterangan || '';
    formTampilDiToko = item.tampil_di_toko ?? 0;
    formExternalId = item.external_id || '';
    try {
      const parsed = item.harga_grosir_json ? JSON.parse(item.harga_grosir_json) : [];
      formGrosirTiers = parsed.map((t: any) => ({ min_qty: Number(t.min_qty) || 2, harga_rp: Math.round((Number(t.harga) || 0) / 100) }));
    } catch {
      formGrosirTiers = [];
    }
    formMultiSatuan = (item.multi_satuan || []).map((m) => ({
      id: m.id,
      nama_satuan: m.nama_satuan,
      konversi: m.konversi,
      barcode: m.barcode || '',
      harga_jual_rp: Math.round((m.harga_jual || 0) / 100)
    }));

    const modalSen = item.harga_modal;
    const jualSen = item.harga_jual;
    if (modalSen > 0) {
      formPersen = formatPercentage(((jualSen - modalSen) / modalSen) * 100);
    } else {
      formPersen = '0,00';
    }

    formErrorMessage = null;
    fieldErrors = {};
    isCreatingKategori = false;
    newKategoriName = '';
    newKategoriError = null;
    barcodeScanSuccess = false;
    isModalOpen = true;
  }

  async function handleQuickCreateKategori() {
    newKategoriError = null;
    if (!newKategoriName.trim()) {
      newKategoriError = 'Nama kategori baru wajib diisi.';
      return;
    }
    try {
      const params = new URLSearchParams({ nama_kategori: newKategoriName.trim() });
      const res = await api.post('/kategori_barang', params);
      const newKat = typeof res === 'string' ? JSON.parse(res) : res;
      if (newKat && newKat.id) {
        kategoriList = [...kategoriList, { id: newKat.id, nama_kategori: newKat.nama_kategori }];
        formKategoriId = newKat.id;
        newKategoriName = '';
        newKategoriError = null;
        isCreatingKategori = false;
        clearFieldError('kategori');
        toast.success(`Kategori "${newKat.nama_kategori}" berhasil ditambahkan!`);
      }
    } catch (err: any) {
      toast.error('Gagal membuat kategori: ' + (err.message || ''));
    }
  }

  async function handleSaveBarang() {
    formErrorMessage = null;
    fieldErrors = {};

    // parseIDR menghasilkan nilai dalam sen (integer)
    const modalNum = parseIDR(formModal);
    const jualNum = parseIDR(formJual);
    let hasErrors = false;

    if (!formNama.trim()) {
      setFieldError('nama', 'Nama barang wajib diisi.');
      hasErrors = true;
    }

    if (!formKategoriId || formKategoriId <= 0) {
      setFieldError('kategori', 'Kategori produk wajib dipilih.');
      hasErrors = true;
    }

    const cleanStok = String(formStok).replace(/\./g, '').trim();
    if (cleanStok === '') {
      setFieldError('stok', 'Jumlah stok wajib diisi.');
      hasErrors = true;
    } else if (Number(cleanStok) < 0 || Number.isNaN(Number(cleanStok))) {
      setFieldError('stok', 'Jumlah stok tidak valid.');
      hasErrors = true;
    }

    if (canSeeProfit) {
      if (formModal.trim() === '') {
        setFieldError('harga_modal', 'Harga modal wajib diisi.');
        hasErrors = true;
      } else if (modalNum <= 0) {
        setFieldError('harga_modal', 'Harga modal harus lebih besar dari Rp0.');
        hasErrors = true;
      }
    }

    if (formJual.trim() === '') {
      setFieldError('harga_jual', 'Harga jual wajib diisi.');
      hasErrors = true;
    } else if (jualNum <= 0) {
      setFieldError('harga_jual', 'Harga jual harus lebih besar dari Rp0.');
      hasErrors = true;
    }

    if (hasErrors) return;

    isSubmitting = true;
    try {
      const validTiers = formGrosirTiers
        .filter((t) => t.min_qty > 1 && t.harga_rp > 0)
        .map((t) => ({ min_qty: Number(t.min_qty), harga: Math.round(Number(t.harga_rp) * 100) }));
      const body = new URLSearchParams({
        nama_barang: formNama.trim(),
        stok_barang: cleanStok,
        kategori_barang_id: String(formKategoriId),
        harga_modal: String(canSeeProfit ? modalNum : 0),   // nilai dalam sen, kirim ke server
        harga_jual: String(jualNum),     // nilai dalam sen, kirim ke server
        barcode_barang: formBarcode.trim() || '',
        satuan: formSatuan || 'pcs',
        is_timbangan: formIsTimbangan ? '1' : '0',
        stok_minimum: String(formStokMinimum ?? 5),
        expired_date: formExpiredDate || '',
        harga_grosir_json: validTiers.length > 0 ? JSON.stringify(validTiers) : '',
        berat: String(Number(formBerat) || 0),
        barang_jasa: String(Number(formBarangJasa) || 0),
        diskon: String(Number(formDiskon) || 0),
        type_diskon: String(Number(formTypeDiskon) || 0),
        jenis_harga: formJenisHarga || 'default',
        letak_rak: formLetakRak.trim(),
        keterangan: formKeterangan.trim(),
        tampil_di_toko: String(Number(formTampilDiToko) || 0),
        external_id: formExternalId.trim(),
      });

      if (isEditing && editingId) {
        body.set('id', String(editingId));
        await api.patch('/barang', body);
        toast.success(`Produk "${formNama}" berhasil diperbarui!`);
      } else {
        await api.post('/barang', body);
        toast.success(`Produk "${formNama}" berhasil ditambahkan ke inventaris!`);
      }

      isModalOpen = false;
      await loadData();
    } catch (err: any) {
      if (err.status === 403 && err.message === '1') {
        formErrorMessage = 'Barcode atau nama barang sudah terdaftar untuk produk lain.';
      } else {
        formErrorMessage = err.message || 'Gagal menyimpan barang.';
      }
    } finally {
      isSubmitting = false;
    }
  }

  async function handleDeleteBarang(item: BarangItem) {
    let confirmed = await confirmDialog.show({
      title: 'Hapus Produk dari Daftar Barang?',
      message: `Apakah Anda yakin ingin menghapus "${item.nama_barang}"? Tindakan ini akan menghapus data produk dari katalog sistem.`,
      confirmLabel: 'Hapus Produk',
      cancelLabel: 'Batal',
      variant: 'danger',
    });

    if (!confirmed) return;

    try {
      let res = await api.delete('/barang', new URLSearchParams({ id: String(item.id), force: 0 }));
      if (res === "1") {
        confirmed = await confirmDialog.show({
          title: 'Konfirmasi Hapus Produk',
          message: `Barang "${item.nama_barang}" masih memiliki data Barang Masuk atau Retur Barang. Jika produk ini dihapus, seluruh data Barang Masuk dan Retur Barang yang terkait juga akan ikut terhapus. Apakah Anda yakin ingin melanjutkan?`,
          confirmLabel: 'Hapus Produk',
          cancelLabel: 'Batal',
          variant: 'danger',
        });

        if (!confirmed) return;

        res = await api.delete('/barang', new URLSearchParams({ id: String(item.id), force: 1 }));
      }
      toast.success(`Produk "${item.nama_barang}" berhasil dihapus.`);
      barangList = barangList.filter((b) => b.id !== item.id);
    } catch (err: any) {
      toast.error('Gagal menghapus produk: ' + (err.message || ''));
    }
  }

  function checkUrlCategory() {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const katParam = params.get('kategori') || params.get('category');
    if (katParam) {
      const parsed = Number(katParam);
      if (!isNaN(parsed) && parsed > 0) {
        selectedKategori = parsed;
      }
    }
  }

  // SSE real-time sync
  let unsubscribeSse: (() => void) | null = null;
  onMount(() => {
    checkUrlCategory();
    loadData();

    if (typeof window !== 'undefined') {
      window.addEventListener('keydown', handleGlobalScannerKeydown, true);
    }

    unsubscribeSse = sse.subscribe((msg) => {
      if (!msg) return;
      if (msg.type === 2) {
        // Barang events
        if (msg.code === 'TAMBAH_BARANG' || msg.code === 'UPDATE_BARANG' || msg.code === 'DELETE_BARANG' || msg.code === 'SYNC_BARANG') {
          loadData();
        }
      } else if (msg.type === 3) {
        // Kategori events
        api.get<KategoriItem[]>('/api/kategori_barang').then((kat) => {
          kategoriList = Array.isArray(kat) ? kat : [];
        }).catch(() => {});
      }
    });
  });

  $effect(() => {
    if (router.search) {
      checkUrlCategory();
    }
  });

  onDestroy(() => {
    if (unsubscribeSse) unsubscribeSse();
    if (typeof window !== 'undefined') {
      window.removeEventListener('keydown', handleGlobalScannerKeydown, true);
    }
    if (videoStream) {
      videoStream.getTracks().forEach((track) => track.stop());
    }
  });

  // Derived filtered & sorted list
  const filteredBarang = $derived.by(() => {
    const q = searchQuery.toLowerCase().trim();
    let res = barangList.filter((b) => {
      const matchQuery =
        !q ||
        b.nama_barang.toLowerCase().includes(q) ||
        (b.barcode_barang && b.barcode_barang.toLowerCase().includes(q));

      const matchKategori =
        selectedKategori === 'all' || b.kategori_barang_id === Number(selectedKategori);

      const matchStok =
        selectedStokStatus === 'all' ||
        (selectedStokStatus === 'safe' && b.stok_barang > 10) ||
        (selectedStokStatus === 'low' && b.stok_barang > 0 && b.stok_barang <= 10) ||
        (selectedStokStatus === 'out' && b.stok_barang === 0);

      return matchQuery && matchKategori && matchStok;
    });

    // Sorting
    res.sort((a, b) => {
      switch (sortBy) {
        case 'id_asc':
          return a.id - b.id;
        case 'id_desc':
          return b.id - a.id;
        case 'nama_asc':
          return a.nama_barang.localeCompare(b.nama_barang, 'id', { sensitivity: 'base' });
        case 'nama_desc':
          return b.nama_barang.localeCompare(a.nama_barang, 'id', { sensitivity: 'base' });
        case 'stok_asc':
          return a.stok_barang - b.stok_barang;
        case 'stok_desc':
          return b.stok_barang - a.stok_barang;
        case 'margin_desc': {
          const marginA = a.harga_jual - a.harga_modal;
          const marginB = b.harga_jual - b.harga_modal;
          return marginB - marginA;
        }
        case 'margin_asc': {
          const marginA = a.harga_jual - a.harga_modal;
          const marginB = b.harga_jual - b.harga_modal;
          return marginA - marginB;
        }
        case 'harga_modal_asc':
          return a.harga_modal - b.harga_modal;
        case 'harga_modal_desc':
          return b.harga_modal - a.harga_modal;
        case 'harga_jual_asc':
          return a.harga_jual - b.harga_jual;
        case 'harga_jual_desc':
          return b.harga_jual - a.harga_jual;
        case 'barcode_asc':
          return (a.barcode_barang || '').localeCompare(b.barcode_barang || '', 'id');
        case 'barcode_desc':
          return (b.barcode_barang || '').localeCompare(a.barcode_barang || '', 'id');
        case 'kategori_asc': {
          const katA = kategoriList.find((k) => k.id === a.kategori_barang_id)?.nama_kategori || '';
          const katB = kategoriList.find((k) => k.id === b.kategori_barang_id)?.nama_kategori || '';
          return katA.localeCompare(katB, 'id', { sensitivity: 'base' });
        }
        case 'kategori_desc': {
          const katA = kategoriList.find((k) => k.id === a.kategori_barang_id)?.nama_kategori || '';
          const katB = kategoriList.find((k) => k.id === b.kategori_barang_id)?.nama_kategori || '';
          return katB.localeCompare(katA, 'id', { sensitivity: 'base' });
        }
        case 'recent':
          return (b.modified_ms || b.created_ms || 0) - (a.modified_ms || a.created_ms || 0);
        default:
          return 0;
      }
    });

    return res;
  });

  function handleHeaderSort(col: 'id' | 'nama' | 'barcode' | 'kategori' | 'stok' | 'harga_modal' | 'harga_jual' | 'margin') {
    if (col === 'id') {
      sortBy = sortBy === 'id_asc' ? 'id_desc' : 'id_asc';
    } else if (col === 'nama') {
      sortBy = sortBy === 'nama_asc' ? 'nama_desc' : 'nama_asc';
    } else if (col === 'barcode') {
      sortBy = sortBy === 'barcode_asc' ? 'barcode_desc' : 'barcode_asc';
    } else if (col === 'kategori') {
      sortBy = sortBy === 'kategori_asc' ? 'kategori_desc' : 'kategori_asc';
    } else if (col === 'stok') {
      sortBy = sortBy === 'stok_asc' ? 'stok_desc' : 'stok_asc';
    } else if (col === 'harga_modal') {
      sortBy = sortBy === 'harga_modal_asc' ? 'harga_modal_desc' : 'harga_modal_asc';
    } else if (col === 'harga_jual') {
      sortBy = sortBy === 'harga_jual_asc' ? 'harga_jual_desc' : 'harga_jual_asc';
    } else if (col === 'margin') {
      sortBy = sortBy === 'margin_desc' ? 'margin_asc' : 'margin_desc';
    }
  }

  // Summary Metrics
  const summaryMetrics = $derived.by(() => {
    const totalItems = barangList.length;
    const totalUnits = barangList.reduce((acc, b) => acc + (b.stok_barang || 0), 0);
    const totalModalValue = barangList.reduce(
      (acc, b) => acc + (b.stok_barang || 0) * (b.harga_modal || 0),
      0
    );
    const totalJualValue = barangList.reduce(
      (acc, b) => acc + (b.stok_barang || 0) * (b.harga_jual || 0),
      0
    );
    const lowStockCount = barangList.filter((b) => b.stok_barang <= 10).length;

    return {
      totalItems,
      totalUnits,
      totalModalValue,
      totalJualValue,
      lowStockCount,
    };
  });

  // Paginated View
  const paginatedBarang = $derived.by(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredBarang.slice(start, start + pageSize);
  });

  const totalPages = $derived(Math.ceil(filteredBarang.length / pageSize) || 1);
</script>

<div class="space-y-6">
  <!-- Page Header -->
  <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
    <div class="flex items-center gap-2.5">
      <h1 class="text-xl font-bold tracking-tight text-neutral-900 dark:text-neutral-100 flex items-center gap-2">
        <Package class="w-5 h-5 text-neutral-600 dark:text-neutral-400" />
        <span>Daftar Barang</span>
      </h1>
    </div>

    <div class="flex items-center gap-2">
      <Button
        variant="secondary"
        size="sm"
        onclick={loadData}
        loading={loading}
        title="Refresh data katalog"
      >
        <RefreshCw class="w-3.5 h-3.5" />
        <span class="hidden sm:inline">Refresh</span>
      </Button>

      {#if selectedIds.length > 0}
        <Button variant="secondary" size="sm" onclick={() => printSelectedLabels('pricetag')}>
          <Printer class="w-3.5 h-3.5" />
          <span>Price Tag ({selectedIds.length})</span>
        </Button>
        <Button variant="secondary" size="sm" onclick={() => printSelectedLabels('barcode')}>
          <Barcode class="w-3.5 h-3.5" />
          <span>Stiker Barcode ({selectedIds.length})</span>
        </Button>
      {/if}

      <Button
        variant="secondary"
        size="sm"
        onclick={() => {
          importRows = [];
          importFileName = '';
          importResult = null;
          exportImportOpen = true;
        }}
        title="Export atau Import data produk (kompatibel Kasir Pintar CSV/JSON)"
      >
        <FileSpreadsheet class="w-3.5 h-3.5" />
        <span class="hidden sm:inline">Export / Import</span>
      </Button>

      <Button
        variant="primary"
        size="sm"
        onclick={openAddModal}
      >
        <Plus class="w-4 h-4" />
        <span>Tambah Barang</span>
      </Button>
    </div>
  </div>

  <!-- Filters Toolbar -->
  <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
    <!-- Search Bar (Compact width to avoid clashing with category select) -->
    <div class="w-full sm:w-64 md:w-72 lg:w-80 shrink-0 relative">
      <Input
        id="search-barang-input"
        bind:value={searchQuery}
        oninput={(e) => onSearchInputSuggest((e.currentTarget as HTMLInputElement).value)}
        onkeydown={(e) => { if (e.key === 'Escape') showSuggest = false; }}
        placeholder="Cari nama barang atau barcode (scan)…"
        clearable
        class="h-9 text-xs"
      >
        {#snippet prefix()}
          <Search class="w-3.5 h-3.5" />
        {/snippet}
      </Input>
      {#if showSuggest && suggestItems.length > 0}
        <div class="absolute left-0 right-0 top-10 z-30 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-xl max-h-64 overflow-y-auto divide-y divide-[var(--border-subtle)]">
          {#each suggestItems as sg}
            <button
              type="button"
              onclick={() => { searchQuery = sg.nama_barang; showSuggest = false; }}
              class="w-full text-left px-3 py-2 hover:bg-[var(--bg-hover)] text-xs flex items-center justify-between gap-2"
            >
              <div class="min-w-0">
                <div class="font-semibold truncate">{sg.nama_barang}</div>
                <div class="text-[10px] text-[var(--text-muted)] font-mono">{sg.barcode_barang || '-'} • Stok {sg.stok_barang} {sg.satuan || 'pcs'}</div>
              </div>
              <div class="font-bold text-[var(--accent-primary)] whitespace-nowrap">{formatRupiah(sg.harga_jual)}</div>
            </button>
          {/each}
        </div>
      {/if}
    </div>

    <!-- Category & Status Filters -->
    <div class="grid grid-cols-1 sm:grid-cols-3 md:flex items-center gap-2 w-full sm:w-auto">
      <Select
        bind:value={selectedKategori}
        class="w-full sm:w-auto sm:min-w-[140px]"
        selectClass="h-9 text-xs"
      >
        <option value="all">Semua Kategori ({kategoriList.length})</option>
        {#each kategoriList as kat}
          <option value={kat.id}>{kat.nama_kategori}</option>
        {/each}
      </Select>

      <!-- Stock Status Filter -->
      <Select
        bind:value={selectedStokStatus}
        class="w-full sm:w-auto sm:min-w-[130px]"
        selectClass="h-9 text-xs"
      >
        <option value="all">Semua Stok</option>
        <option value="safe">Stok Aman (&gt;10)</option>
        <option value="low">Menipis (1-10)</option>
        <option value="out">Habis (0)</option>
      </Select>

      <!-- Sort Filter -->
      <Select
        bind:value={sortBy}
        class="w-full sm:w-auto sm:min-w-[140px]"
        selectClass="h-9 text-xs"
      >
        <option value="id_asc">ID (1-9)</option>
        <option value="id_desc">ID (9-1)</option>
        <option value="nama_asc">Nama (A-Z)</option>
        <option value="nama_desc">Nama (Z-A)</option>
        <option value="stok_asc">Stok Terendah</option>
        <option value="stok_desc">Stok Tertinggi</option>
        {#if canSeeProfit}
          <option value="margin_desc">Margin Tertinggi</option>
        {/if}
        <option value="recent">Terakhir Diubah</option>
      </Select>
    </div>
  </div>

  <!-- Products Table / Mobile Card List -->
  <div class="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
    <div class="overflow-x-auto">
      <table class="w-full text-left text-xs border-collapse min-w-[850px]">
        <thead>
          <tr class="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-muted)] font-medium text-[11px]">
            <th class="py-2.5 px-3 w-10 text-center">
              <input
                type="checkbox"
                checked={paginatedBarang.length > 0 && paginatedBarang.every((b) => selectedIds.includes(b.id))}
                onchange={toggleSelectAll}
                class="rounded cursor-pointer"
                title="Pilih semua di halaman ini"
              />
            </th>
            <th class="py-2.5 px-4 w-16">
              <button
                type="button"
                class="flex items-center gap-1 hover:text-[var(--text-primary)] transition-colors text-[11px] font-medium"
                onclick={() => handleHeaderSort('id')}
              >
                <span>ID</span>
                {#if sortBy === 'id_asc'}
                  <ArrowUp class="w-3 h-3 text-[var(--brand)]" />
                {:else if sortBy === 'id_desc'}
                  <ArrowDown class="w-3 h-3 text-[var(--brand)]" />
                {:else}
                  <ArrowUpDown class="w-3 h-3 opacity-40" />
                {/if}
              </button>
            </th>
            <th class="py-2.5 px-4">
              <button
                type="button"
                class="flex items-center gap-1 hover:text-[var(--text-primary)] transition-colors text-[11px] font-medium"
                onclick={() => handleHeaderSort('nama')}
              >
                <span>Produk</span>
                {#if sortBy === 'nama_asc'}
                  <ArrowUp class="w-3 h-3 text-[var(--brand)]" />
                {:else if sortBy === 'nama_desc'}
                  <ArrowDown class="w-3 h-3 text-[var(--brand)]" />
                {:else}
                  <ArrowUpDown class="w-3 h-3 opacity-40" />
                {/if}
              </button>
            </th>
            <th class="py-2.5 px-4">
              <button
                type="button"
                class="flex items-center gap-1 hover:text-[var(--text-primary)] transition-colors text-[11px] font-medium"
                onclick={() => handleHeaderSort('barcode')}
              >
                <span>Barcode</span>
                {#if sortBy === 'barcode_asc'}
                  <ArrowUp class="w-3 h-3 text-[var(--brand)]" />
                {:else if sortBy === 'barcode_desc'}
                  <ArrowDown class="w-3 h-3 text-[var(--brand)]" />
                {:else}
                  <ArrowUpDown class="w-3 h-3 opacity-40" />
                {/if}
              </button>
            </th>
            <th class="py-2.5 px-4 text-center">
              <button
                type="button"
                class="inline-flex items-center justify-center gap-1 hover:text-[var(--text-primary)] transition-colors text-[11px] font-medium mx-auto"
                onclick={() => handleHeaderSort('kategori')}
              >
                <span>Kategori</span>
                {#if sortBy === 'kategori_asc'}
                  <ArrowUp class="w-3 h-3 text-[var(--brand)]" />
                {:else if sortBy === 'kategori_desc'}
                  <ArrowDown class="w-3 h-3 text-[var(--brand)]" />
                {:else}
                  <ArrowUpDown class="w-3 h-3 opacity-40" />
                {/if}
              </button>
            </th>
            <th class="py-2.5 px-4 text-right">
              <button
                type="button"
                class="inline-flex items-center gap-1 hover:text-[var(--text-primary)] transition-colors text-[11px] font-medium ml-auto"
                onclick={() => handleHeaderSort('stok')}
              >
                <span>Stok</span>
                {#if sortBy === 'stok_asc'}
                  <ArrowUp class="w-3 h-3 text-[var(--brand)]" />
                {:else if sortBy === 'stok_desc'}
                  <ArrowDown class="w-3 h-3 text-[var(--brand)]" />
                {:else}
                  <ArrowUpDown class="w-3 h-3 opacity-40" />
                {/if}
              </button>
            </th>
            {#if canSeeProfit}
            <th class="py-2.5 px-4 text-right">
              <button
                type="button"
                class="inline-flex items-center gap-1 hover:text-[var(--text-primary)] transition-colors text-[11px] font-medium ml-auto"
                onclick={() => handleHeaderSort('harga_modal')}
              >
                <span>Harga Modal</span>
                {#if sortBy === 'harga_modal_asc'}
                  <ArrowUp class="w-3 h-3 text-[var(--brand)]" />
                {:else if sortBy === 'harga_modal_desc'}
                  <ArrowDown class="w-3 h-3 text-[var(--brand)]" />
                {:else}
                  <ArrowUpDown class="w-3 h-3 opacity-40" />
                {/if}
              </button>
            </th>
            {/if}
            <th class="py-2.5 px-4 text-right">
              <button
                type="button"
                class="inline-flex items-center gap-1 hover:text-[var(--text-primary)] transition-colors text-[11px] font-medium ml-auto"
                onclick={() => handleHeaderSort('harga_jual')}
              >
                <span>Harga Jual</span>
                {#if sortBy === 'harga_jual_asc'}
                  <ArrowUp class="w-3 h-3 text-[var(--brand)]" />
                {:else if sortBy === 'harga_jual_desc'}
                  <ArrowDown class="w-3 h-3 text-[var(--brand)]" />
                {:else}
                  <ArrowUpDown class="w-3 h-3 opacity-40" />
                {/if}
              </button>
            </th>
            {#if canSeeProfit}
            <th class="py-2.5 px-4 text-right">
              <button
                type="button"
                class="inline-flex items-center gap-1 hover:text-[var(--text-primary)] transition-colors text-[11px] font-medium ml-auto"
                onclick={() => handleHeaderSort('margin')}
              >
                <span>Margin / Unit</span>
                {#if sortBy === 'margin_asc'}
                  <ArrowUp class="w-3 h-3 text-[var(--brand)]" />
                {:else if sortBy === 'margin_desc'}
                  <ArrowDown class="w-3 h-3 text-[var(--brand)]" />
                {:else}
                  <ArrowUpDown class="w-3 h-3 opacity-40" />
                {/if}
              </button>
            </th>
            {/if}
            <th class="py-2.5 px-4 text-center w-24">Action</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-[var(--border-subtle)]">
          {#if loading}
            {#each Array(5) as _}
              <tr>
                <td class="p-3"><Skeleton class="h-4 w-8" /></td>
                <td class="p-3"><Skeleton class="h-4 w-36" /></td>
                <td class="p-3"><Skeleton class="h-4 w-20" /></td>
                <td class="p-3"><Skeleton class="h-4 w-16" /></td>
                <td class="p-3 text-right"><Skeleton class="h-4 w-10 ml-auto" /></td>
                <td class="p-3 text-right"><Skeleton class="h-4 w-16 ml-auto" /></td>
                <td class="p-3 text-right"><Skeleton class="h-4 w-16 ml-auto" /></td>
                <td class="p-3 text-right"><Skeleton class="h-4 w-14 ml-auto" /></td>
                <td class="p-3 text-center"><Skeleton class="h-6 w-14 mx-auto" /></td>
              </tr>
            {/each}
          {:else if paginatedBarang.length === 0}
            <tr>
              <td colspan="9" class="py-12 text-center text-[var(--text-muted)]">
                <Package class="w-8 h-8 mx-auto mb-2 opacity-40" />
                <p class="font-medium text-xs">Tidak ada data barang yang sesuai.</p>
                <p class="text-[11px] mt-0.5 opacity-75">Coba ubah kata kunci pencarian atau bersihkan filter.</p>
              </td>
            </tr>
          {:else}
            {#each paginatedBarang as item (item.id)}
              {@const marginVal = item.harga_jual - item.harga_modal}
              {@const marginPercent = item.harga_modal > 0 ? ((marginVal / item.harga_modal) * 100).toFixed(0) : '0'}
              <tr class="hover:bg-[var(--bg-hover)] transition-colors">
                <!-- Checkbox Seleksi -->
                <td class="py-2.5 px-3 text-center">
                  <input
                    type="checkbox"
                    checked={selectedIds.includes(item.id)}
                    onchange={() => toggleSelect(item.id)}
                    class="rounded cursor-pointer"
                  />
                </td>
                <!-- ID Produk -->
                <td class="py-2.5 px-4 tabular-nums text-[var(--text-muted)] text-xs font-medium">
                  {item.id}
                </td>

                <!-- Nama Produk -->
                <td class="py-2.5 px-4">
                  <div class="font-medium text-[var(--text-primary)] text-xs sm:text-sm">
                    {item.nama_barang}
                  </div>
                </td>

                <!-- Barcode -->
                <td class="py-2.5 px-4 tabular-nums">
                  {#if item.barcode_barang}
                    <span class="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] font-medium">
                      <Barcode class="w-3 h-3 opacity-60" />
                      {item.barcode_barang}
                    </span>
                  {:else}
                    <span class="text-[var(--text-muted)] text-[11px]">-</span>
                  {/if}
                </td>

                <!-- Kategori -->
                <td class="py-2.5 px-4 text-center">
                  <span class="inline-block text-[11px] px-2 py-0.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] font-medium">
                    {item.nama_kategori || 'Tanpa Kategori'}
                  </span>
                </td>

                <!-- Stok -->
                <td class="py-2.5 px-4 text-right tabular-nums font-semibold text-xs">
                  {#if item.stok_barang === 0}
                    <span class="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20">
                      Habis (0)
                    </span>
                  {:else if item.stok_barang <= 10}
                    <span class="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                      {formatNumber(item.stok_barang)} (Menipis)
                    </span>
                  {:else}
                    <span class="text-[var(--text-primary)]">
                      {formatNumber(item.stok_barang)}
                    </span>
                  {/if}
                </td>

                <!-- Harga Modal -->
                {#if canSeeProfit}
                <td class="py-2.5 px-4 text-right tabular-nums text-[var(--text-muted)] text-xs">
                  {formatRupiah(item.harga_modal)}
                </td>
                {/if}

                <!-- Harga Jual -->
                <td class="py-2.5 px-4 text-right tabular-nums font-semibold text-[var(--text-primary)] text-xs">
                  {formatRupiah(item.harga_jual)}
                </td>

                <!-- Margin -->
                {#if canSeeProfit}
                <td class="py-2.5 px-4 text-right tabular-nums text-xs">
                  <div class="text-emerald-600 dark:text-emerald-400 font-medium">
                    +{formatRupiah(marginVal)}
                  </div>
                  <div class="text-[10px] text-[var(--text-muted)]">
                    +{marginPercent}%
                  </div>
                </td>
                {/if}

                <!-- Aksi -->
                <td class="py-2.5 px-4 text-center">
                  <div class="flex items-center justify-center gap-1.5">
                    {#if canSeeProfit}
                    <button
                      type="button"
                      onclick={() => openKartuStok(item)}
                      title="Kartu Stok (Ledger)"
                      class="p-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sky-600 dark:text-sky-400 hover:border-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/30 transition-colors flex items-center justify-center"
                    >
                      <History class="w-3.5 h-3.5" />
                    </button>
                    {/if}
                    <button
                      type="button"
                      onclick={() => openEditModal(item)}
                      title="Edit Produk"
                      class="p-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-contrast)] hover:bg-[var(--bg-hover)] transition-colors flex items-center justify-center"
                    >
                      <Pencil class="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onclick={() => handleDeleteBarang(item)}
                      title="Hapus Produk"
                      class="p-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-red-600 dark:hover:text-red-400 hover:border-red-300 dark:hover:border-red-900/50 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors flex items-center justify-center"
                    >
                      <Trash2 class="w-3.5 h-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
            {/each}
          {/if}
        </tbody>
      </table>
    </div>


    <!-- Pagination & Total Indicator with Limit -->
    <TablePagination
      bind:currentPage
      bind:pageSize
      totalItems={filteredBarang.length}
      currentItemsCount={paginatedBarang.length}
      itemLabel="produk"
      storageKey="daftar_barang_limit"
    />
  </div>
</div>

<!-- Modal Tambah/Edit Produk -->
<Modal
  open={isModalOpen}
  title={isEditing ? 'Edit Barang' : 'Tambah Barang'}
  size="xl"
  onclose={() => (isModalOpen = false)}
>
  <form id="barang-form" novalidate onsubmit={(e) => { e.preventDefault(); handleSaveBarang(); }} class="max-h-[68vh] overflow-y-auto pr-1 space-y-4">
    {#if formErrorMessage}
      <div class="p-3 rounded-md bg-red-50 dark:bg-red-950/40 border border-red-500/30 text-red-700 dark:text-red-400 text-xs flex items-center gap-2">
        <AlertTriangle class="w-4 h-4 shrink-0" />
        <span>{formErrorMessage}</span>
      </div>
    {/if}

    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
      <!-- Nama Barang -->
      <div class="md:col-span-2">
        <Input
          id="barang-nama"
          label="Nama Barang / Produk"
          bind:value={formNama}
          placeholder="Contoh: Kopi Susu Gula Aren 250ml"
          required
          autofocus
          error={fieldErrors.nama}
          oninput={() => {
            if (formNama.trim()) clearFieldError('nama');
          }}
          onblur={() => {
            if (!formNama.trim()) setFieldError('nama', 'Nama barang wajib diisi.');
          }}
        />
      </div>

      <!-- Barcode Scanner Field -->
      <div>
        <div class="flex items-center justify-between mb-1.5">
          <label for="barang-barcode" class="block text-xs font-medium text-neutral-700 dark:text-neutral-300 select-none">
            Barcode / Kode Produk
          </label>
          <div class="flex items-center gap-1.5 text-[11px]">
            {#if barcodeScanSuccess}
              <span class="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold animate-pulse">
                <Check class="w-3.5 h-3.5" />
                <span>Terpindai!</span>
              </span>
            {:else}
              <span class="inline-flex items-center gap-1 text-neutral-400 dark:text-neutral-500" title="Alat barcode scanner USB / Wireless siap digunakan">
                <span class="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                <span class="text-[10px]">Alat Scan Siap (USB/Wireless)</span>
              </span>
            {/if}
          </div>
        </div>

        <Input
          id="barang-barcode"
          bind:value={formBarcode}
          onkeydown={handleBarcodeKeydown}
          placeholder="Scan barcode fisik atau ketik..."
          class="font-mono {barcodeScanSuccess ? 'ring-2 ring-emerald-500/50 border-emerald-500' : ''}"
        >
          {#snippet prefix()}
            <Barcode class="w-4 h-4 text-neutral-400" />
          {/snippet}
          {#snippet suffix()}
            <div class="flex items-center gap-1">
              <button
                type="button"
                onclick={openCameraScanner}
                class="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded border border-neutral-300 dark:border-neutral-700 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
                title="Pindai menggunakan kamera perangkat / webcam"
              >
                <Camera class="w-3 h-3" />
                <span class="hidden sm:inline">Kamera</span>
              </button>
              <button
                type="button"
                onclick={generateRandomBarcode}
                class="text-[10px] px-1.5 py-0.5 rounded border border-neutral-300 dark:border-neutral-700 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
                title="Buat barcode acak sistem (EAN-13)"
              >
                Generate
              </button>
            </div>
          {/snippet}
        </Input>
        <p class="text-[11px] text-neutral-400 mt-1">
          Dukung alat barcode scanner fisik (USB/Bluetooth). Tekan Enter atau scan untuk auto-fokus ke Nama Produk.
        </p>
      </div>

      <!-- Kategori -->
      <div>
        <label for="barang-kategori" class="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5 select-none">
          Kategori Produk <span class="text-red-500 dark:text-red-400 font-semibold ml-1">*</span>
        </label>
        {#if isCreatingKategori}
          <div class="flex flex-col gap-1 w-full">
            <div class="flex items-center gap-1.5">
              <Input
                id="new-kategori"
                bind:value={newKategoriName}
                placeholder="Nama kategori baru…"
                class="h-9"
                error={newKategoriError}
                oninput={() => (newKategoriError = null)}
              />
              <Button
                type="button"
                variant="primary"
                size="sm"
                onclick={handleQuickCreateKategori}
              >
                Simpan
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onclick={() => { isCreatingKategori = false; newKategoriError = null; }}
              >
                Batal
              </Button>
            </div>
          </div>
        {:else}
          <div class="flex items-center gap-1.5">
            <Select
              id="barang-kategori"
              bind:value={formKategoriId}
              class="flex-1"
              selectClass="h-9 text-xs"
              error={fieldErrors.kategori}
              onchange={() => clearFieldError('kategori')}
            >
              {#each kategoriList as kat}
                <option value={kat.id}>{kat.nama_kategori}</option>
              {/each}
            </Select>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onclick={() => (isCreatingKategori = true)}
              title="Tambah Kategori Baru"
            >
              <Plus class="w-3.5 h-3.5" />
            </Button>
          </div>
        {/if}
      </div>

      <!-- Stok Barang -->
      <div>
        <Input
          id="barang-stok"
          label="Jumlah Stok Fisik"
          type="text"
          thousandSeparator
          bind:value={formStok}
          placeholder="0"
          required
          error={fieldErrors.stok}
          oninput={() => {
            if (String(formStok).trim() !== '') clearFieldError('stok');
          }}
          onblur={() => {
            if (String(formStok).trim() === '') setFieldError('stok', 'Jumlah stok wajib diisi.');
          }}
        >
          {#snippet prefix()}
            <Boxes class="w-4 h-4" />
          {/snippet}
        </Input>
      </div>

      {#if canSeeProfit}
      <!-- Harga Modal -->
      <div>
        <Input
          id="barang-modal"
          label="Harga Modal (Beli)"
          type="currency"
          bind:value={formModal}
          oninput={handleModalInput}
          onblur={() => {
            if (!formModal.trim() || parseIDR(formModal) <= 0) {
              setFieldError('harga_modal', 'Harga modal wajib diisi.');
            }
          }}
          placeholder="0"
          required
          error={fieldErrors.harga_modal}
        />
      </div>

      <!-- Markup Margin (%) -->
      <div>
        <Input
          id="barang-persen"
          label="Margin Keuntungan (%)"
          type="text"
          bind:value={formPersen}
          onkeydown={handlePersenKeydown}
          oninput={(e) => handlePersenInput((e.target as HTMLInputElement).value)}
          onblur={handlePersenBlur}
          placeholder="20,00"
        >
          {#snippet suffix()}
            <span class="text-xs font-medium">%</span>
          {/snippet}
        </Input>
      </div>
      {/if}

      <!-- Harga Jual -->
      <div>
        <Input
          id="barang-jual"
          label="Harga Jual Konsumen"
          type="currency"
          bind:value={formJual}
          oninput={handleJualInput}
          onblur={() => {
            if (!formJual.trim() || parseIDR(formJual) <= 0) {
              setFieldError('harga_jual', 'Harga jual wajib diisi.');
            }
          }}
          placeholder="0"
          required
          error={fieldErrors.harga_jual}
        />
      </div>
    </div>

    <!-- Supermarket Specs: Satuan, Timbangan, Stok Minimum, Expired Date & Harga Grosir -->
    <div class="p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-900/30 space-y-3 text-xs">
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label for="barang-satuan" class="block font-semibold mb-1">Satuan Produk</label>
          <select
            id="barang-satuan"
            bind:value={formSatuan}
            onchange={() => {
              if (['kg', 'ons', 'gr'].includes(formSatuan)) {
                formIsTimbangan = true;
              }
            }}
            class="w-full h-9 px-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-[var(--bg-surface)]"
          >
            <option value="pcs">pcs</option>
            <option value="kg">kg (Timbangan)</option>
            <option value="ons">ons (Timbangan)</option>
            <option value="gr">gr (Timbangan)</option>
            <option value="L">L (Liter)</option>
            <option value="pack">pack / dus</option>
          </select>
        </div>
        <div>
          <label for="barang-min-stok" class="block font-semibold mb-1">Stok Minimum (Alert)</label>
          <input id="barang-min-stok" type="number" step="0.1" bind:value={formStokMinimum} class="w-full h-9 px-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-[var(--bg-surface)]" />
        </div>
        <div>
          <label for="barang-exp" class="block font-semibold mb-1">Expired Date (Opsional)</label>
          <input id="barang-exp" type="date" bind:value={formExpiredDate} class="w-full h-9 px-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-[var(--bg-surface)]" />
        </div>
      </div>

      <label class="inline-flex items-center gap-2 cursor-pointer">
        <input type="checkbox" bind:checked={formIsTimbangan} class="rounded" />
        <span class="font-semibold">Produk Timbangan / Curah (Izinkan input desimal: 1 kg = 10 ons = 1.000 gr)</span>
      </label>

      <!-- Detail Tambahan Kompatibel Kasir Pintar -->
      <div class="pt-3 border-t border-neutral-200 dark:border-neutral-800 space-y-3">
        <span class="font-bold block text-[11px] uppercase tracking-wider text-neutral-500">Detail Produk (Kompatibel Kasir Pintar)</span>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label for="barang-tipe" class="block font-semibold mb-1">Tipe Item</label>
            <select id="barang-tipe" bind:value={formBarangJasa} class="w-full h-9 px-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-[var(--bg-surface)]">
              <option value={0}>Barang (Limited Stock)</option>
              <option value={1}>Jasa (Tanpa Stok)</option>
            </select>
          </div>
          <div>
            <label for="barang-jenis-harga" class="block font-semibold mb-1">Jenis Produk / Harga</label>
            <select id="barang-jenis-harga" bind:value={formJenisHarga} class="w-full h-9 px-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-[var(--bg-surface)]">
              <option value="default">Default</option>
              <option value="add_on">Add On</option>
              <option value="multi_satuan">Multi Satuan</option>
              <option value="varian">Varian</option>
              <option value="paket">Paket</option>
              <option value="bahan_baku">Bahan Baku</option>
              <option value="multi_imei">Multi IMEI</option>
            </select>
          </div>
          <div>
            <label for="barang-berat" class="block font-semibold mb-1">Berat (gram)</label>
            <input id="barang-berat" type="number" min="0" step="0.1" bind:value={formBerat} placeholder="0" class="w-full h-9 px-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-[var(--bg-surface)]" />
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label for="barang-diskon" class="block font-semibold mb-1">Diskon Default</label>
            <div class="flex items-center gap-1.5">
              <input id="barang-diskon" type="number" min="0" step="0.1" bind:value={formDiskon} placeholder="0" class="flex-1 h-9 px-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-[var(--bg-surface)]" />
              <select bind:value={formTypeDiskon} aria-label="Tipe diskon" class="w-16 h-9 px-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-[var(--bg-surface)]">
                <option value={0}>%</option>
                <option value={1}>Rp</option>
              </select>
            </div>
          </div>
          <div>
            <label for="barang-rak" class="block font-semibold mb-1">Letak Rak</label>
            <input id="barang-rak" type="text" bind:value={formLetakRak} placeholder="Contoh: Rak A-2" class="w-full h-9 px-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-[var(--bg-surface)]" />
          </div>
          <div>
            <label for="barang-tampil" class="block font-semibold mb-1">Visibilitas Toko</label>
            <select id="barang-tampil" bind:value={formTampilDiToko} class="w-full h-9 px-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-[var(--bg-surface)]">
              <option value={0}>Toko &amp; Katalog</option>
              <option value={1}>Disembunyikan</option>
              <option value={2}>Favorit &amp; Katalog</option>
              <option value={3}>Hanya di Toko</option>
            </select>
          </div>
        </div>

        <div>
          <label for="barang-keterangan" class="block font-semibold mb-1">Keterangan / Deskripsi (Opsional)</label>
          <textarea id="barang-keterangan" rows="2" bind:value={formKeterangan} placeholder="Catatan tambahan produk..." class="w-full p-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-[var(--bg-surface)] resize-none"></textarea>
        </div>
      </div>

      <!-- Harga Bertingkat (Grosir) -->
      <div class="pt-2 border-t border-neutral-200 dark:border-neutral-800 space-y-2">
        <div class="flex items-center justify-between">
          <span class="font-bold">Harga Bertingkat (Grosir)</span>
          <button
            type="button"
            onclick={() => formGrosirTiers = [...formGrosirTiers, { min_qty: 6, harga_rp: Math.max(0, Math.round((previewJual - 50000) / 100)) }]}
            class="text-[11px] font-bold text-[var(--brand)] hover:underline cursor-pointer"
          >
            + Tambah Tingkat Harga
          </button>
        </div>
        {#each formGrosirTiers as tier, idx}
          <div class="flex items-center gap-2">
            <span class="text-[11px]">Min Qty:</span>
            <input type="number" min="2" bind:value={tier.min_qty} class="w-20 h-8 px-2 rounded border border-neutral-300 dark:border-neutral-700 bg-[var(--bg-surface)]" />
            <span class="text-[11px]">Harga (Rp):</span>
            <input type="number" min="1" bind:value={tier.harga_rp} placeholder="Contoh: 12000" class="flex-1 h-8 px-2 rounded border border-neutral-300 dark:border-neutral-700 bg-[var(--bg-surface)]" />
            <button type="button" onclick={() => formGrosirTiers = formGrosirTiers.filter((_, i) => i !== idx)} class="text-rose-500 font-bold px-2 cursor-pointer">×</button>
          </div>
        {/each}
      </div>

      <!-- Multi-Satuan & Konversi Stok (Tersedia saat Edit Produk) -->
      {#if isEditing && editingId}
        <div class="pt-2 border-t border-neutral-200 dark:border-neutral-800 space-y-2">
          <span class="font-bold block">Multi-Satuan & Konversi (Contoh: 1 ons = 100 gr, 1 pack = 10 pcs)</span>
          {#each formMultiSatuan as ms}
            <div class="flex items-center justify-between gap-2 p-2 rounded-lg bg-[var(--bg-surface)] border border-neutral-200 dark:border-neutral-700">
              <span><strong>{ms.nama_satuan}</strong> (1 {ms.nama_satuan} = {ms.konversi} {formSatuan}) • Rp {ms.harga_jual_rp.toLocaleString('id-ID')} {ms.barcode ? `• [${ms.barcode}]` : ''}</span>
              <button
                type="button"
                onclick={async () => {
                  if (ms.id) {
                    await fetch('/api/barang_satuan', {
                      method: 'DELETE',
                      headers: { token: localStorage.getItem('token') || '', 'Content-Type': 'application/x-www-form-urlencoded' },
                      body: new URLSearchParams({ id: String(ms.id) })
                    });
                    formMultiSatuan = formMultiSatuan.filter((x) => x.id !== ms.id);
                    await loadData();
                  }
                }}
                class="text-rose-500 font-bold px-1.5 cursor-pointer"
              >Hapus</button>
            </div>
          {/each}
          <div class="grid grid-cols-2 sm:grid-cols-5 gap-1.5 items-end">
            <input type="text" bind:value={newMsNama} placeholder="Satuan (ons/pack)" class="h-8 px-2 rounded border border-neutral-300 dark:border-neutral-700 bg-[var(--bg-surface)]" />
            <input type="number" step="0.001" bind:value={newMsKonversi} placeholder="Konversi (100)" class="h-8 px-2 rounded border border-neutral-300 dark:border-neutral-700 bg-[var(--bg-surface)]" />
            <input type="number" bind:value={newMsHargaRp} placeholder="Harga (Rp)" class="h-8 px-2 rounded border border-neutral-300 dark:border-neutral-700 bg-[var(--bg-surface)]" />
            <input type="text" bind:value={newMsBarcode} placeholder="Barcode (Ops)" class="h-8 px-2 rounded border border-neutral-300 dark:border-neutral-700 bg-[var(--bg-surface)]" />
            <button
              type="button"
              onclick={async () => {
                if (!editingId || !newMsNama.trim() || newMsHargaRp <= 0) return;
                const created = await api.post<any>('/api/barang_satuan', {
                  barang_id: editingId,
                  nama_satuan: newMsNama.trim(),
                  konversi: Number(newMsKonversi) || 1,
                  barcode: newMsBarcode.trim() || null,
                  harga_jual: Math.round(newMsHargaRp * 100)
                });
                formMultiSatuan = [...formMultiSatuan, { id: created.id, nama_satuan: created.nama_satuan, konversi: created.konversi, barcode: created.barcode || '', harga_jual_rp: newMsHargaRp }];
                newMsBarcode = '';
                await loadData();
              }}
              class="h-8 px-2.5 rounded bg-[var(--brand)] text-white font-bold cursor-pointer"
            >+ Satuan</button>
          </div>
        </div>
      {/if}
    </div>

    <!-- Live Margin Preview Card -->
    {#if canSeeProfit}
    <div class="p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/50 flex items-center justify-between text-xs">
      <div>
        <span class="text-neutral-500">Estimasi Keuntungan Bersih:</span>
        <div class="text-sm font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
          +{formatRupiah(previewLaba)} <span class="text-xs font-normal text-neutral-500">per unit</span>
        </div>
      </div>

      <div class="text-right">
        <span class="text-neutral-500">Markup Margin:</span>
        <div class="text-sm font-bold text-neutral-900 dark:text-neutral-100">
          +{previewPct}%
        </div>
      </div>
    </div>
    {/if}
  </form>

  {#snippet footer()}
    <Button
      type="button"
      variant="secondary"
      onclick={() => (isModalOpen = false)}
    >
      Batal
    </Button>

    <Button
      type="submit"
      form="barang-form"
      variant="primary"
      loading={isSubmitting}
    >
      <CheckCircle2 class="w-4 h-4" />
      <span>{isEditing ? 'Simpan Perubahan' : 'Tambah ke Katalog'}</span>
    </Button>
  {/snippet}
</Modal>

<!-- MODAL CETAK PRICE TAG / STIKER BARCODE -->
<Modal bind:open={printLabelModalOpen} title={printLabelMode === 'pricetag' ? 'Cetak Price Tag Rak' : 'Cetak Stiker Barcode'} size="lg">
  <div class="space-y-3 text-xs">
    <p class="text-[var(--text-secondary)]">Siap mencetak <strong>{selectedIds.length}</strong> label dalam format grid 3 kolom (A4 / Stiker).</p>
    <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5 max-h-[50vh] overflow-y-auto p-2 bg-neutral-100 dark:bg-neutral-900 rounded-xl">
      {#each barangList.filter((b) => selectedIds.includes(b.id)) as item}
        <div class="p-3 rounded-lg bg-white text-black border border-neutral-300 shadow-2xs">
          <div class="font-bold text-[11px] leading-tight">{item.nama_barang}</div>
          <div class="text-base font-extrabold mt-1">{formatRupiah(item.harga_jual)} <span class="text-[10px] font-normal">/{item.satuan || 'pcs'}</span></div>
          <div class="text-[10px] font-mono text-neutral-600 mt-1">{item.barcode_barang || `SKU-${item.id}`}</div>
        </div>
      {/each}
    </div>
  </div>
  {#snippet footer()}
    <Button variant="secondary" size="sm" onclick={() => printLabelModalOpen = false}>Tutup</Button>
    <Button variant="primary" size="sm" onclick={executePrintLabels}><Printer class="w-3.5 h-3.5" /> Cetak Sekarang</Button>
  {/snippet}
</Modal>

<!-- CAMERA SCANNER MODAL -->
<Modal
  bind:open={isCameraModalOpen}
  title="Scan Barcode via Kamera"
  maxWidth="max-w-md"
  onclose={closeCameraScanner}
>
  <div class="space-y-4">
    {#if cameraErrorMessage}
      <div class="p-3 rounded-lg border border-red-500/30 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-400 text-xs flex items-start gap-2">
        <AlertTriangle class="w-4 h-4 shrink-0 mt-0.5" />
        <span>{cameraErrorMessage}</span>
      </div>
    {:else}
      <div class="relative w-full aspect-video bg-black rounded-lg overflow-hidden flex items-center justify-center">
        <!-- svelte-ignore a11y_media_has_caption -->
        <video
          bind:this={videoElement}
          class="w-full h-full object-cover"
          playsinline
          muted
        ></video>

        <!-- Aim overlay box -->
        <div class="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div class="w-3/4 h-1/2 border-2 border-emerald-500 rounded-lg shadow-[0_0_0_9999px_rgba(0,0,0,0.5)] flex items-center justify-center relative">
            <div class="w-full h-0.5 bg-red-500 animate-pulse"></div>
          </div>
        </div>

        <div class="absolute bottom-2 left-0 right-0 text-center pointer-events-none">
          <span class="text-[10px] bg-black/60 text-white px-2 py-0.5 rounded-full backdrop-blur-xs">
            Arahkan garis merah ke kode barcode produk
          </span>
        </div>
      </div>
    {/if}

    <div class="flex items-center justify-end gap-2 pt-2 border-t border-neutral-200 dark:border-neutral-800">
      <Button
        type="button"
        variant="secondary"
        onclick={closeCameraScanner}
      >
        Tutup
      </Button>
    </div>
  </div>
</Modal>

<!-- Modal Kartu Stok (Stock Card Ledger) -->
<Modal bind:open={kartuStokOpen} title={kartuStokData?.barang ? `Kartu Stok: ${kartuStokData.barang.nama_barang}` : 'Kartu Stok'} size="lg">
  {#if kartuStokLoading}
    <div class="py-10 text-center text-xs text-[var(--text-muted)]">Memuat mutasi stok...</div>
  {:else if kartuStokData}
    <div class="space-y-3 text-xs">
      <div class="flex items-center justify-between p-3 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)]">
        <div>
          <div class="font-bold">{kartuStokData.barang.nama_barang}</div>
          <div class="text-[11px] text-[var(--text-muted)] font-mono">{kartuStokData.barang.barcode_barang || '-'}</div>
        </div>
        <div class="text-right">
          <div class="text-[11px] text-[var(--text-muted)]">Stok Saat Ini</div>
          <div class="text-base font-bold text-[var(--brand)]">{formatNumber(kartuStokData.barang.stok_barang)} {kartuStokData.barang.satuan}</div>
        </div>
      </div>

      <div class="max-h-80 overflow-y-auto border border-[var(--border-subtle)] rounded-xl">
        <table class="w-full text-left">
          <thead class="bg-[var(--bg-subtle)] text-[10px] uppercase text-[var(--text-muted)]">
            <tr>
              <th class="p-2.5">Waktu</th>
              <th class="p-2.5">Tipe</th>
              <th class="p-2.5">Referensi</th>
              <th class="p-2.5">Keterangan</th>
              <th class="p-2.5 text-right">Mutasi</th>
              <th class="p-2.5 text-right">Saldo</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-[var(--border-subtle)]">
            {#if kartuStokData.ledger.length === 0}
              <tr><td colspan="6" class="p-6 text-center text-[var(--text-muted)]">Belum ada riwayat mutasi stok.</td></tr>
            {:else}
              {#each kartuStokData.ledger as row}
                <tr>
                  <td class="p-2.5 whitespace-nowrap">{formatDateTime(row.created_ms)}</td>
                  <td class="p-2.5 font-semibold">{row.tipe}</td>
                  <td class="p-2.5 font-mono text-[11px]">{row.referensi}</td>
                  <td class="p-2.5 text-[var(--text-muted)]">{row.keterangan}</td>
                  <td class="p-2.5 text-right font-bold {row.delta >= 0 ? 'text-emerald-600' : 'text-rose-600'}">
                    {row.delta >= 0 ? `+${row.delta}` : row.delta}
                  </td>
                  <td class="p-2.5 text-right font-semibold tabular-nums">{row.saldo_berjalan}</td>
                </tr>
              {/each}
            {/if}
          </tbody>
        </table>
      </div>
    </div>
  {/if}
</Modal>

<!-- Modal Export / Import Data Barang (Kompatibel Kasir Pintar) -->
<Modal
  open={exportImportOpen}
  title="Export & Import Data Barang"
  size="lg"
  onclose={() => (exportImportOpen = false)}
>
  <div class="space-y-5 text-xs">
    <!-- Export Section -->
    <div class="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] space-y-3">
      <div class="flex items-center gap-2 font-bold text-sm text-[var(--text-primary)]">
        <Download class="w-4 h-4 text-[var(--brand)]" />
        <span>Export Data Produk</span>
      </div>
      <p class="text-[var(--text-muted)] leading-relaxed">
        Unduh seluruh daftar barang beserta kategori, stok, harga beli/jual, berat, diskon, letak rak, dan keterangan dalam format standar yang kompatibel dengan Excel &amp; Kasir Pintar.
      </p>
      <div class="flex flex-wrap gap-2">
        <Button variant="primary" size="sm" onclick={() => handleExportData('csv')}>
          <Download class="w-3.5 h-3.5" />
          <span>Export CSV (Excel / Kasir Pintar)</span>
        </Button>
        <Button variant="secondary" size="sm" onclick={() => handleExportData('json')}>
          <Download class="w-3.5 h-3.5" />
          <span>Export JSON</span>
        </Button>
        <Button variant="ghost" size="sm" onclick={handleDownloadTemplate}>
          <FileSpreadsheet class="w-3.5 h-3.5" />
          <span>Unduh Template CSV</span>
        </Button>
      </div>
    </div>

    <!-- Import Section -->
    <div class="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3">
      <div class="flex items-center gap-2 font-bold text-sm text-[var(--text-primary)]">
        <Upload class="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
        <span>Import Data Produk (CSV / JSON)</span>
      </div>
      <p class="text-[var(--text-muted)] leading-relaxed">
        Mendukung langsung file export dari <strong>Kasir Pintar</strong> (<code class="font-mono">kode_barang, nama_barang, kategori, stok, harga_beli, harga_jual, berat, diskon, keterangan</code>) maupun template POSTdinus. Kategori yang belum ada akan dibuat otomatis.
      </p>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label for="import-file-input" class="block font-semibold mb-1">Pilih File (.csv / .json)</label>
          <input
            id="import-file-input"
            type="file"
            accept=".csv,.json,text/csv,application/json"
            onchange={handleImportFileChange}
            class="w-full text-xs file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-[var(--brand)] file:text-white hover:file:opacity-90 cursor-pointer"
          />
        </div>
        <div>
          <label for="import-mode-select" class="block font-semibold mb-1">Mode Saat Barcode Sudah Ada</label>
          <select
            id="import-mode-select"
            bind:value={importMode}
            class="w-full h-9 px-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-[var(--bg-surface)]"
          >
            <option value="upsert">Tambah Baru &amp; Update yang Ada (Rekomendasi)</option>
            <option value="skip">Hanya Tambah Baru (Lewati Duplikat)</option>
            <option value="update">Hanya Update Produk yang Sudah Ada</option>
          </select>
        </div>
      </div>

      {#if importRows.length > 0}
        <div class="space-y-2 pt-1">
          <div class="flex items-center justify-between text-[11px]">
            <span class="font-semibold text-emerald-600 dark:text-emerald-400">
              Siap impor: {importRows.length} produk dari {importFileName}
            </span>
            <span class="text-[var(--text-muted)]">Preview 5 baris pertama</span>
          </div>
          <div class="overflow-x-auto border border-[var(--border-subtle)] rounded-lg">
            <table class="w-full text-left text-[11px]">
              <thead class="bg-[var(--bg-subtle)] text-[var(--text-muted)]">
                <tr>
                  <th class="p-2">Kode</th>
                  <th class="p-2">Nama Barang</th>
                  <th class="p-2">Kategori</th>
                  <th class="p-2 text-right">Stok</th>
                  <th class="p-2 text-right">Harga Beli</th>
                  <th class="p-2 text-right">Harga Jual</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-[var(--border-subtle)]">
                {#each importRows.slice(0, 5) as r}
                  <tr>
                    <td class="p-2 font-mono">{r.kode_barang ?? r.barcode_barang ?? r.sku ?? '-'}</td>
                    <td class="p-2 font-semibold">{r.nama_barang ?? r.name ?? '-'}</td>
                    <td class="p-2">{r.kategori ?? r.category ?? '-'}</td>
                    <td class="p-2 text-right tabular-nums">{r.stok ?? r.stok_barang ?? r.quantity ?? 0}</td>
                    <td class="p-2 text-right tabular-nums">{r.harga_beli ?? r.harga_modal ?? r.purchase_price ?? 0}</td>
                    <td class="p-2 text-right tabular-nums font-semibold">{r.harga_jual ?? r.sell_price ?? 0}</td>
                  </tr>
                {/each}
              </tbody>
            </table>
          </div>
        </div>
      {/if}

      {#if importResult}
        <div class="p-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 space-y-1">
          <div class="font-bold">Ringkasan Hasil Impor ({importResult.total} baris):</div>
          <div class="flex flex-wrap gap-3 text-[11px]">
            <span>Ditambahkan: <strong>{importResult.inserted}</strong></span>
            <span>Diperbarui: <strong>{importResult.updated}</strong></span>
            <span>Dilewati: <strong>{importResult.skipped}</strong></span>
            <span>Kategori Baru: <strong>{importResult.categoriesCreated}</strong></span>
            {#if importResult.errors.length > 0}
              <span class="text-rose-600 dark:text-rose-400">Error: <strong>{importResult.errors.length}</strong></span>
            {/if}
          </div>
          {#if importResult.errors.length > 0}
            <ul class="list-disc pl-4 text-[11px] text-rose-600 dark:text-rose-400 max-h-24 overflow-y-auto pt-1">
              {#each importResult.errors.slice(0, 10) as err}
                <li>Baris {err.row} ({err.name || 'tanpa nama'}): {err.error}</li>
              {/each}
            </ul>
          {/if}
        </div>
      {/if}

      <div class="flex justify-end gap-2 pt-2">
        <Button variant="ghost" size="sm" onclick={() => (exportImportOpen = false)}>Tutup</Button>
        <Button
          variant="primary"
          size="sm"
          loading={importLoading}
          disabled={importRows.length === 0 || importLoading}
          onclick={handleExecuteImport}
        >
          <Upload class="w-3.5 h-3.5" />
          <span>Mulai Impor ({importRows.length} produk)</span>
        </Button>
      </div>
    </div>
  </div>
</Modal>
