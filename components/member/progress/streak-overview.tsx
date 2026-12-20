import type { StreakSummary } from '@/lib/services/progress/member-progress';
import { StatCard } from '@/components/shared/page-layout';

export function StreakOverview({
  streak,
  pagesRead,
  totalPages,
  activeBookTitle,
}: {
  streak: StreakSummary;
  pagesRead: number;
  totalPages: number | null;
  activeBookTitle: string | null;
}) {
  const pagesHint = activeBookTitle
    ? totalPages
      ? `of ${totalPages} in ${activeBookTitle}`
      : `in ${activeBookTitle}`
    : 'No active book assigned';

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <StatCard label="Pages read" value={pagesRead} hint={pagesHint} />
      <StatCard
        label="Current streak"
        value={`${streak.currentStreak} ${streak.currentStreak === 1 ? 'day' : 'days'}`}
        hint={`Longest: ${streak.longestStreak} ${streak.longestStreak === 1 ? 'day' : 'days'}`}
        tone="gold"
      />
      <StatCard
        label="Completion rate"
        value={`${streak.attendancePercent}%`}
        hint={`${streak.completedDays} of ${streak.totalScheduledDays} published days`}
        tone="teal"
      />
    </div>
  );
}
