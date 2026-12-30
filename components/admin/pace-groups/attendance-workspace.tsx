import Link from 'next/link';
import { CheckCircle2, Circle } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { AttendanceExportButtons } from '@/components/admin/pace-groups/attendance-export-buttons';
import { AttendanceQuickPost } from '@/components/admin/pace-groups/attendance-quick-post';
import { AttendanceStuckRecovery } from '@/components/admin/pace-groups/attendance-stuck-recovery';
import {
  AttendanceCloseWeekButton,
  AttendanceLatePermissionButton,
} from '@/components/admin/pace-groups/attendance-week-controls';
import { formatDateKey } from '@/lib/curriculum/date-format';
import type { AttendanceWorkspaceData } from '@/lib/services/curriculum/attendance-workspace';

export function AttendanceWorkspace({
  data,
}: {
  data: AttendanceWorkspaceData;
}) {
  const { day, state, group } = data;
  const todayStatus =
    state.todayWeek?.status ?? state.unpostedWeek?.status ?? null;
  const week = state.selectedWeek;
  const isWeekClosed = state.isSelectedWeekClosed;
  const orderedWeeks = [...state.weeks].sort(
    (a, b) => a.attendanceNumber - b.attendanceNumber,
  );
  const pct = state.memberCount
    ? Math.round((state.submittedCount / state.memberCount) * 100)
    : 0;

  return (
    <div className="space-y-6">
      <section className="space-y-4 rounded-lg border border-border bg-card p-4 md:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="text-base font-semibold">
            {day.isAttendanceDay
              ? `Week ${state.nextAttendanceNumber} attendance & reflection`
              : 'Weekly attendance'}
          </h2>
          <Badge
            variant={todayStatus === 'published' ? 'secondary' : 'outline'}
          >
            {day.dayKind === 'break'
              ? 'Paused for break'
              : !day.isAttendanceDay
                ? 'Not attendance day'
                : todayStatus === 'published'
                  ? 'Published'
                  : todayStatus === 'sending'
                    ? 'Sending…'
                    : todayStatus === 'failed'
                      ? 'Failed'
                      : 'Not posted'}
          </Badge>
        </div>

        <p className="text-sm text-muted-foreground">
          {day.dayKind === 'break'
            ? `Break${day.breakTitle ? `: ${day.breakTitle}` : ''}. No attendance post this week.`
            : !day.isAttendanceDay
              ? data.nextDay?.kind === 'attendance'
                ? `Next attendance day: ${formatDateKey(data.nextDay.dateKey, 'weekday')}.`
                : 'Attendance is posted on the weekly attendance day.'
              : state.todayWeek?.publishedAt
                ? `Published to Telegram at ${new Intl.DateTimeFormat('en', { hour: 'numeric', minute: '2-digit' }).format(state.todayWeek.publishedAt)}.`
                : todayStatus === 'failed'
                  ? 'The last post failed. Please retry.'
                  : 'Edit the prepared message and send it to the group’s Telegram.'}
        </p>

        {!group.archived && todayStatus === 'sending' && state.unpostedWeek ? (
          <AttendanceStuckRecovery
            paceGroupId={group.id}
            weekId={state.unpostedWeek.id}
          />
        ) : !group.archived &&
          state.canSendReminder &&
          todayStatus !== 'published' &&
          todayStatus !== 'sending' ? (
          <AttendanceQuickPost
            paceGroupId={group.id}
            attendanceNumber={state.nextAttendanceNumber}
            initialContent={state.defaultReminderHtml}
            isRetry={todayStatus === 'failed'}
            isPublished={false}
            size="default"
          />
        ) : null}
      </section>

      <Tabs defaultValue="this-week" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <TabsList>
            <TabsTrigger value="this-week">
              {week ? `Week ${week.attendanceNumber}` : 'This week'}
            </TabsTrigger>
            <TabsTrigger value="members">Members</TabsTrigger>
            <TabsTrigger value="past-weeks">Past weeks</TabsTrigger>
          </TabsList>

          <AttendanceExportButtons
            groupName={group.name}
            bookTitle={data.book.title}
            selectedWeek={
              week
                ? {
                    attendanceNumber: week.attendanceNumber,
                    attendanceDate: week.attendanceDate,
                  }
                : null
            }
            submissions={state.submissions}
            matrix={data.matrix}
          />
        </div>

        <TabsContent value="this-week" className="space-y-4">
          {orderedWeeks.length > 0 ? (
            <nav aria-label="Attendance weeks" className="flex flex-wrap gap-2">
              {orderedWeeks.map((w) => (
                <Button
                  key={w.id}
                  asChild
                  size="sm"
                  variant={week && w.id === week.id ? 'default' : 'outline'}
                >
                  <Link href={`/admin/g/${group.id}/attendance?week=${w.id}`}>
                    Week {w.attendanceNumber}
                  </Link>
                </Button>
              ))}
            </nav>
          ) : null}

          {week ? (
            <section className="space-y-4">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-xl font-semibold">
                      Week {week.attendanceNumber} submissions
                      {data.scope === 'assigned' ? ' · your members' : ''}
                    </h2>
                    <Badge variant={isWeekClosed ? 'outline' : 'secondary'}>
                      {isWeekClosed ? 'Closed' : 'Open'}
                    </Badge>
                  </div>
                  <p className="mt-2 text-sm text-muted-foreground">
                    Posted {formatDateKey(week.attendanceDate, 'weekday')}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-4">
                  <p className="text-sm font-medium">
                    {state.submittedCount} of {state.memberCount} · {pct}%
                  </p>
                  {!isWeekClosed && !group.archived ? (
                    <AttendanceCloseWeekButton
                      paceGroupId={group.id}
                      weekId={week.id}
                    />
                  ) : null}
                </div>
              </div>
              <Progress aria-label="Reflections submitted" value={pct} />
              <ul className="divide-y divide-border border-y border-border">
                {state.submissions.map((m) => (
                  <li
                    key={m.id}
                    className="flex flex-wrap items-center gap-4 py-4"
                  >
                    {m.submitted ? (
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
                    <Link
                      href={`/admin/g/${group.id}/members/${m.id}`}
                      className="min-w-0 flex-1 truncate text-sm font-medium hover:underline"
                    >
                      {m.name}
                    </Link>
                    {!m.submitted && m.hasLatePermission ? (
                      <Badge variant="secondary">Late permitted</Badge>
                    ) : null}
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {m.submittedAt
                        ? new Intl.DateTimeFormat('en', {
                            weekday: 'short',
                            hour: 'numeric',
                            minute: '2-digit',
                          }).format(m.submittedAt)
                        : 'Not yet'}
                    </span>
                    {!m.submitted && isWeekClosed && !group.archived ? (
                      <AttendanceLatePermissionButton
                        paceGroupId={group.id}
                        weekId={week.id}
                        profileId={m.id}
                        hasLatePermission={m.hasLatePermission}
                      />
                    ) : null}
                  </li>
                ))}
                {state.submissions.length === 0 ? (
                  <li className="py-6 text-sm text-muted-foreground">
                    {data.scope === 'assigned'
                      ? 'No members are assigned to you in this group yet.'
                      : 'No active members in this group.'}
                  </li>
                ) : null}
              </ul>
            </section>
          ) : (
            <p className="rounded-lg border border-dashed border-border p-6 text-sm text-muted-foreground">
              No attendance has been posted for this book yet.
            </p>
          )}
        </TabsContent>

        <TabsContent value="members" className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <h2 className="text-xl font-semibold">
              {data.scope === 'assigned' ? 'Your members' : 'Member'} attendance
              · {data.book.title}
            </h2>
            <p className="text-sm text-muted-foreground">
              {data.memberAttendance.weeksCounted === 0
                ? 'Counts start after the first week'
                : `${data.memberAttendance.rate ?? 0}% over ${data.memberAttendance.weeksCounted} week${data.memberAttendance.weeksCounted === 1 ? '' : 's'}`}
            </p>
          </div>
          <ul className="divide-y divide-border border-y border-border">
            {[...data.memberAttendance.stats]
              .sort(
                (a, b) =>
                  b.missedInARow - a.missedInARow ||
                  a.name.localeCompare(b.name),
              )
              .map((m) => (
                <li key={m.id} className="flex items-center gap-4 py-4">
                  <span className="min-w-0 flex-1">
                    <Link
                      href={`/admin/g/${group.id}/members/${m.id}`}
                      className="block truncate text-sm font-medium hover:underline"
                    >
                      {m.name}
                    </Link>
                    <span className="mt-2 block text-xs text-muted-foreground">
                      {m.weeks === 0
                        ? 'No finished weeks yet'
                        : m.needsFollowUp
                          ? m.missedInARow > 1
                            ? `Missed the last ${m.missedInARow} weeks`
                            : 'Missed the latest week'
                          : 'Attended the latest week'}
                    </span>
                  </span>
                  {m.needsFollowUp ? (
                    <Badge variant="outline">Follow up</Badge>
                  ) : null}
                  <span className="w-12 shrink-0 text-right text-sm font-medium">
                    {m.attended}/{m.weeks}
                  </span>
                </li>
              ))}
          </ul>
        </TabsContent>

        <TabsContent value="past-weeks" className="space-y-4">
          <h2 className="text-xl font-semibold">
            Past weeks · {data.book.title}
          </h2>
          {data.history.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border p-6 text-sm text-muted-foreground">
              No attendance has been posted for this book yet.
            </p>
          ) : (
            <ul className="divide-y divide-border border-y border-border">
              {data.history.map((w) => (
                <li
                  key={w.id}
                  className="flex flex-wrap items-center gap-4 py-4"
                >
                  <Link
                    href={`/admin/g/${group.id}/attendance?week=${w.id}`}
                    className="w-20 shrink-0 text-sm font-semibold hover:underline"
                  >
                    Week {w.attendanceNumber}
                  </Link>
                  <span className="min-w-0 flex-1 text-sm text-muted-foreground">
                    {formatDateKey(w.attendanceDate)}
                  </span>
                  {w.status === 'published' ? (
                    <span className="text-sm font-medium">
                      {w.submittedCount}/{w.memberCount}
                    </span>
                  ) : (
                    <Badge variant="outline">
                      {w.status === 'failed'
                        ? 'Failed'
                        : w.status === 'sending'
                          ? 'Sending…'
                          : 'Draft'}
                    </Badge>
                  )}
                </li>
              ))}
            </ul>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
