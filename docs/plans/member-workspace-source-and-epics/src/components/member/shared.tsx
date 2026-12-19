import { Link } from '@tanstack/react-router';
import { Check, LockKeyhole, Send, CalendarClock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { BookCover } from '@/components/workspace/library';
import { useAdminStore } from '@/lib/curriculum/admin-store';
import { useMember, memberBooks } from '@/lib/member/store';
import type { MemberReflection } from '@/lib/member/rules';
export function MemberHeading({
  title,
  eyebrow,
  action,
}: {
  title: string;
  eyebrow: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="mb-2 text-[10px] font-semibold uppercase text-muted-foreground">
          {eyebrow}
        </p>
        <h1 className="font-display text-3xl font-semibold">{title}</h1>
      </div>
      {action}
    </div>
  );
}
export function SectionHeading({
  title,
  action,
}: {
  title: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-5 flex items-center justify-between gap-3">
      <h2 className="font-display text-xl font-semibold">{title}</h2>
      {action}
    </div>
  );
}
export function BookRows() {
  const { books } = useAdminStore();
  const { readToday, examResults } = useMember();
  return (
    <div className="divide-y divide-border border-y border-border">
      {memberBooks.map((record) => {
        const book = books.find((item) => item.id === record.bookId);
        if (!book) return null;
        return (
          <Link
            key={book.id}
            to="/member-workspace/books/$bookId"
            params={{ bookId: book.id }}
            className="flex items-center gap-4 py-4 hover:bg-muted/40"
          >
            <BookCover book={book} small />
            <div className="min-w-0 flex-1">
              <h3 className="font-sans text-sm font-semibold">{book.title}</h3>
              <p className="mt-1 text-xs text-muted-foreground">
                {record.status === 'completed'
                  ? 'Finished'
                  : `${record.pagesRead + (readToday ? 10 : 0)} / ${record.total} pages`}
              </p>
            </div>
            <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
              {record.status === 'completed' ? (
                <Check className="size-3 text-teal-foreground" />
              ) : null}
              {examResults[book.id] !== undefined
                ? `${examResults[book.id]}% exam`
                : record.status === 'completed'
                  ? 'Exam ready'
                  : 'Reading'}
            </span>
          </Link>
        );
      })}
    </div>
  );
}
export function ReflectionEntry({
  reflection,
}: {
  reflection: MemberReflection;
}) {
  const { books } = useAdminStore();
  return (
    <article className="border-b border-border py-5">
      <div className="mb-2 flex flex-wrap items-center gap-3 text-[10px] text-muted-foreground">
        <span>{reflection.date}</span>
        <span className="flex items-center gap-1">
          {reflection.visibility === 'private' ? (
            <LockKeyhole className="size-3" />
          ) : (
            <Send className="size-3" />
          )}
          {reflection.visibility === 'private' ? 'Only me' : 'Public'}
        </span>
        {reflection.week && <span>Weekly reflection</span>}
        {reflection.scheduledFor && (
          <span className="flex items-center gap-1 text-teal-foreground">
            <CalendarClock className="size-3" />
            Sharing preview · {reflection.scheduledFor.replace('T', ' ')}
          </span>
        )}
      </div>
      <h3 className="font-sans text-sm font-semibold">{reflection.title}</h3>
      <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-muted-foreground">
        {reflection.text}
      </p>
      <Button
        asChild
        variant="link"
        className="mt-2 h-auto p-0 text-xs text-teal-foreground"
      >
        <Link
          to="/member-workspace/books/$bookId"
          params={{ bookId: reflection.bookId }}
        >
          {books.find((book) => book.id === reflection.bookId)?.title ?? 'Book'}
        </Link>
      </Button>
    </article>
  );
}
