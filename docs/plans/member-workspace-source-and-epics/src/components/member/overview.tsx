import { Link } from '@tanstack/react-router';
import {
  ArrowRight,
  BookOpen,
  Check,
  Flame,
  PenLine,
  Trophy,
  CalendarDays,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { BookCover } from '@/components/workspace/library';
import { useAdminStore } from '@/lib/curriculum/admin-store';
import {
  useMember,
  ACTIVE_BOOK_ID,
  memberBooks,
  MEMBER_WEEK,
} from '@/lib/member/store';
import { reflectionAttendance } from '@/lib/member/rules';
import { MemberHeading, SectionHeading, BookRows } from './shared';
import { ReflectionEditor } from './reflection-editor';
export function MemberOverview() {
  const { books } = useAdminStore();
  const { readToday, reflections, examResults } = useMember();
  const book = books.find((item) => item.id === ACTIVE_BOOK_ID);
  const submitted = reflectionAttendance(reflections, MEMBER_WEEK);
  return (
    <>
      <MemberHeading
        eyebrow="Saturday, 5 December · Batch 4"
        title="Your reading journey"
        action={
          <span className="flex items-center gap-2 text-xs text-muted-foreground">
            <Flame className="size-4 text-gold-foreground" />
            {readToday ? 5 : 4}-day reading streak
          </span>
        }
      />
      <div className="mb-9 grid grid-cols-2 gap-y-6 border-y border-border py-6 sm:grid-cols-4">
        {[
          { label: 'Books finished', value: '2', icon: BookOpen },
          {
            label: 'Pages read',
            value: readToday ? '570' : '560',
            icon: CalendarDays,
          },
          {
            label: 'Reflections',
            value: 24 + reflections.length - 4,
            icon: PenLine,
          },
          {
            label: 'Best exam score',
            value: `${Math.max(0, ...Object.values(examResults))}%`,
            icon: Trophy,
          },
        ].map((item) => (
          <div
            key={item.label}
            className="sm:border-r sm:border-border sm:pl-5 sm:first:pl-0 sm:last:border-0"
          >
            <p className="flex items-center gap-2 text-[11px] text-muted-foreground">
              <item.icon className="size-3.5" />
              {item.label}
            </p>
            <p className="mt-2 font-display text-3xl font-semibold">
              {item.value}
            </p>
          </div>
        ))}
      </div>
      <div className="grid gap-9 lg:grid-cols-[1.55fr_1fr]">
        <section>
          <SectionHeading title="Keep your momentum" />
          {book && (
            <div className="flex gap-5 border-y border-border py-6">
              <div className="hidden sm:block">
                <BookCover book={book} />
              </div>
              <div className="min-w-0 flex-1">
                <span className="text-[10px] font-semibold uppercase text-teal-foreground">
                  Currently reading
                </span>
                <h2 className="mt-3 font-display text-2xl font-semibold">
                  {book.title}
                </h2>
                <p className="mt-2 text-xs text-muted-foreground">
                  {book.author}
                </p>
                <div className="mt-6 flex justify-between text-xs">
                  <span>{readToday ? 150 : 140} of 320 pages</span>
                  <span>{readToday ? 47 : 44}%</span>
                </div>
                <progress
                  aria-label="Current book progress"
                  className="reading-progress mt-3 w-full"
                  value={readToday ? 150 : 140}
                  max={320}
                />
                <p className="mt-3 text-xs text-muted-foreground">
                  {readToday ? 17 : 18} readings to go · 10 pages per reading
                  day
                </p>
                <Button asChild className="mt-6">
                  <Link to="/member-workspace/today">
                    {readToday ? <Check /> : <BookOpen />}
                    {readToday ? 'Reading completed' : "Open today's task"}
                    <ArrowRight />
                  </Link>
                </Button>
              </div>
            </div>
          )}
          <div className="mt-6 flex items-center gap-3 border-b border-border pb-6">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-teal-foreground">
              <PenLine className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">Week 30 Nov – 4 Dec</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {submitted
                  ? 'Reflection submitted · Attendance recorded'
                  : 'Your weekly reflection is waiting'}
              </p>
            </div>
            {submitted ? (
              <Check className="size-5 text-teal-foreground" />
            ) : (
              <Button
                asChild
                variant="ghost"
                size="icon"
                aria-label="Open weekly attendance"
              >
                <Link to="/member-workspace/reflections">
                  <ArrowRight />
                </Link>
              </Button>
            )}
          </div>
        </section>
        <section>
          <SectionHeading title="This week" />
          <div className="flex justify-between border-y border-border py-5">
            {['M', 'T', 'W', 'T', 'F'].map((day, index) => (
              <div key={index} className="text-center">
                <span className="text-[10px] text-muted-foreground">{day}</span>
                <span
                  className={`mt-3 flex size-8 items-center justify-center rounded-full ${index < 4 || readToday ? 'bg-accent text-teal-foreground' : 'border border-dashed border-border text-muted-foreground'}`}
                >
                  {index < 4 || readToday ? (
                    <Check className="size-3.5" />
                  ) : (
                    <span className="text-xs">5</span>
                  )}
                </span>
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            {readToday
              ? 'Full-week reader · Consistency recognition earned'
              : '4 of 5 reading days completed'}
          </p>
          <div className="mt-8">
            <SectionHeading title="A thought to keep" />
            <p className="mb-4 border-l-2 border-teal pl-4 font-display text-lg leading-8">
              “A small lesson, put into practice, becomes part of who we are.”
            </p>
            <ReflectionEditor />
          </div>
          <div className="mt-8 border-t border-border pt-5">
            <p className="text-[10px] uppercase text-muted-foreground">
              Next review session
            </p>
            <p className="mt-2 text-sm font-semibold">
              The Sealed Nectar · Group review
            </p>
            <p className="mt-2 text-xs text-muted-foreground">
              Sunday, 6 December · 8:00 PM EAT
            </p>
            <Button
              asChild
              variant="link"
              className="mt-2 px-0 text-teal-foreground"
            >
              <Link to="/member-workspace/group">
                Session details
                <ArrowRight />
              </Link>
            </Button>
          </div>
        </section>
      </div>
      <section className="mt-10">
        <SectionHeading
          title="Your bookshelf"
          action={
            <Button
              asChild
              variant="link"
              className="text-xs text-teal-foreground"
            >
              <Link to="/member-workspace/books">
                All {memberBooks.length} books
                <ArrowRight />
              </Link>
            </Button>
          }
        />
        <BookRows />
      </section>
    </>
  );
}
