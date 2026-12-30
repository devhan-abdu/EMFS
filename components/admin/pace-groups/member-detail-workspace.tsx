'use client';

import Link from 'next/link';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Circle,
  ClipboardCheck,
  Flame,
  TrendingUp,
} from 'lucide-react';

import { AttendanceLatePermissionButton } from '@/components/admin/pace-groups/attendance-week-controls';
import { MemberOutreachActions } from '@/components/admin/pace-groups/member-outreach-actions';
import { MetricCard } from '@/components/admin/pace-groups/metric-card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { formatDateKey } from '@/lib/curriculum/date-format';
import type {
  MemberWeekAttendanceStatus,
  PaceGroupMemberDetail,
} from '@/lib/services/curriculum/member-activity';

const WEEK_STATUS_LABEL: Record<MemberWeekAttendanceStatus, string> = {
  submitted: 'Submitted',
  late_permitted: 'Late permitted',
  missed: 'Missed',
  open: 'Open',
};

const WEEK_STATUS_VARIANT: Record<
  MemberWeekAttendanceStatus,
  'secondary' | 'outline' | 'destructive'
> = {
  submitted: 'secondary',
  late_permitted: 'outline',
  missed: 'destructive',
  open: 'outline',
};

export function MemberDetailWorkspace({
  data,
}: {
  data: PaceGroupMemberDetail;
}) {
  const { group, member, stats, currentBook, allBooks } = data;

  return (
    <div className="space-y-6">
      <div>
        <Button asChild variant="ghost" size="sm" className="gap-2">
          <Link href={`/admin/g/${group.id}/members`}>
            <ArrowLeft aria-hidden="true" className="size-4" />
            Back to members
          </Link>
        </Button>
      </div>

      <section className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 space-y-2">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">
            {group.batchName} / {group.name}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold md:text-3xl">
              {member.name}
            </h1>
            {stats.missedInARow >= 3 ? (
              <Badge variant="destructive">
                {stats.missedInARow} missed in a row
              </Badge>
            ) : stats.missedInARow > 0 ? (
              <Badge variant="outline">Follow up</Badge>
            ) : null}
          </div>
        </div>
        <MemberOutreachActions
          memberName={member.name}
          telegramUsername={member.telegramUsername}
          phone={member.phone}
        />
      </section>

      <section
        aria-label="Member summary stats"
        className="grid grid-cols-2 gap-4 lg:grid-cols-4"
      >
        <MetricCard
          icon={<Flame aria-hidden="true" className="size-4" />}
          label="Reading streak"
          value={String(stats.currentStreak)}
          footer={
            <p className="text-xs text-muted-foreground">
              consecutive reading tasks
            </p>
          }
        />
        <MetricCard
          icon={<BookOpen aria-hidden="true" className="size-4" />}
          label="Daily reading"
          value={`${stats.tasksDone}/${stats.totalTasks}`}
          footer={
            <p className="text-xs text-muted-foreground">
              published tasks completed
            </p>
          }
        />
        <MetricCard
          icon={<ClipboardCheck aria-hidden="true" className="size-4" />}
          label="Current book"
          value={
            stats.currentBookRate !== null ? `${stats.currentBookRate}%` : '—'
          }
          footer={
            <p className="text-xs text-muted-foreground">weekly attendance</p>
          }
        />
        <MetricCard
          icon={<TrendingUp aria-hidden="true" className="size-4" />}
          label="Overall rate"
          value={stats.overallRate !== null ? `${stats.overallRate}%` : '—'}
          footer={
            <p className="text-xs text-muted-foreground">across all books</p>
          }
        />
      </section>

      <Tabs defaultValue="current-book" className="space-y-4">
        <TabsList>
          <TabsTrigger value="current-book">Current book</TabsTrigger>
          <TabsTrigger value="all-books">All books</TabsTrigger>
        </TabsList>

        <TabsContent value="current-book" className="space-y-6">
          <Card>
            <CardContent className="space-y-4 p-4 md:p-6">
              <div>
                <h2 className="text-lg font-semibold">
                  Weekly attendance · {currentBook.title}
                </h2>
                <p className="mt-2 text-sm text-muted-foreground">
                  Grant or revoke late permission on closed weeks when needed.
                </p>
              </div>

              {currentBook.weeks.length === 0 ? (
                <p className="rounded-lg border border-dashed border-border p-6 text-sm text-muted-foreground">
                  No attendance weeks have been published for this book yet.
                </p>
              ) : (
                <ul className="divide-y divide-border border-y border-border">
                  {currentBook.weeks.map((week) => (
                    <li
                      key={week.id}
                      className="flex flex-wrap items-center gap-4 py-4"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold">
                            Week {week.attendanceNumber}
                          </span>
                          <Badge variant={WEEK_STATUS_VARIANT[week.status]}>
                            {WEEK_STATUS_LABEL[week.status]}
                          </Badge>
                        </div>
                        <p className="mt-2 text-xs text-muted-foreground">
                          {formatDateKey(week.attendanceDate, 'weekday')}
                          {week.submittedAt
                            ? ` · submitted ${new Intl.DateTimeFormat('en', {
                                month: 'short',
                                day: 'numeric',
                                hour: 'numeric',
                                minute: '2-digit',
                              }).format(week.submittedAt)}`
                            : ''}
                        </p>
                      </div>

                      {week.isClosed && week.status !== 'submitted' ? (
                        <AttendanceLatePermissionButton
                          paceGroupId={group.id}
                          weekId={week.id}
                          profileId={member.id}
                          hasLatePermission={week.hasLatePermission}
                        />
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="space-y-4 p-4 md:p-6">
              <div>
                <h2 className="text-lg font-semibold">
                  Daily reading history · {currentBook.title}
                </h2>
                <p className="mt-2 text-sm text-muted-foreground">
                  {stats.tasksDone} of {stats.totalTasks} published tasks marked
                  done.
                </p>
              </div>

              {currentBook.dailyTasks.length === 0 ? (
                <p className="rounded-lg border border-dashed border-border p-6 text-sm text-muted-foreground">
                  No reading tasks have been published for this book yet.
                </p>
              ) : (
                <ul className="divide-y divide-border border-y border-border">
                  {currentBook.dailyTasks.slice(0, 30).map((task) => (
                    <li key={task.id} className="flex items-center gap-4 py-4">
                      {task.done ? (
                        <CheckCircle2
                          aria-hidden="true"
                          className="size-5 shrink-0 text-primary"
                        />
                      ) : (
                        <Circle
                          aria-hidden="true"
                          className="size-5 shrink-0 text-muted-foreground"
                        />
                      )}
                      <span className="min-w-0 flex-1 text-sm font-medium">
                        Step {task.stepNumber} · pages {task.startPage}–
                        {task.endPage}
                      </span>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {formatDateKey(task.scheduledDate, 'short')}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="all-books">
          <Card>
            <CardContent className="space-y-4 p-4 md:p-6">
              <div>
                <h2 className="text-lg font-semibold">
                  All books attendance history
                </h2>
                <p className="mt-2 text-sm text-muted-foreground">
                  Per-book attendance summary for graduation and performance
                  review.
                </p>
              </div>

              {allBooks.length === 0 ? (
                <p className="rounded-lg border border-dashed border-border p-6 text-sm text-muted-foreground">
                  No attendance history recorded yet.
                </p>
              ) : (
                <ul className="divide-y divide-border border-y border-border">
                  {allBooks.map((book) => (
                    <li
                      key={book.bookId}
                      className="flex flex-wrap items-center justify-between gap-4 py-4"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">
                          {book.bookTitle}
                        </p>
                        <p className="mt-2 text-xs text-muted-foreground">
                          {book.attended} of {book.totalWeeks} closed week
                          {book.totalWeeks === 1 ? '' : 's'}
                        </p>
                      </div>
                      <Badge variant="outline">
                        {book.rate !== null ? `${book.rate}%` : '—'}
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
