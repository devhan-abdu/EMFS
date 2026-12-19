import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { ArrowUpRight, Search, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { BookCover } from '@/components/workspace/library';
import { useAdminStore } from '@/lib/curriculum/admin-store';
import { useMember, memberBooks } from '@/lib/member/store';
import { MemberHeading } from './shared';
export function MemberLibrary() {
  const { books } = useAdminStore();
  const { readToday, examResults } = useMember();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const list = memberBooks.filter((record) => {
    const book = books.find((item) => item.id === record.bookId);
    return (
      book &&
      (filter === 'all' || record.status === filter) &&
      `${book.title} ${book.author}`.toLowerCase().includes(query.toLowerCase())
    );
  });
  return (
    <>
      <MemberHeading
        eyebrow="Every book, every lesson"
        title="My digital library"
        action={
          <span className="text-xs text-muted-foreground">
            3 books · 2 finished · 1 in progress
          </span>
        }
      />
      <div className="mb-7 flex flex-wrap items-center justify-between gap-4">
        <div className="flex gap-1">
          {[
            { id: 'all', label: 'All books' },
            { id: 'reading', label: 'Reading' },
            { id: 'completed', label: 'Finished' },
          ].map((item) => (
            <Button
              key={item.id}
              size="sm"
              aria-pressed={filter === item.id}
              variant={filter === item.id ? 'secondary' : 'ghost'}
              onClick={() => setFilter(item.id)}
            >
              {item.label}
            </Button>
          ))}
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="absolute left-3 top-3 size-4 text-muted-foreground" />
          <Input
            className="pl-9"
            aria-label="Search my library"
            placeholder="Search your books…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
      </div>
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {list.map((record) => {
          const book = books.find((item) => item.id === record.bookId);
          if (!book) return null;
          return (
            <Link
              key={book.id}
              to="/member-workspace/books/$bookId"
              params={{ bookId: book.id }}
              className="group overflow-hidden rounded-lg border border-border bg-surface"
            >
              <div className="flex h-64 items-center justify-center border-b border-border bg-surface-container">
                <BookCover book={book} />
              </div>
              <div className="p-5">
                <div className="mb-3 flex items-center justify-between text-[10px] text-muted-foreground">
                  <span className="flex items-center gap-1">
                    {record.status === 'completed' && (
                      <Check className="size-3" />
                    )}
                    {record.status === 'completed'
                      ? 'Finished'
                      : 'Currently reading'}
                  </span>
                  <ArrowUpRight className="size-4" />
                </div>
                <h2 className="font-display text-xl font-semibold">
                  {book.title}
                </h2>
                <p className="mt-2 text-xs text-muted-foreground">
                  {book.author}
                </p>
                <progress
                  aria-label={`${book.title} reading progress`}
                  className="reading-progress mt-5 w-full"
                  value={
                    record.pagesRead +
                    (record.status === 'reading' && readToday ? 10 : 0)
                  }
                  max={record.total}
                />
                <div className="mt-3 flex justify-between text-[11px] text-muted-foreground">
                  <span>
                    {record.total} pages · {record.reflections} reflections
                  </span>
                  <span>
                    {examResults[book.id] !== undefined
                      ? `${examResults[book.id]}% exam`
                      : record.status === 'completed'
                        ? 'Exam ready'
                        : 'In progress'}
                  </span>
                </div>
              </div>
            </Link>
          );
        })}
      </div>
      {!list.length && (
        <p className="py-12 text-center text-sm text-muted-foreground">
          No books match your search.
        </p>
      )}
    </>
  );
}
