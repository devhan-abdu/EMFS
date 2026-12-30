import Link from 'next/link';
import { ArrowRight, CalendarClock } from 'lucide-react';

import { PaceAttendanceCard } from '@/components/admin/pace-groups/pace-attendance-card';
import { PaceBookCard } from '@/components/admin/pace-groups/pace-book-card';
import { PaceBookCompletedCard } from '@/components/admin/pace-groups/pace-book-completed-card';
import { PaceMetricsStrip } from '@/components/admin/pace-groups/pace-metrics-strip';
import { PaceTodayCard } from '@/components/admin/pace-groups/pace-today-card';
import { PageHeader } from '@/components/shared/page-layout';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { formatDateKey } from '@/lib/curriculum/date-format';
import type { PaceOverviewData } from '@/lib/services/curriculum/pace-overview';

const DAY_LABEL = {
  break: 'Break day',
  attendance: 'Attendance day',
  reading: 'Reading day',
  rest: 'Rest day',
} as const;

function HeaderAction({
  data,
  taskUrl,
  attendanceUrl,
  progressUrl,
  canAct,
}: {
  data: PaceOverviewData;
  taskUrl: string;
  attendanceUrl: string;
  progressUrl: string;
  canAct: boolean;
}) {
  if (!canAct) return <Badge variant="outline">Archived</Badge>;

  const { day, todayTask, attendance } = data;
  if (day.dayKind === 'attendance') {
    const published = attendance.todayWeek?.status === 'published';
    return (
      <Button asChild size="lg" className="w-full sm:w-auto">
        <Link href={attendanceUrl}>
          {published ? 'View submissions' : 'Open attendance'}
          <ArrowRight aria-hidden="true" />
        </Link>
      </Button>
    );
  }

  if (day.dayKind === 'reading' && !day.isBookCompleted) {
    return (
      <Button asChild size="lg" className="w-full sm:w-auto">
        <Link href={taskUrl}>
          {todayTask ? "Open today's task" : "Prepare today's task"}
          <ArrowRight aria-hidden="true" />
        </Link>
      </Button>
    );
  }

  return (
    <Button asChild size="lg" variant="outline" className="w-full sm:w-auto">
      <Link href={progressUrl}>View group progress</Link>
    </Button>
  );
}

export function PaceOverview({
  groupId,
  firstName,
  data,
}: {
  groupId: string;
  firstName: string;
  data: PaceOverviewData;
}) {
  const taskUrl = `/admin/g/${groupId}/task`;
  const attendanceUrl = `/admin/g/${groupId}/attendance`;
  const progressUrl = `/admin/g/${groupId}/progress`;
  const canAct = !data.group.archived;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={`${data.group.batchName} / ${data.group.name}`}
        title={`Assalamu alaikum, ${firstName || 'Pace Admin'}`}
        description={`${formatDateKey(data.today, 'weekday')} · ${DAY_LABEL[data.day.dayKind]}`}
        actions={
          <HeaderAction
            data={data}
            taskUrl={taskUrl}
            attendanceUrl={attendanceUrl}
            progressUrl={progressUrl}
            canAct={canAct}
          />
        }
      />

      <PaceMetricsStrip data={data} />

      <PaceTodayCard
        data={data}
        taskUrl={taskUrl}
        attendanceUrl={attendanceUrl}
        canAct={canAct}
      />

      {data.day.isBookCompleted ? <PaceBookCompletedCard data={data} /> : null}

      {data.upcomingBreak && !data.activeBreak ? (
        <p className="flex items-center gap-2 rounded-lg border border-dashed border-border px-4 py-4 text-sm text-muted-foreground">
          <CalendarClock aria-hidden="true" className="size-4 shrink-0" />
          Upcoming break: {data.upcomingBreak.title} ·{' '}
          {formatDateKey(data.upcomingBreak.startDate, 'short')} –{' '}
          {formatDateKey(data.upcomingBreak.endDate, 'short')}
        </p>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <PaceBookCard data={data} taskUrl={taskUrl} progressUrl={progressUrl} />
        <PaceAttendanceCard data={data} attendanceUrl={attendanceUrl} />
      </div>
    </div>
  );
}
