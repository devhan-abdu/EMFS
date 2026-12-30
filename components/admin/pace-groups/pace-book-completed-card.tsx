import Image from 'next/image';
import { AlertTriangle, BookOpen, Sparkles } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import type { PaceOverviewData } from '@/lib/services/curriculum/pace-overview';

export function PaceBookCompletedCard({ data }: { data: PaceOverviewData }) {
  const { book, runway, memberAttendance } = data;
  const stepsCompleted = Math.max(0, data.currentStep - 1);

  return (
    <Card className="border-primary/30 bg-accent/20">
      <CardContent className="space-y-4 p-4 md:p-6">
        <div className="flex flex-wrap items-start gap-4">
          {book.coverUrl ? (
            <div className="relative h-24 w-16 shrink-0 overflow-hidden rounded-md border border-border bg-card">
              <Image
                src={book.coverUrl}
                alt={`${book.title} cover`}
                fill
                sizes="64px"
                className="object-cover"
              />
            </div>
          ) : (
            <span className="flex size-16 shrink-0 items-center justify-center rounded-lg bg-accent text-primary">
              <BookOpen aria-hidden="true" className="size-6" />
            </span>
          )}

          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-primary">
                <Sparkles aria-hidden="true" className="size-4" />
                Book completed
              </p>
              <Badge variant="secondary">Celebration</Badge>
            </div>
            <h2 className="text-xl font-semibold">{book.title}</h2>
            {book.author ? (
              <p className="text-sm text-muted-foreground">{book.author}</p>
            ) : null}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-4 rounded-lg border border-border bg-card p-4">
          <div>
            <p className="text-xs text-muted-foreground">Pages published</p>
            <p className="mt-2 text-lg font-semibold">
              {data.cursor.toLocaleString()}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Steps completed</p>
            <p className="mt-2 text-lg font-semibold">{stepsCompleted}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Attendance</p>
            <p className="mt-2 text-lg font-semibold">
              {memberAttendance.rate !== null
                ? `${memberAttendance.rate}%`
                : `${memberAttendance.weeksCounted} wks`}
            </p>
          </div>
        </div>

        {runway.nextBook ? (
          <div className="space-y-2 rounded-lg border border-border bg-card p-4">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">
              Next book in catalog
            </p>
            <p className="text-base font-semibold">{runway.nextBook.title}</p>
            <p className="text-xs text-muted-foreground">
              {[
                runway.nextBook.author,
                runway.nextBook.pageCount
                  ? `${runway.nextBook.pageCount.toLocaleString()} pages`
                  : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
            {runway.nextBook.summary ? (
              <p className="line-clamp-2 text-sm text-muted-foreground">
                {runway.nextBook.summary}
              </p>
            ) : null}
          </div>
        ) : (
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            <AlertTriangle
              aria-hidden="true"
              className="size-4 shrink-0 text-destructive"
            />
            All pages of {book.title} are published. No next book is in the
            catalog yet — ask a batch admin to add the next book.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
