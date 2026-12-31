import { api } from '../api/api';
import { sse } from './sse.svelte';
import { DEFAULT_SHORTCUTS, mergeShortcuts, type ShortcutMap } from '../utils/shortcuts';

class ShortcutsStore {
  map = $state<ShortcutMap>({ ...DEFAULT_SHORTCUTS });
  helpOpen = $state(false);
  loaded = $state(false);
  capturing = $state(false);
  private sseUnsub: (() => void) | null = null;
  private loadingPromise: Promise<void> | null = null;

  init() {
    if (!this.sseUnsub) {
      this.sseUnsub = sse.subscribe((event) => {
        if (event?.code === 'UPDATE_SHORTCUTS_SETTING' && event?.data) {
          this.map = mergeShortcuts(event.data);
        }
      });
    }
    this.refresh();
  }

  async refresh(): Promise<void> {
    if (this.loadingPromise) return this.loadingPromise;
    this.loadingPromise = api
      .get<Record<string, string>>('/api/settings/shortcuts')
      .then((res) => {
        if (res && typeof res === 'object') {
          this.map = mergeShortcuts(res);
          this.loaded = true;
        }
      })
      .catch(() => {})
      .finally(() => {
        this.loadingPromise = null;
      });
    return this.loadingPromise;
  }

  apply(next: Partial<Record<string, unknown>>) {
    this.map = mergeShortcuts(next);
  }

  openHelp() {
    this.helpOpen = true;
  }

  closeHelp() {
    this.helpOpen = false;
  }

  toggleHelp() {
    this.helpOpen = !this.helpOpen;
  }
}

export const shortcutsStore = new ShortcutsStore();
