import type { Metadata } from 'next';
import { Fraunces, Plus_Jakarta_Sans } from 'next/font/google';
import { Toaster } from '@/components/ui/sonner';
import { ThemeProvider } from '@/components/shared/theme-provider';
import { TgBootstrap } from '@/components/telegram/tg-bootstrap';
import { buildTelegramMiniAppUrl } from '@/lib/telegram/mini-app-links';
import './globals.css';

const fraunces = Fraunces({ subsets: ['latin'], variable: '--font-display' });
const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-sans',
});

export const metadata: Metadata = {
  title: 'EMFSC Book Shelf — Read together, grow together',
  description:
    'The reading home of the Ethiopian Muslim Female Students Circle.',
  authors: [{ name: 'EMFSC' }],
  openGraph: {
    title: 'EMFSC Book Shelf',
    description: 'Shared reading batches, daily pages and weekly reflections.',
    type: 'website',
  },
  twitter: { card: 'summary_large_image' },
  icons: { icon: '/favicon.ico' },
};

const themeInitScript = `(()=>{try{var d=document.documentElement,t=localStorage.getItem('theme')||'system',r=t==='system'?(window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):t;d.classList.remove('light','dark');d.classList.add(r);if(r==='light'||r==='dark')d.style.colorScheme=r;}catch{}})();`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${fraunces.variable} ${jakarta.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body>
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          storageKey="theme"
        >
          <TgBootstrap
            miniAppUrl={buildTelegramMiniAppUrl(
              process.env.TELEGRAM_MINI_APP_URL,
            )}
            publicEntry
          />
          {children}
          <Toaster richColors position="top-right" />
        </ThemeProvider>
      </body>
    </html>
  );
}
