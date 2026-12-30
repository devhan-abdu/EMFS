'use client';

import { useActionState, useState } from 'react';
import { CheckCircle2, Loader2, Send } from 'lucide-react';

import {
  sendAttendanceReminderAction,
  type AttendanceReminderActionState,
} from '@/actions/attendance-reminder';
import RichTextEditor from '@/components/shared/rich-text-editor';
import { Button } from '@/components/ui/button';

export function AttendanceReminderForm({
  paceGroupId,
  attendanceNumber,
  initialContent,
  isRetry = false,
  isPublished: initialPublished = false,
  onCancel,
}: {
  paceGroupId: string;
  attendanceNumber: number;
  initialContent: string;
  isRetry?: boolean;
  isPublished?: boolean;
  onCancel?: () => void;
}) {
  const [content, setContent] = useState(initialContent);
  const [state, formAction, isPending] = useActionState<
    AttendanceReminderActionState,
    FormData
  >(sendAttendanceReminderAction, null);

  const isPublished = initialPublished || Boolean(state?.ok);

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="paceGroupId" value={paceGroupId} />
      <input type="hidden" name="content" value={content} />

      <p className="text-sm font-medium text-foreground">
        Week {attendanceNumber} attendance post
      </p>

      <RichTextEditor
        value={content}
        onChange={setContent}
        readOnly={isPending || isPublished}
      />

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

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="submit"
          size="sm"
          disabled={isPending || isPublished || !content.trim()}
          className="gap-2"
        >
          {isPublished ? (
            <CheckCircle2 className="size-4" />
          ) : isPending ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Send className="size-4" />
          )}
          {isPublished
            ? 'Published'
            : isPending
              ? 'Sending…'
              : isRetry
                ? 'Retry sending'
                : 'Send attendance'}
        </Button>
        {onCancel && !isPublished ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={isPending}
            onClick={onCancel}
          >
            Cancel
          </Button>
        ) : null}
      </div>
    </form>
  );
}
