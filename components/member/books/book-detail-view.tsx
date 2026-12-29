import Link from 'next/link';
import { ArrowLeft, BookOpen, Check, Clock } from 'lucide-react';

import type {
  MemberBookTaskEntry,
  MemberBookshelfItem,
} from '@/lib/services/progress/member-books';
import { BookCoverThumb } from '@/components/catalog/book-cover-thumb';
import { BookStatusBadge } from '@/components/member/books/book-shelf-card';
import { EmptyState } from '@/components/shared/page-layout';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';

export function BookDetailView({
  batchName,
  paceGroupName,
  book,
  tasks,
}: {
  batchName: string;
  paceGroupName: string;
  book: MemberBookshelfItem;
  tasks: MemberBookTaskEntry[];
}) {
  return (
    <div className="space-y-8">
      <div className="space-y-4">
        <Button asChild variant="ghost" size="sm" className="gap-2">
          <Link href="/me/books">
            <ArrowLeft className="size-4" />
            Back to shelf
          </Link>
        </Button>

        <Card className="card-soft">
          <CardContent className="flex flex-col gap-6 p-6 sm:flex-row sm:items-start">
            <BookCoverThumb
              coverUrl={book.coverUrl}
              title={book.title}
              seed={book.id}
              sizes="112px"
              className="h-40 w-28 rounded-xl"
            />

            <div className="min-w-0 flex-1 space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <BookStatusBadge status={book.status} />
                <span className="text-xs font-medium text-muted-foreground">
                  {batchName} · {paceGroupName} · Book {book.sequenceOrder}
                </span>
              </div>

              <div className="space-y-2">
                <h1 className="text-3xl font-semibold text-foreground">
                  {book.title}
                </h1>
                {book.author ? (
                  <p className="text-sm text-muted-foreground">
                    by {book.author}
                  </p>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
                <span className="inline-flex items-center gap-2">
                  <BookOpen className="size-4 text-primary" />
                  {book.totalPages
                    ? `${book.totalPages} total pages`
                    : 'Total pages not set'}
                </span>
                <span>
                  {book.completedTasks} of {book.publishedTasks} published days
                  read
                </span>
              </div>

              {book.percentComplete !== null ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>
                      {book.totalPages
                        ? `${book.pagesRead} of ${book.totalPages} pages read`
                        : `${book.completedTasks} completed`}
                    </span>
                    <span className="font-semibold tabular-nums text-foreground">
                      {book.percentComplete}%
                    </span>
                  </div>
                  <Progress value={book.percentComplete} className="h-2" />
                </div>
              ) : null}
            </div>
          </CardContent>
        </Card>
      </div>

      <section className="space-y-4">
        <h2 className="text-xl font-semibold text-foreground">
          About this book
        </h2>
        <Card className="card-soft">
          <CardContent className="p-6">
            {book.summary ? (
              <p className="whitespace-pre-line text-sm leading-relaxed text-foreground">
                {book.summary}
              </p>
            ) : (
              <p className="text-sm text-muted-foreground">
                No description has been added for this book yet.
              </p>
            )}
          </CardContent>
        </Card>
      </section>

      <section className="space-y-4">
        <h2 className="text-xl font-semibold text-foreground">
          Your reading days
        </h2>
        {tasks.length === 0 ? (
          <EmptyState
            title="No published reading days yet"
            description="Daily page assignments for this book will appear here as your pace admin publishes them."
          />
        ) : (
          <Card className="card-soft p-0">
            <CardHeader className="border-b border-border px-6 py-4">
              <CardTitle className="text-base font-semibold">
                Published tasks ({tasks.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="divide-y divide-border p-0">
              {tasks.map((task) => (
                <div
                  key={task.taskId}
                  className="flex flex-wrap items-center justify-between gap-4 px-6 py-4"
                >
                  <div className="space-y-2">
                    <p className="font-medium text-foreground">
                      Day {task.batchDayNumber} · {task.scheduledDate}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Pages {task.startPage}–{task.endPage}
                    </p>
                  </div>
                  {task.isCompleted ? (
                    <span className="inline-flex items-center gap-2 rounded-full bg-teal/15 px-4 py-2 text-xs font-medium text-teal-foreground">
                      <Check className="size-4" />
                      Read
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-2 rounded-full bg-muted px-4 py-2 text-xs font-medium text-muted-foreground">
                      <Clock className="size-4" />
                      Not marked
                    </span>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>
        )}
      </section>
    </div>
  );
}
