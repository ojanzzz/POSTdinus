<script lang="ts">
  import type { Snippet } from 'svelte';

  interface Props {
    title?: string;
    description?: string;
    class?: string;
    header?: Snippet;
    actions?: Snippet;
    children?: Snippet;
    footer?: Snippet;
    padding?: boolean;
  }

  let {
    title,
    description,
    class: className = '',
    header,
    actions,
    children,
    footer,
    padding = true,
  }: Props = $props();
</script>

<div class="rounded-3xl border border-[var(--md-sys-color-outline-variant)]/50 bg-[var(--md-sys-color-surface-container-lowest)] shadow-[0_2px_12px_var(--md-sys-color-shadow)] transition-all overflow-hidden {className}">
  {#if title || header || actions}
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 px-5 sm:px-6 py-4 sm:py-4.5 border-b border-[var(--md-sys-color-outline-variant)]/40 bg-[var(--md-sys-color-surface-container-low)]/40">
      {#if header}
        {@render header()}
      {:else}
        <div class="min-w-0 flex-1">
          {#if title}
            <h3 class="text-sm sm:text-base font-semibold tracking-tight text-[var(--md-sys-color-on-surface)]">{title}</h3>
          {/if}
          {#if description}
            <p class="text-xs text-[var(--md-sys-color-on-surface-variant)] mt-0.5">{description}</p>
          {/if}
        </div>
      {/if}

      {#if actions}
        <div class="flex items-center gap-2 flex-wrap shrink-0 w-full sm:w-auto justify-start sm:justify-end">
          {@render actions()}
        </div>
      {/if}
    </div>
  {/if}

  <div class={padding ? 'p-4 sm:p-6' : ''}>
    {@render children?.()}
  </div>

  {#if footer}
    <div class="px-5 sm:px-6 py-3.5 border-t border-[var(--md-sys-color-outline-variant)]/40 bg-[var(--md-sys-color-surface-container-low)]/70 rounded-b-3xl flex flex-col sm:flex-row sm:items-center justify-between gap-2">
      {@render footer()}
    </div>
  {/if}
</div>
