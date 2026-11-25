'use client';

import { useActionState, useEffect, useRef } from 'react';

import type { TelegramActionState } from '@/actions/telegram';
import { Button } from '@/components/ui/button';

export function TelegramActionButton({
  action,
  batchId,
  label,
  pendingLabel,
  variant = 'default',
  confirmMessage,
  disabled = false,
  extra,
  openInNewTab = false,
}: {
  action: (
    prev: TelegramActionState,
    formData: FormData,
  ) => Promise<TelegramActionState>;
  batchId: string;
  label: string;
  pendingLabel: string;
  variant?: 'default' | 'outline' | 'destructive';
  confirmMessage?: string;
  disabled?: boolean;
  extra?: Record<string, string>;
  openInNewTab?: boolean;
}) {
  const [state, formAction, isPending] = useActionState(action, null);
  const popupRef = useRef<Window | null>(null);

  useEffect(() => {
    if (!openInNewTab || !state) return;

    if (state.redirectUrl) {
      const popup = popupRef.current;
      popupRef.current = null;

      if (popup && !popup.closed) {
        popup.location.assign(state.redirectUrl);
      } else {
        window.location.assign(state.redirectUrl);
      }

      return;
    }

    if (!state.ok && popupRef.current) {
      popupRef.current.close();
      popupRef.current = null;
    }
  }, [openInNewTab, state]);

  return (
    <form
      action={formAction}
      className="space-y-2"
      onSubmit={() => {
        if (openInNewTab) {
          popupRef.current = window.open('about:blank', '_blank');
          if (popupRef.current) popupRef.current.opener = null;
        }
      }}
    >
      <input type="hidden" name="batchId" value={batchId} />
      {extra &&
        Object.entries(extra).map(([k, v]) => (
          <input key={k} type="hidden" name={k} value={v} />
        ))}
      <Button
        type="submit"
        variant={variant}
        disabled={disabled || isPending}
        onClick={(event) => {
          if (confirmMessage && !window.confirm(confirmMessage)) {
            event.preventDefault();
          }
        }}
      >
        {isPending ? pendingLabel : label}
      </Button>
      {state?.ok && state.message ? (
        <p
          role="status"
          className="whitespace-pre-line text-sm text-muted-foreground"
        >
          {state.message}
        </p>
      ) : null}
      {state && !state.ok && state.errors?.formErrors[0] ? (
        <p role="alert" className="text-sm text-destructive">
          {state.errors.formErrors[0]}
        </p>
      ) : null}
    </form>
  );
}
