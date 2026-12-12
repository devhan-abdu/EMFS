import Link from 'next/link';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  Users,
} from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { PageHeader } from '@/components/shared/page-layout';
import { nextRange } from '@/lib/curriculum/task-engine';
import type { getPaceGroupOverviewData } from '@/lib/services/curriculum/pace-overview';

type PaceOverviewData = NonNullable<
  Awaited<ReturnType<typeof getPaceGroupOverviewData>>
>;

export function PaceOverview({
  groupId,
  firstName,
  data,
}: {
  groupId: string;
  firstName: string;
  data: PaceOverviewData;
}) {
  const memberCount = data.members.length;
  const pageCount = data.pageCount;
  const cursor = data.cursor;
  const pagesRemaining =
    pageCount === null ? null : Math.max(0, pageCount - cursor);
  const readingsRemaining =
    pagesRemaining === null ? null : Math.ceil(pagesRemaining / data.maxPages);
  const daysRemaining = data.daysRemaining;
  const nextReadingRange =
    pageCount === null
      ? null
      : nextRange(cursor, data.minPages, data.maxPages, pageCount);
  const todayTask = data.todayTask;
  const progressPercent = pageCount
    ? Math.min(100, Math.round((cursor / pageCount) * 100))
    : 0;
  const taskUrl = `/admin/g/${groupId}/task`;
  const attendanceUrl = `/admin/g/${groupId}/attendance`;
  const membersUrl = `/admin/g/${groupId}/members`;
  const progressUrl = `/admin/g/${groupId}/progress`;
  const metrics = [
    {
      label: 'Pages remaining',
      value: pagesRemaining?.toLocaleString() ?? '—',
      note: pageCount
        ? `of ${pageCount.toLocaleString()} pages`
        : 'Book page count not set',
      icon: BookOpen,
    },
    {
      label: 'Readings left',
      value: readingsRemaining?.toString() ?? '—',
      note: 'at the current pace',
      icon: Clock3,
    },
    {
      label: 'Weekly attendance',
      value: '—',
      note: 'Reflection data not available',
      icon: ClipboardCheck,
    },
    {
      label: 'Members to follow up',
      value: '—',
      note: 'Based on weekly reflections',
      icon: Users,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={`${data.batchName} / ${data.name}`}
        title={`Assalamu alaikum, ${firstName || 'Pace Admin'}`}
        description="A quick view of your group’s reading, weekly reflections, and next steps."
        actions={
          <Button asChild size="lg" className="w-full sm:w-auto">
            <Link href={taskUrl}>
              {todayTask ? "Open today's task" : "Prepare today's task"}
              <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        }
      />

      <section
        aria-label="Group metrics"
        className="grid grid-cols-2 gap-4 border-y border-border py-6 lg:grid-cols-4"
      >
        {metrics.map((metric) => (
          <div key={metric.label}>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <metric.icon aria-hidden="true" className="size-4" />
              {metric.label}
            </div>
            <p className="mt-2 text-3xl font-semibold">{metric.value}</p>
            <p className="mt-2 text-xs text-muted-foreground">{metric.note}</p>
          </div>
        ))}
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(280px,.65fr)]">
        <section className="rounded-lg border border-border bg-card p-4 md:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs text-muted-foreground">CURRENT BOOK</p>
              <h2 className="mt-2 text-2xl font-semibold">{data.bookTitle}</h2>
              {data.bookAuthor ? (
                <p className="mt-2 text-sm text-muted-foreground">
                  {data.bookAuthor}
                </p>
              ) : null}
            </div>
            <Badge variant="outline">
              {data.currentStep ? `Step ${data.currentStep}` : 'Not started'}
            </Badge>
          </div>

          {pageCount ? (
            <>
              <Progress
                aria-label="Book reading progress"
                value={progressPercent}
                className="mt-6 gap-4"
              />
              <div className="mt-2 flex justify-between text-xs text-muted-foreground">
                <span>{cursor.toLocaleString()} pages scheduled</span>
                <span>{pageCount.toLocaleString()} total</span>
              </div>
            </>
          ) : (
            <p className="mt-6 text-sm text-muted-foreground">
              Add the book&apos;s page count to show pacing progress.
            </p>
          )}

          <div className="mt-6 border-t border-border pt-4">
            {nextReadingRange ? (
              <>
                <p className="text-sm font-semibold">
                  Next reading · pages {nextReadingRange.startPage}-
                  {nextReadingRange.endPage}
                </p>
                <p className="mt-2 text-xs text-muted-foreground">
                  Step {data.currentStep ?? 1} · {data.maxPages} pages per
                  reading
                  {readingsRemaining !== null
                    ? ` · ${readingsRemaining} readings remaining`
                    : ''}
                  {daysRemaining !== null
                    ? ` · about ${daysRemaining} calendar days`
                    : ''}
                </p>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                {pageCount === null
                  ? 'No published reading position is available yet.'
                  : 'Book completed.'}
              </p>
            )}
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <Button asChild variant="outline">
              <Link href={taskUrl}>
                Prepare task <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
            <Button asChild variant="ghost">
              <Link href={progressUrl}>View group progress</Link>
            </Button>
          </div>
        </section>

        <section className="rounded-lg border border-border bg-card p-4 md:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">Today&apos;s task</h2>
            {todayTask ? (
              <Badge
                variant={
                  todayTask.status === 'published' ? 'secondary' : 'outline'
                }
              >
                {todayTask.status === 'published' ? 'Published' : 'Draft'}
              </Badge>
            ) : (
              <Badge variant="outline">Not prepared</Badge>
            )}
          </div>
          {todayTask ? (
            <>
              <p className="mt-4 font-semibold">
                Step {todayTask.step} · pages {todayTask.startPage}-
                {todayTask.endPage}
              </p>
              {todayTask.content ? (
                <p className="mt-2 text-sm text-muted-foreground">
                  {todayTask.content}
                </p>
              ) : null}
              <p className="mt-4 text-xs text-muted-foreground">
                {todayTask.status === 'published'
                  ? `${todayTask.completedMembers} of ${memberCount} members marked today’s reading complete.`
                  : 'Finish the draft before publishing.'}
              </p>
            </>
          ) : (
            <p className="mt-4 text-sm text-muted-foreground">
              No task has been prepared for today.
            </p>
          )}
          <Button asChild variant="outline" className="mt-4 w-full">
            <Link href={taskUrl}>Open task workspace</Link>
          </Button>
        </section>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section>
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="text-xl font-semibold">This week</h2>
            <Button asChild variant="ghost" size="sm">
              <Link href={attendanceUrl}>
                Full report <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
          </div>
          <div className="rounded-lg border border-border bg-card p-4 md:p-6">
            <p className="text-sm text-muted-foreground">
              Weekly reflection reporting is not connected yet. Daily reading
              check-ins are not counted as attendance.
            </p>
          </div>
        </section>

        <section>
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="text-xl font-semibold">Member follow-up</h2>
            <Button asChild variant="ghost" size="sm">
              <Link href={membersUrl}>
                View roster <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
          </div>
          <div className="divide-y divide-border border-y border-border">
            {data.members.length > 0
              ? data.members.slice(0, 4).map((member) => (
                  <div key={member.id} className="flex items-center gap-4 py-4">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-surface-container text-xs font-semibold">
                      {member.name
                        .split(' ')
                        .map((part) => part[0])
                        .join('')
                        .slice(0, 2)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold">
                        {member.name}
                      </span>
                      <span className="mt-2 block text-xs text-muted-foreground">
                        Reflection status unavailable
                      </span>
                    </span>
                  </div>
                ))
              : null}
            {data.members.length === 0 ? (
              <p className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
                <CheckCircle2 aria-hidden="true" className="size-4" />
                No active members are assigned to this group yet.
              </p>
            ) : null}
          </div>
        </section>
      </div>
    </div>
  );
}
