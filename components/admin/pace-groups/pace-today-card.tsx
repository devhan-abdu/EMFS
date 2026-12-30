import Link from 'next/link';
import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Coffee,
} from 'lucide-react';
import type { ReactNode } from 'react';

import { AttendanceQuickPost } from '@/components/admin/pace-groups/attendance-quick-post';
import { AttendanceStuckRecovery } from '@/components/admin/pace-groups/attendance-stuck-recovery';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { formatDateKey } from '@/lib/curriculum/date-format';
import type { PaceOverviewData } from '@/lib/services/curriculum/pace-overview';

function nextDayText(nextDay: PaceOverviewData['nextDay']) {
  if (!nextDay) return 'No reading or attendance day in the next 90 days.';
  return `Next ${nextDay.kind === 'attendance' ? 'attendance' : 'reading'} day: ${formatDateKey(nextDay.dateKey, 'weekday')}`;
}

function TodayShell({
  icon,
  title,
  badge,
  children,
}: {
  icon: ReactNode;
  title: string;
  badge?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card>
      <CardContent className="space-y-4 p-4 md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-center gap-4">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-primary">
              {icon}
            </span>
            <div className="min-w-0">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">
                Today
              </p>
              <h2 className="text-lg font-semibold">{title}</h2>
            </div>
          </div>
          {badge}
        </div>
        <div className="space-y-4">{children}</div>
      </CardContent>
    </Card>
  );
}

export function PaceTodayCard({
  data,
  taskUrl,
  attendanceUrl,
  canAct,
}: {
  data: PaceOverviewData;
  taskUrl: string;
  attendanceUrl: string;
  canAct: boolean;
}) {
  const { day, attendance, todayTask } = data;

  if (day.dayKind === 'break') {
    return (
      <TodayShell
        icon={<Coffee aria-hidden="true" className="size-4" />}
        title={day.breakTitle ?? 'Break'}
        badge={<Badge variant="outline">Break day</Badge>}
      >
        <p className="text-sm text-muted-foreground">
          {day.breakEndDate ? `Until ${formatDateKey(day.breakEndDate)}. ` : ''}
          Reading tasks and weekly attendance are paused.
        </p>
        <p className="text-sm font-medium">{nextDayText(data.nextDay)}</p>
      </TodayShell>
    );
  }

  if (day.dayKind === 'attendance') {
    const todayStatus =
      attendance.todayWeek?.status ?? attendance.unpostedWeek?.status ?? null;
    const published = todayStatus === 'published';
    const pct = attendance.memberCount
      ? Math.round((attendance.submittedCount / attendance.memberCount) * 100)
      : 0;

    return (
      <TodayShell
        icon={<ClipboardCheck aria-hidden="true" className="size-4" />}
        title={`Week ${attendance.nextAttendanceNumber} attendance & reflection`}
        badge={
          <Badge variant={published ? 'secondary' : 'outline'}>
            {published
              ? 'Published'
              : todayStatus === 'sending'
                ? 'Sending…'
                : todayStatus === 'failed'
                  ? 'Failed'
                  : 'Not posted'}
          </Badge>
        }
      >
        {published ? (
          <>
            <div>
              <div className="flex justify-between text-sm">
                <span className="font-medium">
                  {attendance.submittedCount} of {attendance.memberCount}{' '}
                  submitted
                </span>
                <span className="text-muted-foreground">{pct}%</span>
              </div>
              <Progress
                aria-label="Reflections submitted"
                value={pct}
                className="mt-2"
              />
            </div>
            {attendance.missing.length > 0 ? (
              <div>
                <p className="text-xs text-muted-foreground">Still to submit</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {attendance.missing.slice(0, 8).map((m) => (
                    <Badge key={m.id} variant="outline" className="font-normal">
                      {m.name}
                    </Badge>
                  ))}
                  {attendance.missing.length > 8 ? (
                    <Badge variant="outline" className="font-normal">
                      +{attendance.missing.length - 8} more
                    </Badge>
                  ) : null}
                </div>
              </div>
            ) : (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <CheckCircle2 aria-hidden="true" className="size-4" />
                Everyone has submitted.
              </p>
            )}
            <Button asChild variant="outline" className="w-full sm:w-auto">
              <Link href={attendanceUrl}>
                See all submissions
                <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
          </>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">
              {todayStatus === 'failed'
                ? 'The last attendance post failed. Please retry.'
                : todayStatus === 'sending'
                  ? 'The attendance post is being sent to Telegram.'
                  : 'Post the weekly attendance prompt so members can submit their reflection from the Mini App.'}
            </p>
            {canAct && todayStatus === 'sending' && attendance.unpostedWeek ? (
              <AttendanceStuckRecovery
                paceGroupId={data.group.id}
                weekId={attendance.unpostedWeek.id}
              />
            ) : canAct &&
              attendance.canSendReminder &&
              todayStatus !== 'sending' ? (
              <AttendanceQuickPost
                paceGroupId={data.group.id}
                attendanceNumber={attendance.nextAttendanceNumber}
                initialContent={attendance.defaultReminderHtml}
                isRetry={todayStatus === 'failed'}
                isPublished={false}
              />
            ) : null}
          </>
        )}
      </TodayShell>
    );
  }

  if (day.dayKind === 'rest') {
    return (
      <TodayShell
        icon={<CalendarClock aria-hidden="true" className="size-4" />}
        title="No reading today"
        badge={<Badge variant="outline">Rest day</Badge>}
      >
        <p className="text-sm text-muted-foreground">
          Today isn&apos;t a reading or attendance day for this group.
        </p>
        <p className="text-sm font-medium">{nextDayText(data.nextDay)}</p>
      </TodayShell>
    );
  }

  if (day.isBookCompleted) {
    return null;
  }

  const published = todayTask?.status === 'published';
  const pct =
    todayTask && data.memberCount
      ? Math.round((todayTask.completedMembers / data.memberCount) * 100)
      : 0;

  return (
    <TodayShell
      icon={<BookOpen aria-hidden="true" className="size-4" />}
      title={
        todayTask
          ? `Step ${todayTask.step} · pages ${todayTask.startPage}–${todayTask.endPage}`
          : "Today's reading task"
      }
      badge={
        <Badge variant={published ? 'secondary' : 'outline'}>
          {!todayTask
            ? 'Not prepared'
            : published
              ? 'Published'
              : todayTask.deliveryStatus === 'sending'
                ? 'Publishing…'
                : todayTask.deliveryStatus === 'failed'
                  ? 'Failed'
                  : 'Draft'}
        </Badge>
      }
    >
      {todayTask ? (
        published ? (
          <div>
            <div className="flex justify-between text-sm">
              <span className="font-medium">
                {todayTask.completedMembers} of {data.memberCount} finished
                today&apos;s reading
              </span>
              <span className="text-muted-foreground">{pct}%</span>
            </div>
            <Progress
              aria-label="Members finished today's reading"
              value={pct}
              className="mt-2"
            />
          </div>
        ) : (
          <>
            {canAct ? (
              <Button asChild className="w-full sm:w-auto">
                <Link href={taskUrl}>
                  Publish today&apos;s task
                  <ArrowRight aria-hidden="true" />
                </Link>
              </Button>
            ) : null}
          </>
        )
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            {data.nextReadingRange
              ? `Next up: step ${data.currentStep}, pages ${data.nextReadingRange.startPage}–${data.nextReadingRange.endPage}.`
              : 'No task has been prepared for today.'}
          </p>
          {canAct ? (
            <Button asChild className="w-full sm:w-auto">
              <Link href={taskUrl}>
                Prepare today&apos;s task
                <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
          ) : null}
        </>
      )}
    </TodayShell>
  );
}
