<svelte:head>
  <title>POSTdinus | Settings</title>
</svelte:head>

<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { fly } from 'svelte/transition';
  import { api } from '../../api/api';
  import { toast } from '../../stores/toast.svelte';
  import { sse } from '../../stores/sse.svelte';
  import { auth } from '../../stores/auth.svelte';
  import { shortcutsStore } from '../../stores/shortcuts.svelte';
  import Button from '../../components/ui/Button.svelte';
  import Input from '../../components/ui/Input.svelte';
  import Card from '../../components/ui/Card.svelte';
  import Badge from '../../components/ui/Badge.svelte';
  import Skeleton from '../../components/ui/Skeleton.svelte';
  import CodeEditor from '../../components/ui/CodeEditor.svelte';
  import Modal from '../../components/ui/Modal.svelte';
  import {
    renderReceiptHtml,
    printReceiptDetailed,
    listDesktopPrinters,
    buildTestPrintHtml,
    autoResizeReceiptIframe,
    RECEIPT_PRESETS,
    TEMPLATE_VARIABLES,
    type StoreInfo,
    type DesktopPrinterInfo
  } from '../../utils/receipt';
  import {
    DEFAULT_SHORTCUTS,
    SHORTCUT_DEFINITIONS,
    formatKeyboardEventCombo,
    formatShortcutDisplay,
    findShortcutConflicts,
    mergeShortcuts,
    type ShortcutActionKey,
    type ShortcutMap
  } from '../../utils/shortcuts';
  import { formatRupiah, formatDateTime } from '../../utils/format';
  import { cycleTabByArrow } from '../../utils/tabs';
  import {
    decodeQRFromImage,
    generateQRCodeDataUrl,
    extractMerchantName
  } from '../../utils/qris';
  import {
    testKickCashDrawer,
    requestSerialPort,
    type CashDrawerConfig,
    DEFAULT_CASHDRAWER_CONFIG
  } from '../../utils/cashdrawer';
  import { isDesktopApp } from '../../utils/platform';
  import {
    Settings,
    Store,
    Receipt,
    Phone,
    MapPin,
    FileText,
    Save,
    Download,
    RefreshCw,
    CheckCircle2,
    AlertCircle,
    AlertTriangle,
    Eye,
    Printer,
    Sparkles,
    Code2,
    Copy,
    RotateCcw,
    Search,
    FileCode,
    Loader2,
    QrCode,
    Upload,
    Zap,
    Image as ImageIcon,
    Trash2,
    Coins,
    Cable,
    Play,
    Check,
    Info,
    Sliders,
    Wifi,
    Globe,
    Laptop,
    Smartphone,
    Network,
    ExternalLink,
    ShieldCheck,
    Terminal,
    Keyboard
  } from 'lucide-svelte';

  export interface StoreSettings {
    id: number;
    name: string | null;
    desc: string | null;
    address: string | null;
    phone_num: string | null;
    logo?: string | null;
  }

  export interface StrukSettings {
    enabled?: boolean | string | null;
    content?: string | null;
    store_struk?: string | null;
    value?: string | null;
    auto_print?: boolean | string | null;
    silent_print?: boolean | string | null;
    compact_mode?: boolean | string | null;
    paper_width?: '58mm' | '80mm' | string | null;
    printer_name?: string | null;
  }

  export interface NetworkInterfaceInfo {
    name: string;
    ip: string;
    family: string;
    mac: string;
    url: string;
    is_wifi: boolean;
    is_ethernet: boolean;
  }

  export interface NetworkInfo {
    status: string;
    hostname: string;
    port: number;
    protocol: string;
    portSuffix: string;
    is_all_interfaces: boolean;
    primary_url: string;
    interfaces: NetworkInterfaceInfo[];
    firewall_command: string;
  }

  let loading = $state(true);
  let activeTab = $state<'toko' | 'struk' | 'shortcuts' | 'qris' | 'cashdrawer' | 'network' | 'supervisor'>('toko');

  // Supervisor PIN settings state
  let supPinEnabled = $state(false);
  let supPinCode = $state('123456');
  let supPinThreshold = $state(50000);
  let isSavingSup = $state(false);

  // Member Poin settings state
  let memPoinEnabled = $state(true);
  let memPoinPerRupiah = $state(10000);
  let memNilaiTukarPoin = $state(500);
  let isSavingMem = $state(false);

  async function fetchSupervisorSettings() {
    try {
      const [res, memRes] = await Promise.all([
        api.get<any>('/api/settings/supervisor'),
        api.get<any>('/api/settings/member').catch(() => null)
      ]);
      if (res) {
        supPinEnabled = Boolean(res.pin_enabled);
        supPinCode = res.pin_code || '123456';
        supPinThreshold = Number(res.pin_threshold) || 50000;
      }
      if (memRes) {
        memPoinEnabled = Boolean(memRes.poin_enabled);
        memPoinPerRupiah = Number(memRes.poin_per_rupiah) || 10000;
        memNilaiTukarPoin = Number(memRes.nilai_tukar_poin) || 500;
      }
    } catch {}
  }

  async function saveMemberPoinSettings() {
    isSavingMem = true;
    try {
      await api.patch('/api/settings/member', {
        poin_enabled: memPoinEnabled,
        poin_per_rupiah: Number(memPoinPerRupiah) || 10000,
        nilai_tukar_poin: Number(memNilaiTukarPoin) || 500
      });
      toast.success('Pengaturan Poin Member berhasil disimpan!');
    } catch {
      toast.error('Gagal menyimpan pengaturan Poin Member.');
    } finally {
      isSavingMem = false;
    }
  }

  async function saveSupervisorSettings() {
    if (supPinCode.trim().length < 4) {
      toast.warning('PIN Supervisor minimal 4 karakter.');
      return;
    }
    isSavingSup = true;
    try {
      await api.patch('/api/settings/supervisor', {
        pin_enabled: supPinEnabled,
        pin_code: supPinCode.trim(),
        pin_threshold: Number(supPinThreshold) || 0
      });
      toast.success('Pengaturan PIN Supervisor berhasil disimpan!');
    } catch {
      toast.error('Gagal menyimpan pengaturan PIN Supervisor.');
    } finally {
      isSavingSup = false;
    }
  }

  // Network Multi-Device LAN state
  let networkInfo = $state<NetworkInfo | null>(null);
  let loadingNetwork = $state(false);
  let networkQRCodes = $state<Record<string, string>>({});
  let copiedNetworkUrl = $state<string | null>(null);
  let copiedFirewallCmd = $state(false);

  // Desktop Auto-Updater state (GitHub Releases)
  const inDesktopApp = isDesktopApp();
  let desktopVersion = $state('2.5.1');
  let checkingUpdate = $state(false);
  let downloadingUpdate = $state(false);
  let updateProgress = $state(0);
  let updateInfo = $state<{
    ok: boolean;
    currentVersion: string;
    latestVersion?: string;
    hasUpdate: boolean;
    releaseUrl?: string;
    releaseNotes?: string;
    error?: string;
    asset?: { name: string; url: string; size: number } | null;
  } | null>(null);
  let unsubUpdateProgress: (() => void) | null = null;

  async function initDesktopUpdaterInfo() {
    if (!inDesktopApp) return;
    try {
      const bridge = (window as any).postdinusDesktop;
      if (typeof bridge?.getVersion === 'function') {
        desktopVersion = await bridge.getVersion();
      }
      if (typeof bridge?.onUpdateProgress === 'function') {
        unsubUpdateProgress = bridge.onUpdateProgress((prog: any) => {
          updateProgress = Number(prog?.percent || 0);
        });
      }
    } catch {}
  }

  async function handleCheckDesktopUpdate() {
    const bridge = (window as any).postdinusDesktop;
    if (!bridge?.checkForUpdates) return;
    checkingUpdate = true;
    try {
      const res = await bridge.checkForUpdates();
      updateInfo = res;
      if (!res.ok) {
        toast.warning(res.error || 'Tidak dapat memeriksa pembaruan saat ini (mode offline).');
      } else if (res.hasUpdate) {
        toast.info(`Pembaruan baru POSTdinus v${res.latestVersion} tersedia!`);
      } else {
        toast.success(`POSTdinus Desktop Anda sudah versi terbaru (v${res.currentVersion}).`);
      }
    } catch (err: any) {
      toast.error('Gagal memeriksa pembaruan: ' + (err?.message || ''));
    } finally {
      checkingUpdate = false;
    }
  }

  async function handleInstallDesktopUpdate() {
    const bridge = (window as any).postdinusDesktop;
    if (!bridge?.downloadAndInstallUpdate || !updateInfo?.asset) return;
    downloadingUpdate = true;
    updateProgress = 0;
    try {
      const res = await bridge.downloadAndInstallUpdate(updateInfo.asset);
      if (!res?.ok) {
        toast.error(res?.error || 'Gagal mengunduh pembaruan.');
      } else {
        toast.success('Installer diunduh! Aplikasi akan menutup sebentar untuk memasang update.');
      }
    } catch (err: any) {
      toast.error('Gagal memasang update: ' + (err?.message || ''));
    } finally {
      downloadingUpdate = false;
    }
  }

  // Store form state
  let namaToko = $state('');
  let initialNamaToko = $state('');
  let deskripsiToko = $state('');
  let initialDeskripsiToko = $state('');
  let alamatToko = $state('');
  let initialAlamatToko = $state('');
  let teleponToko = $state('');
  let initialTeleponToko = $state('');
  let logoToko = $state('');
  let initialLogoToko = $state('');
  let logoPreview = $state<string | null>(null);
  let isUploadingLogo = $state(false);
  let logoFileError = $state<string | null>(null);
  let fileInputEl = $state<HTMLInputElement | null>(null);
  let isSavingStore = $state(false);
  let storeErrorMessage = $state<string | null>(null);
  let namaTokoError = $state<string | null>(null);
  let teleponTokoError = $state<string | null>(null);

  const isStoreChanged = $derived(
    namaToko !== initialNamaToko ||
    deskripsiToko !== initialDeskripsiToko ||
    alamatToko !== initialAlamatToko ||
    teleponToko !== initialTeleponToko ||
    logoToko !== initialLogoToko
  );

  // Struk HTML form state
  let isStrukEnabled = $state(true);
  let initialStrukEnabled = $state(true);
  let strukContent = $state('');
  let initialStrukContent = $state('');
  let strukAutoPrint = $state(false);
  let initialStrukAutoPrint = $state(false);
  let strukSilentPrint = $state(true);
  let initialStrukSilentPrint = $state(true);
  let strukCompactMode = $state(false);
  let initialStrukCompactMode = $state(false);
  let strukPaperWidth = $state<'58mm' | '80mm'>('58mm');
  let initialStrukPaperWidth = $state<'58mm' | '80mm'>('58mm');
  let strukPrinterName = $state('');
  let initialStrukPrinterName = $state('');
  let desktopPrintersAvailable = $state(false);
  let desktopPrinters = $state<DesktopPrinterInfo[]>([]);
  let loadingPrinters = $state(false);
  let printerLoadError = $state<string | null>(null);
  let isTestingPrinter = $state(false);
  let isSavingStruk = $state(false);
  let strukErrorMessage = $state<string | null>(null);
  let previewWidth = $state<'58mm' | '80mm'>('58mm');
  let copiedVariable = $state<string | null>(null);

  const isStrukChanged = $derived(
    strukContent !== initialStrukContent ||
    isStrukEnabled !== initialStrukEnabled ||
    strukAutoPrint !== initialStrukAutoPrint ||
    strukSilentPrint !== initialStrukSilentPrint ||
    strukCompactMode !== initialStrukCompactMode ||
    strukPaperWidth !== initialStrukPaperWidth ||
    strukPrinterName !== initialStrukPrinterName
  );

  const isSavedPrinterMissing = $derived(
    Boolean(
      desktopPrintersAvailable &&
      strukPrinterName &&
      desktopPrinters.length > 0 &&
      !desktopPrinters.some((p) => p.name === strukPrinterName || p.displayName === strukPrinterName)
    )
  );

  // Keyboard Shortcuts form state
  let shortcuts = $state<ShortcutMap>({ ...DEFAULT_SHORTCUTS });
  let initialShortcuts = $state<ShortcutMap>({ ...DEFAULT_SHORTCUTS });
  let capturingShortcutKey = $state<ShortcutActionKey | null>(null);
  let shortcutScopeFilter = $state<'all' | 'Kasir' | 'Pembayaran' | 'Navigasi Global'>('all');
  let shortcutSearchQuery = $state('');
  let isSavingShortcuts = $state(false);
  let shortcutsErrorMessage = $state<string | null>(null);

  const shortcutConflicts = $derived(findShortcutConflicts(shortcuts));
  const hasShortcutConflicts = $derived(Object.keys(shortcutConflicts).length > 0);
  const isShortcutsChanged = $derived(
    SHORTCUT_DEFINITIONS.some((def) => shortcuts[def.key] !== initialShortcuts[def.key])
  );
  const filteredShortcutDefinitions = $derived(
    SHORTCUT_DEFINITIONS.filter((def) => {
      if (shortcutScopeFilter !== 'all' && def.scope !== shortcutScopeFilter) return false;
      const q = shortcutSearchQuery.trim().toLowerCase();
      if (!q) return true;
      return (
        def.label.toLowerCase().includes(q) ||
        def.description.toLowerCase().includes(q) ||
        def.scope.toLowerCase().includes(q) ||
        formatShortcutDisplay(shortcuts[def.key]).toLowerCase().includes(q)
      );
    })
  );

  // QRIS form state
  let qrisEnabled = $state(false);
  let initialQrisEnabled = $state(false);
  let qrisPayload = $state('');
  let initialQrisPayload = $state('');
  let qrisMerchantName = $state('');
  let initialQrisMerchantName = $state('');
  let qrisMode = $state<'dynamic' | 'static'>('dynamic');
  let initialQrisMode = $state<'dynamic' | 'static'>('dynamic');
  let isSavingQris = $state(false);
  let qrisErrorMessage = $state<string | null>(null);
  let isDecodingQris = $state(false);
  let qrisPreviewDataUrl = $state('');

  const isQrisChanged = $derived(
    qrisEnabled !== initialQrisEnabled ||
    qrisPayload !== initialQrisPayload ||
    qrisMerchantName !== initialQrisMerchantName ||
    qrisMode !== initialQrisMode
  );

  // Cash Drawer form state
  let cdEnabled = $state(false);
  let initialCdEnabled = $state(false);
  let cdConnectionType = $state<'printer' | 'serial'>('printer');
  let initialCdConnectionType = $state<'printer' | 'serial'>('printer');
  let cdKickCommand = $state<'standard' | 'pin5' | 'custom'>('standard');
  let initialCdKickCommand = $state<'standard' | 'pin5' | 'custom'>('standard');
  let cdCustomHex = $state('1b700019fa');
  let initialCdCustomHex = $state('1b700019fa');
  let cdTriggerOn = $state<'cash_only' | 'all'>('cash_only');
  let initialCdTriggerOn = $state<'cash_only' | 'all'>('cash_only');
  let cdAutoOpen = $state(true);
  let initialCdAutoOpen = $state(true);
  let cdBaudRate = $state(9600);
  let initialCdBaudRate = $state(9600);
  let isSavingCd = $state(false);
  let cdErrorMessage = $state<string | null>(null);
  let isTestingKick = $state(false);
  let serialPortLabel = $state<string | null>(null);

  const isCdChanged = $derived(
    cdEnabled !== initialCdEnabled ||
    cdConnectionType !== initialCdConnectionType ||
    cdKickCommand !== initialCdKickCommand ||
    cdCustomHex !== initialCdCustomHex ||
    cdTriggerOn !== initialCdTriggerOn ||
    cdAutoOpen !== initialCdAutoOpen ||
    cdBaudRate !== initialCdBaudRate
  );

  const hasUnsavedChanges = $derived(isStoreChanged || isStrukChanged || isShortcutsChanged || isQrisChanged || isCdChanged);

  // Variable modal dialog state
  let showVariableModal = $state(false);
  let variableSearchQuery = $state('');
  let selectedCategory = $state<'all' | 'toko' | 'transaksi' | 'produk' | 'pembayaran'>('all');

  const filteredVariables = $derived(
    TEMPLATE_VARIABLES.filter((v) => {
      const matchCategory = selectedCategory === 'all' || v.category === selectedCategory;
      const matchQuery =
        !variableSearchQuery.trim() ||
        v.key.toLowerCase().includes(variableSearchQuery.toLowerCase()) ||
        v.label.toLowerCase().includes(variableSearchQuery.toLowerCase()) ||
        v.example.toLowerCase().includes(variableSearchQuery.toLowerCase());
      return matchCategory && matchQuery;
    })
  );

  // Sample data for real-time live preview
  const sampleStoreInfo = $derived<StoreInfo>({
    name: namaToko.trim() || 'EXAMPLE MART',
    desc: deskripsiToko.trim() || 'Sahabat Belanja Hemat',
    address: alamatToko.trim() || 'Jl. Example No. 1, Jakarta',
    phone_num: teleponToko.trim() || '0812-3456-7890',
    logo: logoPreview || logoToko || null,
  });

  const sampleReceiptData = {
    receiptNo: 'SM-20260719-004281',
    timestamp: Date.now(),
    cashierName: 'Kasir Utama',
    totalItems: 7,
    totalAmount: 17200000,
    cashPaid: 20000000,
    changeAmount: 2800000,
    items: [
      { nama_barang: 'Indomie Goreng Rasa Ayam Geprek Sambal Korek Pedas Nampol Limited Edition', harga_jual: 350000, jumlah_barang: 2 },
      { nama_barang: 'Beras Ramos Super 5kg Kemasan Karung Premium', harga_jual: 6750000, jumlah_barang: 1 },
      { nama_barang: 'Minyak Goreng Bimoli 2 Liter Pouch', harga_jual: 3600000, jumlah_barang: 1 },
      { nama_barang: 'Telur Ayam Segar 1kg', harga_jual: 2800000, jumlah_barang: 1 },
      { nama_barang: 'Kopi Kapal Api Special Mix 10s', harga_jual: 1650000, jumlah_barang: 1 },
      { nama_barang: 'Roti Tawar Gandum Sari', harga_jual: 1400000, jumlah_barang: 1 },
      { nama_barang: 'Sabun Cair Lifebuoy 450ml', harga_jual: 650000, jumlah_barang: 1 }
    ]
  };

  const renderedPreviewHtml = $derived(
    renderReceiptHtml(strukContent, sampleReceiptData, sampleStoreInfo, {
      compact_mode: strukCompactMode,
      paper_width: previewWidth,
    })
  );

  let previewIframeEl: HTMLIFrameElement | null = $state(null);

  $effect(() => {
    void renderedPreviewHtml;
    const el = previewIframeEl;
    if (el) {
      setTimeout(() => autoResizeReceiptIframe(el, 320, 1400), 60);
    }
  });

  $effect(() => {
    if (qrisPayload && qrisPayload.trim()) {
      generateQRCodeDataUrl(qrisPayload.trim(), 240)
        .then(url => { qrisPreviewDataUrl = url; })
        .catch(() => { qrisPreviewDataUrl = ''; });
    } else {
      qrisPreviewDataUrl = '';
    }
  });

  async function fetchData(silent = false) {
    if (!silent) loading = true;
    try {
      const [storeRes, strukRes, shortcutsRes, qrisRes, cdRes, netRes] = await Promise.all([
        api.get<StoreSettings>('/api/settings/toko').catch(() => null),
        api.get<StrukSettings>('/api/settings/struk').catch((err) => {
          console.error('Failed fetching struk settings:', err);
          return null;
        }),
        api.get<Record<string, string>>('/api/settings/shortcuts').catch(() => null),
        api.get<any>('/api/settings/qris').catch(() => null),
        api.get<any>('/api/settings/cashdrawer').catch(() => null),
        api.get<any>('/api/settings/network').catch(() => null),
      ]);

      if (shortcutsRes && typeof shortcutsRes === 'object') {
        const merged = mergeShortcuts(shortcutsRes);
        shortcuts = { ...merged };
        initialShortcuts = { ...merged };
      }

      if (netRes && netRes.status === 'ok') {
        networkInfo = netRes;
        for (const iface of (netRes.interfaces || [])) {
          generateQRCodeDataUrl(iface.connect_url || iface.url, 200)
            .then(qr => {
              networkQRCodes[iface.url] = qr;
            })
            .catch(() => {});
        }
      }

      if (storeRes) {
        const n = storeRes.name || '';
        const d = storeRes.desc || '';
        const a = storeRes.address || '';
        const p = storeRes.phone_num || '';
        const lg = storeRes.logo || '';
        namaToko = n;
        initialNamaToko = n;
        deskripsiToko = d;
        initialDeskripsiToko = d;
        alamatToko = a;
        initialAlamatToko = a;
        teleponToko = p;
        initialTeleponToko = p;
        logoToko = lg;
        initialLogoToko = lg;
        logoPreview = lg || null;
      }

      if (strukRes) {
        const rawEnabled = strukRes.enabled;
        const isEnabled = rawEnabled === undefined || rawEnabled === null
          ? true
          : String(rawEnabled).toLowerCase() === 'true' || String(rawEnabled) === '1';
        isStrukEnabled = isEnabled;
        initialStrukEnabled = isEnabled;

        const autoPrintVal = strukRes.auto_print === true || String(strukRes.auto_print).toLowerCase() === 'true';
        strukAutoPrint = autoPrintVal;
        initialStrukAutoPrint = autoPrintVal;

        const silentPrintVal = strukRes.silent_print === undefined || strukRes.silent_print === null
          ? true
          : strukRes.silent_print === true || String(strukRes.silent_print).toLowerCase() === 'true';
        strukSilentPrint = silentPrintVal;
        initialStrukSilentPrint = silentPrintVal;

        const compactVal = strukRes.compact_mode === true || String(strukRes.compact_mode).toLowerCase() === 'true';
        strukCompactMode = compactVal;
        initialStrukCompactMode = compactVal;

        const pw: '58mm' | '80mm' = strukRes.paper_width === '80mm' ? '80mm' : '58mm';
        strukPaperWidth = pw;
        initialStrukPaperWidth = pw;
        previewWidth = pw;

        const pName = typeof strukRes.printer_name === 'string' ? strukRes.printer_name : '';
        strukPrinterName = pName;
        initialStrukPrinterName = pName;

        const rawContent = strukRes.content ?? strukRes.store_struk ?? strukRes.value ?? '';
        const loaded = rawContent.trim() ? rawContent : RECEIPT_PRESETS[0].template;
        strukContent = loaded;
        initialStrukContent = loaded;
      } else {
        isStrukEnabled = true;
        initialStrukEnabled = true;
        strukAutoPrint = false;
        initialStrukAutoPrint = false;
        strukSilentPrint = true;
        initialStrukSilentPrint = true;
        strukCompactMode = false;
        initialStrukCompactMode = false;
        strukPaperWidth = '58mm';
        initialStrukPaperWidth = '58mm';
        previewWidth = '58mm';
        strukPrinterName = '';
        initialStrukPrinterName = '';
        strukContent = RECEIPT_PRESETS[0].template;
        initialStrukContent = RECEIPT_PRESETS[0].template;
      }

      if (qrisRes) {
        const isEnabled = qrisRes.qris_enabled === true || qrisRes.qris_enabled === 'true';
        qrisEnabled = isEnabled;
        initialQrisEnabled = isEnabled;
        const payload = qrisRes.qris_payload || '';
        qrisPayload = payload;
        initialQrisPayload = payload;
        const merchant = qrisRes.qris_merchant_name || '';
        qrisMerchantName = merchant;
        initialQrisMerchantName = merchant;
        const mode = qrisRes.qris_mode === 'static' ? 'static' : 'dynamic';
        qrisMode = mode;
        initialQrisMode = mode;
      }

      if (cdRes) {
        const isCdOn = cdRes.enabled === true || cdRes.enabled === 'true';
        cdEnabled = isCdOn;
        initialCdEnabled = isCdOn;
        const connType = cdRes.connection_type === 'serial' ? 'serial' : 'printer';
        cdConnectionType = connType;
        initialCdConnectionType = connType;
        const kickCmd = cdRes.kick_command || 'standard';
        cdKickCommand = kickCmd;
        initialCdKickCommand = kickCmd;
        const hex = cdRes.custom_hex || '1b700019fa';
        cdCustomHex = hex;
        initialCdCustomHex = hex;
        const trig = cdRes.trigger_on === 'all' ? 'all' : 'cash_only';
        cdTriggerOn = trig;
        initialCdTriggerOn = trig;
        const auto = cdRes.auto_open !== false && cdRes.auto_open !== 'false';
        cdAutoOpen = auto;
        initialCdAutoOpen = auto;
        const baud = Number(cdRes.baud_rate) || 9600;
        cdBaudRate = baud;
        initialCdBaudRate = baud;
      }
    } catch (err: any) {
      toast.error('Gagal memuat pengaturan: ' + (err.message || ''));
    } finally {
      if (!silent) loading = false;
    }
  }

  async function fetchNetworkInfo() {
    loadingNetwork = true;
    try {
      const res = await api.get<any>('/api/settings/network');
      if (res && res.status === 'ok') {
        networkInfo = res;
        for (const iface of (res.interfaces || [])) {
          generateQRCodeDataUrl(iface.connect_url || iface.url, 200)
            .then(qr => {
              networkQRCodes[iface.url] = qr;
            })
            .catch(() => {});
        }
      }
    } catch (err: any) {
      console.error('Failed fetching network info:', err);
      toast.error('Gagal mendeteksi informasi jaringan server: ' + (err?.message || ''));
    } finally {
      loadingNetwork = false;
    }
  }

  function copyNetworkItem(text: string, type: 'url' | 'cmd', key?: string) {
    navigator.clipboard.writeText(text).then(() => {
      if (type === 'url' && key) {
        copiedNetworkUrl = key;
        setTimeout(() => (copiedNetworkUrl = null), 2500);
        toast.success(`URL ${text} berhasil disalin ke clipboard!`);
      } else if (type === 'cmd') {
        copiedFirewallCmd = true;
        setTimeout(() => (copiedFirewallCmd = false), 2500);
        toast.success('Perintah Firewall Windows berhasil disalin!');
      }
    }).catch(() => {
      toast.error('Gagal menyalin teks ke clipboard.');
    });
  }

  async function handleSaveStore(): Promise<boolean> {
    storeErrorMessage = null;
    namaTokoError = null;
    teleponTokoError = null;

    let hasError = false;

    const name = namaToko.trim();
    if (!name) {
      namaTokoError = 'Nama toko wajib diisi.';
      hasError = true;
    }

    const phone = teleponToko.trim();
    if (phone && !/^[0-9+\-\s()]+$/.test(phone)) {
      teleponTokoError = 'Format nomor telepon tidak valid. Gunakan angka dan tanda tambah/minus saja.';
      hasError = true;
    }

    if (hasError) return false;

    isSavingStore = true;
    try {
      const payload: Record<string, any> = {
        nama_toko: name,
        deskripsi_toko: deskripsiToko.trim(),
        alamat_toko: alamatToko.trim(),
        telepon_toko: phone,
        logo: logoToko,
      };

      const res = await api.patch<any>('/api/settings/toko', payload);
      await auth.fetchPublicInfo();
      initialNamaToko = name;
      initialDeskripsiToko = deskripsiToko.trim();
      initialAlamatToko = alamatToko.trim();
      initialTeleponToko = phone;
      if (res && res.logo !== undefined) {
        logoToko = res.logo;
        initialLogoToko = res.logo;
        logoPreview = res.logo || null;
      } else {
        initialLogoToko = logoToko;
      }
      return true;
    } catch (err: any) {
      storeErrorMessage = err.message || 'Gagal menyimpan pengaturan toko.';
      toast.error(storeErrorMessage);
      return false;
    } finally {
      isSavingStore = false;
    }
  }

  async function handleLogoSelect(e: Event) {
    const target = e.target as HTMLInputElement;
    const file = target.files?.[0];
    if (!file) return;

    logoFileError = null;

    const validTypes = ['image/png', 'image/jpeg', 'image/webp'];
    if (!validTypes.includes(file.type)) {
      logoFileError = 'Format file tidak didukung. Gunakan file PNG, JPG, atau WebP.';
      toast.error(logoFileError);
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      logoFileError = 'Ukuran file terlalu besar. Maksimal 2MB.';
      toast.error(logoFileError);
      return;
    }

    isUploadingLogo = true;
    try {
      const reader = new FileReader();
      reader.onload = (loadEvt) => {
        const dataUrl = loadEvt.target?.result as string;
        logoPreview = dataUrl;
        logoToko = dataUrl;
        isUploadingLogo = false;
        toast.success('Logo berhasil dipilih! Klik Simpan Pengaturan Toko untuk menerapkan.');
      };
      reader.onerror = () => {
        isUploadingLogo = false;
        logoFileError = 'Gagal membaca file gambar.';
        toast.error(logoFileError);
      };
      reader.readAsDataURL(file);
    } catch (err: any) {
      isUploadingLogo = false;
      logoFileError = err.message || 'Gagal memproses gambar.';
      toast.error(logoFileError);
    }
  }

  function handleRemoveLogo() {
    logoPreview = null;
    logoToko = '';
    logoFileError = null;
    if (fileInputEl) fileInputEl.value = '';
    toast.info('Logo ditandai untuk dihapus. Klik Simpan Pengaturan Toko untuk menerapkan.');
  }

  async function refreshPrintersList() {
    loadingPrinters = true;
    printerLoadError = null;
    try {
      const res = await listDesktopPrinters();
      desktopPrintersAvailable = res.available;
      desktopPrinters = res.printers;
      if (res.error) printerLoadError = res.error;
    } finally {
      loadingPrinters = false;
    }
  }

  async function handleSaveStruk(): Promise<boolean> {
    strukErrorMessage = null;
    isSavingStruk = true;
    try {
      await api.patch('/api/settings/struk', {
        enabled: isStrukEnabled,
        content: strukContent,
        auto_print: strukAutoPrint,
        silent_print: strukSilentPrint,
        compact_mode: strukCompactMode,
        paper_width: strukPaperWidth,
        printer_name: strukPrinterName,
      });
      initialStrukContent = strukContent;
      initialStrukEnabled = isStrukEnabled;
      initialStrukAutoPrint = strukAutoPrint;
      initialStrukSilentPrint = strukSilentPrint;
      initialStrukCompactMode = strukCompactMode;
      initialStrukPaperWidth = strukPaperWidth;
      initialStrukPrinterName = strukPrinterName;
      toast.success('Pengaturan format struk & printer berhasil disimpan!');
      return true;
    } catch (err: any) {
      strukErrorMessage = err.message || 'Gagal menyimpan format struk.';
      toast.error(strukErrorMessage);
      return false;
    } finally {
      isSavingStruk = false;
    }
  }

  async function handleSaveShortcuts(): Promise<boolean> {
    shortcutsErrorMessage = null;
    if (hasShortcutConflicts) {
      shortcutsErrorMessage = 'Terdapat tombol shortcut yang bentrok. Pastikan setiap aksi memakai tombol unik.';
      toast.error(shortcutsErrorMessage);
      return false;
    }
    isSavingShortcuts = true;
    try {
      await api.patch('/api/settings/shortcuts', { ...shortcuts });
      initialShortcuts = { ...shortcuts };
      shortcutsStore.apply(shortcuts);
      toast.success('Pengaturan tombol shortcut berhasil disimpan & disinkronkan ke seluruh layar!');
      return true;
    } catch (err: any) {
      shortcutsErrorMessage = err.message || 'Gagal menyimpan pengaturan shortcut.';
      toast.error(shortcutsErrorMessage);
      return false;
    } finally {
      isSavingShortcuts = false;
    }
  }

  function setCapturingShortcut(key: ShortcutActionKey | null) {
    capturingShortcutKey = key;
    shortcutsStore.capturing = key !== null;
  }

  function resetShortcutsToDefault() {
    shortcuts = { ...DEFAULT_SHORTCUTS };
    setCapturingShortcut(null);
    shortcutsErrorMessage = null;
    toast.info('Shortcut dikembalikan ke bawaan. Klik Simpan untuk menerapkan.');
  }

  function handleCaptureShortcutKeydown(e: KeyboardEvent) {
    if (!capturingShortcutKey) return;
    e.preventDefault();
    e.stopPropagation();

    if (e.key === 'Escape') {
      setCapturingShortcut(null);
      return;
    }

    const combo = formatKeyboardEventCombo(e);
    if (!combo) {
      toast.warning('Tombol Enter, Esc, Tab, dan panah tanpa Ctrl/Alt dicadangkan untuk navigasi.');
      return;
    }

    shortcuts[capturingShortcutKey] = combo;
    setCapturingShortcut(null);
  }

  async function handleQrisImageUpload(e: Event) {
    const target = e.target as HTMLInputElement;
    const file = target.files?.[0];
    if (!file) return;

    isDecodingQris = true;
    qrisErrorMessage = null;
    try {
      const decoded = await decodeQRFromImage(file);
      qrisPayload = decoded;
      const extracted = extractMerchantName(decoded);
      if (extracted) {
        qrisMerchantName = extracted;
      }
      toast.success('QRIS berhasil dipindai dan payload terbaca!');
    } catch (err: any) {
      qrisErrorMessage = err?.message || 'Gagal membaca QR Code dari file gambar.';
      toast.error(qrisErrorMessage);
    } finally {
      isDecodingQris = false;
      target.value = '';
    }
  }

  async function handleSaveQris(): Promise<boolean> {
    qrisErrorMessage = null;
    isSavingQris = true;
    try {
      await api.patch('/api/settings/qris', {
        qris_enabled: qrisEnabled,
        qris_payload: qrisPayload.trim(),
        qris_merchant_name: qrisMerchantName.trim(),
        qris_mode: qrisMode,
      });
      initialQrisEnabled = qrisEnabled;
      initialQrisPayload = qrisPayload.trim();
      initialQrisMerchantName = qrisMerchantName.trim();
      initialQrisMode = qrisMode;
      await auth.fetchPublicInfo();
      toast.success('Pengaturan QRIS berhasil disimpan.');
      return true;
    } catch (err: any) {
      qrisErrorMessage = err.message || 'Gagal menyimpan pengaturan QRIS.';
      toast.error(qrisErrorMessage);
      return false;
    } finally {
      isSavingQris = false;
    }
  }

  async function handleSaveCashDrawer(): Promise<boolean> {
    cdErrorMessage = null;
    isSavingCd = true;
    try {
      await api.patch('/api/settings/cashdrawer', {
        enabled: cdEnabled,
        connection_type: cdConnectionType,
        kick_command: cdKickCommand,
        custom_hex: cdCustomHex.trim(),
        trigger_on: cdTriggerOn,
        auto_open: cdAutoOpen,
        baud_rate: cdBaudRate,
      });
      initialCdEnabled = cdEnabled;
      initialCdConnectionType = cdConnectionType;
      initialCdKickCommand = cdKickCommand;
      initialCdCustomHex = cdCustomHex.trim();
      initialCdTriggerOn = cdTriggerOn;
      initialCdAutoOpen = cdAutoOpen;
      initialCdBaudRate = cdBaudRate;
      await auth.fetchPublicInfo();
      toast.success('Pengaturan Cash Drawer berhasil disimpan.');
      return true;
    } catch (err: any) {
      cdErrorMessage = err.message || 'Gagal menyimpan pengaturan Cash Drawer.';
      toast.error(cdErrorMessage);
      return false;
    } finally {
      isSavingCd = false;
    }
  }

  async function handleTestCashDrawer() {
    isTestingKick = true;
    try {
      const res = await testKickCashDrawer({
        enabled: true,
        connection_type: cdConnectionType,
        kick_command: cdKickCommand,
        custom_hex: cdCustomHex,
        baud_rate: cdBaudRate,
      });
      if (res.success) {
        toast.success(res.message);
      } else {
        toast.warning(res.message);
      }
    } catch (err: any) {
      toast.error('Gagal menguji laci kasir: ' + (err.message || err));
    } finally {
      setTimeout(() => {
        isTestingKick = false;
      }, 500);
    }
  }

  async function handleConnectSerialPort() {
    try {
      const res = await requestSerialPort(cdBaudRate);
      if (res.success) {
        serialPortLabel = res.portInfo || 'Port Serial Terhubung';
        toast.success(res.message);
      } else {
        toast.info(res.message);
      }
    } catch (err: any) {
      toast.error('Gagal menghubungkan serial port: ' + (err.message || err));
    }
  }

  async function handleSaveAll() {
    if (isSavingStore || isSavingStruk || isSavingShortcuts || isSavingQris || isSavingCd) return;

    if (isStoreChanged) {
      const ok = await handleSaveStore();
      if (!ok) {
        if (activeTab !== 'toko') activeTab = 'toko';
        return;
      }
    }

    if (isStrukChanged) {
      await handleSaveStruk();
    }

    if (isShortcutsChanged) {
      const ok = await handleSaveShortcuts();
      if (!ok && activeTab !== 'shortcuts') {
        activeTab = 'shortcuts';
        return;
      }
    }

    if (isQrisChanged) {
      await handleSaveQris();
    }

    if (isCdChanged) {
      await handleSaveCashDrawer();
    }
  }

  function handleResetAll() {
    if (isStoreChanged) {
      namaToko = initialNamaToko;
      deskripsiToko = initialDeskripsiToko;
      alamatToko = initialAlamatToko;
      teleponToko = initialTeleponToko;
      logoToko = initialLogoToko;
      logoPreview = initialLogoToko || null;
      namaTokoError = null;
      teleponTokoError = null;
      storeErrorMessage = null;
    }
    if (isStrukChanged) {
      strukContent = initialStrukContent;
      isStrukEnabled = initialStrukEnabled;
      strukAutoPrint = initialStrukAutoPrint;
      strukSilentPrint = initialStrukSilentPrint;
      strukCompactMode = initialStrukCompactMode;
      strukPaperWidth = initialStrukPaperWidth;
      strukPrinterName = initialStrukPrinterName;
      previewWidth = initialStrukPaperWidth;
      strukErrorMessage = null;
    }
    if (isShortcutsChanged) {
      shortcuts = { ...initialShortcuts };
      capturingShortcutKey = null;
      shortcutsErrorMessage = null;
    }
    if (isQrisChanged) {
      qrisEnabled = initialQrisEnabled;
      qrisPayload = initialQrisPayload;
      qrisMerchantName = initialQrisMerchantName;
      qrisMode = initialQrisMode;
      qrisErrorMessage = null;
    }
    if (isCdChanged) {
      cdEnabled = initialCdEnabled;
      cdConnectionType = initialCdConnectionType;
      cdKickCommand = initialCdKickCommand;
      cdCustomHex = initialCdCustomHex;
      cdTriggerOn = initialCdTriggerOn;
      cdAutoOpen = initialCdAutoOpen;
      cdBaudRate = initialCdBaudRate;
      cdErrorMessage = null;
    }
  }

  function applyPreset(template: string) {
    strukContent = template;
  }

  function copyVariable(key: string) {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(key);
      copiedVariable = key;
      setTimeout(() => {
        if (copiedVariable === key) copiedVariable = null;
      }, 2000);
      toast.success(`Variabel tersebut disalin ke clipboard!`);
    }
  }

  async function handleTestPrint() {
    const res = await printReceiptDetailed(renderedPreviewHtml, {
      silentPrint: strukSilentPrint,
      paperWidth: previewWidth,
      printerName: strukPrinterName,
      strictPrinter: Boolean(strukPrinterName),
    });
    if (res.ok) {
      toast.success(`Uji cetak (${previewWidth}) berhasil dikirim ke printer${res.printerUsed ? `: ${res.printerUsed}` : ''}.`);
    } else {
      toast.error(res.error || 'Gagal melakukan uji cetak. Pastikan printer terhubung.');
    }
  }

  async function handleTestDefaultPrinter() {
    isTestingPrinter = true;
    try {
      const html = buildTestPrintHtml(sampleStoreInfo, {
        paperWidth: strukPaperWidth,
        compactMode: strukCompactMode,
        printerLabel: strukPrinterName || 'Default Sistem',
      });
      const res = await printReceiptDetailed(html, {
        silentPrint: strukSilentPrint,
        paperWidth: strukPaperWidth,
        printerName: strukPrinterName,
        strictPrinter: Boolean(strukPrinterName),
      });
      if (res.ok) {
        const target = strukPrinterName || 'Default Sistem';
        toast.success(`Test print berhasil dikirim ke "${target}" (${strukPaperWidth}).`);
      } else {
        toast.error(res.error || 'Gagal melakukan test print ke printer yang dipilih.');
      }
    } finally {
      isTestingPrinter = false;
    }
  }

  // SSE Unsubscribe handler
  let sseUnsub: (() => void) | null = null;

  onMount(() => {
    fetchData();
    refreshPrintersList();
    initDesktopUpdaterInfo();
    sseUnsub = sse.subscribe((event) => {
      if (event?.code === 'UPDATE_TOKO_SETTING' || event?.code === 'UPDATE_STRUK_SETTING' || event?.code === 'UPDATE_SHORTCUTS_SETTING') {
        if (!isSavingStruk && !isSavingShortcuts && !isSavingStore && !isSavingQris && !isSavingCd && !hasUnsavedChanges) {
          fetchData(true);
        }
      }
    });
  });

    onDestroy(() => {
    shortcutsStore.capturing = false;
    if (sseUnsub) sseUnsub();
    if (unsubUpdateProgress) unsubUpdateProgress();
  });
</script>

<svelte:window
  onkeydown={(e) => {
    if (capturingShortcutKey) {
      handleCaptureShortcutKeydown(e);
      return;
    }

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      if (hasUnsavedChanges) {
        e.preventDefault();
        handleSaveAll();
      }
      return;
    }

    const tabs: Array<'toko' | 'struk' | 'shortcuts' | 'qris' | 'cashdrawer' | 'network' | 'supervisor'> = [
      'toko',
      'struk',
      'shortcuts',
      'qris',
      'cashdrawer',
      'network',
      'supervisor',
    ];
    cycleTabByArrow(e, tabs, activeTab, (next) => {
      activeTab = next;
      if (next === 'struk') refreshPrintersList();
      if (next === 'network') fetchNetworkInfo();
      if (next === 'supervisor') fetchSupervisorSettings();
    });
  }}
/>

<div class="space-y-6 max-w-6xl mx-auto pb-24">
  <!-- Page Header -->
  <div class="flex items-center justify-between gap-3 border-b border-neutral-200 dark:border-neutral-800 pb-4">
    <div class="flex items-center gap-2.5 min-w-0">
      <h1 class="text-xl font-bold tracking-tight text-neutral-900 dark:text-neutral-100 flex items-center gap-2 truncate">
        <Settings class="w-5 h-5 shrink-0 text-neutral-600 dark:text-neutral-400" />
        <span class="truncate">Pengaturan</span>
      </h1>
    </div>

    <div class="flex items-center gap-2 shrink-0">
      <Button variant="secondary" size="sm" onclick={() => fetchData()} loading={loading} title="Segarkan Data">
        <RefreshCw class="w-3.5 h-3.5" />
        <span class="hidden sm:inline">Refresh</span>
      </Button>
    </div>
  </div>

  <!-- Navigation Tabs -->
  <div class="flex items-center gap-1 sm:gap-2 border-b border-neutral-200 dark:border-neutral-800 pb-px overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
    <button
      type="button"
      onclick={() => (activeTab = 'toko')}
      class="flex items-center gap-2 px-3 sm:px-4 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer {activeTab === 'toko' ? 'border-neutral-900 dark:border-neutral-100 text-neutral-900 dark:text-neutral-100' : 'border-transparent text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100'}"
    >
      <Store class="w-3.5 h-3.5" />
      <span>Identitas & Profil Toko</span>
      {#if isStoreChanged}
        <span class="w-1.5 h-1.5 rounded-full bg-amber-500" title="Ada perubahan belum disimpan"></span>
      {/if}
    </button>

    <button
      type="button"
      onclick={() => { activeTab = 'struk'; refreshPrintersList(); }}
      class="flex items-center gap-2 px-3 sm:px-4 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer {activeTab === 'struk' ? 'border-neutral-900 dark:border-neutral-100 text-neutral-900 dark:text-neutral-100' : 'border-transparent text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100'}"
    >
      <Receipt class="w-3.5 h-3.5" />
      <span>Format Struk Belanja</span>
      {#if isStrukChanged}
        <span class="w-1.5 h-1.5 rounded-full bg-amber-500" title="Ada perubahan belum disimpan"></span>
      {/if}
    </button>

    <button
      type="button"
      onclick={() => { activeTab = 'shortcuts'; setCapturingShortcut(null); }}
      class="flex items-center gap-2 px-3 sm:px-4 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer {activeTab === 'shortcuts' ? 'border-neutral-900 dark:border-neutral-100 text-neutral-900 dark:text-neutral-100' : 'border-transparent text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100'}"
    >
      <Keyboard class="w-3.5 h-3.5" />
      <span>Shortcut Keyboard</span>
      {#if isShortcutsChanged}
        <span class="w-1.5 h-1.5 rounded-full bg-amber-500" title="Ada perubahan belum disimpan"></span>
      {/if}
    </button>

    <button
      type="button"
      onclick={() => (activeTab = 'qris')}
      class="flex items-center gap-2 px-3 sm:px-4 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer {activeTab === 'qris' ? 'border-neutral-900 dark:border-neutral-100 text-neutral-900 dark:text-neutral-100' : 'border-transparent text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100'}"
    >
      <QrCode class="w-3.5 h-3.5" />
      <span>Pembayaran QRIS Offline</span>
      {#if isQrisChanged}
        <span class="w-1.5 h-1.5 rounded-full bg-amber-500" title="Ada perubahan belum disimpan"></span>
      {/if}
    </button>

    <button
      type="button"
      onclick={() => (activeTab = 'cashdrawer')}
      class="flex items-center gap-2 px-3 sm:px-4 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer {activeTab === 'cashdrawer' ? 'border-neutral-900 dark:border-neutral-100 text-neutral-900 dark:text-neutral-100' : 'border-transparent text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100'}"
    >
      <Coins class="w-3.5 h-3.5" />
      <span>Perangkat Cash Drawer</span>
      {#if isCdChanged}
        <span class="w-1.5 h-1.5 rounded-full bg-amber-500" title="Ada perubahan belum disimpan"></span>
      {/if}
    </button>

    <button
      type="button"
      onclick={() => {
        activeTab = 'network';
        fetchNetworkInfo();
      }}
      class="flex items-center gap-2 px-3 sm:px-4 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer {activeTab === 'network' ? 'border-neutral-900 dark:border-neutral-100 text-neutral-900 dark:text-neutral-100' : 'border-transparent text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100'}"
    >
      <Wifi class="w-3.5 h-3.5" />
      <span>Akses Jaringan (LAN / Wi-Fi)</span>
    </button>

    <button
      type="button"
      onclick={() => {
        activeTab = 'supervisor';
        fetchSupervisorSettings();
      }}
      class="flex items-center gap-2 px-3 sm:px-4 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer {activeTab === 'supervisor' ? 'border-neutral-900 dark:border-neutral-100 text-neutral-900 dark:text-neutral-100' : 'border-transparent text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100'}"
    >
      <ShieldCheck class="w-3.5 h-3.5" />
      <span>PIN Supervisor</span>
    </button>
  </div>

  {#if loading}
    <div class="space-y-4">
      <Skeleton class="h-10 w-full" />
      <Skeleton class="h-64 w-full" />
    </div>
  {:else if activeTab === 'toko'}
    <!-- TAB 1: IDENTITAS TOKO -->
    <div class="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-[var(--bg-surface)] p-6 shadow-2xs">
      <form novalidate onsubmit={(e) => { e.preventDefault(); handleSaveAll(); }} class="space-y-5">
        <div>
          <h2 class="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
            Identitas & Profil Toko
          </h2>
          <p class="text-xs text-neutral-500 mt-0.5">
            Informasi ini digunakan pada variabel struk belanja.
          </p>
        </div>

        {#if storeErrorMessage}
          <div class="p-3 rounded-md border border-red-500/30 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-400 text-xs flex items-start gap-2">
            <AlertCircle class="w-4 h-4 shrink-0 mt-0.5" />
            <span>{storeErrorMessage}</span>
          </div>
        {/if}

        <!-- LOGO TOKO SECTION -->
        <div class="rounded-xl border border-neutral-200/80 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-900/40 p-4 sm:p-5">
          <div class="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div class="flex items-center gap-4">
              <!-- Logo Container / Preview -->
              <div class="relative w-20 h-20 sm:w-24 sm:h-24 rounded-lg border-2 border-dashed {logoPreview ? 'border-emerald-500/50 bg-white dark:bg-neutral-950' : 'border-neutral-300 dark:border-neutral-700 bg-white/60 dark:bg-neutral-900/60'} flex items-center justify-center overflow-hidden shrink-0 shadow-2xs group">
                {#if logoPreview}
                  <img
                    src={logoPreview}
                    alt="Logo Toko"
                    class="w-full h-full object-contain p-2"
                  />
                  <div class="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                    <button
                      type="button"
                      onclick={() => fileInputEl?.click()}
                      class="text-[10px] font-medium text-white bg-black/60 px-2 py-1 rounded hover:bg-black/80"
                    >
                      Ganti
                    </button>
                  </div>
                {:else}
                  <div class="flex flex-col items-center justify-center text-neutral-400 dark:text-neutral-500 p-2 text-center">
                    <ImageIcon class="w-7 h-7 mb-1 stroke-1" />
                    <span class="text-[10px] leading-tight font-medium">Belum Ada Logo</span>
                  </div>
                {/if}
              </div>

              <!-- Logo Info & Guide -->
              <div class="space-y-1">
                <div class="flex items-center gap-2">
                  <h3 class="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                    Logo Identitas Usaha & Struk
                  </h3>
                  {#if logoPreview}
                    <Badge variant="success" size="sm">Logo Terpasang</Badge>
                  {:else}
                    <Badge variant="neutral" size="sm">Opsional</Badge>
                  {/if}
                </div>
                <p class="text-[11px] text-neutral-500 dark:text-neutral-400 max-w-md leading-relaxed">
                  Format disarankan: PNG atau JPG transparan (maks. 2MB). Logo akan otomatis dicetak pada bagian atas struk thermal kasir & faktur belanja.
                </p>
                {#if logoFileError}
                  <p class="text-[11px] text-red-600 dark:text-red-400 font-medium">
                    {logoFileError}
                  </p>
                {/if}
              </div>
            </div>

            <!-- Upload & Remove Buttons -->
            <div class="flex items-center gap-2 w-full sm:w-auto self-end sm:self-center">
              <input
                type="file"
                bind:this={fileInputEl}
                accept="image/png,image/jpeg,image/webp"
                onchange={handleLogoSelect}
                class="hidden"
                id="logo-file-input"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onclick={() => fileInputEl?.click()}
                disabled={isUploadingLogo || isSavingStore}
                class="flex items-center gap-1.5 text-xs w-full sm:w-auto"
              >
                <Upload class="w-3.5 h-3.5" />
                <span>{logoPreview ? 'Ganti Logo' : 'Unggah Logo'}</span>
              </Button>

              {#if logoPreview}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onclick={handleRemoveLogo}
                  disabled={isUploadingLogo || isSavingStore}
                  class="text-xs text-red-600 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/30"
                  title="Hapus logo toko"
                >
                  <Trash2 class="w-3.5 h-3.5" />
                  <span class="sm:hidden">Hapus</span>
                </Button>
              {/if}
            </div>
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <Input
            id="toko-nama"
            label="Nama Toko / Usaha"
            bind:value={namaToko}
            placeholder="contoh: Toko Berkah Jaya, Minimarket POSTdinus"
            required
            error={namaTokoError}
            oninput={() => {
              if (namaToko.trim()) namaTokoError = null;
            }}
            onblur={() => {
              if (!namaToko.trim()) namaTokoError = 'Nama toko wajib diisi.';
            }}
          >
            {#snippet prefix()}
              <Store class="w-4 h-4 text-neutral-400" />
            {/snippet}
          </Input>

          <Input
            id="toko-deskripsi"
            label="Deskripsi / Slogan Singkat"
            bind:value={deskripsiToko}
            placeholder="contoh: Sahabat Belanja Hemat & Terlengkap"
          >
            {#snippet prefix()}
              <FileText class="w-4 h-4 text-neutral-400" />
            {/snippet}
          </Input>
        </div>

        <div class="space-y-1.5">
          <label for="toko-alamat" class="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
            Alamat Toko
          </label>
          <div class="relative">
            <textarea
              id="toko-alamat"
              bind:value={alamatToko}
              rows="3"
              placeholder="Jalan, nomor ruko/gedung, kelurahan, kecamatan, kota/kabupaten..."
              class="w-full px-3 py-2 text-xs rounded-md border border-neutral-300 dark:border-neutral-700 bg-[var(--bg-surface)] text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-[var(--brand)]/25 focus:border-[var(--brand)] dark:focus:ring-[var(--brand)]/25 dark:focus:border-[var(--brand)] placeholder:text-neutral-400"
            ></textarea>
          </div>
          <p class="text-[11px] text-neutral-500">Alamat lengkap fisik lokasi operasional toko.</p>
        </div>

        <div>
          <Input
            id="toko-telepon"
            label="Nomor Telepon / WhatsApp"
            bind:value={teleponToko}
            placeholder="contoh: 081234567890 / 021-1234567"
            hint="Format nomor telepon yang dapat dihubungi pelanggan."
            error={teleponTokoError}
            oninput={() => {
              if (teleponToko.trim()) teleponTokoError = null;
            }}
            onblur={() => {
              if (teleponToko.trim() && !/^[0-9+\-\s()]+$/.test(teleponToko.trim())) {
                teleponTokoError = 'Format nomor telepon tidak valid.';
              }
            }}
          >
            {#snippet prefix()}
              <Phone class="w-4 h-4 text-neutral-400" />
            {/snippet}
          </Input>
        </div>
      </form>
    </div>

  {:else if activeTab === 'struk'}
    <!-- TAB 2: FORMAT STRUK BELANJA -->
    <div class="space-y-6">
      <!-- Card Toggle: Gunakan Struk Kasir -->
      <div class="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-[var(--bg-surface)] p-5 shadow-2xs">
        <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div class="flex items-start gap-3.5">
            <div class="w-9 h-9 rounded-md bg-[var(--bg-subtle)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0 text-[var(--text-secondary)] mt-0.5">
              <Receipt class="w-5 h-5 text-[var(--brand)]" />
            </div>
            <div>
              <div class="flex items-center gap-2">
                <h3 class="text-sm font-semibold text-neutral-900 dark:text-neutral-100">Gunakan Struk Kasir</h3>
              </div>
              <p class="text-xs text-neutral-500 mt-0.5 leading-relaxed">
                Aktifkan fitur ini jika kasir Anda ingin mencetak struk belanja fisik kepada pelanggan setelah transaksi selesai.
              </p>
            </div>
          </div>

          <!-- Switch Toggle ON / OFF (local state only, saved with Discord floating bar) -->
          <div class="flex items-center gap-3 shrink-0 self-end sm:self-center">
            <span class="text-xs font-semibold tabular-nums {isStrukEnabled ? 'text-emerald-600 dark:text-emerald-400' : 'text-neutral-400 dark:text-neutral-500'}">
              {isStrukEnabled ? 'ON' : 'OFF'}
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={isStrukEnabled}
              aria-label="Gunakan Struk Kasir"
              disabled={isSavingStruk}
              onclick={() => (isStrukEnabled = !isStrukEnabled)}
              class="relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-[var(--brand)] focus:ring-offset-2 disabled:opacity-50 {isStrukEnabled ? 'bg-[var(--brand)]' : 'bg-neutral-300 dark:bg-neutral-700'}"
            >
              <span
                class="pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out {isStrukEnabled ? 'translate-x-5' : 'translate-x-0'}"
              ></span>
            </button>
          </div>
        </div>
      </div>

      <!-- Card: Cetak Cepat, Otomatis & Hemat Kertas -->
      <div
        inert={!isStrukEnabled ? true : undefined}
        class="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-[var(--bg-surface)] p-5 shadow-2xs space-y-4 transition-all duration-200 {!isStrukEnabled ? 'opacity-40 pointer-events-none select-none' : ''}"
      >
        <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-neutral-200 dark:border-neutral-800 pb-3">
          <div>
            <h3 class="text-sm font-semibold text-neutral-900 dark:text-neutral-100">Cetak Cepat &amp; Hemat Kertas</h3>
            <p class="text-xs text-neutral-500 mt-0.5">
              Percepat proses cetak struk kasir dan minimalkan pemakaian kertas thermal.
            </p>
          </div>
          <div class="flex items-center gap-1.5 bg-[var(--bg-subtle)] p-1 rounded-md border border-[var(--border-subtle)] self-start sm:self-center">
            <span class="text-[11px] font-medium text-neutral-500 px-1.5">Kertas:</span>
            <button
              type="button"
              onclick={() => { strukPaperWidth = '58mm'; previewWidth = '58mm'; }}
              class="px-2.5 py-1 rounded text-xs font-semibold transition-colors cursor-pointer {strukPaperWidth === '58mm' ? 'bg-[var(--brand)] text-white' : 'text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200/60 dark:hover:bg-neutral-800'}"
            >
              58mm
            </button>
            <button
              type="button"
              onclick={() => { strukPaperWidth = '80mm'; previewWidth = '80mm'; }}
              class="px-2.5 py-1 rounded text-xs font-semibold transition-colors cursor-pointer {strukPaperWidth === '80mm' ? 'bg-[var(--brand)] text-white' : 'text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200/60 dark:hover:bg-neutral-800'}"
            >
              80mm
            </button>
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
          <label class="flex items-start justify-between gap-3 p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-[var(--bg-subtle)]/50 cursor-pointer">
            <div>
              <div class="text-xs font-semibold text-neutral-900 dark:text-neutral-100">Cetak Otomatis</div>
              <p class="text-[11px] text-neutral-500 mt-0.5 leading-snug">
                Langsung cetak setelah bayar tanpa popup preview.
              </p>
            </div>
            <input
              type="checkbox"
              bind:checked={strukAutoPrint}
              class="mt-0.5 h-4 w-4 shrink-0 rounded border-neutral-300 text-[var(--brand)] focus:ring-[var(--brand)] cursor-pointer"
            />
          </label>

          <label class="flex items-start justify-between gap-3 p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-[var(--bg-subtle)]/50 cursor-pointer">
            <div>
              <div class="text-xs font-semibold text-neutral-900 dark:text-neutral-100">Silent Print (Desktop)</div>
              <p class="text-[11px] text-neutral-500 mt-0.5 leading-snug">
                Cetak langsung ke printer default tanpa dialog Windows.
              </p>
            </div>
            <input
              type="checkbox"
              bind:checked={strukSilentPrint}
              class="mt-0.5 h-4 w-4 shrink-0 rounded border-neutral-300 text-[var(--brand)] focus:ring-[var(--brand)] cursor-pointer"
            />
          </label>

          <label class="flex items-start justify-between gap-3 p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-[var(--bg-subtle)]/50 cursor-pointer">
            <div>
              <div class="text-xs font-semibold text-neutral-900 dark:text-neutral-100">Mode Hemat Kertas</div>
              <p class="text-[11px] text-neutral-500 mt-0.5 leading-snug">
                Padatkan spasi, margin nol, dan ukuran teks ringkas.
              </p>
            </div>
            <input
              type="checkbox"
              bind:checked={strukCompactMode}
              class="mt-0.5 h-4 w-4 shrink-0 rounded border-neutral-300 text-[var(--brand)] focus:ring-[var(--brand)] cursor-pointer"
            />
          </label>
        </div>

        <!-- Pilih Printer Default & Test Print -->
        <div class="pt-4 border-t border-neutral-200 dark:border-neutral-800 space-y-3">
          <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h4 class="text-xs font-semibold text-neutral-900 dark:text-neutral-100 flex items-center gap-1.5">
                <Printer class="w-3.5 h-3.5 text-[var(--brand)]" />
                <span>Printer Default Struk</span>
              </h4>
              <p class="text-[11px] text-neutral-500 mt-0.5">
                Pilih printer thermal yang dipakai untuk cetak otomatis / cepat dan lakukan uji cetak sebelum dijadikan default.
              </p>
            </div>
            {#if desktopPrintersAvailable}
              <Button
                type="button"
                variant="secondary"
                size="sm"
                loading={loadingPrinters}
                onclick={refreshPrintersList}
                class="self-start sm:self-center shrink-0"
              >
                <RefreshCw class="w-3.5 h-3.5" />
                <span>Deteksi Ulang</span>
              </Button>
            {/if}
          </div>

          {#if desktopPrintersAvailable}
            <div class="flex flex-col md:flex-row md:items-center gap-2.5">
              <div class="flex-1 min-w-0">
                <label for="default-printer-select" class="sr-only">Pilih Printer Default</label>
                <select
                  id="default-printer-select"
                  bind:value={strukPrinterName}
                  class="w-full h-9 px-3 rounded-md border border-neutral-300 dark:border-neutral-700 bg-[var(--bg-subtle)] text-xs font-medium text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-[var(--brand)]/30 focus:border-[var(--brand)]"
                >
                  <option value="">Default Sistem Windows</option>
                  {#each desktopPrinters as pr}
                    <option value={pr.name}>
                      {pr.displayName || pr.name}{pr.isDefault ? ' (Default Windows)' : ''}
                    </option>
                  {/each}
                  {#if isSavedPrinterMissing}
                    <option value={strukPrinterName}>{strukPrinterName} (Tidak Terdeteksi)</option>
                  {/if}
                </select>
              </div>

              <div class="flex items-center gap-2 shrink-0">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  loading={isTestingPrinter}
                  onclick={handleTestDefaultPrinter}
                >
                  <Printer class="w-3.5 h-3.5" />
                  <span>Test Print</span>
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  loading={isSavingStruk}
                  disabled={!isStrukChanged}
                  onclick={handleSaveStruk}
                >
                  <Save class="w-3.5 h-3.5" />
                  <span>Set Default</span>
                </Button>
              </div>
            </div>

            {#if isSavedPrinterMissing}
              <p class="text-[11px] text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
                <AlertTriangle class="w-3.5 h-3.5 shrink-0" />
                <span>Printer "{strukPrinterName}" tidak ditemukan saat ini. Pastikan kabel USB / driver terpasang atau pilih printer lain.</span>
              </p>
            {:else if printerLoadError}
              <p class="text-[11px] text-rose-500">{printerLoadError}</p>
            {:else}
              <p class="text-[11px] text-neutral-500">
                Aktif: <strong class="text-neutral-800 dark:text-neutral-200">{strukPrinterName || 'Default Sistem Windows'}</strong>
                • Terdeteksi <strong>{desktopPrinters.length}</strong> printer di komputer ini.
              </p>
            {/if}
          {:else}
            <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-[var(--bg-subtle)]/60">
              <p class="text-[11px] text-neutral-600 dark:text-neutral-300 leading-relaxed">
                Pemilihan printer langsung (tanpa dialog) tersedia pada aplikasi <strong>POSTdinus Desktop Windows</strong>. Di browser / mobile, pemilihan printer mengikuti dialog cetak perangkat.
              </p>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                loading={isTestingPrinter}
                onclick={handleTestDefaultPrinter}
                class="shrink-0"
              >
                <Printer class="w-3.5 h-3.5" />
                <span>Test Print</span>
              </Button>
            </div>
          {/if}
        </div>
      </div>

      <!-- Design & Preview Section -->
      <div
        inert={!isStrukEnabled ? true : undefined}
        class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start transition-all duration-200 {!isStrukEnabled ? 'opacity-40 pointer-events-none select-none grayscale cursor-not-allowed' : ''}"
      >
        <!-- Left Column: CodeMirror Editor & Helpers (7 cols) -->
        <div class="lg:col-span-7 min-w-0 space-y-5">
          <div class="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-[var(--bg-surface)] p-4 sm:p-5 shadow-2xs space-y-4">
            <!-- Editor Title Header with Variable Dialog Button -->
            <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-neutral-200 dark:border-neutral-800 pb-3">
              <div class="min-w-0">
                <h2 class="text-sm font-semibold text-neutral-900 dark:text-neutral-100 flex items-center gap-1.5">
                  <Code2 class="w-4 h-4 shrink-0 text-neutral-600 dark:text-neutral-400" />
                  <span>Desain Template Struk HTML</span>
                </h2>
                <p class="text-xs text-neutral-500 mt-0.5">
                  Desain Struk dengan menggunakan HTML &amp; CSS.
                </p>
              </div>

              <div class="flex items-center gap-2 flex-wrap shrink-0">
                {#if (logoPreview || logoToko) && !strukContent.includes('{{logo}}')}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={!isStrukEnabled}
                    onclick={() => {
                      if (strukContent.includes('{{nama_toko}}')) {
                        strukContent = strukContent.replace('{{nama_toko}}', '{{logo}}\n        {{nama_toko}}');
                      } else {
                        strukContent = '{{logo}}\n' + strukContent;
                      }
                      toast.success('Variabel {{logo}} berhasil disisipkan ke template struk!');
                    }}
                    title={"Sisipkan {{logo}} tepat di atas nama toko"}
                    class="text-emerald-700 dark:text-emerald-400 border-emerald-300 dark:border-emerald-800"
                  >
                    <ImageIcon class="w-3.5 h-3.5" />
                    <span>Sisipkan Logo</span>
                  </Button>
                {/if}

                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={!isStrukEnabled}
                  onclick={() => (showVariableModal = true)}
                  title="Lihat dan salin variabel template struk"
                >
                  <FileCode class="w-3.5 h-3.5 text-neutral-500" />
                  <span>Variabel Template</span>
                </Button>
              </div>
            </div>

            {#if strukErrorMessage}
              <div class="p-3 rounded-md border border-red-500/30 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-400 text-xs flex items-start gap-2">
                <AlertCircle class="w-4 h-4 shrink-0 mt-0.5" />
                <span>{strukErrorMessage}</span>
              </div>
            {/if}

            <!-- CodeMirror HTML Editor Component -->
            <div class="space-y-1.5">
              <div class="flex items-center justify-between text-xs font-medium text-neutral-700 dark:text-neutral-300">
                <span>Editor Kode HTML</span>
              </div>
              
              <CodeEditor
                bind:value={strukContent}
                minHeight="320px"
                maxHeight="520px"
                readonly={!isStrukEnabled}
                placeholder="<!-- Masukkan kode HTML template struk di sini -->"
              />
            </div>

            <!-- Preset Templates (Dibawah Editor) -->
            <div class="space-y-2.5 pt-3 border-t border-neutral-200 dark:border-neutral-800">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <span class="text-xs font-semibold text-neutral-800 dark:text-neutral-200 flex items-center gap-1.5">
                  <span>Struk HTML Template</span>
                </span>
                <span class="text-[11px] text-neutral-400">Klik untuk menggunakan template</span>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {#each RECEIPT_PRESETS as preset}
                  {@const isActivePreset = strukContent.trim() === preset.template.trim()}
                  <button
                    type="button"
                    disabled={!isStrukEnabled}
                    onclick={() => {
                      applyPreset(preset.template);
                    }}
                    class="p-3 text-left rounded-md border transition-all cursor-pointer group space-y-1 disabled:cursor-not-allowed {isActivePreset ? 'border-[var(--brand)] bg-[var(--brand)]/5 ring-1 ring-[var(--brand)]/30' : 'border-neutral-200 dark:border-neutral-700 bg-neutral-50/70 dark:bg-neutral-900/60 hover:bg-neutral-100 dark:hover:bg-neutral-800/80 hover:border-neutral-400 dark:hover:border-neutral-600'}"
                  >
                    <div class="flex items-center justify-between gap-2">
                      <div class="text-xs font-semibold text-neutral-900 dark:text-neutral-100 group-hover:text-neutral-700 dark:group-hover:text-neutral-200 transition-colors">
                        {preset.name}
                      </div>
                      {#if isActivePreset}
                        <CheckCircle2 class="w-3.5 h-3.5 shrink-0 text-[var(--brand)]" />
                      {/if}
                    </div>
                    <p class="text-[11px] text-neutral-500 line-clamp-2 leading-relaxed">
                      {preset.description}
                    </p>
                  </button>
                {/each}
              </div>
            </div>
          </div>
        </div>

        <!-- Right Column: Real-time Live Preview (5 cols) -->
        <div class="lg:col-span-5 min-w-0 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-100 dark:bg-neutral-950 p-4 sm:p-5 space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 dark:border-neutral-800 pb-3">
            <div class="flex items-center gap-1.5 min-w-0">
              <Printer class="w-4 h-4 shrink-0 text-neutral-500" />
              <span class="text-xs font-semibold text-neutral-800 dark:text-neutral-200 truncate">
                Live Preview Struk
              </span>
              {#if previewWidth !== strukPaperWidth}
                <span class="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 font-medium whitespace-nowrap">
                  Preview saja
                </span>
              {/if}
            </div>

            <div class="flex items-center gap-2 shrink-0">
              <!-- Format selector -->
              <div class="inline-flex rounded-md border border-neutral-200 dark:border-neutral-800 p-0.5 bg-white dark:bg-neutral-900 shadow-2xs">
                <button
                  type="button"
                  disabled={!isStrukEnabled}
                  class="px-2 py-0.5 text-[11px] rounded transition-colors cursor-pointer disabled:cursor-not-allowed {previewWidth === '58mm' ? 'bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-900 font-semibold' : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-200'}"
                  onclick={() => (previewWidth = '58mm')}
                >
                  58mm
                </button>
                <button
                  type="button"
                  disabled={!isStrukEnabled}
                  class="px-2 py-0.5 text-[11px] rounded transition-colors cursor-pointer disabled:cursor-not-allowed {previewWidth === '80mm' ? 'bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-900 font-semibold' : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-200'}"
                  onclick={() => (previewWidth = '80mm')}
                >
                  80mm
                </button>
              </div>

              <Button
                variant="secondary"
                size="sm"
                disabled={!isStrukEnabled}
                onclick={handleTestPrint}
                title="Uji Cetak ke Printer"
                class="whitespace-nowrap"
              >
                <Printer class="w-3.5 h-3.5" />
                <span class="hidden sm:inline">Uji Print</span>
              </Button>
            </div>
          </div>

          <!-- Simulated Paper Receipt Container via Isolated Iframe -->
          <div class="p-2 sm:p-4 rounded border border-neutral-300 dark:border-neutral-800 bg-neutral-200 dark:bg-neutral-900/60 flex justify-center overflow-x-auto min-h-[340px]">
            <div
              class="bg-white rounded-md shadow-md border border-neutral-300 dark:border-neutral-700 overflow-hidden transition-all duration-150 w-full {previewWidth === '58mm' ? 'max-w-[260px]' : 'max-w-[340px]'}"
            >
              <!-- Render Dynamic HTML Preview inside Isolated Sandbox Iframe -->
              <iframe
                bind:this={previewIframeEl}
                title="Live Receipt Preview"
                srcdoc={renderedPreviewHtml}
                class="w-full min-h-[320px] h-[540px] border-0 bg-white block"
                sandbox="allow-same-origin"
                onload={(e) => autoResizeReceiptIframe(e.currentTarget as HTMLIFrameElement, 320, 1400)}
              ></iframe>
            </div>
          </div>
        </div>
      </div>
    </div>

  {:else if activeTab === 'shortcuts'}
    <!-- TAB: SHORTCUT KEYBOARD KASIR -->
    <div class="space-y-5">
      <div class="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-[var(--bg-surface)] p-4 sm:p-6 shadow-2xs space-y-5">
        <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-neutral-200 dark:border-neutral-800 pb-4">
          <div class="flex items-start gap-3">
            <div class="w-9 h-9 rounded-md bg-[var(--bg-subtle)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0 text-[var(--brand)] mt-0.5">
              <Keyboard class="w-5 h-5" />
            </div>
            <div>
              <h2 class="text-sm font-semibold text-neutral-900 dark:text-neutral-100">Pengaturan Tombol Shortcut Kasir</h2>
              <p class="text-xs text-neutral-500 mt-0.5 leading-relaxed">
                Ubah pintasan keyboard sesuai kebiasaan kasir. Perubahan langsung disinkronkan ke seluruh layar Kasir yang aktif.
              </p>
            </div>
          </div>
          <div class="flex items-center gap-2 shrink-0 flex-wrap">
            <Button type="button" variant="secondary" size="sm" onclick={resetShortcutsToDefault}>
              <RotateCcw class="w-3.5 h-3.5" />
              <span>Reset Default</span>
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              loading={isSavingShortcuts}
              disabled={!isShortcutsChanged || hasShortcutConflicts}
              onclick={handleSaveShortcuts}
            >
              <Save class="w-3.5 h-3.5" />
              <span>Simpan Shortcut</span>
            </Button>
          </div>
        </div>

        <div class="p-3 rounded-lg border border-sky-500/25 bg-sky-500/10 text-sky-800 dark:text-sky-300 text-[11px] flex items-start gap-2">
          <Info class="w-4 h-4 shrink-0 mt-0.5" />
          <p class="leading-relaxed">
            Tombol navigasi standar tetap dicadangkan:
            <strong>Enter</strong> (Konfirmasi / Simpan / Bayar),
            <strong>Esc</strong> (Batal / Tutup Modal),
            <strong>Tab</strong>, dan
            <strong>← / → / ↑ / ↓</strong>.
            Selain itu, Anda bebas memakai <strong>tombol atau kombinasi apa saja</strong> (mis. <strong>A</strong>, <strong>1</strong>, <strong>+</strong>, <strong>F1–F12</strong>, <strong>Alt+A</strong>, <strong>Ctrl+Shift+Z</strong>, atau <strong>Ctrl+Enter</strong>).
            Tombol tunggal biasa otomatis dinonaktifkan saat sedang mengetik di kolom input agar pencarian dan scan barcode tetap aman.
          </p>
        </div>

        {#if shortcutsErrorMessage}
          <div class="p-3 rounded-md border border-red-500/30 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-400 text-xs flex items-start gap-2">
            <AlertCircle class="w-4 h-4 shrink-0 mt-0.5" />
            <span>{shortcutsErrorMessage}</span>
          </div>
        {/if}

        {#if hasShortcutConflicts}
          <div class="p-3 rounded-md border border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300 text-xs flex items-start gap-2">
            <AlertTriangle class="w-4 h-4 shrink-0 mt-0.5" />
            <span>Ada tombol shortcut yang digunakan lebih dari satu aksi. Perbaiki yang ditandai sebelum menyimpan.</span>
          </div>
        {/if}

        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div class="flex items-center gap-1.5 flex-wrap">
            {#each ['all', 'Kasir', 'Pembayaran', 'Navigasi Global'] as const as scopeOpt}
              <button
                type="button"
                onclick={() => (shortcutScopeFilter = scopeOpt)}
                class="px-2.5 py-1 rounded-md text-xs font-semibold border transition-colors cursor-pointer {shortcutScopeFilter === scopeOpt ? 'border-[var(--brand)] bg-[var(--brand)] text-white' : 'border-neutral-200 dark:border-neutral-800 bg-[var(--bg-subtle)] text-neutral-600 dark:text-neutral-300 hover:border-neutral-400'}"
              >
                {scopeOpt === 'all' ? `Semua (${SHORTCUT_DEFINITIONS.length})` : `${scopeOpt} (${SHORTCUT_DEFINITIONS.filter((d) => d.scope === scopeOpt).length})`}
              </button>
            {/each}
          </div>
          <div class="relative w-full sm:w-64">
            <Search class="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              bind:value={shortcutSearchQuery}
              placeholder="Cari aksi atau tombol..."
              class="w-full h-8 pl-8 pr-3 rounded-md border border-neutral-300 dark:border-neutral-700 bg-[var(--bg-subtle)] text-xs text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-[var(--brand)]/25 focus:border-[var(--brand)]"
            />
          </div>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
          {#each filteredShortcutDefinitions as def (def.key)}
            {@const currentCombo = shortcuts[def.key]}
            {@const isCapturing = capturingShortcutKey === def.key}
            {@const isConflict = Boolean(shortcutConflicts[currentCombo.toLowerCase()])}
            <div class="p-3.5 rounded-lg border transition-all flex items-center justify-between gap-3 {isConflict ? 'border-amber-500/70 bg-amber-500/5' : isCapturing ? 'border-[var(--brand)] bg-[var(--brand)]/5 ring-2 ring-[var(--brand)]/25' : 'border-neutral-200 dark:border-neutral-800 bg-[var(--bg-subtle)]/40'}">
              <div class="min-w-0">
                <div class="flex items-center gap-2 flex-wrap">
                  <span class="text-xs font-semibold text-neutral-900 dark:text-neutral-100">{def.label}</span>
                  <span class="text-[10px] px-1.5 py-0.5 rounded bg-neutral-200/70 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 font-medium">{def.scope}</span>
                  {#if isConflict}
                    <span class="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-700 dark:text-amber-300 font-bold">Bentrok</span>
                  {/if}
                </div>
                <p class="text-[11px] text-neutral-500 mt-0.5 leading-snug">{def.description}</p>
                <p class="text-[10px] text-neutral-400 mt-1">Default: <span class="font-mono">{formatShortcutDisplay(def.defaultCombo)}</span></p>
              </div>

              <div class="flex flex-col items-end gap-1.5 shrink-0">
                <button
                  type="button"
                  onclick={() => setCapturingShortcut(isCapturing ? null : def.key)}
                  class="min-w-[84px] h-8 px-2.5 rounded-md border text-xs font-mono font-bold transition-all cursor-pointer {isCapturing ? 'border-[var(--brand)] bg-[var(--brand)] text-white animate-pulse' : isConflict ? 'border-amber-500 text-amber-700 dark:text-amber-300 bg-amber-500/10' : 'border-neutral-300 dark:border-neutral-700 bg-[var(--bg-surface)] text-neutral-900 dark:text-neutral-100 hover:border-[var(--brand)]'}"
                  title={isCapturing ? 'Tekan kombinasi tombol baru atau Esc untuk batal' : 'Klik untuk mengubah tombol'}
                >
                  {isCapturing ? 'Tekan...' : formatShortcutDisplay(currentCombo)}
                </button>
                {#if currentCombo !== def.defaultCombo}
                  <button
                    type="button"
                    onclick={() => { shortcuts[def.key] = def.defaultCombo; if (capturingShortcutKey === def.key) setCapturingShortcut(null); }}
                    class="text-[10px] text-neutral-500 hover:text-[var(--brand)] hover:underline cursor-pointer"
                  >
                    Default
                  </button>
                {/if}
              </div>
            </div>
          {/each}
        </div>
      </div>
    </div>

  {:else if activeTab === 'qris'}
    <!-- TAB 3: PENGATURAN QRIS OFFLINE -->
    <div class="space-y-6">
      {#if qrisErrorMessage}
        <div class="p-3.5 rounded-lg border border-red-500/30 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-400 text-xs flex items-start gap-2.5">
          <AlertCircle class="w-4 h-4 shrink-0 mt-0.5" />
          <span class="font-medium leading-relaxed">{qrisErrorMessage}</span>
        </div>
      {/if}

      <!-- 1. Toggle Aktifkan Pembayaran QRIS -->
      <div class="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-[var(--bg-surface)] p-5 sm:p-6 shadow-xs">
        <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div class="flex items-start gap-3.5">
            <div class="w-10 h-10 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0 text-[var(--brand)] mt-0.5 shadow-2xs">
              <QrCode class="w-5 h-5" />
            </div>
            <div>
              <div class="flex items-center gap-2">
                <h3 class="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                  Aktifkan Pembayaran QRIS di Kasir (PoS)
                </h3>
                {#if qrisEnabled}
                  <Badge variant="success" size="sm">Aktif</Badge>
                {:else}
                  <Badge variant="secondary" size="sm">Nonaktif</Badge>
                {/if}
              </div>
              <p class="text-xs text-neutral-500 dark:text-neutral-400 mt-1 leading-relaxed max-w-2xl">
                Saat diaktifkan dan data QRIS valid, kasir dapat memilih metode bayar <strong>QRIS</strong> saat checkout pesanan. Pelanggan dapat memindai kode QR menggunakan GoPay, OVO, Dana, ShopeePay, BCA, Mandiri, BRI, BNI, dan aplikasi perbankan lainnya.
              </p>
            </div>
          </div>

          <div class="flex items-center gap-3 shrink-0 self-end sm:self-center">
            <span class="text-xs font-semibold tabular-nums {qrisEnabled ? 'text-emerald-600 dark:text-emerald-400' : 'text-neutral-400 dark:text-neutral-500'}">
              {qrisEnabled ? 'ON' : 'OFF'}
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={qrisEnabled}
              aria-label="Aktifkan Pembayaran QRIS"
              disabled={isSavingQris}
              onclick={() => (qrisEnabled = !qrisEnabled)}
              class="relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-hidden focus-visible:ring-2 focus-visible:ring-[var(--brand)]/50 disabled:opacity-50 {qrisEnabled ? 'bg-emerald-600' : 'bg-neutral-300 dark:bg-neutral-700'}"
            >
              <span
                class="pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out {qrisEnabled ? 'translate-x-5' : 'translate-x-0'}"
              ></span>
            </button>
          </div>
        </div>
      </div>

      <!-- 2. Mode QRIS -->
      <div class="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-[var(--bg-surface)] p-5 sm:p-6 shadow-xs space-y-4">
        <div>
          <h3 class="text-sm font-semibold text-neutral-900 dark:text-neutral-100 flex items-center gap-2">
            <Zap class="w-4 h-4 text-[var(--brand)]" />
            <span>Mode Pembayaran QRIS</span>
          </h3>
          <p class="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
            Tentukan bagaimana QRIS dihasilkan saat kasir membuka modal pembayaran.
          </p>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <!-- Opsi 1: Dinamis (Otomatis) -->
          <button
            type="button"
            onclick={() => (qrisMode = 'dynamic')}
            class="p-4 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-3 select-none {qrisMode === 'dynamic' ? 'border-[var(--brand)] bg-[var(--brand-soft)]/40 ring-1 ring-[var(--brand)]/40 shadow-xs' : 'border-neutral-200 dark:border-neutral-800 bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)]'}"
          >
            <div class="flex items-start justify-between gap-2 w-full">
              <div class="flex items-center gap-2">
                <span class="text-sm font-semibold text-neutral-900 dark:text-neutral-100">Dinamis (Nominal Otomatis)</span>
                <span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400">
                  Disarankan
                </span>
              </div>
              <div class="w-4 h-4 rounded-full border flex items-center justify-center shrink-0 {qrisMode === 'dynamic' ? 'border-[var(--brand)] bg-[var(--brand)] text-white' : 'border-neutral-400'}">
                {#if qrisMode === 'dynamic'}
                  <div class="w-1.5 h-1.5 rounded-full bg-white"></div>
                {/if}
              </div>
            </div>
            <p class="text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">
              Sistem POS mengonversi QRIS toko menjadi dinamis secara offline (EMVCo Tag 54). Nominal transaksi otomatis terkunci di aplikasi pembeli, mencegah salah input uang.
            </p>
          </button>

          <!-- Opsi 2: Statis -->
          <button
            type="button"
            onclick={() => (qrisMode = 'static')}
            class="p-4 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-3 select-none {qrisMode === 'static' ? 'border-[var(--brand)] bg-[var(--brand-soft)]/40 ring-1 ring-[var(--brand)]/40 shadow-xs' : 'border-neutral-200 dark:border-neutral-800 bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)]'}"
          >
            <div class="flex items-start justify-between gap-2 w-full">
              <span class="text-sm font-semibold text-neutral-900 dark:text-neutral-100">Statis (Input Manual)</span>
              <div class="w-4 h-4 rounded-full border flex items-center justify-center shrink-0 {qrisMode === 'static' ? 'border-[var(--brand)] bg-[var(--brand)] text-white' : 'border-neutral-400'}">
                {#if qrisMode === 'static'}
                  <div class="w-1.5 h-1.5 rounded-full bg-white"></div>
                {/if}
              </div>
            </div>
            <p class="text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">
              Menampilkan QR Code statis toko apa adanya. Pelanggan harus mengetikkan sendiri nominal total belanja di aplikasi pembayaran mereka sebelum membayar.
            </p>
          </button>
        </div>
      </div>

      <!-- 3. Setup Payload & Live Preview -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <!-- Form Kiri (7 Kolom) -->
        <div class="lg:col-span-7 space-y-5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-[var(--bg-surface)] p-5 sm:p-6 shadow-xs">
          <div>
            <h3 class="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
              Data QRIS Toko
            </h3>
            <p class="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
              Upload gambar QRIS toko Anda atau masukkan raw string payload (diawali <code>000201...</code>).
            </p>
          </div>

          <!-- Upload Box -->
          <div>
            <span class="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-2">
              Unggah Gambar QR Code Toko (.png / .jpg)
            </span>
            <label
              class="border-2 border-dashed border-neutral-300 dark:border-neutral-700 hover:border-[var(--brand)] dark:hover:border-[var(--brand)] rounded-xl p-4 sm:p-5 flex flex-col items-center justify-center gap-2 cursor-pointer transition-colors bg-[var(--bg-subtle)]/40 hover:bg-[var(--bg-hover)] text-center relative overflow-hidden"
            >
              <input
                type="file"
                accept="image/png,image/jpeg,image/jpg,image/webp"
                onchange={handleQrisImageUpload}
                disabled={isDecodingQris}
                class="sr-only"
              />
              {#if isDecodingQris}
                <Loader2 class="w-7 h-7 text-[var(--brand)] animate-spin" />
                <span class="text-xs font-medium text-neutral-700 dark:text-neutral-300">
                  Memproses & memindai QR Code...
                </span>
              {:else}
                <div class="w-10 h-10 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--brand)] shadow-2xs">
                  <Upload class="w-5 h-5" />
                </div>
                <div>
                  <span class="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                    Klik untuk pilih gambar
                  </span>
                  <span class="text-xs text-neutral-500 dark:text-neutral-400"> atau seret file ke sini</span>
                </div>
                <p class="text-[11px] text-neutral-400">
                  Browser akan otomatis membaca raw string dan mengekstrak nama merchant (Tag 59).
                </p>
              {/if}
            </label>
          </div>

          <!-- Raw String QRIS Textarea -->
          <div class="space-y-1.5">
            <div class="flex items-center justify-between">
              <label for="qris-payload-input" class="block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                Raw Payload String QRIS <span class="text-rose-500">*</span>
              </label>
              {#if qrisPayload}
                <span class="text-[11px] font-mono tabular-nums text-neutral-400">
                  {qrisPayload.length} karakter
                </span>
              {/if}
            </div>

            <textarea
              id="qris-payload-input"
              rows="4"
              value={qrisPayload}
              oninput={(e) => {
                const val = (e.target as HTMLTextAreaElement).value.trim();
                qrisPayload = val;
                const extracted = extractMerchantName(val);
                if (extracted) qrisMerchantName = extracted;
              }}
              placeholder="00020101021126580011ID.DANA.WWW..."
              class="w-full px-3.5 py-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-[var(--bg-canvas)] text-neutral-900 dark:text-neutral-100 font-mono text-xs focus:border-[var(--brand)] focus:outline-hidden focus:ring-1 focus:ring-[var(--brand)]/50 leading-relaxed transition-colors break-all"
            ></textarea>

            {#if qrisPayload && !qrisPayload.startsWith('000201')}
              <p class="text-[11px] text-amber-600 dark:text-amber-400 flex items-center gap-1 mt-1 font-medium">
                <AlertTriangle class="w-3.5 h-3.5 shrink-0" />
                <span>Peringatan: Payload QRIS standar EMVCo umumnya diawali dengan kode "000201".</span>
              </p>
            {/if}
          </div>

          <!-- Nama Merchant Input -->
          <div>
            <label for="qris-merchant-input" class="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1.5">
              Nama Merchant / Toko (Tag 59)
            </label>
            <div class="relative flex items-center">
              <input
                id="qris-merchant-input"
                type="text"
                bind:value={qrisMerchantName}
                placeholder="Contoh: TOKO POSTDINUS JAYA"
                class="w-full px-3.5 py-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-[var(--bg-canvas)] text-neutral-900 dark:text-neutral-100 text-xs font-medium focus:border-[var(--brand)] focus:outline-hidden focus:ring-1 focus:ring-[var(--brand)]/50 transition-colors uppercase"
              />
              {#if qrisMerchantName}
                <span class="absolute right-3 px-1.5 py-0.5 rounded text-[10px] font-bold bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300">
                  Tag 59
                </span>
              {/if}
            </div>
            <p class="text-[11px] text-neutral-400 mt-1">
              Diekstrak otomatis dari payload QRIS atau dapat disesuaikan jika diperlukan.
            </p>
          </div>
        </div>

        <!-- Preview Kanan (5 Kolom) -->
        <div class="lg:col-span-5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-[var(--bg-surface)] p-5 sm:p-6 shadow-xs flex flex-col items-center justify-between gap-4">
          <div class="w-full text-center border-b border-neutral-200 dark:border-neutral-800 pb-3">
            <h4 class="text-xs font-bold uppercase tracking-wider text-neutral-500">
              Pratinjau Kode QR
            </h4>
            <p class="text-[11px] text-neutral-400 mt-0.5">
              Tampilan QRIS yang akan muncul di layar kasir
            </p>
          </div>

          <!-- QR Box Canvas / Image -->
          <div class="w-full flex flex-col items-center justify-center py-2">
            {#if qrisPreviewDataUrl}
              <div class="p-4 bg-white rounded-2xl shadow-md border border-neutral-200 flex flex-col items-center gap-2 max-w-[260px] w-full">
                <!-- Merchant Header -->
                <div class="text-center w-full">
                  <p class="text-[11px] font-bold text-neutral-900 tracking-tight truncate uppercase">
                    {qrisMerchantName || namaToko || 'MERCHANT QRIS'}
                  </p>
                  <p class="text-[9px] text-neutral-500 font-mono">
                    NMID / QRIS STANDAR ASPI
                  </p>
                </div>

                <!-- QR Image -->
                <img
                  src={qrisPreviewDataUrl}
                  alt="QRIS Preview"
                  class="w-[200px] h-[200px] object-contain rounded-lg"
                />

                <!-- Footer Badge -->
                <div class="flex items-center gap-1.5 text-[10px] font-semibold text-neutral-600 bg-neutral-100 px-2.5 py-1 rounded-full">
                  {#if qrisMode === 'dynamic'}
                    <Zap class="w-3 h-3 text-emerald-600" />
                    <span>Dinamis (Otomatis Nominal)</span>
                  {:else}
                    <QrCode class="w-3 h-3 text-blue-600" />
                    <span>QRIS Statis</span>
                  {/if}
                </div>
              </div>
            {:else}
              <div class="w-[240px] h-[240px] rounded-2xl border-2 border-dashed border-neutral-300 dark:border-neutral-700 bg-[var(--bg-subtle)] flex flex-col items-center justify-center p-6 text-center gap-2">
                <QrCode class="w-10 h-10 text-neutral-400 opacity-60" />
                <span class="text-xs font-medium text-neutral-500">
                  Belum ada QR Code
                </span>
                <p class="text-[11px] text-neutral-400">
                  Unggah gambar atau ketik raw payload untuk melihat preview langsung.
                </p>
              </div>
            {/if}
          </div>

          <!-- Status Info -->
          <div class="w-full p-3 rounded-lg bg-[var(--bg-subtle)]/70 border border-neutral-200 dark:border-neutral-800 text-xs space-y-1.5">
            <div class="flex items-center justify-between">
              <span class="text-neutral-500">Status Validasi:</span>
              {#if qrisPayload && qrisPayload.startsWith('000201')}
                <span class="text-emerald-600 dark:text-emerald-400 font-bold flex items-center gap-1">
                  <CheckCircle2 class="w-3.5 h-3.5" />
                  Format EMVCo Valid
                </span>
              {:else if qrisPayload}
                <span class="text-amber-500 font-medium">Format Khusus</span>
              {:else}
                <span class="text-neutral-400">Belum diisi</span>
              {/if}
            </div>
            <div class="flex items-center justify-between">
              <span class="text-neutral-500">Mode Aktif:</span>
              <span class="font-semibold text-neutral-800 dark:text-neutral-200">
                {qrisMode === 'dynamic' ? 'Dinamis (Nominal Otomatis)' : 'Statis (Input Manual)'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  {:else if activeTab === 'cashdrawer'}
    <!-- TAB 4: PERANGKAT CASH DRAWER (LACI UANG KASIR) -->
    <div class="space-y-6">
      <!-- Error Alert -->
      {#if cdErrorMessage}
        <div class="p-4 rounded-2xl border border-rose-500/30 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400 text-xs flex items-start gap-3">
          <AlertCircle class="w-4 h-4 shrink-0 mt-0.5" />
          <div class="space-y-0.5">
            <p class="font-bold">Gagal Menyimpan Pengaturan Cash Drawer</p>
            <p>{cdErrorMessage}</p>
          </div>
        </div>
      {/if}

      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <!-- Kolom Kiri: Konfigurasi Perangkat (7 Kolom) -->
        <div class="lg:col-span-7 rounded-2xl border border-[var(--md-sys-color-outline-variant)]/50 bg-[var(--bg-surface)] p-5 sm:p-6 shadow-xs space-y-6">
          <div class="border-b border-[var(--md-sys-color-outline-variant)]/30 pb-4">
            <div class="flex items-center gap-2 text-[var(--md-sys-color-primary)]">
              <Coins class="w-5 h-5" />
              <h3 class="text-sm font-bold uppercase tracking-wider">
                Pengaturan Laci Kasir (Cash Drawer)
              </h3>
            </div>
            <p class="text-xs text-neutral-500 mt-1">
              Hubungkan laci kasir otomatis yang akan membuka saat transaksi pembayaran kasir selesai.
            </p>
          </div>

          <!-- 1. Toggle Aktifkan Cash Drawer -->
          <div class="flex items-center justify-between p-4 rounded-2xl border border-[var(--md-sys-color-outline-variant)]/40 bg-[var(--md-sys-color-surface-container)]">
            <div class="space-y-0.5">
              <label for="cd-enabled-toggle" class="text-xs font-bold text-[var(--md-sys-color-on-surface)] cursor-pointer block">
                Aktifkan Perangkat Cash Drawer
              </label>
              <p class="text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
                Jika diaktifkan, sistem akan mengirimkan sinyal pembuka laci setelah pembayaran diterima.
              </p>
            </div>
            <label class="relative inline-flex items-center cursor-pointer shrink-0">
              <input
                id="cd-enabled-toggle"
                type="checkbox"
                bind:checked={cdEnabled}
                class="sr-only peer"
              />
              <div class="w-11 h-6 bg-neutral-200 dark:bg-neutral-700 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-neutral-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[var(--md-sys-color-primary)]"></div>
            </label>
          </div>

          <!-- 2. Pilihan Metode Koneksi -->
          <div class="space-y-2.5">
            <span class="block text-xs font-bold text-[var(--md-sys-color-on-surface)]">
              Metode Koneksi Perangkat
            </span>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <!-- Mode 1: Printer Thermal (RJ11) -->
              <label class="flex flex-col p-4 rounded-2xl border cursor-pointer transition-all {cdConnectionType === 'printer' ? 'border-[var(--md-sys-color-primary)] bg-[var(--md-sys-color-primary-container)]/30 text-[var(--md-sys-color-on-surface)] shadow-xs' : 'border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--bg-surface)] text-neutral-600 dark:text-neutral-400 hover:bg-[var(--md-sys-color-surface-container)]'}">
                <div class="flex items-center justify-between mb-2">
                  <div class="flex items-center gap-2">
                    <Printer class="w-4 h-4 text-[var(--md-sys-color-primary)]" />
                    <span class="text-xs font-bold text-[var(--md-sys-color-on-surface)]">Printer Thermal (RJ11)</span>
                  </div>
                  <input
                    type="radio"
                    name="cd_connection_type"
                    value="printer"
                    bind:group={cdConnectionType}
                    class="accent-[var(--md-sys-color-primary)]"
                  />
                </div>
                <p class="text-[11px] leading-relaxed opacity-80">
                  Laci kasir dicolokkan ke port <strong>DK (RJ11/RJ12)</strong> printer thermal (Epson, Panda, Xprinter, dll).
                </p>
              </label>

              <!-- Mode 2: Direct USB/Serial -->
              <label class="flex flex-col p-4 rounded-2xl border cursor-pointer transition-all {cdConnectionType === 'serial' ? 'border-[var(--md-sys-color-primary)] bg-[var(--md-sys-color-primary-container)]/30 text-[var(--md-sys-color-on-surface)] shadow-xs' : 'border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--bg-surface)] text-neutral-600 dark:text-neutral-400 hover:bg-[var(--md-sys-color-surface-container)]'}">
                <div class="flex items-center justify-between mb-2">
                  <div class="flex items-center gap-2">
                    <Cable class="w-4 h-4 text-[var(--md-sys-color-primary)]" />
                    <span class="text-xs font-bold text-[var(--md-sys-color-on-surface)]">Direct USB / Serial Port</span>
                  </div>
                  <input
                    type="radio"
                    name="cd_connection_type"
                    value="serial"
                    bind:group={cdConnectionType}
                    class="accent-[var(--md-sys-color-primary)]"
                  />
                </div>
                <p class="text-[11px] leading-relaxed opacity-80">
                  Laci dicolokkan ke trigger box USB langsung ke komputer kasir via <strong>Web Serial API</strong>.
                </p>
              </label>
            </div>
          </div>

          <!-- Konfigurasi Tambahan untuk Direct Serial -->
          {#if cdConnectionType === 'serial'}
            <div class="p-4 rounded-2xl border border-[var(--md-sys-color-outline-variant)]/50 bg-[var(--md-sys-color-surface-container)] space-y-3">
              <div class="flex items-center justify-between flex-wrap gap-2">
                <div>
                  <h4 class="text-xs font-bold text-[var(--md-sys-color-on-surface)]">Koneksi Port Serial Komputer</h4>
                  <p class="text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
                    {serialPortLabel ? `Status: ${serialPortLabel}` : 'Belum ada port serial yang terhubung.'}
                  </p>
                </div>
                <button
                  type="button"
                  onclick={handleConnectSerialPort}
                  class="px-3 py-1.5 rounded-full text-xs font-bold bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] hover:opacity-90 shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <Cable class="w-3.5 h-3.5" />
                  <span>Pilih Port Serial (COM)</span>
                </button>
              </div>

              <div>
                <label for="cd-baud-select" class="block text-xs font-bold text-[var(--md-sys-color-on-surface)] mb-1">
                  Baud Rate Serial
                </label>
                <select
                  id="cd-baud-select"
                  bind:value={cdBaudRate}
                  class="w-full sm:w-48 px-3 py-2 rounded-xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--bg-surface)] text-xs font-medium text-[var(--md-sys-color-on-surface)] focus:border-[var(--md-sys-color-primary)] focus:outline-hidden"
                >
                  <option value={9600}>9600 bps (Standar)</option>
                  <option value={19200}>19200 bps</option>
                  <option value={38400}>38400 bps</option>
                  <option value={115200}>115200 bps</option>
                </select>
              </div>
            </div>
          {/if}

          <!-- 3. Kapan Laci Terbuka Otomatis? -->
          <div class="space-y-2.5">
            <span class="block text-xs font-bold text-[var(--md-sys-color-on-surface)]">
              Kapan Laci Kasir Terbuka Otomatis?
            </span>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label class="flex items-start gap-3 p-3.5 rounded-2xl border cursor-pointer transition-all {cdTriggerOn === 'cash_only' ? 'border-[var(--md-sys-color-primary)] bg-[var(--md-sys-color-primary-container)]/20 shadow-2xs' : 'border-[var(--md-sys-color-outline-variant)]/50 bg-[var(--bg-surface)] hover:bg-[var(--md-sys-color-surface-container)]'}">
                <input
                  type="radio"
                  name="cd_trigger_on"
                  value="cash_only"
                  bind:group={cdTriggerOn}
                  class="mt-0.5 accent-[var(--md-sys-color-primary)]"
                />
                <div class="min-w-0">
                  <span class="text-xs font-bold text-[var(--md-sys-color-on-surface)] block">
                    Pembayaran Tunai Saja
                  </span>
                  <span class="text-[11px] text-[var(--md-sys-color-on-surface-variant)] leading-relaxed block mt-0.5">
                    (Direkomendasikan) Laci hanya terbuka saat kasir menerima tunai & memberi kembalian.
                  </span>
                </div>
              </label>

              <label class="flex items-start gap-3 p-3.5 rounded-2xl border cursor-pointer transition-all {cdTriggerOn === 'all' ? 'border-[var(--md-sys-color-primary)] bg-[var(--md-sys-color-primary-container)]/20 shadow-2xs' : 'border-[var(--md-sys-color-outline-variant)]/50 bg-[var(--bg-surface)] hover:bg-[var(--md-sys-color-surface-container)]'}">
                <input
                  type="radio"
                  name="cd_trigger_on"
                  value="all"
                  bind:group={cdTriggerOn}
                  class="mt-0.5 accent-[var(--md-sys-color-primary)]"
                />
                <div class="min-w-0">
                  <span class="text-xs font-bold text-[var(--md-sys-color-on-surface)] block">
                    Semua Transaksi Selesai
                  </span>
                  <span class="text-[11px] text-[var(--md-sys-color-on-surface-variant)] leading-relaxed block mt-0.5">
                    Laci terbuka untuk setiap pembayaran berhasil (Tunai maupun QRIS).
                  </span>
                </div>
              </label>
            </div>
          </div>

          <!-- 4. Pilihan Perintah Kick Pulse ESC/POS -->
          <div class="space-y-2.5">
            <span class="block text-xs font-bold text-[var(--md-sys-color-on-surface)]">
              Perintah Pulsa Kick Drawer (Command Set)
            </span>
            <div class="grid grid-cols-3 gap-2">
              <button
                type="button"
                onclick={() => (cdKickCommand = 'standard')}
                class="py-2.5 px-3 rounded-xl border text-center transition-all cursor-pointer {cdKickCommand === 'standard' ? 'border-[var(--md-sys-color-primary)] bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] font-bold shadow-xs' : 'border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--bg-surface)] text-xs text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container)]'}"
              >
                <span class="text-xs block">EPSON Pin 2</span>
                <span class="text-[10px] opacity-80 font-mono block">ESC p 0 (Umum)</span>
              </button>

              <button
                type="button"
                onclick={() => (cdKickCommand = 'pin5')}
                class="py-2.5 px-3 rounded-xl border text-center transition-all cursor-pointer {cdKickCommand === 'pin5' ? 'border-[var(--md-sys-color-primary)] bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] font-bold shadow-xs' : 'border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--bg-surface)] text-xs text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container)]'}"
              >
                <span class="text-xs block">EPSON Pin 5</span>
                <span class="text-[10px] opacity-80 font-mono block">ESC p 1</span>
              </button>

              <button
                type="button"
                onclick={() => (cdKickCommand = 'custom')}
                class="py-2.5 px-3 rounded-xl border text-center transition-all cursor-pointer {cdKickCommand === 'custom' ? 'border-[var(--md-sys-color-primary)] bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] font-bold shadow-xs' : 'border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--bg-surface)] text-xs text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container)]'}"
              >
                <span class="text-xs block">Kode Kustom</span>
                <span class="text-[10px] opacity-80 font-mono block">Custom HEX</span>
              </button>
            </div>

            {#if cdKickCommand === 'custom'}
              <div class="mt-2">
                <label for="cd-custom-hex-input" class="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
                  Hex Byte Command
                </label>
                <input
                  id="cd-custom-hex-input"
                  type="text"
                  bind:value={cdCustomHex}
                  placeholder="1b700019fa"
                  class="w-full px-3.5 py-2 rounded-xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--bg-canvas)] text-xs font-mono text-[var(--md-sys-color-on-surface)] focus:border-[var(--md-sys-color-primary)] focus:outline-hidden"
                />
              </div>
            {/if}
          </div>
        </div>

        <!-- Kolom Kanan: Pengujian Langsung & Panduan Teknis (5 Kolom) -->
        <div class="lg:col-span-5 rounded-2xl border border-[var(--md-sys-color-outline-variant)]/50 bg-[var(--bg-surface)] p-5 sm:p-6 shadow-xs space-y-6">
          <div class="border-b border-[var(--md-sys-color-outline-variant)]/30 pb-4">
            <h4 class="text-xs font-bold uppercase tracking-wider text-[var(--md-sys-color-primary)]">
              Uji Coba Laci Kasir
            </h4>
            <p class="text-[11px] text-neutral-500 mt-0.5">
              Tekan tombol di bawah untuk menguji apakah laci kasir merespon dan terbuka.
            </p>
          </div>

          <!-- Test Kick Action Button -->
          <div class="p-6 rounded-2xl border border-[var(--md-sys-color-outline-variant)]/40 bg-[var(--md-sys-color-surface-container)] text-center space-y-3">
            <div class="w-14 h-14 rounded-full bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] flex items-center justify-center mx-auto shadow-xs">
              <Coins class="w-7 h-7" />
            </div>
            <div>
              <p class="text-sm font-bold text-[var(--md-sys-color-on-surface)]">
                Uji Pulsa Pembuka (Kick Drawer)
              </p>
              <p class="text-xs text-[var(--md-sys-color-on-surface-variant)] mt-1">
                Kirim sinyal trigger langsung ke {cdConnectionType === 'printer' ? 'Printer Kasir' : 'Port USB/Serial'}.
              </p>
            </div>

            <Button
              variant="primary"
              size="md"
              class="w-full rounded-full py-3 font-bold flex items-center justify-center gap-2 shadow-sm"
              loading={isTestingKick}
              onclick={handleTestCashDrawer}
            >
              <Play class="w-4 h-4 fill-current" />
              <span>Buka Laci Sekarang (Test Kick)</span>
            </Button>
          </div>

          <!-- Petunjuk Pemasangan -->
          <div class="p-4 rounded-2xl bg-[var(--md-sys-color-surface-container-high)]/60 border border-[var(--md-sys-color-outline-variant)]/40 text-xs space-y-2.5">
            <div class="flex items-center gap-1.5 text-[var(--md-sys-color-primary)] font-bold">
              <Info class="w-4 h-4" />
              <span>Petunjuk Koneksi Perangkat</span>
            </div>
            <ul class="space-y-1.5 text-[11px] text-[var(--md-sys-color-on-surface-variant)] list-disc list-inside leading-relaxed">
              <li>
                <strong>Kabel RJ11/RJ12:</strong> Pasang kabel dari cash drawer ke port bertuliskan <em>"DK" / "Cash Drawer"</em> di belakang printer thermal.
              </li>
              <li>
                <strong>Trigger Box USB:</strong> Jika menggunakan modul konverter USB, pastikan driver COM port (Prolific/CH340) telah terinstal di Windows.
              </li>
              <li>
                <strong>Shortcut Kasir:</strong> Kasir juga dapat membuka laci kapan saja dengan menekan tombol <strong>F7</strong> di menu kasir.
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  {:else if activeTab === 'network'}
    <!-- TAB 5: AKSES JARINGAN LOKAL (LAN / WI-FI MULTI-DEVICE) -->
    <div class="space-y-6">
      <!-- Header Banner & Realtime Status -->
      <div class="rounded-3xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-low)] p-6 shadow-sm">
        <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div class="flex items-start gap-4">
            <div class="w-12 h-12 rounded-2xl bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] flex items-center justify-center shrink-0 shadow-xs">
              <Wifi class="w-6 h-6" />
            </div>
            <div>
              <div class="flex items-center gap-2 flex-wrap">
                <h2 class="text-base font-bold text-[var(--md-sys-color-on-surface)]">
                  Akses Jaringan Lokal & Multi-Device (LAN / Wi-Fi)
                </h2>
                <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">
                  <span class="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                  Server Aktif (0.0.0.0)
                </span>
              </div>
              <p class="text-xs text-[var(--md-sys-color-on-surface-variant)] mt-1 max-w-2xl leading-relaxed">
                POSTdinus dapat diakses langsung oleh komputer kasir lain, laptop, tablet, atau smartphone selama terhubung ke jaringan Wi-Fi atau kabel LAN yang sama tanpa memerlukan koneksi internet.
              </p>
            </div>
          </div>

          <Button
            variant="secondary"
            size="sm"
            onclick={fetchNetworkInfo}
            loading={loadingNetwork}
            class="rounded-full shrink-0"
            title="Deteksi Ulang Alamat IP Jaringan"
          >
            <RefreshCw class="w-3.5 h-3.5" />
            <span>Pindai Ulang IP</span>
          </Button>
        </div>

        <!-- Quick Server Status Metrics -->
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5 pt-5 border-t border-[var(--md-sys-color-outline-variant)]/40 text-xs">
          <div class="p-3 rounded-2xl bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)]/30">
            <span class="text-[11px] text-[var(--md-sys-color-on-surface-variant)] block">Nama Komputer Server</span>
            <span class="font-bold text-[var(--md-sys-color-on-surface)] text-sm">{networkInfo?.hostname || 'POSTdinus-Server'}</span>
          </div>
          <div class="p-3 rounded-2xl bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)]/30">
            <span class="text-[11px] text-[var(--md-sys-color-on-surface-variant)] block">Port Aplikasi</span>
            <span class="font-bold text-[var(--md-sys-color-on-surface)] text-sm font-mono">{networkInfo?.port || 80}</span>
          </div>
          <div class="p-3 rounded-2xl bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)]/30">
            <span class="text-[11px] text-[var(--md-sys-color-on-surface-variant)] block">Protokol</span>
            <span class="font-bold text-[var(--md-sys-color-on-surface)] text-sm uppercase">{networkInfo?.protocol || 'HTTP'}</span>
          </div>
          <div class="p-3 rounded-2xl bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)]/30">
            <span class="text-[11px] text-[var(--md-sys-color-on-surface-variant)] block">Status Sinkronisasi</span>
            <span class="font-bold text-emerald-600 dark:text-emerald-400 text-sm">Realtime SSE 100%</span>
          </div>
        </div>
      </div>

      <!-- Section: Daftar Alamat Akses & QR Code -->
      <div class="space-y-4">
        <div class="flex items-center justify-between">
          <h3 class="text-sm font-bold text-[var(--md-sys-color-on-surface)] flex items-center gap-2">
            <Globe class="w-4 h-4 text-[var(--md-sys-color-primary)]" />
            <span>Alamat URL Akses untuk Perangkat Lain</span>
          </h3>
          <span class="text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
            Ditemukan {networkInfo?.interfaces?.length || 0} adapter jaringan aktif
          </span>
        </div>

        {#if loadingNetwork}
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Skeleton class="h-44 w-full rounded-2xl" />
            <Skeleton class="h-44 w-full rounded-2xl" />
          </div>
        {:else if !networkInfo || networkInfo.interfaces.length === 0}
          <div class="p-8 rounded-2xl border border-dashed border-amber-300 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-950/20 text-center space-y-2">
            <AlertCircle class="w-8 h-8 text-amber-500 mx-auto" />
            <p class="text-sm font-semibold text-neutral-800 dark:text-neutral-200">
              Tidak ada antarmuka jaringan LAN/Wi-Fi yang terdeteksi
            </p>
            <p class="text-xs text-neutral-500 max-w-md mx-auto">
              Pastikan komputer server ini sudah terhubung ke jaringan Wi-Fi toko atau kabel LAN router, lalu klik tombol Pindai Ulang IP.
            </p>
          </div>
        {:else}
          <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {#each networkInfo.interfaces as iface (iface.ip)}
              <div class="rounded-3xl border border-[var(--md-sys-color-outline-variant)]/50 bg-[var(--md-sys-color-surface-container-low)] p-5 shadow-2xs hover:shadow-sm transition-all space-y-4">
                <!-- Adapter Header -->
                <div class="flex items-center justify-between">
                  <div class="flex items-center gap-2.5">
                    <div class="w-9 h-9 rounded-xl {iface.is_wifi ? 'bg-sky-500/10 text-sky-600 dark:text-sky-400' : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'} flex items-center justify-center shrink-0">
                      {#if iface.is_wifi}
                        <Wifi class="w-4 h-4" />
                      {:else if iface.is_ethernet}
                        <Cable class="w-4 h-4" />
                      {:else}
                        <Laptop class="w-4 h-4" />
                      {/if}
                    </div>
                    <div>
                      <div class="text-xs font-bold text-[var(--md-sys-color-on-surface)] flex items-center gap-1.5">
                        <span>{iface.name}</span>
                        {#if iface.is_wifi}
                          <span class="px-1.5 py-0.2 rounded text-[9px] font-semibold bg-sky-500/10 text-sky-600 dark:text-sky-400">Wi-Fi</span>
                        {:else if iface.is_ethernet}
                          <span class="px-1.5 py-0.2 rounded text-[9px] font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">LAN</span>
                        {/if}
                      </div>
                      <span class="text-[10px] text-[var(--md-sys-color-on-surface-variant)] font-mono">
                        IP: {iface.ip}
                      </span>
                    </div>
                  </div>

                  <span class="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                    Siap Akses
                  </span>
                </div>

                <!-- URL Bar & Actions -->
                <div class="space-y-1.5">
                  <span class="text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)] block">
                    Ketik URL ini di Browser Komputer Lain / HP:
                  </span>
                  <div class="flex items-center gap-2">
                    <div class="flex-1 px-3 py-2 rounded-xl bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)]/60 font-mono text-xs font-bold text-[var(--md-sys-color-primary)] select-all truncate">
                      {iface.url}
                    </div>

                    <Button
                      variant="secondary"
                      size="sm"
                      onclick={() => copyNetworkItem(iface.url, 'url', iface.url)}
                      class="shrink-0 rounded-xl"
                      title="Salin URL ke Clipboard"
                    >
                      {#if copiedNetworkUrl === iface.url}
                        <Check class="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        <span class="text-emerald-600 dark:text-emerald-400">Tersalin!</span>
                      {:else}
                        <Copy class="w-3.5 h-3.5" />
                        <span>Salin</span>
                      {/if}
                    </Button>

                    <a
                      href={iface.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      class="inline-flex items-center justify-center h-8 w-8 rounded-xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-primary)] transition-colors shrink-0"
                      title="Buka di Tab Baru"
                    >
                      <ExternalLink class="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>

                <!-- QR Code Fast Connect -->
                <div class="pt-3 border-t border-[var(--md-sys-color-outline-variant)]/40 flex items-center gap-4">
                  {#if networkQRCodes[iface.url]}
                    <div class="p-1.5 rounded-xl bg-white border border-neutral-200 dark:border-neutral-700 shadow-2xs shrink-0">
                      <img
                        src={networkQRCodes[iface.url]}
                        alt="QR Code Akses {iface.name}"
                        class="w-20 h-20 object-contain rounded"
                      />
                    </div>
                  {:else}
                    <div class="w-20 h-20 rounded-xl bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)]/40 flex items-center justify-center shrink-0">
                      <QrCode class="w-8 h-8 text-[var(--md-sys-color-outline)]" />
                    </div>
                  {/if}

                  <div class="text-xs space-y-1.5">
                    <p class="font-bold text-[var(--md-sys-color-on-surface)] flex items-center gap-1.5 flex-wrap">
                      <Smartphone class="w-3.5 h-3.5 text-[var(--md-sys-color-primary)]" />
                      <span>Scan Cepat (Auto Install / Buka APK)</span>
                      {#if networkInfo?.apk_available_locally}
                        <span class="px-1.5 py-0.5 rounded text-[9px] font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                          APK Offline Siap
                        </span>
                      {/if}
                    </p>
                    <p class="text-[11px] text-[var(--md-sys-color-on-surface-variant)] leading-relaxed">
                      Scan dengan kamera HP kasir. Jika aplikasi <strong>POSTdinus Android</strong> sudah terpasang, akan langsung terbuka ke halaman <strong>Login</strong>. Jika belum, installer APK akan otomatis ditawarkan untuk dipasang.
                    </p>
                    <div class="flex items-center gap-2 pt-0.5 flex-wrap">
                      <a
                        href={iface.apk_download_url || `${iface.url}/download/android.apk`}
                        class="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--md-sys-color-primary)]/10 text-[var(--md-sys-color-primary)] hover:bg-[var(--md-sys-color-primary)]/20 text-[10px] font-semibold transition-colors"
                      >
                        <Download class="w-3 h-3" />
                        <span>Download APK Android</span>
                      </a>
                      <a
                        href={iface.connect_url || `${iface.url}/connect`}
                        target="_blank"
                        rel="noopener noreferrer"
                        class="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[var(--md-sys-color-outline-variant)]/60 text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-primary)] text-[10px] font-semibold transition-colors"
                      >
                        <ExternalLink class="w-3 h-3" />
                        <span>Halaman Koneksi</span>
                      </a>
                    </div>
                  </div>
                </div>
              </div>
            {/each}
          </div>
        {/if}
      </div>

      <!-- Section: Pembaruan Aplikasi Desktop dari GitHub -->
      {#if inDesktopApp}
        <div class="rounded-3xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-low)] p-6 space-y-4 shadow-2xs">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div class="flex items-start gap-3">
              <div class="w-10 h-10 rounded-2xl bg-sky-500/10 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                <Download class="w-5 h-5" />
              </div>
              <div>
                <h3 class="text-sm font-bold text-[var(--md-sys-color-on-surface)] flex items-center gap-2 flex-wrap">
                  <span>Pembaruan Aplikasi Desktop (GitHub)</span>
                  <span class="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)]/50">
                    v{desktopVersion}
                  </span>
                  {#if updateInfo?.ok && !updateInfo.hasUpdate}
                    <span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                      Versi Terbaru
                    </span>
                  {:else if updateInfo?.hasUpdate}
                    <span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-sky-500/15 text-sky-600 dark:text-sky-400 border border-sky-500/30">
                      Tersedia v{updateInfo.latestVersion}
                    </span>
                  {/if}
                </h3>
                <p class="text-xs text-[var(--md-sys-color-on-surface-variant)] mt-0.5">
                  Periksa dan pasang pembaruan POSTdinus Desktop langsung dari GitHub Releases tanpa menghapus data kasir lokal Anda.
                </p>
              </div>
            </div>

            <div class="flex items-center gap-2 shrink-0 flex-wrap">
              <Button
                variant="secondary"
                size="sm"
                loading={checkingUpdate}
                disabled={downloadingUpdate}
                onclick={handleCheckDesktopUpdate}
                class="rounded-full"
              >
                <RefreshCw class="w-3.5 h-3.5" />
                <span>Periksa Update</span>
              </Button>
              {#if updateInfo?.hasUpdate && updateInfo?.asset}
                <Button
                  variant="primary"
                  size="sm"
                  loading={downloadingUpdate}
                  disabled={downloadingUpdate}
                  onclick={handleInstallDesktopUpdate}
                  class="rounded-full"
                >
                  <Download class="w-3.5 h-3.5" />
                  <span>{downloadingUpdate ? `Mengunduh ${updateProgress}%` : `Update ke v${updateInfo.latestVersion}`}</span>
                </Button>
              {/if}
            </div>
          </div>

          {#if downloadingUpdate}
            <div class="space-y-1.5">
              <div class="w-full h-2 rounded-full bg-[var(--md-sys-color-surface-container-highest)] overflow-hidden">
                <div class="h-full bg-sky-500 transition-all duration-200" style="width: {updateProgress}%"></div>
              </div>
              <p class="text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
                Mengunduh installer dari GitHub ({updateProgress}%)... Aplikasi akan terbuka ulang otomatis untuk pemasangan.
              </p>
            </div>
          {/if}

          {#if updateInfo?.hasUpdate && updateInfo.releaseNotes}
            <div class="p-3 rounded-2xl bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)]/40 text-xs whitespace-pre-line text-[var(--md-sys-color-on-surface-variant)] max-h-36 overflow-y-auto">
              {updateInfo.releaseNotes}
            </div>
          {:else if updateInfo && !updateInfo.ok}
            <div class="text-xs text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-xl px-3 py-2">
              {updateInfo.error || 'Mode offline — tidak dapat menghubungi GitHub saat ini.'}
            </div>
          {/if}
        </div>
      {/if}

      <!-- Section: Panduan Menghubungkan Perangkat Lain -->
      <div class="rounded-3xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-low)] p-6 space-y-4 shadow-2xs">
        <div class="flex items-center gap-2 text-sm font-bold text-[var(--md-sys-color-on-surface)]">
          <Info class="w-4 h-4 text-[var(--md-sys-color-primary)]" />
          <span>Panduan Praktis Menghubungkan Komputer / Perangkat Lain:</span>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div class="p-4 rounded-2xl bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)]/40 space-y-2">
            <div class="w-7 h-7 rounded-full bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] font-bold flex items-center justify-center text-xs">
              1
            </div>
            <h4 class="font-bold text-[var(--md-sys-color-on-surface)]">Jaringan Sama</h4>
            <p class="text-[11px] text-[var(--md-sys-color-on-surface-variant)] leading-relaxed">
              Pastikan komputer kasir kedua, tablet, atau laptop terhubung ke Wi-Fi / kabel LAN router yang sama dengan server ini.
            </p>
          </div>

          <div class="p-4 rounded-2xl bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)]/40 space-y-2">
            <div class="w-7 h-7 rounded-full bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] font-bold flex items-center justify-center text-xs">
              2
            </div>
            <h4 class="font-bold text-[var(--md-sys-color-on-surface)]">Buka Browser</h4>
            <p class="text-[11px] text-[var(--md-sys-color-on-surface-variant)] leading-relaxed">
              Di komputer kasir lain, buka Chrome, Edge, atau Safari, lalu masukkan alamat URL yang tertera di kartu atas (atau scan QR).
            </p>
          </div>

          <div class="p-4 rounded-2xl bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)]/40 space-y-2">
            <div class="w-7 h-7 rounded-full bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] font-bold flex items-center justify-center text-xs">
              3
            </div>
            <h4 class="font-bold text-[var(--md-sys-color-on-surface)]">Login Kasir</h4>
            <p class="text-[11px] text-[var(--md-sys-color-on-surface-variant)] leading-relaxed">
              Masuk menggunakan akun pengguna yang dibuat di menu <strong>Kelola Pengguna</strong>. Setiap kasir dapat bertransaksi bersamaan.
            </p>
          </div>

          <div class="p-4 rounded-2xl bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)]/40 space-y-2">
            <div class="w-7 h-7 rounded-full bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] font-bold flex items-center justify-center text-xs">
              4
            </div>
            <h4 class="font-bold text-[var(--md-sys-color-on-surface)]">Realtime Sinkron</h4>
            <p class="text-[11px] text-[var(--md-sys-color-on-surface-variant)] leading-relaxed">
              Semua transaksi, pengurangan stok barang, dan laporan otomatis tersinkronisasi detik itu juga antar perangkat.
            </p>
          </div>
        </div>
      </div>

      <!-- Section: Troubleshooting Firewall Windows -->
      <div class="rounded-3xl border border-amber-200 dark:border-amber-900/50 bg-amber-50/50 dark:bg-amber-950/20 p-6 space-y-3">
        <div class="flex items-center gap-2 text-sm font-bold text-amber-900 dark:text-amber-200">
          <ShieldCheck class="w-4 h-4 text-amber-600 dark:text-amber-400" />
          <span>Troubleshooting: Komputer Lain Tidak Bisa Terhubung? (Windows Firewall)</span>
        </div>

        <p class="text-xs text-amber-800 dark:text-amber-300/90 leading-relaxed">
          Jika saat komputer lain membuka alamat URL di atas muncul pesan <em>"This site can’t be reached"</em> atau <em>"Connection Timed Out"</em>, penyebab umumnya adalah <strong>Windows Defender Firewall</strong> di komputer server ini memblokir port yang masuk.
        </p>

        <div class="p-4 rounded-2xl bg-black/90 text-white font-mono text-xs space-y-2">
          <div class="flex items-center justify-between text-[11px] text-neutral-400 pb-1 border-b border-neutral-800">
            <span class="flex items-center gap-1.5">
              <Terminal class="w-3.5 h-3.5 text-emerald-400" />
              <span>Jalankan Perintah ini di PowerShell (Run as Administrator):</span>
            </span>
            <button
              type="button"
              onclick={() => copyNetworkItem(networkInfo?.firewall_command || `netsh advfirewall firewall add rule name="POSTdinus Server" dir=in action=allow protocol=TCP localport=${networkInfo?.port || 80}`, 'cmd')}
              class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[10px] bg-neutral-800 hover:bg-neutral-700 text-white transition-colors cursor-pointer"
            >
              {#if copiedFirewallCmd}
                <Check class="w-3 h-3 text-emerald-400" />
                <span class="text-emerald-400">Tersalin!</span>
              {:else}
                <Copy class="w-3 h-3" />
                <span>Salin Perintah</span>
              {/if}
            </button>
          </div>
          <div class="text-emerald-400 select-all overflow-x-auto py-1">
            {networkInfo?.firewall_command || `netsh advfirewall firewall add rule name="POSTdinus Server" dir=in action=allow protocol=TCP localport=${networkInfo?.port || 80}`}
          </div>
        </div>

        <p class="text-[11px] text-amber-700 dark:text-amber-400">
          <strong>Langkah:</strong> Buka Start Menu Windows &rarr; cari <strong>PowerShell</strong> &rarr; Klik kanan <strong>Run as administrator</strong> &rarr; Paste perintah di atas lalu tekan <strong>Enter</strong>. Setelah itu komputer lain akan langsung bisa terhubung lancar.
        </p>
      </div>
    </div>
  {:else if activeTab === 'supervisor'}
    <!-- TAB 6: OTORISASI PIN SUPERVISOR -->
    <div class="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-[var(--bg-surface)] p-6 shadow-2xs space-y-5">
      <div>
        <h2 class="text-sm font-bold text-neutral-900 dark:text-neutral-100 flex items-center gap-2">
          <ShieldCheck class="w-4 h-4 text-emerald-600" />
          Otorisasi PIN Supervisor (Anti-Fraud Kasir)
        </h2>
        <p class="text-xs text-neutral-500 mt-1">
          Aktifkan verifikasi PIN Admin/Supervisor saat kasir melakukan aksi sensitif seperti menghapus item di atas nominal tertentu, void keranjang, atau memberi diskon manual.
        </p>
      </div>

      <label class="flex items-center gap-3 p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/40 cursor-pointer">
        <input type="checkbox" bind:checked={supPinEnabled} class="w-4 h-4 rounded" />
        <div>
          <span class="text-xs font-bold block text-neutral-900 dark:text-neutral-100">Wajibkan PIN Supervisor untuk Aksi Sensitif Kasir</span>
          <span class="text-[11px] text-neutral-500">Jika aktif, kasir harus memasukkan PIN di bawah ini sebelum menghapus barang di atas batas nominal atau memberi diskon manual.</span>
        </div>
      </label>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label for="sup-pin-code" class="block text-xs font-bold mb-1.5">PIN Supervisor (Minimal 4 digit)</label>
          <input
            id="sup-pin-code"
            type="text"
            bind:value={supPinCode}
            placeholder="123456"
            class="w-full h-10 px-3.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-[var(--bg-surface)] text-sm font-mono tracking-widest"
          />
        </div>
        <div>
          <label for="sup-pin-threshold" class="block text-xs font-bold mb-1.5">Batas Nominal Hapus / Void (Sen, misal 50000 = Rp 500 / 5000000 = Rp 50.000)</label>
          <input
            id="sup-pin-threshold"
            type="number"
            bind:value={supPinThreshold}
            class="w-full h-10 px-3.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-[var(--bg-surface)] text-sm font-bold tabular-nums"
          />
        </div>
      </div>

      <div class="flex justify-end pt-2 border-t border-neutral-200 dark:border-neutral-800">
        <Button variant="primary" size="sm" loading={isSavingSup} onclick={saveSupervisorSettings}>
          <Save class="w-3.5 h-3.5" />
          <span>Simpan Pengaturan Supervisor</span>
        </Button>
      </div>
    </div>

    <!-- Pengaturan Poin & Member -->
    <div class="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-[var(--bg-surface)] p-6 shadow-2xs space-y-5 mt-5">
      <div>
        <h2 class="text-sm font-bold text-neutral-900 dark:text-neutral-100">
          Pengaturan Poin Pelanggan / Member
        </h2>
        <p class="text-xs text-neutral-500 mt-1">
          Atur rasio perolehan poin belanja dan nilai tukar (redeem) poin di kasir.
        </p>
      </div>

      <label class="flex items-center gap-3 p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/40 cursor-pointer">
        <input type="checkbox" bind:checked={memPoinEnabled} class="w-4 h-4 rounded" />
        <span class="text-xs font-bold text-neutral-900 dark:text-neutral-100">Aktifkan Akumulasi & Penukaran Poin Member</span>
      </label>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label for="mem-per-rp" class="block text-xs font-bold mb-1.5">Belanja per 1 Poin (Rp)</label>
          <input id="mem-per-rp" type="number" bind:value={memPoinPerRupiah} class="w-full h-10 px-3.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-[var(--bg-surface)] text-sm font-bold tabular-nums" />
        </div>
        <div>
          <label for="mem-tukar" class="block text-xs font-bold mb-1.5">Nilai Tukar 1 Poin (Rp)</label>
          <input id="mem-tukar" type="number" bind:value={memNilaiTukarPoin} class="w-full h-10 px-3.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-[var(--bg-surface)] text-sm font-bold tabular-nums" />
        </div>
      </div>

      <div class="flex justify-end pt-2 border-t border-neutral-200 dark:border-neutral-800">
        <Button variant="primary" size="sm" loading={isSavingMem} onclick={saveMemberPoinSettings}>
          <Save class="w-3.5 h-3.5" />
          <span>Simpan Pengaturan Poin</span>
        </Button>
      </div>
    </div>
  {/if}
</div>

<!-- Modal Dialog: Daftar Variabel Template Struk -->
<Modal
  bind:open={showVariableModal}
  title="Daftar Variabel Template Struk"
  description="Variabel placeholder di bawah ini akan otomatis digantikan dengan data riil toko & transaksi saat struk dicetak."
  size="lg"
>
  <div class="space-y-4">
    <!-- Search & Category Filters -->
    <div class="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
      <div class="relative flex-1">
        <Search class="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
        <input
          type="text"
          bind:value={variableSearchQuery}
          placeholder="Cari variabel (misal: nama toko, kasir, total)..."
          class="w-full pl-9 pr-3 py-1.5 text-xs rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-1 focus:ring-[var(--brand)]/50 focus:border-[var(--brand)] transition-colors"
        />
      </div>

      <div class="flex items-center gap-1 overflow-x-auto pb-1 sm:pb-0">
        {#each [
          { id: 'all', label: 'Semua' },
          { id: 'toko', label: 'Toko' },
          { id: 'transaksi', label: 'Transaksi' },
          { id: 'produk', label: 'Produk' },
          { id: 'pembayaran', label: 'Pembayaran' }
        ] as cat}
          <button
            type="button"
            onclick={() => (selectedCategory = cat.id as any)}
            class="px-2.5 py-1 text-xs rounded-md font-medium transition-colors whitespace-nowrap border {
              selectedCategory === cat.id
                ? 'border-[var(--brand)] bg-[var(--brand)] text-white shadow-2xs font-semibold'
                : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
            }"
          >
            {cat.label}
          </button>
        {/each}
      </div>
    </div>

    <!-- Variables Table -->
    <div class="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
      <div class="max-h-[380px] overflow-auto">
        <table class="w-full text-left text-xs border-collapse">
          <thead class="sticky top-0 z-20 bg-[var(--bg-subtle)]">
            <tr class="text-[var(--text-muted)] font-medium text-[11px]">
              <th class="sticky top-0 z-20 bg-[var(--bg-subtle)] border-b border-[var(--border-subtle)] shadow-[inset_0_-1px_0_var(--border-subtle)] py-2.5 px-4 font-medium">Tag Variabel</th>
              <th class="sticky top-0 z-20 bg-[var(--bg-subtle)] border-b border-[var(--border-subtle)] shadow-[inset_0_-1px_0_var(--border-subtle)] py-2.5 px-4 font-medium">Keterangan</th>
              <th class="sticky top-0 z-20 bg-[var(--bg-subtle)] border-b border-[var(--border-subtle)] shadow-[inset_0_-1px_0_var(--border-subtle)] py-2.5 px-4 font-medium">Contoh Output</th>
              <th class="sticky top-0 z-20 bg-[var(--bg-subtle)] border-b border-[var(--border-subtle)] shadow-[inset_0_-1px_0_var(--border-subtle)] py-2.5 px-4 text-right font-medium w-28">Action</th>
            </tr>
          </thead>
        <tbody class="divide-y divide-[var(--border-subtle)]">
          {#if filteredVariables.length === 0}
            <tr>
              <td colspan="4" class="py-8 text-center text-[var(--text-muted)]">
                Tidak ada variabel yang sesuai dengan pencarian "{variableSearchQuery}".
              </td>
            </tr>
          {:else}
            {#each filteredVariables as variable}
              <tr class="hover:bg-[var(--bg-hover)] transition-colors">
                <td class="py-2.5 px-4">
                  <span class="inline-block text-[11px] font-semibold text-[var(--brand)] bg-[var(--bg-subtle)] px-2 py-0.5 rounded border border-[var(--border-subtle)] tabular-nums">
                    {variable.key}
                  </span>
                </td>
                <td class="py-2.5 px-4 text-[var(--text-primary)] font-medium">
                  {variable.label}
                </td>
                <td class="py-2.5 px-4 text-[var(--text-secondary)] tabular-nums text-[11px]">
                  {variable.example}
                </td>
                <td class="py-2.5 px-4 text-right">
                  <button
                    type="button"
                    onclick={() => copyVariable(variable.key)}
                    class="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-md border transition-colors cursor-pointer {
                      copiedVariable === variable.key
                        ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-medium'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-contrast)] hover:bg-[var(--bg-hover)]'
                    }"
                  >
                    {#if copiedVariable === variable.key}
                      <CheckCircle2 class="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>Tersalin!</span>
                    {:else}
                      <Copy class="w-3.5 h-3.5 opacity-60" />
                      <span>Salin</span>
                    {/if}
                  </button>
                </td>
              </tr>
            {/each}
          {/if}
        </tbody>
      </table>
      </div>
    </div>
  </div>

  {#snippet footer()}
    <Button variant="secondary" size="sm" onclick={() => (showVariableModal = false)}>
      <span>Tutup</span>
    </Button>
  {/snippet}
</Modal>

<!-- Discord-Style Floating Unsaved Changes Bar -->
{#if hasUnsavedChanges}
  <div
    transition:fly={{ y: 50, duration: 250 }}
    class="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 w-[calc(100%-1.5rem)] max-w-2xl z-50 rounded-xl bg-neutral-900/95 dark:bg-neutral-950/95 text-white border border-neutral-700/70 dark:border-neutral-800 shadow-2xl p-2.5 sm:p-3.5 sm:px-5 flex items-center justify-between gap-2 sm:gap-4 backdrop-blur-md ring-1 ring-white/10"
  >
    <div class="flex items-center gap-2 min-w-0">
      <span class="w-2.5 h-2.5 rounded-full bg-amber-400 shrink-0 animate-pulse"></span>
      <span class="text-xs sm:text-sm font-medium text-neutral-100 truncate">
        <span class="hidden sm:inline">Klik 'Simpan Perubahan' untuk menerapkan</span>
        <span class="sm:hidden">Belum disimpan</span>
      </span>
    </div>

    <div class="flex items-center gap-1.5 sm:gap-2 shrink-0">
      <button
        type="button"
        disabled={isSavingStore || isSavingStruk || isSavingShortcuts || isSavingQris || isSavingCd}
        onclick={handleResetAll}
        class="px-2.5 sm:px-3 py-1.5 text-xs font-medium text-neutral-300 hover:text-white hover:underline transition-colors disabled:opacity-40 cursor-pointer"
      >
        Reset
      </button>

      <button
        type="button"
        disabled={isSavingStore || isSavingStruk || isSavingShortcuts || isSavingQris || isSavingCd}
        onclick={handleSaveAll}
        class="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white shadow-sm transition-all disabled:opacity-50 cursor-pointer"
      >
        {#if isSavingStore || isSavingStruk || isSavingShortcuts || isSavingQris || isSavingCd}
          <Loader2 class="w-3.5 h-3.5 animate-spin" />
          <span>Menyimpan…</span>
        {:else}
          <Save class="w-3.5 h-3.5" />
          <span class="hidden sm:inline">Simpan Perubahan</span>
          <span class="sm:hidden">Simpan</span>
        {/if}
      </button>
    </div>
  </div>
{/if}

