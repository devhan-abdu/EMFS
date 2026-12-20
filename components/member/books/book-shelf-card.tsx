import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { cva } from 'class-variance-authority';

import type {
  MemberBookShelfStatus,
  MemberBookshelfItem,
} from '@/lib/services/progress/member-books';
import { BookCoverThumb } from '@/components/catalog/book-cover-thumb';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';

const statusBadgeVariants = cva('border text-xs font-medium', {
  variants: {
    status: {
      active: 'border-primary/20 bg-primary/10 text-primary',
      completed: 'border-teal/40 bg-teal/15 text-teal-foreground',
      upcoming: 'border-border bg-muted text-muted-foreground',
    },
  },
  defaultVariants: {
    status: 'upcoming',
  },
});

const STATUS_LABELS: Record<MemberBookShelfStatus, string> = {
  active: 'Reading now',
  completed: 'Completed',
  upcoming: 'Upcoming',
};

export function BookStatusBadge({ status }: { status: MemberBookShelfStatus }) {
  return (
    <Badge variant="outline" className={statusBadgeVariants({ status })}>
      {STATUS_LABELS[status]}
    </Badge>
  );
}

export function BookShelfCard({
  book,
  highlighted = false,
}: {
  book: MemberBookshelfItem;
  highlighted?: boolean;
}) {
  return (
    <Link
      href={`/me/books/${book.id}`}
      className="block rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Card
        className={
          highlighted
            ? 'card-soft border-primary/20 transition-colors hover:bg-surface-2'
            : 'card-soft transition-colors hover:bg-surface-2'
        }
      >
        <CardContent className="flex items-start gap-4 p-4 sm:p-6">
          <BookCoverThumb
            coverUrl={book.coverUrl}
            title={book.title}
            seed={book.id}
            sizes={highlighted ? '64px' : '48px'}
            className={
              highlighted ? 'h-24 w-16 rounded-lg' : 'h-20 w-14 rounded-lg'
            }
          />

          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-muted-foreground">
                Book {book.sequenceOrder}
              </span>
              <BookStatusBadge status={book.status} />
            </div>

            <div className="space-y-2">
              <h3 className="truncate text-base font-semibold text-foreground">
                {book.title}
              </h3>
              {book.author ? (
                <p className="truncate text-sm text-muted-foreground">
                  {book.author}
                </p>
              ) : null}
            </div>

            {book.status !== 'upcoming' || book.publishedTasks > 0 ? (
              <div className="space-y-2 pt-2">
                <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span>
                    {book.totalPages
                      ? `${book.pagesRead} / ${book.totalPages} pages`
                      : `${book.completedTasks} / ${book.publishedTasks} days`}
                  </span>
                  {book.percentComplete !== null ? (
                    <span className="font-medium tabular-nums text-foreground">
                      {book.percentComplete}%
                    </span>
                  ) : null}
                </div>
                {book.percentComplete !== null ? (
                  <Progress value={book.percentComplete} className="h-2" />
                ) : null}
              </div>
            ) : book.totalPages ? (
              <p className="text-xs text-muted-foreground">
                {book.totalPages} pages
              </p>
            ) : null}
          </div>

          <ChevronRight className="mt-2 size-4 shrink-0 text-muted-foreground" />
        </CardContent>
      </Card>
    </Link>
  );
}
