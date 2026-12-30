'use client';

import { useActionState } from 'react';
import { Loader2, Lock } from 'lucide-react';

import {
  closeAttendanceWeekAction,
  grantLatePermissionAction,
  revokeLatePermissionAction,
  type AttendanceReminderActionState,
} from '@/actions/attendance-reminder';
import { Button } from '@/components/ui/button';

export function AttendanceCloseWeekButton({
  paceGroupId,
  weekId,
}: {
  paceGroupId: string;
  weekId: string;
}) {
  const [state, formAction, isPending] = useActionState<
    AttendanceReminderActionState,
    FormData
  >(closeAttendanceWeekAction, null);

  return (
    <form action={formAction} className="flex flex-col items-end gap-2">
      <input type="hidden" name="paceGroupId" value={paceGroupId} />
      <input type="hidden" name="weekId" value={weekId} />
      <Button
        type="submit"
        size="sm"
        variant="outline"
        disabled={isPending}
        className="gap-2"
      >
        {isPending ? (
          <Loader2 className="size-4 animate-spin" />
        ) : (
          <Lock className="size-4" />
        )}
        {isPending ? 'Closing…' : 'Close week'}
      </Button>
      {state?.error ? (
        <p role="alert" className="text-xs text-destructive">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}

export function AttendanceLatePermissionButton({
  paceGroupId,
  weekId,
  profileId,
  hasLatePermission,
}: {
  paceGroupId: string;
  weekId: string;
  profileId: string;
  hasLatePermission: boolean;
}) {
  const action = hasLatePermission
    ? revokeLatePermissionAction
    : grantLatePermissionAction;
  const [state, formAction, isPending] = useActionState<
    AttendanceReminderActionState,
    FormData
  >(action, null);

  return (
    <form action={formAction} className="flex flex-col items-end gap-2">
      <input type="hidden" name="paceGroupId" value={paceGroupId} />
      <input type="hidden" name="weekId" value={weekId} />
      <input type="hidden" name="profileId" value={profileId} />
      <Button
        type="submit"
        size="sm"
        variant={hasLatePermission ? 'outline' : 'secondary'}
        disabled={isPending}
      >
        {isPending ? <Loader2 className="size-4 animate-spin" /> : null}
        {isPending
          ? hasLatePermission
            ? 'Revoking…'
            : 'Granting…'
          : hasLatePermission
            ? 'Revoke'
            : 'Grant late permission'}
      </Button>
      {state?.error ? (
        <p role="alert" className="text-xs text-destructive">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}
