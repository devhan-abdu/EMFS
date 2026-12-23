'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ChevronLeft,
  ChevronRight,
  LockKeyhole,
  PenLine,
  Send,
} from 'lucide-react';

import { sanitizeTelegramHtml } from '@/lib/curriculum/sanitize-telegram-html';
import type {
  MemberReflectionBookOption,
  MemberReflectionHistoryResult,
} from '@/lib/services/reflections';
import { EmptyState, PageHeader } from '@/components/shared/page-layout';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

interface ReflectionHistoryProps {
  batchName: string;
  paceGroupName: string;
  history: MemberReflectionHistoryResult;
  books: MemberReflectionBookOption[];
  activeVisibility: 'all' | 'private' | 'public';
  activeBookId?: string;
}

function buildReflectionsUrl(params: {
  visibility: 'all' | 'private' | 'public';
  bookId?: string;
  page?: number;
}) {
  const search = new URLSearchParams();
  if (params.visibility !== 'all') {
    search.set('visibility', params.visibility);
  }
  if (params.bookId) {
    search.set('bookId', params.bookId);
  }
  if (params.page && params.page > 1) {
    search.set('page', String(params.page));
  }
  const qs = search.toString();
  return qs ? `/me/reflections?${qs}` : '/me/reflections';
}

function formatReflectionDate(value: Date | string) {
  const date = typeof value === 'string' ? new Date(value) : value;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
}

export function ReflectionHistory({
  batchName,
  paceGroupName,
  history,
  books,
  activeVisibility,
  activeBookId,
}: ReflectionHistoryProps) {
  const router = useRouter();

  return (
    <div className="space-y-8 pb-8">
      <PageHeader
        eyebrow={`${batchName} · ${paceGroupName}`}
        title="Reflections"
        description="Your personal reading journal and saved reflections. Private reflections are visible only to you."
        actions={
          <Button asChild className="min-h-11">
            <Link href="/me/reflections/new">
              <PenLine className="size-4" />
              Write reflection
            </Link>
          </Button>
        }
      />

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'all', label: 'All', icon: null },
              { id: 'private', label: 'Private', icon: LockKeyhole },
              { id: 'public', label: 'Public', icon: Send },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const isActive = activeVisibility === item.id;
            return (
              <Button
                key={item.id}
                asChild
                size="sm"
                variant={isActive ? 'secondary' : 'outline'}
                className="min-h-11"
              >
                <Link
                  href={buildReflectionsUrl({
                    visibility: item.id,
                    bookId: activeBookId,
                    page: 1,
                  })}
                  aria-current={isActive ? 'true' : undefined}
                >
                  {Icon ? <Icon className="size-4" /> : null}
                  {item.label}
                </Link>
              </Button>
            );
          })}
        </div>

        <Select
          value={
            activeBookId && books.some((book) => book.id === activeBookId)
              ? activeBookId
              : 'all'
          }
          onValueChange={(value) => {
            router.push(
              buildReflectionsUrl({
                visibility: activeVisibility,
                bookId: !value || value === 'all' ? undefined : value,
                page: 1,
              }),
            );
          }}
        >
          <SelectTrigger
            aria-label="Filter reflections by book"
            className="min-h-11 w-full text-base sm:w-64 md:text-sm"
          >
            <SelectValue placeholder="All books" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All books</SelectItem>
            {books.map((book) => (
              <SelectItem key={book.id} value={book.id}>
                {book.title}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {history.items.length === 0 ? (
        <EmptyState
          title="No reflections yet"
          description={
            activeVisibility !== 'all' || activeBookId
              ? 'No reflections match the selected filters.'
              : 'Write your first reading reflection to keep track of what stood out to you.'
          }
          action={
            <Button asChild className="min-h-11">
              <Link href="/me/reflections/new">
                <PenLine className="size-4" />
                Write reflection
              </Link>
            </Button>
          }
        />
      ) : (
        <div className="space-y-4">
          {history.items.map((item) => (
            <Card key={item.id} className="card-soft">
              <CardContent className="space-y-4 p-6">
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <Badge
                    variant="outline"
                    className={
                      item.visibility === 'private'
                        ? 'border-border bg-surface-container text-foreground'
                        : 'border-teal/40 bg-teal/10 text-teal-foreground'
                    }
                  >
                    {item.visibility === 'private' ? (
                      <LockKeyhole className="size-3" />
                    ) : (
                      <Send className="size-3" />
                    )}
                    {item.visibility === 'private' ? 'Only me' : 'Public'}
                  </Badge>

                  {item.source === 'telegram_import' ? (
                    <Badge variant="outline">Imported</Badge>
                  ) : null}

                  <span className="font-medium text-foreground">
                    {item.bookTitle}
                  </span>

                  <span>· {formatReflectionDate(item.postedAt)}</span>
                </div>

                {item.title ? (
                  <h2 className="font-display text-lg font-semibold text-foreground break-words">
                    {item.title}
                  </h2>
                ) : null}

                <div
                  className="whitespace-pre-line text-sm leading-relaxed text-muted-foreground break-words [&_blockquote]:my-2 [&_blockquote]:border-l-2 [&_blockquote]:border-primary/50 [&_blockquote]:pl-4 [&_a]:text-primary [&_a]:underline [&_a]:underline-offset-2 [&_code]:rounded [&_code]:bg-muted [&_code]:px-2 [&_code]:font-mono [&_tg-spoiler]:rounded-sm [&_tg-spoiler]:bg-muted-foreground/30"
                  dangerouslySetInnerHTML={{
                    __html: sanitizeTelegramHtml(item.content),
                  }}
                />
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {history.totalPages > 1 ? (
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border pt-4">
          <p className="text-xs text-muted-foreground">
            Page {history.page} of {history.totalPages} ({history.totalCount}{' '}
            total)
          </p>
          <div className="flex gap-2">
            {history.page > 1 ? (
              <Button asChild variant="outline" size="sm" className="min-h-11">
                <Link
                  href={buildReflectionsUrl({
                    visibility: activeVisibility,
                    bookId: activeBookId,
                    page: history.page - 1,
                  })}
                >
                  <ChevronLeft className="size-4" />
                  Previous
                </Link>
              </Button>
            ) : (
              <Button variant="outline" size="sm" disabled className="min-h-11">
                <ChevronLeft className="size-4" />
                Previous
              </Button>
            )}

            {history.hasMore ? (
              <Button asChild variant="outline" size="sm" className="min-h-11">
                <Link
                  href={buildReflectionsUrl({
                    visibility: activeVisibility,
                    bookId: activeBookId,
                    page: history.page + 1,
                  })}
                >
                  Next
                  <ChevronRight className="size-4" />
                </Link>
              </Button>
            ) : (
              <Button variant="outline" size="sm" disabled className="min-h-11">
                Next
                <ChevronRight className="size-4" />
              </Button>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
