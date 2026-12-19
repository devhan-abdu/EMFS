import {
  ResponsiveContainer,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  Line,
  LineChart,
} from 'recharts';
import { Check, Flame } from 'lucide-react';
import { useMember, MEMBER_WEEK } from '@/lib/member/store';
import { reflectionAttendance } from '@/lib/member/rules';
import { MemberHeading, SectionHeading, BookRows } from './shared';
const activity = [
  { week: '9 Nov', me: 10, group: 8 },
  { week: '16 Nov', me: 40, group: 42 },
  { week: '23 Nov', me: 90, group: 88 },
  { week: '30 Nov', me: 140, group: 145 },
];
export function MemberProgress() {
  const { readToday, reflections } = useMember();
  const chart = activity.map((item, index) =>
    index === 3 && readToday ? { ...item, me: 150 } : item,
  );
  const submitted = reflectionAttendance(reflections, MEMBER_WEEK);
  return (
    <>
      <MemberHeading
        eyebrow="Personal progress · Group comparison"
        title="Small steps, real progress"
      />
      <div className="mb-9 grid grid-cols-2 gap-5 border-y border-border py-6 sm:grid-cols-4">
        {[
          { label: 'Current book', value: readToday ? '47%' : '44%' },
          { label: 'Group average', value: '45%' },
          { label: 'Readings remaining', value: readToday ? '17' : '18' },
          { label: 'Books completed', value: '2 / 3' },
        ].map((item) => (
          <div key={item.label}>
            <p className="text-xs text-muted-foreground">{item.label}</p>
            <p className="mt-3 font-display text-3xl font-semibold">
              {item.value}
            </p>
          </div>
        ))}
      </div>
      <section>
        <SectionHeading title="Reading alongside your group" />
        <div className="mb-4 flex flex-wrap gap-5 text-xs text-muted-foreground">
          <span className="flex items-center gap-2">
            <span className="size-2 rounded-full bg-teal" />
            My pages read
          </span>
          <span className="flex items-center gap-2">
            <span className="size-2 rounded-full bg-gold" />
            Group average
          </span>
        </div>
        <div className="h-64 w-full min-w-0 border-y border-border py-4">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={chart}
              margin={{ top: 10, right: 10, bottom: 0, left: -25 }}
            >
              <CartesianGrid stroke="var(--border)" vertical={false} />
              <XAxis
                dataKey="week"
                tick={{ fill: 'var(--muted-foreground)', fontSize: 10 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tick={{ fill: 'var(--muted-foreground)', fontSize: 10 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip />
              <Line
                type="monotone"
                dataKey="me"
                name="My pages"
                stroke="var(--teal)"
                strokeWidth={3}
                dot={false}
              />
              <Line
                type="monotone"
                dataKey="group"
                name="Group average"
                stroke="var(--gold)"
                strokeWidth={2}
                strokeDasharray="5 5"
                dot={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </section>
      <div className="mt-9 grid gap-8 sm:grid-cols-2">
        <section>
          <SectionHeading title="My weekly attendance" />
          <div className="divide-y divide-border border-y border-border">
            {[
              { week: '9 – 13 November', done: true },
              { week: '16 – 20 November', done: false },
              { week: '23 – 27 November', done: true },
              { week: '30 Nov – 4 Dec', done: submitted },
            ].map((week) => (
              <div
                key={week.week}
                className="flex justify-between gap-3 py-4 text-xs"
              >
                <span>{week.week}</span>
                <span
                  className={`flex items-center gap-1 ${week.done ? 'text-teal-foreground' : 'text-muted-foreground'}`}
                >
                  {week.done && <Check className="size-3" />}
                  {week.done ? 'Reflection submitted' : 'Not submitted'}
                </span>
              </div>
            ))}
          </div>
        </section>
        <section>
          <SectionHeading title="Reading consistency" />
          <div className="border-y border-border py-6">
            <Flame className="size-6 text-gold-foreground" />
            <p className="mt-3 font-display text-2xl font-semibold">
              {readToday ? 5 : 4}-day reading streak
            </p>
            <p className="mt-3 text-sm leading-7 text-muted-foreground">
              {readToday
                ? 'Full-week reading recognition earned.'
                : 'One more check-in to complete your reading week.'}
            </p>
            <p className="mt-3 text-xs leading-6 text-muted-foreground">
              Reading recognition stays separate from your reflection
              attendance.
            </p>
          </div>
        </section>
      </div>
      <section className="mt-9">
        <SectionHeading title="Book-by-book journey" />
        <BookRows />
      </section>
    </>
  );
}
