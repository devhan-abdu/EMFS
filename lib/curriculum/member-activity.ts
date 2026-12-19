import type { DateKey } from '@/lib/curriculum/types';

export interface ReflectionWeek {
  weekStart: DateKey;
  weekEnd: DateKey;
}

export interface WeeklyReflection {
  memberId: string;
  weekStart: DateKey;
  status?: 'accepted' | 'pending' | 'rejected';
}

export interface ReflectionAttendance {
  present: number;
  possible: number;
  percent: number;
}

export function reflectionAttendance(
  memberId: string,
  weeks: readonly ReflectionWeek[],
  reflections: readonly WeeklyReflection[],
  throughDate: DateKey,
): ReflectionAttendance {
  const completedWeeks = new Map(
    weeks
      .filter((week) => week.weekEnd <= throughDate)
      .map((week) => [week.weekStart, week]),
  );
  const submittedWeeks = new Set(
    reflections
      .filter(
        (reflection) =>
          reflection.memberId === memberId &&
          reflection.status !== 'pending' &&
          reflection.status !== 'rejected' &&
          completedWeeks.has(reflection.weekStart),
      )
      .map((reflection) => reflection.weekStart),
  );
  const possible = completedWeeks.size;
  const present = submittedWeeks.size;

  return {
    present,
    possible,
    percent: possible ? Math.round((present / possible) * 100) : 0,
  };
}

export function currentReadingStreak(
  scheduledReadingDates: readonly DateKey[],
  completedReadingDates: readonly DateKey[],
  throughDate: DateKey,
): number {
  const elapsedDates = [...new Set(scheduledReadingDates)]
    .filter((date) => date <= throughDate)
    .sort();
  const completedDates = new Set(completedReadingDates);
  let streak = 0;

  for (let index = elapsedDates.length - 1; index >= 0; index -= 1) {
    if (!completedDates.has(elapsedDates[index]!)) break;
    streak += 1;
  }

  return streak;
}

export function hasFullWeekReadMark(
  scheduledReadingDates: readonly DateKey[],
  completedReadingDates: readonly DateKey[],
  throughDate: DateKey,
): boolean {
  const weekDates = [...new Set(scheduledReadingDates)];
  if (!weekDates.length || weekDates.some((date) => date > throughDate)) {
    return false;
  }

  const completedDates = new Set(completedReadingDates);
  return weekDates.every((date) => completedDates.has(date));
}
