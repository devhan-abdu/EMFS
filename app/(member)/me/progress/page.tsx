import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Check, Clock, Flame, X } from 'lucide-react';

import { requireTelegramSession } from '@/lib/auth/authorize';
import { getMemberProgress } from '@/lib/services/progress/member-progress';
import { StreakOverview } from '@/components/member/progress/streak-overview';
import { WeeklyGrid } from '@/components/member/progress/weekly-grid';
import { EmptyState, PageHeader } from '@/components/shared/page-layout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';

export const metadata: Metadata = {
  title: 'My progress — EMFSC Book Shelf',
  description: 'Pages read, reading streak, and weekly progress in one place.',
  openGraph: {
    title: 'My progress — EMFSC Book Shelf',
    description:
      'Pages read, reading streak, and weekly progress in one place.',
  },
};

export default async function ProgressPage() {
  let currentUser;
  try {
    currentUser = await requireTelegramSession();
  } catch {
    redirect('/telegram');
  }

  const progress = await getMemberProgress(currentUser.profile.id);
  if (progress.kind !== 'ready') {
    redirect('/me');
  }

  const activeBook = progress.activeBook;
  const activeBookPct = activeBook?.percentComplete ?? 0;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={`${progress.batchName} · ${progress.paceGroupName}`}
        title="My progress"
        description="Not a scoreboard — just a mirror. Missed days are part of it."
      />

      <StreakOverview
        streak={progress.streak}
        pagesRead={activeBook?.pagesRead ?? 0}
        totalPages={activeBook?.totalPages ?? null}
        activeBookTitle={activeBook?.title ?? null}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="card-soft">
          <CardHeader className="pb-4">
            <CardTitle className="text-xl font-semibold">
              Book progress
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {activeBook ? (
              <>
                <div className="flex items-baseline justify-between gap-4">
                  <p className="font-display text-4xl font-semibold tabular-nums text-foreground">
                    {activeBook.percentComplete !== null
                      ? `${activeBook.percentComplete}%`
                      : '—'}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {activeBook.remainingPages !== null
                      ? `${activeBook.remainingPages} pages left`
                      : `${activeBook.pagesRead} pages read`}
                  </p>
                </div>
                <Progress value={activeBookPct} className="h-2" />
                <p className="text-sm text-muted-foreground">
                  {activeBook.title}
                  {activeBook.author ? ` · ${activeBook.author}` : ''}
                </p>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                No active book is assigned to your pace group yet.
              </p>
            )}
          </CardContent>
        </Card>

        <Card className="card-soft">
          <CardHeader className="pb-4">
            <CardTitle className="text-xl font-semibold">
              Reading rhythm
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-baseline justify-between gap-4">
              <p className="font-display text-4xl font-semibold tabular-nums text-foreground">
                {progress.streak.attendancePercent}%
              </p>
              <span className="inline-flex items-center gap-2 rounded-full bg-gold/20 px-4 py-2 text-xs font-medium text-gold-foreground">
                <Flame className="size-4" />
                {progress.streak.currentStreak}{' '}
                {progress.streak.currentStreak === 1 ? 'day' : 'days'}
              </span>
            </div>
            <Progress
              value={progress.streak.attendancePercent}
              className="h-2"
            />
            <p className="text-sm text-muted-foreground">
              {progress.streak.completedDays} of{' '}
              {progress.streak.totalScheduledDays} published reading days
              completed.
            </p>
          </CardContent>
        </Card>
      </div>

      <WeeklyGrid days={progress.weeklyGrid} />

      <section className="space-y-4">
        <h2 className="text-xl font-semibold text-foreground">Recent days</h2>
        {progress.recentLog.length === 0 ? (
          <EmptyState
            title="No published reading days yet"
            description="Once your pace admin publishes daily tasks, your recent reading log will appear here."
          />
        ) : (
          <Card className="card-soft divide-y divide-border p-0">
            {progress.recentLog.map((entry) => (
              <div
                key={entry.taskId}
                className="flex flex-wrap items-center justify-between gap-4 px-6 py-4"
              >
                <div className="space-y-2">
                  <p className="font-medium text-foreground">
                    Day {entry.batchDayNumber} · {entry.dateKey}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Pages {entry.startPage}–{entry.endPage}
                  </p>
                </div>
                {entry.status === 'done' ? (
                  <span className="inline-flex items-center gap-2 rounded-full bg-teal/15 px-4 py-2 text-xs font-medium text-teal-foreground">
                    <Check className="size-4" />
                    Read
                  </span>
                ) : entry.status === 'pending_today' ? (
                  <span className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-4 py-2 text-xs font-medium text-primary">
                    <Clock className="size-4" />
                    Today
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-2 rounded-full bg-muted px-4 py-2 text-xs font-medium text-muted-foreground">
                    <X className="size-4" />
                    Missed
                  </span>
                )}
              </div>
            ))}
          </Card>
        )}
      </section>
    </div>
  );
}
