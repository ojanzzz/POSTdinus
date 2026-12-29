<script lang="ts">
  import type { Snippet } from 'svelte';
  import { sse } from '../../stores/sse.svelte';
  import { dialog } from '../../stores/dialog.svelte';
  import { X } from 'lucide-svelte';

  interface Props {
    open?: boolean;
    title?: string;
    description?: string;
    size?: 'sm' | 'md' | 'lg' | 'xl' | 'full';
    closeOnEscape?: boolean;
    closeOnBackdrop?: boolean;
    autoFocusFirstInput?: boolean;
    enterConfirm?: boolean;
    onclose?: () => void;
    onconfirm?: () => void;
    children?: Snippet;
    footer?: Snippet;
  }

  let {
    open = $bindable(false),
    title,
    description,
    size = 'lg',
    closeOnEscape = true,
    closeOnBackdrop = true,
    autoFocusFirstInput = true,
    enterConfirm = true,
    onclose,
    onconfirm,
    children,
    footer,
  }: Props = $props();

  let modalBoxEl = $state<HTMLElement | null>(null);

  const sizeStyles = {
    sm: 'max-w-md',
    md: 'max-w-xl',
    lg: 'max-w-3xl',
    xl: 'max-w-5xl',
    full: 'max-w-7xl',
  };

  function handleClose() {
    open = false;
    onclose?.();
  }

  $effect(() => {
    if (sse.status !== 'online' && open) {
      handleClose();
    }
  });

  function handleKeydown(e: KeyboardEvent) {
    if (!open || dialog.isOpen || e.defaultPrevented) return;

    if (typeof document !== 'undefined' && modalBoxEl) {
      const allDialogs = document.querySelectorAll('[role="dialog"]');
      const myDialog = modalBoxEl.closest('[role="dialog"]');
      if (allDialogs.length > 1 && myDialog && allDialogs[allDialogs.length - 1] !== myDialog) {
        return;
      }
    }

    if (closeOnEscape && e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      handleClose();
      return;
    }

    if (enterConfirm && e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const target = e.target as HTMLElement | null;
      if (target) {
        const tag = target.tagName;
        if (
          tag === 'TEXTAREA' ||
          tag === 'SELECT' ||
          tag === 'BUTTON' ||
          tag === 'A' ||
          target.isContentEditable ||
          target.closest('[role="button"], .cm-editor')
        ) {
          return;
        }
      }

      if (onconfirm) {
        e.preventDefault();
        e.stopPropagation();
        onconfirm();
        return;
      }

      if (modalBoxEl) {
        const explicitConfirm = modalBoxEl.querySelector<HTMLButtonElement>(
          '[data-modal-confirm]:not([disabled])'
        );
        if (explicitConfirm) {
          e.preventDefault();
          e.stopPropagation();
          explicitConfirm.click();
          return;
        }

        if (!target?.closest('form')) {
          const submitBtn = modalBoxEl.querySelector<HTMLButtonElement>(
            'button[type="submit"]:not([disabled])'
          );
          if (submitBtn) {
            e.preventDefault();
            e.stopPropagation();
            submitBtn.click();
            return;
          }
        }

        const footerPrimaryBtns = modalBoxEl.querySelectorAll<HTMLButtonElement>(
          '.modal-footer button[data-variant="primary"]:not([disabled]), .modal-footer button[data-variant="success"]:not([disabled]), .modal-footer button[data-variant="danger"]:not([disabled])'
        );
        if (footerPrimaryBtns.length > 0) {
          e.preventDefault();
          e.stopPropagation();
          footerPrimaryBtns[footerPrimaryBtns.length - 1].click();
        }
      }
    }
  }

  function focusFirstField() {
    if (!modalBoxEl || !open) return;

    // First check if there is an element explicitly requesting autofocus
    const explicit = modalBoxEl.querySelector<HTMLElement>(
      'input[autofocus]:not([disabled]):not([readonly]), textarea[autofocus]:not([disabled]):not([readonly]), select[autofocus]:not([disabled]):not([readonly]), [data-autofocus]:not([disabled]):not([readonly])'
    );
    if (explicit) {
      explicit.focus();
      return;
    }

    // Otherwise find the first interactive input field inside the modal content body
    const contentArea = modalBoxEl.querySelector('.modal-body-content') || modalBoxEl;
    const firstField = contentArea.querySelector<HTMLElement>(
      'input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([disabled]):not([readonly]), textarea:not([disabled]):not([readonly]), select:not([disabled]):not([readonly])'
    );

    if (firstField) {
      firstField.focus();
    }
  }

  $effect(() => {
    if (typeof document !== 'undefined') {
      if (open) {
        document.body.style.overflow = 'hidden';
        if (autoFocusFirstInput) {
          const t1 = setTimeout(focusFirstField, 40);
          const t2 = setTimeout(focusFirstField, 150);
          return () => {
            clearTimeout(t1);
            clearTimeout(t2);
            document.body.style.overflow = '';
          };
        }
      } else {
        document.body.style.overflow = '';
      }
    }
    return () => {
      if (typeof document !== 'undefined') {
        document.body.style.overflow = '';
      }
    };
  });
</script>

<svelte:window onkeydown={handleKeydown} />

{#if open}
  <div
    class="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 overflow-hidden overscroll-contain"
    role="dialog"
    aria-modal="true"
    aria-labelledby={title ? 'modal-title' : undefined}
  >
    <!-- Backdrop -->
    <!-- svelte-ignore a11y_click_events_have_key_events -->
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div
      class="fixed inset-0 bg-black/60 dark:bg-black/80 backdrop-blur-[2px] transition-opacity"
      onclick={() => {
        if (closeOnBackdrop) handleClose();
      }}
    ></div>

    <!-- Modal Content Box -->
    <div
      bind:this={modalBoxEl}
      class="relative w-full {sizeStyles[size]} rounded-3xl border border-[var(--md-sys-color-outline-variant)]/50 bg-[var(--md-sys-color-surface-container-low)] shadow-2xl z-10 transition-transform my-auto flex flex-col max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100vh-3.5rem)] overscroll-contain overflow-hidden"
    >
      {#if title}
        <div class="flex items-center justify-between px-6 py-4.5 border-b border-[var(--md-sys-color-outline-variant)]/40 flex-shrink-0 bg-[var(--md-sys-color-surface-container)]/50">
          <div class="min-w-0 flex-1 pr-2">
            <h2 id="modal-title" class="text-base sm:text-lg font-semibold tracking-tight text-[var(--md-sys-color-on-surface)] truncate">{title}</h2>
            {#if description}
              <p class="text-xs text-[var(--md-sys-color-on-surface-variant)] mt-0.5 line-clamp-2">{description}</p>
            {/if}
          </div>
          <button
            type="button"
            class="p-2 rounded-full text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-highest)] transition-colors shrink-0"
            onclick={handleClose}
            aria-label="Tutup modal"
          >
            <X class="w-4 h-4" />
          </button>
        </div>
      {/if}

      <div class="px-6 py-5 overflow-y-auto overscroll-contain flex-1 min-h-0 modal-body-content">
        {@render children?.()}
      </div>

      {#if footer}
        <div class="modal-footer px-6 py-4 border-t border-[var(--md-sys-color-outline-variant)]/40 bg-[var(--md-sys-color-surface-container)]/60 rounded-b-3xl flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5 flex-shrink-0">
          {@render footer()}
        </div>
      {/if}
    </div>
  </div>
{/if}
