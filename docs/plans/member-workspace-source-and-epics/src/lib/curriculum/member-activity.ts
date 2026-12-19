import { DEMO_TODAY } from './workspace-store';

export interface PaceMember {
  id: string;
  groupId: string;
  name: string;
  phone: string;
  joinedDate: string;
  activitySeed: number;
  bookCheckScore: number | null;
  reflectionExcerpt: string;
}

export interface DayActivity {
  date: string;
  read: boolean;
  reflection: boolean;
}

export interface WeekSummary {
  present: number;
  possible: number;
  percent: number;
}

const names = [
  'Amina Mohammed',
  'Bilal Ahmed',
  'Hanan Yusuf',
  'Ibrahim Khalid',
  'Mariam Nur',
  'Omar Said',
  'Ruqiya Hassan',
  'Sara Abdulahi',
  'Yasir Ali',
  'Zaynab Umar',
];
const reflections = [
  'Consistency begins with making time before the day becomes busy.',
  'The section about patience gave me something to practise this week.',
  'I noticed how much our choices affect the people around us.',
  'A small lesson I can apply today is to listen before responding.',
];

export function getGroupMembers(groupId: string): PaceMember[] {
  const offset = Math.max(
    0,
    ['g-b4-5', 'g-b4-10', 'g-b4-20', 'g-b4-40', 'g-b5-10', 'g-b5-20'].indexOf(
      groupId,
    ),
  );
  return Array.from({ length: 8 }, (_, index) => {
    const nameIndex = (index + offset) % names.length;
    return {
      id: `${groupId}-member-${index + 1}`,
      groupId,
      name: names[nameIndex] ?? `Member ${index + 1}`,
      phone: `+251 911 000 ${String(210 + index).padStart(3, '0')}`,
      joinedDate: '2026-09-15',
      activitySeed: index,
      bookCheckScore:
        index === 5 || index === 7
          ? null
          : ([100, 90, 80, 100, 70, null, 90, null][index] ?? null),
      reflectionExcerpt: reflections[index % reflections.length] ?? '',
    };
  });
}

export function shiftDate(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

export function mondayFor(date: string): string {
  const value = new Date(`${date}T00:00:00Z`);
  const day = value.getUTCDay();
  return shiftDate(date, day === 0 ? -6 : 1 - day);
}

export function readingDatesForWeek(weekStart: string): string[] {
  return Array.from({ length: 5 }, (_, index) => shiftDate(weekStart, index));
}

export function activityFor(member: PaceMember, date: string): DayActivity {
  const day = Number(date.slice(8, 10));
  const month = Number(date.slice(5, 7));
  const value = day + month * 3;
  const inactiveThisWeek = member.activitySeed === 5 && date >= '2026-11-30';
  const absent =
    inactiveThisWeek || (value + member.activitySeed * 2) % 9 === 0;
  const reflectionOnly = !absent && (value + member.activitySeed) % 8 === 0;
  return {
    date,
    read: !absent && !reflectionOnly,
    reflection:
      !absent && (reflectionOnly || (value + member.activitySeed) % 3 !== 0),
  };
}

/** Reflection submissions determine attendance; future reading days are excluded. */
export function isPresent(activity: DayActivity): boolean {
  return activity.reflection;
}

export function weeklySummary(
  member: PaceMember,
  dates: string[],
  today = DEMO_TODAY,
): WeekSummary {
  const elapsed = dates.filter((date) => date <= today);
  const present = elapsed.filter((date) =>
    isPresent(activityFor(member, date)),
  ).length;
  return {
    present,
    possible: elapsed.length,
    percent: elapsed.length ? Math.round((present / elapsed.length) * 100) : 0,
  };
}

export function currentReadStreak(
  member: PaceMember,
  through = DEMO_TODAY,
): number {
  let date = through;
  let streak = 0;
  for (let guard = 0; guard < 90; guard += 1) {
    const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
    if (weekday === 0 || weekday === 6) {
      date = shiftDate(date, -1);
      continue;
    }
    if (!activityFor(member, date).read) break;
    streak += 1;
    date = shiftDate(date, -1);
  }
  return streak;
}

/** Recognition requires five elapsed weekday read marks; it does not affect attendance. */
export function hasFullWeekReadMark(activities: DayActivity[]): boolean {
  return (
    activities.length === 5 && activities.every((activity) => activity.read)
  );
}

export function groupWeekAverage(
  members: PaceMember[],
  dates: string[],
  today = DEMO_TODAY,
): number {
  if (!members.length) return 0;
  return Math.round(
    members.reduce(
      (sum, member) => sum + weeklySummary(member, dates, today).percent,
      0,
    ) / members.length,
  );
}

export function formatShortDate(date: string): string {
  return new Intl.DateTimeFormat('en', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(new Date(`${date}T00:00:00Z`));
}

export interface BookQuestion {
  id: string;
  bookId: string;
  prompt: string;
  options: string[];
  correctIndex: number;
}

export const BOOK_CHECK_PASS_MARK = 70;
export const bookQuestions: BookQuestion[] = [
  {
    id: 'sn-q1',
    bookId: 'book-sealed-nectar',
    prompt: 'Where did the first revelation take place?',
    options: ['Cave Hira', 'Madinah', 'Jerusalem', 'Ta’if'],
    correctIndex: 0,
  },
  {
    id: 'sn-q2',
    bookId: 'book-sealed-nectar',
    prompt: 'Which tribe did the Prophet ﷺ belong to?',
    options: ['Aws', 'Khazraj', 'Quraysh', 'Thaqif'],
    correctIndex: 2,
  },
  {
    id: 'sn-q3',
    bookId: 'book-sealed-nectar',
    prompt: 'Which lesson best reflects the boycott passage?',
    options: [
      'Avoid all difficulty',
      'Steadfastness and mutual support',
      'Seek recognition',
      'Read without reflection',
    ],
    correctIndex: 1,
  },
];

export function gradeAssessment(
  answers: Record<string, number>,
  questions: BookQuestion[],
) {
  const correct = questions.filter(
    (question) => answers[question.id] === question.correctIndex,
  ).length;
  const score = questions.length
    ? Math.round((correct / questions.length) * 100)
    : 0;
  return {
    correct,
    total: questions.length,
    score,
    passed: score >= BOOK_CHECK_PASS_MARK,
  };
}
