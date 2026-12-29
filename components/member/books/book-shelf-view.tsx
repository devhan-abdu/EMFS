import type { MemberBookshelfItem } from '@/lib/services/progress/member-books';
import { BookShelfCard } from '@/components/member/books/book-shelf-card';
import { EmptyState, PageHeader } from '@/components/shared/page-layout';

export function BookShelfView({
  batchName,
  paceGroupName,
  active,
  completed,
  upcoming,
}: {
  batchName: string;
  paceGroupName: string;
  active: MemberBookshelfItem | null;
  completed: MemberBookshelfItem[];
  upcoming: MemberBookshelfItem[];
}) {
  const isEmpty = !active && completed.length === 0 && upcoming.length === 0;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={`${batchName} · ${paceGroupName}`}
        title="Library & shelf"
        description="Follow your group's reading sequence across active, completed, and upcoming books."
      />

      {isEmpty ? (
        <EmptyState
          title="No books on the shelf yet"
          description="Once your curriculum catalog has books assigned, they will appear here in reading order."
        />
      ) : (
        <>
          <section className="space-y-4">
            <h2 className="text-xl font-semibold text-foreground">
              Currently reading
            </h2>
            {active ? (
              <BookShelfCard book={active} highlighted />
            ) : (
              <EmptyState
                title="No active book right now"
                description="Your pace group does not have an active book assigned yet."
              />
            )}
          </section>

          {completed.length > 0 ? (
            <section className="space-y-4">
              <h2 className="text-xl font-semibold text-foreground">
                Completed
              </h2>
              <div className="grid gap-4 sm:grid-cols-2">
                {completed.map((book) => (
                  <BookShelfCard key={book.id} book={book} />
                ))}
              </div>
            </section>
          ) : null}

          {upcoming.length > 0 ? (
            <section className="space-y-4">
              <h2 className="text-xl font-semibold text-foreground">
                Upcoming
              </h2>
              <div className="grid gap-4 sm:grid-cols-2">
                {upcoming.map((book) => (
                  <BookShelfCard key={book.id} book={book} />
                ))}
              </div>
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}
