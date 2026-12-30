import { BookOpen, ClipboardCheck, Footprints, Users } from 'lucide-react';

import { MetricCard } from '@/components/admin/pace-groups/metric-card';
import type { PaceOverviewData } from '@/lib/services/curriculum/pace-overview';

export function PaceMetricsStrip({ data }: { data: PaceOverviewData }) {
  const { runway, attendance, group, memberAttendance } = data;
  const focusWeek = attendance.focusWeek;
  const followUp = memberAttendance.followUp;

  const stepsNote =
    runway.daysRemaining !== null && runway.phase !== 'completed'
      ? `~${runway.daysRemaining} days · ${group.maxPages} pages per step`
      : `${group.maxPages} pages per step`;

  const metrics = [
    {
      label: 'Pages remaining',
      value: runway.pagesRemaining?.toLocaleString() ?? '—',
      note: runway.pageCount
        ? `of ${runway.pageCount.toLocaleString()} pages`
        : 'Book page count not set',
      icon: BookOpen,
    },
    {
      label: 'Steps left',
      value: runway.stepsLeft?.toString() ?? '—',
      note: stepsNote,
      icon: Footprints,
    },
    {
      label: focusWeek
        ? `Week ${focusWeek.attendanceNumber} attendance`
        : 'Attendance',
      value: focusWeek
        ? `${attendance.submittedCount}/${attendance.memberCount}`
        : '—',
      note: focusWeek ? 'reflections submitted' : 'No attendance posted yet',
      icon: ClipboardCheck,
    },
    {
      label: 'Follow-ups',
      value: followUp.length.toString(),
      note: memberAttendance.latestCountedNumber
        ? `missed week ${memberAttendance.latestCountedNumber}`
        : 'after first closed week',
      icon: Users,
    },
  ];

  return (
    <section
      aria-label="Group metrics"
      className="grid grid-cols-2 gap-4 lg:grid-cols-4"
    >
      {metrics.map((metric) => (
        <MetricCard
          key={metric.label}
          icon={<metric.icon aria-hidden="true" className="size-4" />}
          label={metric.label}
          value={metric.value}
          footer={
            <p className="text-xs text-muted-foreground">{metric.note}</p>
          }
        />
      ))}
    </section>
  );
}
