import type { Metadata, Viewport } from 'next';

export const metadata: Metadata = {
  title: 'EMFSC Book Shelf',
  robots: {
    index: false,
    follow: false,
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#276359',
};

export default function TgLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh w-full bg-background">
      <main className="mx-auto min-h-dvh w-full max-w-md px-4 py-6">
        {children}
      </main>
    </div>
  );
}
