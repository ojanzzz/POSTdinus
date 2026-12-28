// Svelte 5 Rune-based Theme Store
class ThemeStore {
  isDark = $state(false);

  constructor() {
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem('theme');
      if (stored === 'dark' || (!stored && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
        this.setDark(true);
      } else {
        this.setDark(false);
      }
    }
  }

  setDark(val: boolean) {
    this.isDark = val;
    if (typeof document !== 'undefined') {
      if (val) {
        document.documentElement.classList.add('dark');
        localStorage.setItem('theme', 'dark');
      } else {
        document.documentElement.classList.remove('dark');
        localStorage.setItem('theme', 'light');
      }
      const metaTheme = document.querySelector('meta[name="theme-color"]');
      if (metaTheme) {
        metaTheme.setAttribute('content', val ? '#0e1416' : '#f4f8fa');
      }
      try {
        (window as any).POSTdinusAndroid?.setSystemBarTheme?.(val);
      } catch {}
    }
  }

  toggle() {
    this.setDark(!this.isDark);
  }
}

export const theme = new ThemeStore();
