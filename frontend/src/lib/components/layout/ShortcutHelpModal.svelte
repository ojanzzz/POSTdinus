<script lang="ts">
  import Modal from '../ui/Modal.svelte';
  import { auth, Permissions } from '../../stores/auth.svelte';
  import { shortcutsStore } from '../../stores/shortcuts.svelte';
  import { SHORTCUT_DEFINITIONS, formatShortcutDisplay, type ShortcutScope } from '../../utils/shortcuts';
  import { router } from '../../stores/router.svelte';
  import { Keyboard, Settings } from 'lucide-svelte';

  const scopes: ShortcutScope[] = ['Navigasi Global', 'Kasir', 'Pembayaran'];

  const visibleByScope = $derived.by(() => {
    const map = shortcutsStore.map;
    const result: Record<ShortcutScope, Array<{ label: string; description: string; combo: string }>> = {
      'Navigasi Global': [],
      Kasir: [],
      Pembayaran: [],
    };
    for (const def of SHORTCUT_DEFINITIONS) {
      if (def.permission !== undefined && !auth.can(def.permission)) continue;
      result[def.scope].push({
        label: def.label,
        description: def.description,
        combo: formatShortcutDisplay(map[def.key]),
      });
    }
    return result;
  });

  function openSettings() {
    shortcutsStore.closeHelp();
    router.navigate('/settings');
  }
</script>

<Modal
  bind:open={shortcutsStore.helpOpen}
  title="Panduan Tombol Shortcut"
  description="Pintasan aktif sesuai hak akses akun Anda ({auth.user?.role_name || 'Pengguna'}). Tombol tunggal biasa otomatis nonaktif saat mengetik di kolom input."
  size="lg"
  enterConfirm={false}
>
  <div class="space-y-5 max-h-[65vh] overflow-y-auto pr-1">
    {#each scopes as scope}
      {#if visibleByScope[scope].length > 0}
        <section class="space-y-2">
          <h3 class="text-[11px] font-bold uppercase tracking-wider text-[var(--md-sys-color-primary)]">
            {scope}
          </h3>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {#each visibleByScope[scope] as item}
              <div class="flex items-center justify-between gap-3 px-3 py-2 rounded-xl border border-[var(--md-sys-color-outline-variant)]/40 bg-[var(--md-sys-color-surface-container-low)]">
                <div class="min-w-0">
                  <p class="text-xs font-semibold text-[var(--md-sys-color-on-surface)] truncate">{item.label}</p>
                  <p class="text-[10px] text-[var(--md-sys-color-on-surface-variant)] line-clamp-1">{item.description}</p>
                </div>
                <kbd class="px-2 py-1 rounded-md border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-high)] font-mono text-[11px] font-bold text-[var(--md-sys-color-on-surface)] whitespace-nowrap shrink-0">
                  {item.combo}
                </kbd>
              </div>
            {/each}
          </div>
        </section>
      {/if}
    {/each}

    <section class="space-y-2 pt-2 border-t border-[var(--md-sys-color-outline-variant)]/40">
      <h3 class="text-[11px] font-bold uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
        Navigasi Bawaan Sistem
      </h3>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
        <div class="flex items-center justify-between px-3 py-1.5 rounded-lg bg-[var(--md-sys-color-surface-container-low)]">
          <span>Konfirmasi / Simpan / Bayar</span>
          <kbd class="px-1.5 py-0.5 rounded bg-[var(--md-sys-color-surface-container-high)] font-mono text-[11px] font-bold">Enter</kbd>
        </div>
        <div class="flex items-center justify-between px-3 py-1.5 rounded-lg bg-[var(--md-sys-color-surface-container-low)]">
          <span>Batal / Tutup Modal</span>
          <kbd class="px-1.5 py-0.5 rounded bg-[var(--md-sys-color-surface-container-high)] font-mono text-[11px] font-bold">Esc</kbd>
        </div>
        <div class="flex items-center justify-between px-3 py-1.5 rounded-lg bg-[var(--md-sys-color-surface-container-low)]">
          <span>Pindah Tab Kiri / Kanan</span>
          <kbd class="px-1.5 py-0.5 rounded bg-[var(--md-sys-color-surface-container-high)] font-mono text-[11px] font-bold">← / →</kbd>
        </div>
        <div class="flex items-center justify-between px-3 py-1.5 rounded-lg bg-[var(--md-sys-color-surface-container-low)]">
          <span>Pilih Item / Antrean Pending</span>
          <kbd class="px-1.5 py-0.5 rounded bg-[var(--md-sys-color-surface-container-high)] font-mono text-[11px] font-bold">↑ / ↓</kbd>
        </div>
        <div class="flex items-center justify-between px-3 py-1.5 rounded-lg bg-[var(--md-sys-color-surface-container-low)]">
          <span>Ciutkan / Buka Sidebar</span>
          <kbd class="px-1.5 py-0.5 rounded bg-[var(--md-sys-color-surface-container-high)] font-mono text-[11px] font-bold">Ctrl+B</kbd>
        </div>
        <div class="flex items-center justify-between px-3 py-1.5 rounded-lg bg-[var(--md-sys-color-surface-container-low)]">
          <span>Simpan Cepat di Pengaturan</span>
          <kbd class="px-1.5 py-0.5 rounded bg-[var(--md-sys-color-surface-container-high)] font-mono text-[11px] font-bold">Ctrl+S</kbd>
        </div>
      </div>
    </section>

    {#if auth.can(Permissions.ADMINISTRATOR)}
      <div class="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl bg-[var(--md-sys-color-primary-container)]/35 border border-[var(--md-sys-color-primary)]/25 text-xs">
        <div class="flex items-center gap-2 min-w-0">
          <Keyboard class="w-4 h-4 shrink-0 text-[var(--md-sys-color-primary)]" />
          <span>Ingin mengubah tombol shortcut? Atur langsung di Pengaturan.</span>
        </div>
        <button
          type="button"
          onclick={openSettings}
          class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] font-semibold whitespace-nowrap cursor-pointer shrink-0"
        >
          <Settings class="w-3.5 h-3.5" />
          <span>Atur</span>
        </button>
      </div>
    {/if}
  </div>
</Modal>
