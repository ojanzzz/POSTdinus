<script lang="ts">
  import { theme } from '../../stores/theme.svelte';
  import { Sun, Moon } from 'lucide-svelte';

  interface Props {
    class?: string;
    variant?: 'responsive' | 'segmented' | 'icon' | 'compact';
  }

  let { class: className = '', variant = 'responsive' }: Props = $props();
</script>

{#if variant === 'responsive'}
  <!-- Mobile View: Single Compact M3 Circle Icon Button -->
  <button
    type="button"
    onclick={() => theme.toggle()}
    class="theme-mobile-btn inline-flex sm:hidden h-9 w-9 items-center justify-center rounded-full border border-[var(--md-sys-color-outline-variant)]/50 bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-highest)] hover:text-[var(--md-sys-color-on-surface)] shadow-2xs transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-sys-color-primary)]/40 {className}"
    aria-label={theme.isDark ? 'Ganti ke Mode Terang' : 'Ganti ke Mode Gelap'}
    title={theme.isDark ? 'Ganti ke Mode Terang' : 'Ganti ke Mode Gelap'}
  >
    {#if theme.isDark}
      <Sun class="w-4 h-4 text-amber-400" />
    {:else}
      <Moon class="w-4 h-4 text-[var(--md-sys-color-primary)]" />
    {/if}
  </button>

  <!-- Desktop View: M3 Material You Segmented Pill Switcher -->
  <div
    class="theme-desktop-switcher hidden sm:inline-flex items-center p-1 rounded-full bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)]/50 shadow-2xs select-none transition-colors {className}"
    role="radiogroup"
    aria-label="Pilih Mode Tampilan"
  >
    <button
      type="button"
      role="radio"
      aria-checked={!theme.isDark}
      onclick={() => theme.setDark(false)}
      class="flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-full transition-all duration-200 cursor-pointer
        {!theme.isDark
          ? 'bg-[var(--md-sys-color-surface-container-lowest)] text-[var(--md-sys-color-primary)] shadow-xs scale-[1.02]'
          : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'}"
      title="Aktifkan Mode Terang (Light Mode)"
    >
      <Sun class="w-3.5 h-3.5 {!theme.isDark ? 'text-amber-500' : ''}" />
      <span>Terang</span>
    </button>

    <button
      type="button"
      role="radio"
      aria-checked={theme.isDark}
      onclick={() => theme.setDark(true)}
      class="flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-full transition-all duration-200 cursor-pointer
        {theme.isDark
          ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] shadow-xs scale-[1.02]'
          : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'}"
      title="Aktifkan Mode Gelap (Dark Mode)"
    >
      <Moon class="w-3.5 h-3.5" />
      <span>Gelap</span>
    </button>
  </div>
{:else if variant === 'segmented'}
  <!-- M3 Material You Segmented Pill Switcher (Always Segmented) -->
  <div
    class="inline-flex items-center p-1 rounded-full bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)]/50 shadow-2xs select-none transition-colors {className}"
    role="radiogroup"
    aria-label="Pilih Mode Tampilan"
  >
    <button
      type="button"
      role="radio"
      aria-checked={!theme.isDark}
      onclick={() => theme.setDark(false)}
      class="flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-full transition-all duration-200 cursor-pointer
        {!theme.isDark
          ? 'bg-[var(--md-sys-color-surface-container-lowest)] text-[var(--md-sys-color-primary)] shadow-xs scale-[1.02]'
          : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'}"
      title="Aktifkan Mode Terang (Light Mode)"
    >
      <Sun class="w-3.5 h-3.5 {!theme.isDark ? 'text-amber-500' : ''}" />
      <span>Terang</span>
    </button>

    <button
      type="button"
      role="radio"
      aria-checked={theme.isDark}
      onclick={() => theme.setDark(true)}
      class="flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-full transition-all duration-200 cursor-pointer
        {theme.isDark
          ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] shadow-xs scale-[1.02]'
          : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'}"
      title="Aktifkan Mode Gelap (Dark Mode)"
    >
      <Moon class="w-3.5 h-3.5" />
      <span>Gelap</span>
    </button>
  </div>
{:else}
  <!-- M3 Icon Button with Smooth Surface Ring (Always Icon) -->
  <button
    type="button"
    onclick={() => theme.toggle()}
    class="inline-flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full border border-[var(--md-sys-color-outline-variant)]/50 bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-highest)] hover:text-[var(--md-sys-color-on-surface)] shadow-2xs transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-sys-color-primary)]/40 {className}"
    aria-label={theme.isDark ? 'Ganti ke Mode Terang' : 'Ganti ke Mode Gelap'}
    title={theme.isDark ? 'Ganti ke Mode Terang' : 'Ganti ke Mode Gelap'}
  >
    {#if theme.isDark}
      <Sun class="w-4 h-4 text-amber-400" />
    {:else}
      <Moon class="w-4 h-4 text-[var(--md-sys-color-primary)]" />
    {/if}
  </button>
{/if}

<style>
  :global(.theme-mobile-btn) {
    display: inline-flex !important;
  }
  :global(.theme-desktop-switcher) {
    display: none !important;
  }
  @media (min-width: 640px) {
    :global(.theme-mobile-btn) {
      display: none !important;
    }
    :global(.theme-desktop-switcher) {
      display: inline-flex !important;
    }
  }
</style>
