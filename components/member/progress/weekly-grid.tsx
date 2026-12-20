import { Check, CalendarOff, Clock, Coffee, X } from 'lucide-react';
import { cva } from 'class-variance-authority';

import type {
  WeeklyDayEntry,
  WeeklyDayStatus,
} from '@/lib/services/progress/member-progress';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

const dayDotVariants = cva(
  'flex size-10 items-center justify-center rounded-full border text-sm font-semibold transition-colors',
  {
    variants: {
      status: {
        done: 'border-teal/40 bg-teal/20 text-teal-foreground',
        missed: 'border-border bg-muted text-muted-foreground',
        pending_today: 'border-primary/40 bg-primary/10 text-primary',
        break: 'border-gold/40 bg-gold/20 text-gold-foreground',
        rest: 'border-border bg-surface-container text-muted-foreground',
      },
    },
    defaultVariants: {
      status: 'rest',
    },
  },
);

const STATUS_LABELS: Record<WeeklyDayStatus, string> = {
  done: 'Done',
  missed: 'Missed',
  pending_today: 'Today',
  break: 'Break',
  rest: 'Rest',
};

function StatusIcon({ status }: { status: WeeklyDayStatus }) {
  switch (status) {
    case 'done':
      return <Check className="size-4" />;
    case 'missed':
      return <X className="size-4" />;
    case 'pending_today':
      return <Clock className="size-4" />;
    case 'break':
      return <CalendarOff className="size-4" />;
    case 'rest':
      return <Coffee className="size-4" />;
  }
}

export function WeeklyGrid({ days }: { days: WeeklyDayEntry[] }) {
  return (
    <Card className="card-soft">
      <CardHeader className="pb-4">
        <CardTitle className="text-xl font-semibold">Last 7 days</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-7 gap-2">
          {days.map((day) => (
            <div
              key={day.dateKey}
              className="flex flex-col items-center gap-2 text-center"
              title={`${day.dateKey} · ${STATUS_LABELS[day.status]}`}
            >
              <span className="text-xs font-medium text-muted-foreground">
                {day.weekdayShort}
              </span>
              <div className={dayDotVariants({ status: day.status })}>
                <StatusIcon status={day.status} />
              </div>
              <span className="text-xs tabular-nums text-foreground">
                {day.dayOfMonth}
              </span>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-4 border-t border-border pt-4 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-2">
            <span className="size-2 rounded-full bg-teal" />
            Done
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="size-2 rounded-full bg-primary" />
            Today
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="size-2 rounded-full bg-muted-foreground" />
            Missed
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="size-2 rounded-full bg-gold" />
            Break
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="size-2 rounded-full bg-border" />
            Rest
          </span>
        </div>
      </CardContent>
    </Card>
  );
}
