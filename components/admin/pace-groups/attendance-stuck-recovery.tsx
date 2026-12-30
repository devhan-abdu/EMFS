'use client';

import { useActionState } from 'react';
import { Loader2, RotateCcw } from 'lucide-react';

import {
  resolveStuckAttendanceWeekAction,
  type AttendanceReminderActionState,
} from '@/actions/attendance-reminder';
import { Button } from '@/components/ui/button';

export function AttendanceStuckRecovery({
  paceGroupId,
  weekId,
}: {
  paceGroupId: string;
  weekId: string;
}) {
  const [state, formAction, isPending] = useActionState<
    AttendanceReminderActionState,
    FormData
  >(resolveStuckAttendanceWeekAction, null);

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="paceGroupId" value={paceGroupId} />
      <input type="hidden" name="weekId" value={weekId} />

      <p className="text-sm text-muted-foreground">
        This attendance post is stuck in &ldquo;Sending&rdquo;. If it did not
        appear in Telegram, reset it to retry.
      </p>

      {state?.error ? (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      ) : null}

      {state?.ok && state.message ? (
        <p role="status" className="text-sm text-foreground">
          {state.message}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <Button
          type="submit"
          name="posted"
          value="false"
          size="sm"
          disabled={isPending}
          className="gap-2"
        >
          {isPending ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <RotateCcw className="size-4" />
          )}
          Reset &amp; retry
        </Button>
        <Button
          type="submit"
          name="posted"
          value="true"
          size="sm"
          variant="outline"
          disabled={isPending}
        >
          Already sent in Telegram
        </Button>
      </div>
    </form>
  );
}
