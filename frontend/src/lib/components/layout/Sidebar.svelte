<script lang="ts">
  import { onMount } from 'svelte';
  import { router } from '../../stores/router.svelte';
  import { auth, Permissions } from '../../stores/auth.svelte';
  import { ui } from '../../stores/ui.svelte';
  import { sse } from '../../stores/sse.svelte';
  import { toast } from '../../stores/toast.svelte';
  import { isAndroidApk, openCustomerDisplayPopup } from '../../utils/platform';
  import {
    LayoutDashboard,
    ShoppingBag,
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
    X,
    WifiOff,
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

  let isMobile = $state(typeof window !== 'undefined' ? window.innerWidth < 1024 : false);

  onMount(() => {
    const handleResize = () => {
      isMobile = window.innerWidth < 1024;
      if (!isMobile && ui.mobileSidebarOpen) {
        ui.closeMobileSidebar();
      }
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  });

  // Sidebar hanya boleh collapsed jika berada di desktop (layar lebar >= 1024px)
  // Di mobile / android (< 1024px), sidebar drawer selalu tampil penuh dengan teks
  const isCollapsed = $derived(!isMobile && ui.sidebarCollapsed && !ui.mobileSidebarOpen);

  const isSseDown = $derived(sse.status !== 'online' && !sse.isTokenReconnecting);

  let navContainerRef = $state<HTMLDivElement | null>(null);

  $effect(() => {
    if (ui.mobileSidebarOpen && navContainerRef) {
      navContainerRef.scrollTop = 0;
    }
  });

  function handleNav(path: string, isPopup = false) {
    if (isSseDown) {
      toast.warning(
        'Server terputus (SSE offline). Anda tidak dapat berpindah halaman hingga server online.',
        'Realtime Terputus'
      );
      return;
    }
    if (isPopup || path === '/customer-display') {
      openCustomerDisplayPopup();
      ui.closeMobileSidebar();
      return;
    }
    // Jika sedang berada di menu yang sama (current), jangan lakukan apa-apa & jangan munculkan progress
    if (router.matches(path)) {
      ui.closeMobileSidebar();
      return;
    }
    router.navigate(path);
    ui.closeMobileSidebar();
  }

  function handleKeydown(e: KeyboardEvent) {
    // Ctrl+B or Cmd+B to toggle sidebar collapse
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
      e.preventDefault();
      ui.toggleSidebar();
    }
  }

  interface NavItem {
    name: string;
    path: string;
    icon: any;
    permission: number;
    popup?: boolean;
    hideInAndroidApk?: boolean;
  }

  interface NavGroup {
    title: string;
    items: NavItem[];
  }

  const navGroups: NavGroup[] = [
    {
      title: 'UTAMA',
      items: [
        { name: 'Dashboard', path: '/', icon: LayoutDashboard, permission: Permissions.DASHBOARD },
        { name: 'Kasir', path: '/kasir', icon: ShoppingBag, permission: Permissions.KASIR },
        { name: 'Layar Pelanggan', path: '/customer-display', icon: Monitor, permission: Permissions.KASIR, popup: true, hideInAndroidApk: true },
        { name: 'Member & Poin', path: '/member', icon: Award, permission: Permissions.MANAGE_PEMBUKUAN },
      ],
    },
    {
      title: 'BARANG',
      items: [
        { name: 'Daftar Barang', path: '/barang/daftar_barang', icon: Package, permission: Permissions.MANAGE_BARANG },
        { name: 'Kategori Barang', path: '/barang/kategori_barang', icon: Tag, permission: Permissions.MANAGE_BARANG },
        { name: 'Promo Supermarket', path: '/barang/promo', icon: Percent, permission: Permissions.MANAGE_BARANG },
        { name: 'Barang Masuk', path: '/barang/barang_masuk', icon: ArrowDownToLine, permission: Permissions.MANAGE_BARANG },
        { name: 'Retur Barang', path: '/barang/retur_barang', icon: Undo2, permission: Permissions.MANAGE_BARANG },
        { name: 'Stock Opname', path: '/barang/stock_opname', icon: ClipboardCheck, permission: Permissions.MANAGE_PEMBUKUAN },
        { name: 'Purchase Order (PO)', path: '/barang/purchase_order', icon: ClipboardList, permission: Permissions.MANAGE_PEMBUKUAN },
        { name: 'Multi-Gudang', path: '/barang/gudang', icon: Warehouse, permission: Permissions.MANAGE_PEMBUKUAN },
        { name: 'Master Supplier', path: '/barang/supplier', icon: Truck, permission: Permissions.MANAGE_PEMBUKUAN },
      ],
    },
    {
      title: 'PEMBUKUAN',
      items: [
        { name: 'Penjualan', path: '/pembukuan/penjualan', icon: ReceiptText, permission: Permissions.MANAGE_PEMBUKUAN },
        { name: 'Pengeluaran', path: '/pembukuan/pengeluaran', icon: TrendingDown, permission: Permissions.MANAGE_PEMBUKUAN },
        { name: 'Hutang Supplier', path: '/pembukuan/hutang_supplier', icon: Wallet, permission: Permissions.MANAGE_PEMBUKUAN },
        { name: 'Laporan', path: '/pembukuan/laporan', icon: BarChart3, permission: Permissions.MANAGE_PEMBUKUAN },
        { name: 'Analitik & Pareto ABC', path: '/pembukuan/analitik', icon: TrendingUp, permission: Permissions.MANAGE_PEMBUKUAN },
        { name: 'Audit & Shift Kasir', path: '/pembukuan/audit_kasir', icon: ShieldCheck, permission: Permissions.MANAGE_PEMBUKUAN },
      ],
    },
    {
      title: 'SISTEM',
      items: [
        { name: 'Users', path: '/users', icon: Users, permission: Permissions.ADMINISTRATOR },
        { name: 'Roles', path: '/rp', icon: ShieldAlert, permission: Permissions.ADMINISTRATOR },
      ],
    },
  ];

  const inAndroidApk = $derived(isAndroidApk());

  const visibleNavGroups = $derived.by(() => {
    const user = auth.user;
    const isAdmin = !user || user.role_name === 'Administrator' || (Number(user.permission_level) & Permissions.ADMINISTRATOR);
    return navGroups
      .map((group) => ({
        ...group,
        items: group.items.filter((item) => {
          if (item.hideInAndroidApk && inAndroidApk) return false;
          if (isAdmin) return true;
          return auth.can(item.permission);
        }),
      }))
      .filter((group) => group.items.length > 0);
  });
</script>

<svelte:window onkeydown={handleKeydown} />

<!-- Mobile Overlay Backdrop -->
{#if ui.mobileSidebarOpen}
  <!-- svelte-ignore a11y_click_events_have_key_events -->
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div
    class="fixed inset-0 bg-black/60 z-40 lg:hidden backdrop-blur-xs"
    onclick={() => ui.closeMobileSidebar()}
  ></div>
{/if}

<!-- Sidebar Container -->
<aside
  class="fixed top-0 bottom-0 left-0 z-40 border-r border-[var(--md-sys-color-outline-variant)]/50 bg-[var(--md-sys-color-surface-container-low)] flex flex-col transition-all duration-200 ease-out
    lg:translate-x-0
    {ui.mobileSidebarOpen ? 'translate-x-0 w-68' : '-translate-x-full lg:translate-x-0'}
    {isCollapsed ? 'lg:w-20' : 'lg:w-68'}"
>
  <!-- Header / Brand -->
  <div class="h-16 px-4 flex items-center justify-between border-b border-[var(--md-sys-color-outline-variant)]/40 overflow-hidden">
    {#if !isCollapsed}
      <button
        type="button"
        onclick={() => handleNav('/')}
        disabled={isSseDown}
        class="flex items-center gap-3 text-left group focus-visible:outline-none min-w-0 {isSseDown ? 'opacity-50 cursor-not-allowed' : ''}"
        title={isSseDown ? 'Server terputus (SSE offline) - Navigasi dinonaktifkan' : (auth.publicInfo?.name || 'POSTdinus')}
      >
        <div class="w-9 h-9 rounded-2xl bg-[var(--md-sys-color-primary-container)] p-1 flex items-center justify-center shadow-xs group-hover:scale-[1.03] transition-transform shrink-0 overflow-hidden border border-[var(--md-sys-color-outline-variant)]/30">
          <img src={auth.publicInfo?.logo || "/images/postdinus.png"} alt={auth.publicInfo?.name || "POSTdinus"} class="w-full h-full object-contain" />
        </div>
        <div class="min-w-0">
          <span class="text-base font-bold tracking-tight text-[var(--md-sys-color-on-surface)] truncate block" title={auth.publicInfo?.name || "POSTdinus"}>
            {auth.publicInfo?.name || "POSTdinus"}
          </span>
          <span class="text-[10px] font-semibold text-[var(--md-sys-color-primary)] tracking-wide uppercase block truncate" title={auth.publicInfo?.desc || "Point of Sale"}>
            {auth.publicInfo?.desc || "Point of Sale"}
          </span>
        </div>
      </button>
    {:else}
      <!-- Collapsed Logo Icon -->
      <button
        type="button"
        onclick={() => handleNav('/')}
        disabled={isSseDown}
        class="w-full flex justify-center py-1 group focus-visible:outline-none {isSseDown ? 'opacity-50 cursor-not-allowed' : ''}"
        title={isSseDown ? 'Server terputus (SSE offline) - Navigasi dinonaktifkan' : `${auth.publicInfo?.name || 'POSTdinus'} - Kembali ke Beranda`}
      >
        <div class="w-10 h-10 rounded-2xl bg-[var(--md-sys-color-primary-container)] p-1.5 flex items-center justify-center shadow-xs group-hover:scale-[1.05] transition-transform overflow-hidden border border-[var(--md-sys-color-outline-variant)]/30">
          <img src={auth.publicInfo?.logo || "/images/postdinus.png"} alt={auth.publicInfo?.name || "POSTdinus"} class="w-full h-full object-contain" />
        </div>
      </button>
    {/if}

    <!-- Mobile Close Button -->
    <button
      type="button"
      class="p-2 rounded-full text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-high)] hover:text-[var(--md-sys-color-on-surface)] lg:hidden"
      onclick={() => ui.closeMobileSidebar()}
      aria-label="Tutup menu sidebar"
    >
      <X class="w-5 h-5" />
    </button>
  </div>

  <!-- Navigation Groups -->
  <div class="flex-1 overflow-y-auto px-3 py-4 space-y-5" bind:this={navContainerRef}>
    {#each visibleNavGroups as group}
      <div>
        {#if !isCollapsed}
          <h4 class="px-3 mb-1.5 text-[10px] font-bold tracking-wider text-[var(--md-sys-color-primary)] uppercase">
            {group.title}
          </h4>
        {:else}
          <div class="border-t border-[var(--md-sys-color-outline-variant)]/50 my-2.5 mx-2"></div>
        {/if}

        <div class="space-y-1">
          {#each group.items as item}
            {@const active = !item.popup && router.matches(item.path)}
            {@const Icon = item.icon}
            <button
              type="button"
              onclick={() => handleNav(item.path, item.popup)}
              disabled={isSseDown}
              title={isSseDown ? 'Server sedang terputus (SSE offline). Navigasi dinonaktifkan.' : item.popup ? `${item.name} (Buka Jendela Baru)` : item.name}
              class="w-full flex items-center rounded-full text-[13px] font-medium transition-all duration-150 text-left select-none
                {isCollapsed ? 'justify-center p-3' : 'gap-3 px-4 py-2.5'}
                {isSseDown
                  ? 'opacity-40 cursor-not-allowed'
                  : active
                    ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)] font-bold shadow-xs'
                    : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-high)]'}"
            >
              <Icon class="w-[18px] h-[18px] shrink-0 {active && !isSseDown ? 'text-[var(--md-sys-color-on-secondary-container)]' : 'opacity-80'}" strokeWidth={active ? 2.2 : 1.8} />
              {#if !isCollapsed}
                <span class="truncate">{item.name}</span>
              {/if}
            </button>
          {/each}
        </div>
      </div>
    {/each}
  </div>

  <!-- Footer / Profile & Settings Card -->
  <div class="p-3 border-t border-[var(--md-sys-color-outline-variant)]/40 space-y-1.5">
    {#if !auth.user || auth.user.role_name === 'Administrator' || auth.can(Permissions.ADMINISTRATOR)}
      <button
        type="button"
        onclick={() => handleNav('/settings')}
        disabled={isSseDown}
        title={isSseDown ? 'Server sedang terputus (SSE offline). Navigasi dinonaktifkan.' : 'Settings'}
        class="w-full flex items-center rounded-full text-[13px] font-medium transition-all text-left select-none
          {isCollapsed ? 'justify-center p-3' : 'gap-3 px-4 py-2.5'}
          {isSseDown
            ? 'opacity-40 cursor-not-allowed'
            : router.matches('/settings')
              ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)] font-bold shadow-xs'
              : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-high)]'}"
      >
        <Settings class="w-[18px] h-[18px] shrink-0" strokeWidth={router.matches('/settings') ? 2.2 : 1.8} />
        {#if !isCollapsed}
          <span>Pengaturan</span>
        {/if}
      </button>
    {/if}

    <button
      type="button"
      onclick={() => handleNav('/profile')}
      disabled={isSseDown}
      title={isSseDown ? 'Server sedang terputus (SSE offline). Navigasi dinonaktifkan.' : (auth.user?.full_name || 'Profile')}
      class="w-full flex items-center rounded-2xl text-[13px] font-medium transition-all text-left select-none p-2.5
        {isCollapsed ? 'justify-center' : 'gap-3'}
        {isSseDown
          ? 'opacity-40 cursor-not-allowed'
          : router.matches('/profile')
            ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] font-semibold shadow-xs'
            : 'bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-high)]'}"
    >
      {#if auth.user?.profile_img}
        <img src={auth.user.profile_img} alt="Avatar" class="w-7 h-7 rounded-full object-cover shrink-0 border border-[var(--md-sys-color-outline-variant)]" />
      {:else}
        <div class="w-7 h-7 rounded-full bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] flex items-center justify-center text-xs font-bold shrink-0">
          {(auth.user?.full_name || 'U').charAt(0).toUpperCase()}
        </div>
      {/if}
      {#if !isCollapsed}
        <div class="min-w-0 flex-1">
          <p class="text-xs font-bold truncate leading-tight">
            {auth.user?.full_name || 'Pengguna'}
          </p>
          <p class="text-[10px] truncate opacity-70 leading-tight">
            {auth.user?.role_name || 'Kasir'}
          </p>
        </div>
      {/if}
    </button>
  </div>
</aside>
