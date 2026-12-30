import Link from 'next/link';
import { ArrowRight, CheckCircle2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import type { PaceOverviewData } from '@/lib/services/curriculum/pace-overview';

function initials(name: string) {
  return name
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

export function PaceAttendanceCard({
  data,
  attendanceUrl,
}: {
  data: PaceOverviewData;
  attendanceUrl: string;
}) {
  const { memberAttendance: ma } = data;
  const mine = data.scope === 'assigned';
  const list =
    ma.followUp.length > 0
      ? ma.followUp
      : [...ma.stats].sort((a, b) => (b.rate ?? 0) - (a.rate ?? 0));

  return (
    <Card>
      <CardContent className="space-y-4 p-4 md:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">
              {ma.weeksCounted > 0
                ? `Book so far · ${ma.rate ?? 0}% over ${ma.weeksCounted} week${ma.weeksCounted === 1 ? '' : 's'}`
                : 'Attendance'}
            </p>
            <h2 className="mt-2 text-xl font-semibold">
              {mine ? 'Your members' : 'Member follow-up'}
            </h2>
          </div>
          <Button asChild variant="ghost" size="sm">
            <Link href={attendanceUrl}>
              Attendance
              <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        </div>

        <div className="divide-y divide-border border-y border-border">
          {list.slice(0, 6).map((m) => (
            <div key={m.id} className="flex items-center gap-4 py-4">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-semibold text-primary">
                {initials(m.name)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">
                  {m.name}
                </span>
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
              <span
                className="shrink-0 text-sm font-medium"
                aria-label={`Attended ${m.attended} of ${m.weeks} weeks`}
              >
                {m.attended}/{m.weeks}
              </span>
            </div>
          ))}
          {list.length > 6 ? (
            <Link
              href={attendanceUrl}
              className="block py-4 text-sm text-muted-foreground hover:text-foreground"
            >
              +{list.length - 6} more
            </Link>
          ) : null}
          {ma.stats.length === 0 ? (
            <p className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
              <CheckCircle2 aria-hidden="true" className="size-4" />
              {mine
                ? 'No members are assigned to you in this group yet.'
                : 'No active members in this group yet.'}
            </p>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}
