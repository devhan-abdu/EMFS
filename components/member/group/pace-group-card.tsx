import Link from 'next/link';
import { BookOpen, Calendar, ShieldCheck, Users } from 'lucide-react';

import { BookCoverThumb } from '@/components/catalog/book-cover-thumb';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

function formatPaceRange(minPages: number, maxPages: number): string {
  return minPages === maxPages
    ? `${maxPages} pages / day`
    : `${minPages}–${maxPages} pages / day`;
}

function formatDateDisplay(value: Date | string): string {
  const d = typeof value === 'string' ? new Date(`${value}T00:00:00Z`) : value;
  if (Number.isNaN(d.getTime())) return String(value);
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(d);
}

export function PaceGroupCard({
  batchName,
  batchStartDate,
  readingDaysPerWeek,
  paceGroupName,
  minPages,
  maxPages,
  joinedAt,
  assignedAdminName,
  activeBook,
}: {
  batchName: string;
  batchStartDate: string | null;
  readingDaysPerWeek: number;
  paceGroupName: string;
  minPages: number;
  maxPages: number;
  joinedAt: Date;
  assignedAdminName: string | null;
  activeBook: {
    id: string;
    title: string;
    author: string | null;
    coverUrl: string | null;
    pageCount: number | null;
  } | null;
}) {
  return (
    <div className="space-y-6">
      <Card className="card-soft">
        <CardHeader className="border-b border-border pb-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-2xl font-semibold">
              {paceGroupName}
            </CardTitle>
            <Badge
              variant="outline"
              className="border-teal/40 bg-teal/15 text-xs font-medium text-teal-foreground"
            >
              {formatPaceRange(minPages, maxPages)}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">{batchName}</p>
        </CardHeader>

        <CardContent className="grid gap-6 p-6 sm:grid-cols-2">
          <div className="flex items-start gap-4">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-surface-container text-primary">
              <Calendar className="size-4" />
            </div>
            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground">
                Reading schedule
              </p>
              <p className="text-sm font-medium text-foreground">
                {readingDaysPerWeek} {readingDaysPerWeek === 1 ? 'day' : 'days'}{' '}
                per week
              </p>
              <p className="text-xs text-muted-foreground">
                {batchStartDate
                  ? `Batch started ${formatDateDisplay(batchStartDate)}`
                  : 'Start date to be announced'}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-4">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-surface-container text-primary">
              <Users className="size-4" />
            </div>
            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground">
                Group membership
              </p>
              <p className="text-sm font-medium text-foreground">
                Active member
              </p>
              <p className="text-xs text-muted-foreground">
                Joined {formatDateDisplay(joinedAt)}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-4 sm:col-span-2">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-surface-container text-primary">
              <ShieldCheck className="size-4" />
            </div>
            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground">
                Assigned pace admin
              </p>
              <p className="text-sm font-medium text-foreground">
                {assignedAdminName ?? 'Managed by your pace group admins'}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="card-soft">
        <CardHeader className="pb-4">
          <CardTitle className="flex items-center gap-2 text-lg font-semibold">
            <BookOpen className="size-4 text-primary" />
            Current book
          </CardTitle>
        </CardHeader>
        <CardContent className="p-6 pt-0">
          {activeBook ? (
            <Link
              href={`/me/books/${activeBook.id}`}
              className="flex items-center gap-4 rounded-xl border border-border bg-surface-2 p-4 transition-colors hover:bg-surface-container"
            >
              <BookCoverThumb
                coverUrl={activeBook.coverUrl}
                title={activeBook.title}
                seed={activeBook.id}
                sizes="48px"
                className="h-20 w-14 rounded-lg"
              />
              <div className="min-w-0 flex-1 space-y-2">
                <p className="truncate font-semibold text-foreground">
                  {activeBook.title}
                </p>
                {activeBook.author ? (
                  <p className="truncate text-xs text-muted-foreground">
                    by {activeBook.author}
                  </p>
                ) : null}
                {activeBook.pageCount ? (
                  <p className="text-xs text-muted-foreground">
                    {activeBook.pageCount} pages
                  </p>
                ) : null}
              </div>
            </Link>
          ) : (
            <p className="text-sm text-muted-foreground">
              No active book is assigned to your group yet.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
