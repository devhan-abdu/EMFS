import Link from 'next/link';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import type { PaceOverviewData } from '@/lib/services/curriculum/pace-overview';

export function PaceBookCard({
  data,
  taskUrl,
  progressUrl,
}: {
  data: PaceOverviewData;
  taskUrl: string;
  progressUrl: string;
}) {
  const { book, runway } = data;

  return (
    <Card>
      <CardContent className="space-y-4 p-4 md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">
              Current book
            </p>
            <h2 className="mt-2 text-xl font-semibold">{book.title}</h2>
            {book.author ? (
              <p className="mt-2 text-sm text-muted-foreground">
                {book.author}
              </p>
            ) : null}
          </div>
          <Badge variant="outline">
            {runway.phase === 'completed'
              ? 'Completed'
              : `Step ${data.currentStep}`}
          </Badge>
        </div>

        {runway.pageCount ? (
          <div>
            <Progress
              aria-label="Book reading progress"
              value={runway.progressPercent}
            />
            <div className="mt-2 flex justify-between text-xs text-muted-foreground">
              <span>{data.cursor.toLocaleString()} pages published</span>
              <span>{runway.pageCount.toLocaleString()} total</span>
            </div>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            Add the book&apos;s page count to show pacing progress.
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href={taskUrl}>Task workspace</Link>
          </Button>
          <Button asChild variant="ghost" size="sm">
            <Link href={progressUrl}>Group progress</Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
