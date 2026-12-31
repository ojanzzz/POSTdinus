<script lang="ts">
  import { router } from '../../stores/router.svelte';
  import { auth, Permissions } from '../../stores/auth.svelte';
  import { ui } from '../../stores/ui.svelte';
  import { dialog } from '../../stores/dialog.svelte';
  import { sse } from '../../stores/sse.svelte';
  import { toast } from '../../stores/toast.svelte';
  import SseStatus from './SseStatus.svelte';
  import ThemeToggle from './ThemeToggle.svelte';
  import CalendarWidget from './CalendarWidget.svelte';
  import { shortcutsStore } from '../../stores/shortcuts.svelte';
  import { formatShortcutDisplay } from '../../utils/shortcuts';
  import {
    Menu,
    LogOut,
    ShoppingBag,
    PanelLeft,
    LayoutDashboard,
    Package,
    Tag,
    ArrowDownToLine,
    Undo2,
    ReceiptText,
    TrendingDown,
    BarChart3,
    Users,
    ShieldAlert,
    Settings,
    UserCircle,
    Keyboard,
    Percent,
    TrendingUp,
    ShieldCheck,
    ClipboardCheck,
    Truck,
    Wallet,
    Award,
    ClipboardList,
    Warehouse,
    Monitor,
  } from 'lucide-svelte';

  interface Props {
    ontogglemobile?: () => void;
  }

  let { ontogglemobile }: Props = $props();

  const routeTitles: Record<string, { title: string; section: string; icon: any }> = {
    '/': { title: 'Dashboard', section: 'Utama', icon: LayoutDashboard },
    '/kasir': { title: 'Kasir', section: 'Utama', icon: ShoppingBag },
    '/customer-display': { title: 'Layar Pelanggan', section: 'Utama', icon: Monitor },
    '/member': { title: 'Member & Poin', section: 'Utama', icon: Award },
    '/barang/daftar_barang': { title: 'Daftar Barang', section: 'Barang', icon: Package },
    '/barang/kategori_barang': { title: 'Kategori Barang', section: 'Barang', icon: Tag },
    '/barang/promo': { title: 'Promo Supermarket', section: 'Barang', icon: Percent },
    '/barang/barang_masuk': { title: 'Barang Masuk', section: 'Barang', icon: ArrowDownToLine },
    '/barang/retur_barang': { title: 'Retur Barang', section: 'Barang', icon: Undo2 },
    '/barang/stock_opname': { title: 'Stock Opname', section: 'Barang', icon: ClipboardCheck },
    '/barang/purchase_order': { title: 'Purchase Order (PO)', section: 'Barang', icon: ClipboardList },
    '/barang/gudang': { title: 'Multi-Gudang', section: 'Barang', icon: Warehouse },
    '/barang/supplier': { title: 'Master Supplier', section: 'Barang', icon: Truck },
    '/pembukuan/penjualan': { title: 'Penjualan', section: 'Pembukuan', icon: ReceiptText },
    '/pembukuan/pengeluaran': { title: 'Pengeluaran', section: 'Pembukuan', icon: TrendingDown },
    '/pembukuan/hutang_supplier': { title: 'Hutang Supplier', section: 'Pembukuan', icon: Wallet },
    '/pembukuan/laporan': { title: 'Laporan', section: 'Pembukuan', icon: BarChart3 },
    '/pembukuan/analitik': { title: 'Analitik & Pareto ABC', section: 'Pembukuan', icon: TrendingUp },
    '/pembukuan/audit_kasir': { title: 'Audit & Shift Kasir', section: 'Pembukuan', icon: ShieldCheck },
    '/users': { title: 'Users', section: 'Sistem', icon: Users },
    '/rp': { title: 'Roles', section: 'Sistem', icon: ShieldAlert },
    '/settings': { title: 'Settings', section: 'Sistem', icon: Settings },
    '/profile': { title: 'Profile', section: 'User', icon: UserCircle },
  };

  async function handleLogout() {
    const confirmed = await dialog.confirm({
      title: 'Keluar dari Akun POSTdinus',
      message: 'Apakah Anda yakin ingin mengakhiri sesi kasir saat ini? Anda harus login kembali untuk melanjutkan.',
      confirmText: 'Keluar Akun',
      cancelText: 'Batal',
      variant: 'danger',
    });
    if (confirmed) {
      sse.disconnect();
      await auth.logout();
      router.navigate('/login', true);
    }
  }
</script>

<header class="h-14 sm:h-16 border-b border-[var(--md-sys-color-outline-variant)]/40 bg-[var(--md-sys-color-surface)]/95 backdrop-blur-md flex items-center justify-between px-3 sm:px-6 transition-colors z-20">
  <!-- Left: Hamburger (Mobile) / Sidebar Collapse Toggle (Desktop) + Online Status -->
  <div class="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
    <!-- Mobile Hamburger Button -->
    <button
      type="button"
      class="h-9 w-9 inline-flex items-center justify-center rounded-full text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-high)] transition-colors lg:hidden shrink-0"
      onclick={ontogglemobile}
      aria-label="Buka menu navigasi"
    >
      <Menu class="w-5 h-5" />
    </button>

    <!-- Desktop Sidebar Toggle Button (especially visible when sidebar is collapsed) -->
    <button
      type="button"
      class="hidden lg:flex p-2 -ml-1 rounded-full text-[var(--md-sys-color-outline)] hover:text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-high)] transition-colors"
      onclick={() => ui.toggleSidebar()}
      aria-label="Toggle sidebar (Ctrl+B)"
      title="Toggle sidebar (Ctrl+B)"
    >
      <PanelLeft class="w-4 h-4" />
    </button>

    <!-- Server Connection Online / Offline Status -->
    <SseStatus />
  </div>

  <!-- Right: Shortcuts, Status & Controls -->
  <div class="flex items-center gap-1.5 sm:gap-3 shrink-0">
    <!-- Quick POS Button if on other page -->
    {#if router.currentPath !== '/kasir' && auth.can(Permissions.KASIR)}
      <button
        type="button"
        onclick={() => {
          if (sse.status !== 'online' && !sse.isTokenReconnecting) {
            toast.warning('Server sedang terputus (SSE offline). Navigasi dinonaktifkan.', 'Koneksi Offline');
            return;
          }
          router.navigate('/kasir');
        }}
        disabled={sse.status !== 'online' && !sse.isTokenReconnecting}
        title={sse.status !== 'online' && !sse.isTokenReconnecting ? 'Server terputus (SSE offline) - Navigasi dinonaktifkan' : 'Buka Kasir'}
        class="hidden sm:inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] hover:bg-[var(--md-sys-color-primary-hover)] shadow-xs hover:shadow-sm transition-all active:scale-95 {sse.status !== 'online' && !sse.isTokenReconnecting ? 'opacity-40 cursor-not-allowed' : ''}"
      >
        <ShoppingBag class="w-3.5 h-3.5" />
        <span>Buka Kasir</span>
      </button>
    {/if}

    <!-- Keyboard Shortcut Cheatsheet -->
    <button
      type="button"
      onclick={() => shortcutsStore.toggleHelp()}
      class="hidden sm:inline-flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full border border-[var(--md-sys-color-outline-variant)]/50 bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-outline)] transition-colors hover:border-[var(--md-sys-color-primary)]/60 hover:text-[var(--md-sys-color-primary)] cursor-pointer"
      aria-label="Panduan Shortcut Keyboard"
      title={`Panduan Shortcut (${formatShortcutDisplay(shortcutsStore.map.shortcut_help)})`}
    >
      <Keyboard class="w-4 h-4" />
    </button>

    <!-- Live Interactive Calendar Widget -->
    <CalendarWidget />

    <!-- Material You M3 Dark Mode Responsive Toggle -->
    <ThemeToggle variant="responsive" />

    <!-- Sign Out button -->
    <button
      type="button"
      onclick={handleLogout}
      class="inline-flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full border border-[var(--md-sys-color-outline-variant)]/50 bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-outline)] transition-colors hover:border-red-300 dark:hover:border-red-900/60 hover:bg-red-50 dark:hover:bg-red-950/30 hover:text-red-600 dark:hover:text-red-400"
      aria-label="Keluar dari akun"
      title="Keluar (Sign Out)"
    >
      <LogOut class="w-4 h-4" />
    </button>
  </div>
</header>
