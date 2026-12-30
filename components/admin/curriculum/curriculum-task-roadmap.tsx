'use client';

import { useState } from 'react';
import Link from 'next/link';

import { fetchCurriculumStepVersionAction } from '@/actions/task-roadmap';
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
import { formatDateKey } from '@/lib/curriculum/date-format';
import type { TaskRoadmapGroup } from '@/lib/services/curriculum/task-roadmap';

const formatTaskDate = (date: string) => formatDateKey(date);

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
      availableVersions: group.versionsByStep[step.stepNumber] ?? [
        step.version,
      ],
      startPage: step.startPage,
      endPage: step.endPage,
      content: step.content,
      imageUrl: step.imageUrl,
      isBankStep: true,
      bankStatus: 'bank',
    });
  });

  group.tasks.forEach((task) => {
    stepItems.set(task.stepNumber, {
      id: task.taskId,
      stepNumber: task.stepNumber,
      version: task.version,
      availableVersions: group.versionsByStep[task.stepNumber] ?? [
        task.version,
      ],
      startPage: task.startPage,
      endPage: task.endPage,
      content: task.localCaptionOverride ?? task.content ?? '',
      imageUrl: task.localImageOverride ?? task.stepImageUrl ?? null,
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
  const todayStatus = group.todayStatus;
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
            {todayStatus.dayKind === 'break' ? (
              <Badge variant="outline">Break day</Badge>
            ) : todayStatus.dayKind === 'attendance' ? (
              <Badge variant="secondary">Attendance day</Badge>
            ) : todayStatus.dayKind === 'rest' ? (
              <Badge variant="outline">Rest day</Badge>
            ) : todayStatus.isBookCompleted ? (
              <Badge variant="secondary">Book completed</Badge>
            ) : null}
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
          {todayStatus.blockReason === null || todayTask ? (
            <>
              <p className="mt-2 text-sm text-foreground">
                Step {todayTask?.stepNumber ?? nextTask.stepNumber}
              </p>
              <p className="mt-2 text-sm text-muted-foreground">
                Pages {todayTask?.startPage ?? nextTask.startPage}–
                {todayTask?.endPage ?? nextTask.endPage}
              </p>
            </>
          ) : null}
          <p className="mt-2 text-sm text-muted-foreground">
            {todayStatus.dayKind === 'break'
              ? `Break day${todayStatus.breakTitle ? `: ${todayStatus.breakTitle}` : ''}${todayStatus.breakEndDate ? ` (until ${formatTaskDate(todayStatus.breakEndDate)})` : ''}. No reading task today.`
              : todayStatus.dayKind === 'attendance'
                ? 'Today is the weekly attendance day, so there is no reading task.'
                : todayStatus.dayKind === 'rest'
                  ? 'Today is not a scheduled reading day for this pace group.'
                  : todayStatus.isBookCompleted
                    ? 'All pages in this book have been published.'
                    : todayTask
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

        {!canEdit ? (
          <Badge variant="outline">Archived</Badge>
        ) : todayStatus.dayKind === 'attendance' ? (
          <Button asChild size="sm" variant="outline">
            <Link href={`/admin/g/${group.id}/attendance`}>
              Go to attendance
            </Link>
          </Button>
        ) : !todayStatus.isReadingDay ||
          todayStatus.isBookCompleted ? null : todayTask ? (
          canEditTodayTask ? (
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
                  todayTask.localCaptionOverride ?? todayTask.content ?? ''
                }
                imageUrl={
                  todayTask.localImageOverride ?? todayTask.stepImageUrl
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
                {todayTask.publicationStatus !== 'published' &&
                todayStatus.canPublishTask ? (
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
        ) : (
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
            onSelectVersion={async (stepNumber, version) =>
              fetchCurriculumStepVersionAction({
                paceGroupId: group.id,
                stepNumber,
                version,
              })
            }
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
