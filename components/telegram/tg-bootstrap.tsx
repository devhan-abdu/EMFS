'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';

import { Button } from '@/components/ui/button';
import {
  buildTelegramMiniAppUrl,
  getApplicationBatchIdFromStartParam,
  getApplicationPathFromStartParam,
} from '@/lib/telegram/mini-app-links';

import { loadTelegramWebApp } from './telegram-web-app';

export function TgBootstrap({
  publicEntry = false,
  returnTo,
  miniAppUrl,
}: {
  publicEntry?: boolean;
  returnTo?: string;
  miniAppUrl?: string | null;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [fallbackStartParam, setFallbackStartParam] = useState<string>();

  useEffect(() => {
    let cancelled = false;

    (async () => {
      if (publicEntry && pathname.startsWith('/telegram')) return;

      const wa = await loadTelegramWebApp();
      if (cancelled) return;

      if (!wa) {
        if (!publicEntry)
          setError('Open this page from the EMFSC Mini App in Telegram.');
        return;
      }

      const rawStartParam = wa.initDataUnsafe?.start_param;
      const applicationPath = getApplicationPathFromStartParam(rawStartParam);
      const applicationBatchId =
        getApplicationBatchIdFromStartParam(rawStartParam);
      const retryStartParam = applicationBatchId
        ? `apply_${applicationBatchId}`
        : applicationPath
          ? rawStartParam
          : undefined;

      wa.ready();
      wa.expand();

      if (!wa.initData) {
        if (publicEntry && !applicationPath) return;
        if (publicEntry && retryStartParam) {
          setFallbackStartParam(retryStartParam);
        }
        setError(
          'Telegram did not provide sign-in data. Reopen this page from the Mini App.',
        );
        return;
      }

      let res: Response;
      try {
        res = await fetch('/api/telegram/auth', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ initData: wa.initData }),
          signal: AbortSignal.timeout(10000),
        });
      } catch {
        if (cancelled) return;
        if (publicEntry && !applicationPath) return;
        if (publicEntry && retryStartParam) {
          setFallbackStartParam(retryStartParam);
        }
        setError('Could not reach the sign-in service. Try again.');
        return;
      }
      if (cancelled) return;

      if (!res.ok) {
        if (publicEntry && !applicationPath) return;
        if (publicEntry && retryStartParam) {
          setFallbackStartParam(retryStartParam);
        }
        setError(
          'Telegram sign-in could not be verified. Reopen the Mini App and try again.',
        );
        return;
      }

      const destination = returnTo ?? applicationPath;
      if (destination) {
        router.replace(destination);
      } else if (publicEntry) {
        router.refresh();
      } else {
        router.replace('/me');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [pathname, publicEntry, returnTo, router]);

  if (publicEntry && !error) return null;

  const fallbackUrl =
    publicEntry && fallbackStartParam
      ? buildTelegramMiniAppUrl(miniAppUrl ?? undefined, fallbackStartParam)
      : miniAppUrl;

  return (
    <div className="mx-auto max-w-md space-y-4 px-6 py-10">
      <p
        aria-live="polite"
        className="text-center text-sm text-muted-foreground"
      >
        {error ?? 'Checking Telegram sign-in…'}
      </p>
      {error && fallbackUrl ? (
        <Button asChild className="w-full" size="lg">
          <a href={fallbackUrl}>Continue in Telegram</a>
        </Button>
      ) : null}
    </div>
  );
}
