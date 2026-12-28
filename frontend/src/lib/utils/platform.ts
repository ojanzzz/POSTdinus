import { toast } from '../stores/toast.svelte';

export function isAndroidApk(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean((window as any).POSTdinusAndroid);
}

export function isDesktopApp(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean((window as any).postdinusDesktop?.isDesktop);
}

export function openCustomerDisplayPopup(): Window | null {
  if (typeof window === 'undefined') return null;

  const width = 1100;
  const height = 720;
  const left = Math.max(0, Math.round((window.screen.availWidth - width) / 2));
  const top = Math.max(0, Math.round((window.screen.availHeight - height) / 2));
  const features = [
    'popup=yes',
    `width=${width}`,
    `height=${height}`,
    `left=${left}`,
    `top=${top}`,
    'menubar=no',
    'toolbar=no',
    'location=no',
    'status=no',
    'resizable=yes',
    'scrollbars=yes',
  ].join(',');

  const win = window.open('/customer-display', 'postdinus_customer_display', features);
  if (!win) {
    toast.warning(
      'Popup diblokir oleh browser. Izinkan popup untuk situs ini agar Layar Pelanggan dapat dibuka di jendela terpisah.',
      'Popup Diblokir'
    );
    return null;
  }

  try {
    win.focus();
  } catch {}
  return win;
}
