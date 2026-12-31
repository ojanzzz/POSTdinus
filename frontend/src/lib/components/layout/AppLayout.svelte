<script lang="ts">
  import type { Snippet } from 'svelte';
  import { onMount } from 'svelte';
  import Sidebar from './Sidebar.svelte';
  import Topbar from './Topbar.svelte';
  import ShortcutHelpModal from './ShortcutHelpModal.svelte';
  import { ui } from '../../stores/ui.svelte';
  import { sse } from '../../stores/sse.svelte';
  import { router } from '../../stores/router.svelte';
  import { auth, Permissions } from '../../stores/auth.svelte';
  import { dialog } from '../../stores/dialog.svelte';
  import { toast } from '../../stores/toast.svelte';
  import { shortcutsStore } from '../../stores/shortcuts.svelte';
  import { matchesShortcut, isPlainSingleKeyCombo } from '../../utils/shortcuts';
  import { WifiOff, LayoutDashboard, ShoppingBag, Package, Menu } from 'lucide-svelte';

  interface Props {
    children?: Snippet;
  }

  let { children }: Props = $props();

  const isSseDown = $derived(sse.status !== 'online' && !sse.isTokenReconnecting);
  const currentPath = $derived(router.currentPath);
  const isDashboardActive = $derived(currentPath === '/' || currentPath === '/dashboard');
  const isKasirActive = $derived(currentPath === '/kasir');
  const isBarangActive = $derived(currentPath.startsWith('/barang'));

  onMount(() => {
    shortcutsStore.init();
  });

  function handleGlobalShortcuts(e: KeyboardEvent) {
    if (e.defaultPrevented || dialog.isOpen || shortcutsStore.capturing) return;
    if (!auth.isAuthenticated) return;

    const activeEl = document.activeElement as HTMLElement | null;
    const isTypingInField = Boolean(
      activeEl &&
        (activeEl.tagName === 'INPUT' ||
          activeEl.tagName === 'TEXTAREA' ||
          activeEl.tagName === 'SELECT' ||
          activeEl.isContentEditable ||
          activeEl.closest('.cm-editor'))
    );

    const canFire = (combo: string) => {
      if (isTypingInField && isPlainSingleKeyCombo(combo)) return false;
      return matchesShortcut(e, combo);
    };

    const s = shortcutsStore.map;

    if (canFire(s.shortcut_help)) {
      e.preventDefault();
      shortcutsStore.toggleHelp();
      return;
    }

    if (isSseDown) return;

    const navTargets: Array<{ combo: string; path: string; perm: number; label: string }> = [
      { combo: s.nav_dashboard, path: '/', perm: Permissions.DASHBOARD, label: 'Dashboard' },
      { combo: s.nav_kasir, path: '/kasir', perm: Permissions.KASIR, label: 'Kasir' },
      { combo: s.nav_barang, path: '/barang/daftar_barang', perm: Permissions.MANAGE_BARANG, label: 'Daftar Barang' },
      { combo: s.nav_penjualan, path: '/pembukuan/penjualan', perm: Permissions.MANAGE_PEMBUKUAN, label: 'Penjualan' },
      { combo: s.nav_pengeluaran, path: '/pembukuan/pengeluaran', perm: Permissions.MANAGE_PEMBUKUAN, label: 'Pengeluaran' },
      { combo: s.nav_laporan, path: '/pembukuan/laporan', perm: Permissions.MANAGE_PEMBUKUAN, label: 'Laporan' },
      { combo: s.nav_member, path: '/member', perm: Permissions.MANAGE_PEMBUKUAN, label: 'Member & Poin' },
      { combo: s.nav_users, path: '/users', perm: Permissions.ADMINISTRATOR, label: 'Users' },
      { combo: s.nav_settings, path: '/settings', perm: Permissions.ADMINISTRATOR, label: 'Pengaturan' },
    ];

    for (const target of navTargets) {
      if (canFire(target.combo)) {
        e.preventDefault();
        if (!auth.can(target.perm)) {
          toast.warning(`Akun Anda tidak memiliki akses ke menu ${target.label}.`);
          return;
        }
        shortcutsStore.closeHelp();
        ui.closeMobileSidebar();
        router.navigate(target.path);
        return;
      }
    }
  }
</script>

<svelte:window onkeydown={handleGlobalShortcuts} />

<div class="min-h-screen flex bg-[var(--bg-canvas)] text-neutral-900 dark:text-neutral-100">
  <!-- Left Sidebar (fixed on desktop, off-canvas on mobile) -->
  <Sidebar />

  <!-- Main Content Wrapper with dynamic responsive padding -->
  <div class="flex-1 flex flex-col min-w-0 transition-all duration-200 ease-out pb-[calc(4rem+env(safe-area-inset-bottom))] lg:pb-0 {ui.sidebarCollapsed ? 'lg:pl-16' : 'lg:pl-64'}">
    <!-- Sticky Header Wrapper: Keeps Topbar and Offline Banner fixed when scrolling -->
    <div class="sticky top-0 z-30 pt-[env(safe-area-inset-top)] bg-[var(--md-sys-color-surface)]/95 backdrop-blur-md">
      <Topbar ontogglemobile={() => ui.toggleMobileSidebar()} />

      {#if isSseDown}
        <div class="bg-red-50/95 dark:bg-red-950/95 border-b border-red-200 dark:border-red-900/60 px-3 sm:px-6 py-2 flex items-center justify-between gap-3 text-red-700 dark:text-red-400 text-xs transition-all select-none backdrop-blur-md shadow-xs">
          <div class="flex items-center gap-2 min-w-0">
            <WifiOff class="w-4 h-4 shrink-0 text-red-600 dark:text-red-400" />
            <p class="truncate sm:whitespace-normal font-medium">
              Koneksi ke server terputus. Seluruh input, tombol aksi, dan konten dinonaktifkan sementara hingga tersambung kembali.
            </p>
          </div>
        </div>
      {/if}
    </div>

    <main
      inert={isSseDown ? true : undefined}
      class="flex-1 p-3 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto transition-all duration-200 {isSseDown ? 'opacity-40 pointer-events-none select-none cursor-not-allowed [&_*]:pointer-events-none' : ''}"
    >
      {@render children?.()}
    </main>

    <footer class="border-t border-neutral-200/80 dark:border-neutral-800/80 bg-[var(--bg-surface)]/80 dark:bg-[var(--bg-surface)]/80 dark:border-[var(--border-subtle)] backdrop-blur-md text-xs text-neutral-500 dark:text-neutral-400 py-3 px-4 sm:px-6 lg:px-8 mt-auto">
      <div class="max-w-7xl w-full mx-auto flex flex-col sm:flex-row items-center justify-between gap-2.5">
        
        <!-- Kiri: Copyright & Link Profil -->
        <div class="flex items-center gap-1.5">
          <span>&copy; {new Date().getFullYear()}</span>
          <a 
            href="https://tdinus.com" 
            target="_blank" 
            rel="noopener noreferrer"
            class="font-medium text-neutral-700 dark:text-neutral-200 hover:text-neutral-950 dark:hover:text-white underline decoration-neutral-300 dark:decoration-neutral-700 underline-offset-4 transition-colors"
          >
            Tdinus.com
          </a>
        </div>

        <!-- Kanan: Link Repo POSTdinus -->
        <a
          href="https://tdinus.com"
          target="_blank"
          rel="noopener noreferrer"
          class="group inline-flex items-center gap-1.5 text-xs text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100 transition-colors"
        >
          <span>POSTdinus v2.5.1</span>
          <svg class="w-3.5 h-3.5 text-neutral-400 group-hover:text-neutral-600 dark:group-hover:text-neutral-300 transition-colors" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
            <path stroke-linecap="round" stroke-linejoin="round" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
          </svg>
        </a>

      </div>
    </footer>
  </div>

  <!-- Mobile Bottom Navigation Bar (M3 style, hidden on desktop lg+) -->
  <nav
    class="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-[var(--md-sys-color-outline-variant)]/40 bg-[var(--md-sys-color-surface)]/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]"
    aria-label="Navigasi utama mobile"
  >
    <div class="h-16 px-2 flex items-center justify-around">
      {#if auth.can(Permissions.DASHBOARD)}
        <button
          type="button"
          onclick={() => router.navigate('/')}
          disabled={isSseDown}
          class="flex flex-col items-center justify-center gap-0.5 flex-1 h-full text-[11px] font-medium transition-colors {isDashboardActive ? 'text-[var(--md-sys-color-primary)]' : 'text-[var(--md-sys-color-on-surface-variant)]'} {isSseDown ? 'opacity-40' : ''}"
        >
          <span class="w-14 h-7 rounded-full flex items-center justify-center transition-colors {isDashboardActive ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]' : ''}">
            <LayoutDashboard class="w-4 h-4" />
          </span>
          <span class="leading-none">Dashboard</span>
        </button>
      {/if}

      {#if auth.can(Permissions.KASIR)}
        <button
          type="button"
          onclick={() => router.navigate('/kasir')}
          disabled={isSseDown}
          class="flex flex-col items-center justify-center gap-0.5 flex-1 h-full text-[11px] font-medium transition-colors {isKasirActive ? 'text-[var(--md-sys-color-primary)]' : 'text-[var(--md-sys-color-on-surface-variant)]'} {isSseDown ? 'opacity-40' : ''}"
        >
          <span class="w-14 h-7 rounded-full flex items-center justify-center transition-colors {isKasirActive ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]' : ''}">
            <ShoppingBag class="w-4 h-4" />
          </span>
          <span class="leading-none">Kasir</span>
        </button>
      {/if}

      {#if auth.can(Permissions.MANAGE_BARANG)}
        <button
          type="button"
          onclick={() => router.navigate('/barang/daftar_barang')}
          disabled={isSseDown}
          class="flex flex-col items-center justify-center gap-0.5 flex-1 h-full text-[11px] font-medium transition-colors {isBarangActive ? 'text-[var(--md-sys-color-primary)]' : 'text-[var(--md-sys-color-on-surface-variant)]'} {isSseDown ? 'opacity-40' : ''}"
        >
          <span class="w-14 h-7 rounded-full flex items-center justify-center transition-colors {isBarangActive ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]' : ''}">
            <Package class="w-4 h-4" />
          </span>
          <span class="leading-none">Barang</span>
        </button>
      {/if}

      <button
        type="button"
        onclick={() => ui.toggleMobileSidebar()}
        class="flex flex-col items-center justify-center gap-0.5 flex-1 h-full text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)] transition-colors"
      >
        <span class="w-14 h-7 rounded-full flex items-center justify-center transition-colors {ui.mobileSidebarOpen ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]' : ''}">
          <Menu class="w-4 h-4" />
        </span>
        <span class="leading-none">Menu</span>
      </button>
    </div>
  </nav>

  <ShortcutHelpModal />
</div>
