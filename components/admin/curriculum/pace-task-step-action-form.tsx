'use client';

import { startTransition, useActionState, useEffect, useRef } from 'react';

import {
  saveCurriculumTaskAction,
  type TaskRoadmapActionState,
} from '@/actions/task-roadmap';
import { TaskStepEditor } from '@/components/admin/curriculum/task-step-editor';

export function PaceTaskStepActionForm({
  fields,
  initialContent,
  imageUrl,
  subtitle,
  onSuccess,
  onCancel,
}: {
  fields: Record<string, string>;
  initialContent: string;
  imageUrl?: string | null;
  subtitle: string;
  onSuccess: () => void;
  onCancel: () => void;
}) {
  const [state, formAction, isPending] = useActionState<
    TaskRoadmapActionState,
    FormData
  >(saveCurriculumTaskAction, null);
  const successHandled = useRef(false);

  useEffect(() => {
    if (!state?.ok) {
      successHandled.current = false;
      return;
    }
    if (successHandled.current) return;

    successHandled.current = true;
    startTransition(onSuccess);
  }, [state, onSuccess]);

  return (
    <form action={formAction} className="space-y-4">
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <TaskStepEditor
        initialContent={initialContent}
        imageUrl={imageUrl}
        subtitle={subtitle}
        allowImageChange
        nativeForm
        saving={isPending}
        onCancel={onCancel}
      />
      {state?.error ? (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}
