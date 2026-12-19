import { Link } from '@tanstack/react-router';
import {
  ArrowLeft,
  ArrowRight,
  Trophy,
  Check,
  PenLine,
  CalendarDays,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { BookCover } from '@/components/workspace/library';
import { useAdminStore } from '@/lib/curriculum/admin-store';
import { useMember, memberBooks } from '@/lib/member/store';
import { MemberHeading, SectionHeading, ReflectionEntry } from './shared';
import { ReflectionEditor } from './reflection-editor';
export function MemberBookDetail({ bookId }: { bookId: string }) {
  const { books } = useAdminStore();
  const { reflections, readToday, examResults } = useMember();
  const book = books.find((item) => item.id === bookId);
  const record = memberBooks.find((item) => item.bookId === bookId);
  if (!book || !record)
    return (
      <MemberHeading
        eyebrow="Personal library"
        title="Book not in your library"
      />
    );
  const journal = reflections.filter((item) => item.bookId === bookId);
  const result = examResults[bookId];
  const pages =
    record.pagesRead + (record.status === 'reading' && readToday ? 10 : 0);
  return (
    <>
      <Button
        asChild
        variant="link"
        className="mb-5 h-auto p-0 text-xs text-muted-foreground"
      >
        <Link to="/member-workspace/books">
          <ArrowLeft />
          My library
        </Link>
      </Button>
      <MemberHeading
        eyebrow={
          record.status === 'completed' ? 'Finished book' : 'Currently reading'
        }
        title={book.title}
      />
      <div className="mb-9 grid gap-7 border-y border-border py-7 sm:grid-cols-[144px_1fr]">
        <BookCover book={book} />
        <div>
          <p className="text-sm text-muted-foreground">{book.author}</p>
          <p className="mt-2 text-xs text-muted-foreground">
            {record.total} pages · English / Amharic
          </p>
          <div className="mt-6 flex justify-between text-sm">
            <span>{pages} pages read</span>
            <span>{Math.round((pages / record.total) * 100)}%</span>
          </div>
          <progress
            aria-label="My book progress"
            className="reading-progress mt-3 w-full"
            value={pages}
            max={record.total}
          />
          <div className="mt-5 flex flex-wrap gap-3">
            <ReflectionEditor bookId={bookId} />
            {record.status === 'reading' ? (
              <Button asChild variant="outline">
                <Link to="/member-workspace/today">
                  Continue reading
                  <ArrowRight />
                </Link>
              </Button>
            ) : (
              <Button asChild variant="outline">
                <Link
                  to="/member-workspace/books/$bookId/exam"
                  params={{ bookId }}
                >
                  <Trophy />
                  {result !== undefined ? 'View exam result' : 'Take book exam'}
                </Link>
              </Button>
            )}
          </div>
        </div>
      </div>
      <SectionHeading title="My book marks" />
      <div className="mb-3 grid grid-cols-2 gap-y-6 border-y border-border py-6 sm:grid-cols-4">
        {[
          {
            label: 'Weekly reflections',
            value: `${record.weekly}%`,
            icon: PenLine,
          },
          {
            label: 'Final exam',
            value: result !== undefined ? `${result}%` : 'Pending',
            icon: Trophy,
          },
          {
            label: 'Live reviews',
            value: `${record.reviews} attended`,
            icon: CalendarDays,
          },
          { label: 'Overall / 100', value: 'Not set', icon: Check },
        ].map((item) => (
          <div key={item.label}>
            <p className="flex items-center gap-2 text-[10px] text-muted-foreground">
              <item.icon className="size-3" />
              {item.label}
            </p>
            <p className="mt-3 text-lg font-semibold">{item.value}</p>
          </div>
        ))}
      </div>
      <p className="mb-9 text-xs text-muted-foreground">
        Overall marks follow your batch or pace admin's weighting settings. No
        weighting has been set in this preview.
      </p>
      <SectionHeading
        title="My reflections on this book"
        action={
          <span className="text-xs text-muted-foreground">
            {journal.length} journal entries
          </span>
        }
      />
      <div className="border-t border-border">
        {journal.map((reflection) => (
          <ReflectionEntry key={reflection.id} reflection={reflection} />
        ))}
        {!journal.length && (
          <p className="py-8 text-sm text-muted-foreground">
            Your first reflection is waiting to be written.
          </p>
        )}
      </div>
    </>
  );
}
