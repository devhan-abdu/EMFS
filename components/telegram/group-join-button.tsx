'use client';

import { useState, useTransition } from 'react';
import { ArrowRight, LoaderCircle } from 'lucide-react';

import { getGroupInviteAction } from '@/actions/member/telegram';
import { Button } from '@/components/ui/button';
import { loadTelegramWebApp } from '@/components/telegram/telegram-web-app';

export function GroupJoinButton({ batchId }: { batchId: string }) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function requestInvite() {
    setError(null);
    startTransition(async () => {
      const result = await getGroupInviteAction(batchId);
      if (!result.ok) {
        setError(result.error);
        return;
      }

      const telegram = await loadTelegramWebApp();
      if (!telegram) {
        setError('Open this page in the Telegram Mini App to join your group.');
        return;
      }

      telegram.openTelegramLink(result.url);
    });
  }

  return (
    <div className="space-y-2">
      <Button className="w-full" disabled={isPending} onClick={requestInvite}>
        {isPending ? (
          <LoaderCircle className="size-4 animate-spin" />
        ) : (
          <ArrowRight />
        )}
        Request to join the group
      </Button>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
