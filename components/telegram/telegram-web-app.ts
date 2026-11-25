export type TgWebApp = {
  initData: string;
  initDataUnsafe: {
    auth_date?: number;
    start_param?: string;
    user?: { id: number };
  };
  platform: string;
  version: string;
  colorScheme: 'light' | 'dark';
  ready(): void;
  expand(): void;
  requestWriteAccess(cb?: (allowed: boolean) => void): void;
  openTelegramLink(url: string): void;
  close(): void;
};
declare global {
  interface Window {
    Telegram?: { WebApp: TgWebApp };
  }
}

export function loadTelegramWebApp(): Promise<TgWebApp | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (window.Telegram?.WebApp) return Promise.resolve(window.Telegram.WebApp);
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value: TgWebApp | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeoutId);
      resolve(value);
    };

    const timeoutId = window.setTimeout(() => finish(null), 8000);
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://telegram.org/js/telegram-web-app.js"]',
    );
    if (existing) {
      existing.addEventListener('load', () =>
        finish(window.Telegram?.WebApp ?? null),
      );
      existing.addEventListener('error', () => finish(null));
      return;
    }

    const s = document.createElement('script');
    s.src = 'https://telegram.org/js/telegram-web-app.js';
    s.async = true;
    s.onload = () => finish(window.Telegram?.WebApp ?? null);
    s.onerror = () => finish(null);
    document.head.appendChild(s);
  });
}
