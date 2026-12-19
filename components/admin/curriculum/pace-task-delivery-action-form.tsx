'use client';

import { useActionState } from 'react';

import {
  manageTaskDeliveryAction,
  type TaskRoadmapActionState,
} from '@/actions/task-roadmap';
import { Button } from '@/components/ui/button';

export function PaceTaskDeliveryActionForm({
  batchId,
  paceGroupId,
  taskId,
  status,
}: {
  batchId: string;
  paceGroupId: string;
  taskId: string;
  status: string | null | undefined;
}) {
  const [state, formAction, isPending] = useActionState<
    TaskRoadmapActionState,
    FormData
  >(manageTaskDeliveryAction, null);
  const canRetry = status === 'failed';

  return (
    <form action={formAction} className="flex flex-wrap justify-end gap-2">
      <input type="hidden" name="batchId" value={batchId} />
      <input type="hidden" name="paceGroupId" value={paceGroupId} />
      <input type="hidden" name="taskId" value={taskId} />
      {canRetry ? (
        <Button
          type="submit"
          name="intent"
          value="retry"
          size="sm"
          variant="outline"
          disabled={isPending}
        >
          Retry
        </Button>
      ) : null}
      {status !== 'sending' && status !== 'sent' && !canRetry ? (
        <Button
          type="submit"
          name="intent"
          value="publish_now"
          size="sm"
          disabled={isPending}
        >
          Publish
        </Button>
      ) : null}
      {state?.error ? (
        <p role="alert" className="w-full text-right text-sm text-destructive">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}
