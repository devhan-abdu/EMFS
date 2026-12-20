import Link from 'next/link';
import {
  ArrowRight,
  BookOpen,
  Calendar,
  CalendarOff,
  Clock,
  Coffee,
  Sparkles,
} from 'lucide-react';

import { sanitizeTelegramHtml } from '@/lib/curriculum/sanitize-telegram-html';
import type { MemberHomeState } from '@/lib/services/progress/member-home-state';
import { PageHeader } from '@/components/shared/page-layout';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { TodayTaskCompleteButton } from '@/components/member/today-task-complete-button';

function formatPaceRange(minPages: number, maxPages: number): string {
  return minPages === maxPages ? `${maxPages}` : `${minPages}–${maxPages}`;
}

export function TodayView({ state }: { state: MemberHomeState }) {
  switch (state.kind) {
    case 'no_batch':
      return (
        <div className="space-y-6">
          <PageHeader
            title="You're not in a batch yet"
            description="Browse open batches and apply to start reading with a circle."
          />
          <Button asChild>
            <Link href="/batches">Browse open batches</Link>
          </Button>
        </div>
      );

    case 'waitlisted':
      return (
        <div className="space-y-6">
          <PageHeader
            eyebrow={state.batchName}
            title="You're on the waiting list"
          />
          <Card className="card-soft">
            <CardContent className="p-6 text-sm text-foreground">
              You&apos;re position{' '}
              <span className="font-semibold tabular-nums">
                {state.queuePosition}
              </span>{' '}
              in line. We&apos;ll notify you in-app when a seat opens.
            </CardContent>
          </Card>
        </div>
      );

    case 'applied':
      return (
        <div className="space-y-6">
          <PageHeader eyebrow={state.batchName} title="Application received" />
          <Card className="card-soft">
            <CardContent className="p-6 text-sm text-muted-foreground">
              Your application is in. If a seat is available you&apos;ll get a
              Telegram bot link here to finish joining — no admin review needed.
            </CardContent>
          </Card>
        </div>
      );

    case 'rejected':
      return (
        <div className="space-y-6">
          <PageHeader
            eyebrow={state.batchName}
            title="Application not accepted"
            description="This application wasn't accepted this time."
          />
          <Button asChild variant="outline">
            <Link href="/batches">Browse other open batches</Link>
          </Button>
        </div>
      );

    case 'approved_pending_join':
      return (
        <div className="space-y-6">
          <PageHeader eyebrow={state.batchName} title="You’re approved" />
          <Card className="card-soft border-l-4 border-l-gold bg-gold/10">
            <CardContent className="space-y-4 p-6">
              <p className="text-sm font-medium text-foreground">
                You&apos;re approved for {state.batchName}!
              </p>
              <p className="text-sm text-muted-foreground">
                Open the EMFSC Mini App in Telegram to request access to your
                batch group.
              </p>
            </CardContent>
          </Card>
        </div>
      );

    case 'active_awaiting_placement':
      return (
        <div className="space-y-6">
          <PageHeader
            eyebrow={state.batchName}
            title="You are accepted into this batch. Your pace group will be assigned soon."
          />
          <Card className="card-soft">
            <CardContent className="p-6 text-sm text-muted-foreground">
              You are accepted into this batch. Your pace group will be assigned
              soon.
            </CardContent>
          </Card>
        </div>
      );

    case 'active_placed': {
      const paceGroupPageRange = formatPaceRange(
        state.paceGroupMinPages,
        state.paceGroupMaxPages,
      );

      return (
        <div className="space-y-6">
          <PageHeader
            eyebrow={`${state.batchName} · ${state.paceGroupName}`}
            title={
              state.schedule.status === 'published'
                ? "Today's reading"
                : state.schedule.status === 'before_batch_start'
                  ? 'Batch starts soon'
                  : state.schedule.status === 'break_day'
                    ? 'Reading pause'
                    : state.schedule.status === 'rest_day'
                      ? 'Rest day'
                      : state.schedule.status === 'no_published_task'
                        ? 'No task published yet'
                        : 'Curriculum complete'
            }
            description={
              state.schedule.status === 'published'
                ? `Day ${state.schedule.dayNumber} · ${paceGroupPageRange} pages/day`
                : state.schedule.status === 'before_batch_start'
                  ? `Reading begins on ${state.schedule.startDate ?? 'the announced start date'}.`
                  : state.schedule.status === 'break_day'
                    ? `${state.schedule.title} · Reading resumes after ${state.schedule.endDate}.`
                    : state.schedule.status === 'rest_day'
                      ? 'Take time to catch up, reflect, or rest before the next reading day.'
                      : state.schedule.status === 'no_published_task'
                        ? "Your pace admin has not published today's reading assignment yet."
                        : 'You have completed all reading tasks for this book.'
            }
          />

          {state.schedule.status === 'published' && (
            <Card className="card-soft">
              <CardContent className="space-y-4 p-6">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <BookOpen className="size-4 text-primary" />
                      {state.schedule.book ? (
                        <Link
                          href={`/me/books/${state.schedule.book.id}`}
                          className="font-semibold text-foreground transition-colors hover:text-primary hover:underline"
                        >
                          {state.schedule.book.title}
                        </Link>
                      ) : (
                        <p className="font-semibold text-foreground">
                          Curriculum Reading
                        </p>
                      )}
                    </div>
                    {state.schedule.book?.author && (
                      <p className="text-xs text-muted-foreground">
                        by {state.schedule.book.author}
                      </p>
                    )}
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-muted-foreground">Pages</p>
                    <p className="font-display text-lg font-bold text-primary">
                      {state.schedule.task.startPage} –{' '}
                      {state.schedule.task.endPage}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {state.schedule.task.endPage -
                        state.schedule.task.startPage +
                        1}{' '}
                      pages
                    </p>
                  </div>
                </div>

                {state.schedule.task.content && (
                  <div
                    className="whitespace-pre-line rounded-xl bg-surface-container p-4 text-sm leading-relaxed text-foreground"
                    dangerouslySetInnerHTML={{
                      __html: sanitizeTelegramHtml(state.schedule.task.content),
                    }}
                  />
                )}

                <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                  <div className="flex items-center gap-2">
                    {state.schedule.isCompleted ? (
                      <Badge
                        variant="outline"
                        className="border-teal/40 bg-teal/10 text-xs font-normal text-teal-foreground"
                      >
                        Completed today
                      </Badge>
                    ) : state.schedule.book ? (
                      <Link
                        href={`/me/books/${state.schedule.book.id}`}
                        className="inline-flex items-center gap-2 text-xs font-medium text-muted-foreground transition-colors hover:text-primary"
                      >
                        View book details
                        <ArrowRight className="size-4" />
                      </Link>
                    ) : null}
                  </div>
                  <TodayTaskCompleteButton
                    taskId={state.schedule.task.id}
                    initialCompleted={state.schedule.isCompleted}
                  />
                </div>
              </CardContent>
            </Card>
          )}

          {state.schedule.status === 'before_batch_start' && (
            <Card className="card-soft">
              <CardContent className="flex items-start gap-4 p-6">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-surface-container text-foreground">
                  <Calendar className="size-5" />
                </div>
                <div className="space-y-2">
                  <p className="text-sm font-medium text-foreground">
                    You are placed in {state.paceGroupName} (
                    {paceGroupPageRange} pages/day).
                  </p>
                  <p className="text-xs text-muted-foreground">
                    The reading curriculum will unlock automatically on{' '}
                    {state.schedule.startDate ?? 'the start date'}.
                  </p>
                </div>
              </CardContent>
            </Card>
          )}

          {state.schedule.status === 'rest_day' && (
            <Card className="card-soft">
              <CardContent className="flex items-start gap-4 p-6">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-surface-container text-foreground">
                  <Coffee className="size-5" />
                </div>
                <div className="space-y-2">
                  <p className="text-sm font-medium text-foreground">
                    Today is a scheduled rest day for your {state.paceGroupName}{' '}
                    group.
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Use this day to catch up on any missed pages or check your
                    reading progress.
                  </p>
                </div>
              </CardContent>
            </Card>
          )}

          {state.schedule.status === 'break_day' && (
            <Card className="card-soft">
              <CardContent className="flex items-start gap-4 p-6">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-surface-container text-foreground">
                  <CalendarOff className="size-5" />
                </div>
                <div className="space-y-2">
                  <p className="text-sm font-medium text-foreground">
                    {state.schedule.title}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Reading is paused through {state.schedule.endDate}. Your
                    reading-day number resumes after the break.
                  </p>
                </div>
              </CardContent>
            </Card>
          )}

          {state.schedule.status === 'no_published_task' && (
            <Card className="card-soft">
              <CardContent className="flex items-start gap-4 p-6">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-surface-container text-foreground">
                  <Clock className="size-5" />
                </div>
                <div className="space-y-2">
                  <p className="text-sm font-medium text-foreground">
                    No reading task published for today yet.
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Your pace group admin will publish the daily reading pages
                    soon. Please check back later today.
                  </p>
                </div>
              </CardContent>
            </Card>
          )}

          {state.schedule.status === 'exhausted_curriculum' && (
            <Card className="card-soft">
              <CardContent className="flex items-start gap-4 p-6">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-teal/15 text-teal-foreground">
                  <Sparkles className="size-5" />
                </div>
                <div className="space-y-2">
                  <p className="text-sm font-medium text-foreground">
                    Curriculum complete!
                  </p>
                  <p className="text-xs text-muted-foreground">
                    All assigned reading tasks have been completed. Check with
                    your batch admin for upcoming books.
                  </p>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      );
    }
  }
}
