/**
 * Checks if a keyboard event target is an editable text field where arrow keys
 * should move the text cursor rather than switching UI tabs.
 */
export function isEditableEventTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.closest('[role="tab"]')) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  if (target.closest('.cm-editor')) return true;
  return false;
}

/**
 * Switches between an ordered list of tabs using ArrowLeft / ArrowRight.
 * Returns true if the event was handled.
 */
export function cycleTabByArrow<T>(
  e: KeyboardEvent,
  tabs: readonly T[],
  current: T,
  onSelect: (next: T) => void
): boolean {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return false;
  if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return false;
  if (tabs.length < 2) return false;
  if (isEditableEventTarget(e.target)) return false;

  const idx = tabs.indexOf(current);
  if (idx === -1) return false;

  e.preventDefault();
  const delta = e.key === 'ArrowRight' ? 1 : -1;
  const nextIndex = (idx + delta + tabs.length) % tabs.length;
  onSelect(tabs[nextIndex]);
  return true;
}
