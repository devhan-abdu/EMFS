'use client';

import { useState } from 'react';
import Link from 'next/link';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { CreateTaskTrigger } from '@/components/admin/curriculum/create-task-trigger';
import {
  TaskStepList,
  type TaskStepItem,
} from '@/components/admin/curriculum/task-step-list';
import { PaceTaskStepActionForm } from '@/components/admin/curriculum/pace-task-step-action-form';
import { PaceTaskDeliveryActionForm } from '@/components/admin/curriculum/pace-task-delivery-action-form';
import type { TaskRoadmapGroup } from '@/lib/services/curriculum/task-roadmap';

function formatTaskDate(date: string) {
  return new Intl.DateTimeFormat('en', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${date}T00:00:00Z`));
}

export function CurriculumTaskRoadmap({
  batchId,
  group,
  today,
  initialActiveId,
}: {
  batchId: string;
  group: TaskRoadmapGroup | null;
  today: string;
  initialActiveId?: string | null;
}) {
  const [showAllTasks, setShowAllTasks] = useState(Boolean(initialActiveId));
  const [editingTodayTaskId, setEditingTodayTaskId] = useState(
    initialActiveId ?? null,
  );

  if (!group) {
    return (
      <Card className="border-dashed bg-muted/30">
        <CardContent className="flex flex-col items-center justify-center p-8 text-center">
          <p className="text-sm font-medium">
            No task information is available for this pace group.
          </p>
        </CardContent>
      </Card>
    );
  }

  const stepItems = new Map<number, TaskStepItem>();
  group.bankSteps.forEach((step) => {
    stepItems.set(step.stepNumber, {
      id: step.id,
      stepNumber: step.stepNumber,
      version: step.version,
      startPage: step.startPage,
      endPage: step.endPage,
      content: step.content,
      imageUrl: step.imageUrl,
      isBankStep: true,
      bankStatus: 'bank',
    });
  });

  group.tasks.forEach((task) => {
    const bankStep = group.bankSteps.find(
      (step) => step.id === task.curriculumStepId,
    );
    stepItems.set(task.stepNumber, {
      id: task.taskId,
      stepNumber: task.stepNumber,
      version: task.version,
      startPage: task.startPage,
      endPage: task.endPage,
      content: task.localCaptionOverride ?? bankStep?.content ?? '',
      imageUrl: task.localImageOverride ?? bankStep?.imageUrl ?? null,
      scheduledDate: task.scheduledDate,
      publicationStatus: task.publicationStatus,
      deliveryStatus: task.deliveryStatus,
      isBankStep: false,
      bankStatus:
        task.localCaptionOverride || task.localImageOverride
          ? 'local_override'
          : 'bank',
    });
  });

  const sortedSteps = Array.from(stepItems.values()).sort(
    (a, b) => a.stepNumber - b.stepNumber,
  );
  const nextTask = group.nextTask;
  const todayTask = group.tasks.find((task) => task.scheduledDate === today);
  const todayTaskBankStep = todayTask
    ? group.bankSteps.find((step) => step.id === todayTask.curriculumStepId)
    : undefined;
  const totalSteps = Math.max(
    0,
    ...group.bankSteps.map((step) => step.stepNumber),
    ...group.tasks.map((task) => task.stepNumber),
  );
  const canEditTodayTask =
    todayTask &&
    todayTask.publicationStatus !== 'published' &&
    todayTask.deliveryStatus !== 'sending' &&
    todayTask.deliveryStatus !== 'sent';
  const canEdit = !group.archived;

  return (
    <div className="space-y-4">
      <section className="space-y-4 rounded-lg border border-border bg-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="text-base font-semibold text-foreground">
            Today’s task
          </h2>
          <div className="flex flex-wrap items-center gap-4">
            <p className="text-sm text-muted-foreground">
              {formatTaskDate(today)}
            </p>
          </div>
        </div>

        <div>
          <h3 className="text-lg font-semibold text-foreground">
            {group.bookTitle}
          </h3>
          <p className="mt-2 text-sm text-muted-foreground">
            {group.pageCount === null
              ? 'Page count unavailable'
              : `${group.pageCount} pages`}
            {' · '}Pace {group.minPages}–{group.maxPages}
            {' · '}
            {totalSteps} task {totalSteps === 1 ? 'step' : 'steps'}
          </p>
          <p className="mt-2 text-sm text-foreground">
            Step {todayTask?.stepNumber ?? nextTask.stepNumber}
          </p>
          <p className="mt-2 text-sm text-muted-foreground">
            Pages {todayTask?.startPage ?? nextTask.startPage}–
            {todayTask?.endPage ?? nextTask.endPage}
          </p>
          <p className="mt-2 text-sm text-muted-foreground">
            {todayTask
              ? todayTask.publicationStatus === 'published'
                ? 'Published'
                : todayTask.deliveryStatus === 'sending'
                  ? 'Publishing to Telegram'
                  : todayTask.deliveryStatus === 'pending'
                    ? 'Ready to publish'
                    : 'Prepared for today'
              : nextTask.bankStep
                ? 'Bank task ready · Not prepared for today'
                : 'No bank task · Create today’s task'}
          </p>
        </div>

        {todayTask ? (
          canEditTodayTask && canEdit ? (
            editingTodayTaskId === todayTask.taskId ? (
              <PaceTaskStepActionForm
                fields={{
                  batchId,
                  paceGroupId: group.id,
                  taskId: todayTask.taskId,
                  curriculumStepId: todayTask.curriculumStepId,
                  scheduledDate: todayTask.scheduledDate,
                }}
                initialContent={
                  todayTask.localCaptionOverride ??
                  todayTaskBankStep?.content ??
                  ''
                }
                imageUrl={
                  todayTask.localImageOverride ?? todayTaskBankStep?.imageUrl
                }
                subtitle={`Step ${todayTask.stepNumber} · Pages ${todayTask.startPage}–${todayTask.endPage}`}
                onSuccess={() => setEditingTodayTaskId(null)}
                onCancel={() => setEditingTodayTaskId(null)}
              />
            ) : (
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setEditingTodayTaskId(todayTask.taskId)}
                >
                  Edit today’s task
                </Button>
                {todayTask.publicationStatus !== 'published' ? (
                  <PaceTaskDeliveryActionForm
                    batchId={batchId}
                    paceGroupId={group.id}
                    taskId={todayTask.taskId}
                    status={todayTask.deliveryStatus}
                  />
                ) : null}
              </div>
            )
          ) : (
            <Button asChild size="sm" variant="outline">
              <Link href={`/admin/g/${group.id}/task#book-tasks-${group.id}`}>
                View all tasks
              </Link>
            </Button>
          )
        ) : canEdit ? (
          <CreateTaskTrigger
            title="Prepare today’s task"
            renderEditor={(onClose) => (
              <PaceTaskStepActionForm
                fields={{
                  batchId,
                  paceGroupId: group.id,
                  curriculumStepId: nextTask.bankStep?.id ?? '',
                  scheduledDate: today,
                }}
                initialContent={nextTask.bankStep?.content ?? ''}
                imageUrl={nextTask.bankStep?.imageUrl}
                subtitle="Prepare today’s task"
                onSuccess={onClose}
                onCancel={onClose}
              />
            )}
          />
        ) : (
          <Badge variant="outline">Archived</Badge>
        )}
      </section>

      <section className="space-y-4 border-t border-border pt-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="text-base font-semibold text-foreground">
            Book tasks
          </h2>
          <Button
            type="button"
            size="sm"
            variant="outline"
            aria-expanded={showAllTasks}
            aria-controls={`book-tasks-${group.id}`}
            onClick={() => setShowAllTasks((visible) => !visible)}
          >
            {showAllTasks ? 'Hide all tasks' : 'Show all tasks'}
          </Button>
        </div>
        <div id={`book-tasks-${group.id}`} hidden={!showAllTasks}>
          <TaskStepList
            steps={sortedSteps}
            canEdit={canEdit}
            initialActiveId={initialActiveId}
            renderEditor={(step, onClose) => (
              <PaceTaskStepActionForm
                fields={{
                  batchId,
                  paceGroupId: group.id,
                  taskId: step.isBankStep ? '' : step.id,
                  curriculumStepId: step.isBankStep ? step.id : '',
                  scheduledDate: step.scheduledDate ?? today,
                }}
                initialContent={step.content}
                imageUrl={step.imageUrl}
                subtitle={`Step ${step.stepNumber} · Pages ${step.startPage}–${step.endPage}`}
                onSuccess={onClose}
                onCancel={onClose}
              />
            )}
          />
        </div>
      </section>
    </div>
  );
}
