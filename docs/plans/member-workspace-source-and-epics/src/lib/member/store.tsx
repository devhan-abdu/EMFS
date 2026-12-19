import { createContext, useContext, useState, type ReactNode } from 'react';
import { canScheduleReflection, type MemberReflection } from './rules';

export const MEMBER_WEEK = '2026-11-30';
export const MEMBER_DATE = '2026-12-05';
export const ACTIVE_BOOK_ID = 'book-sealed-nectar';
export const memberBooks = [
  {
    bookId: ACTIVE_BOOK_ID,
    status: 'reading',
    pagesRead: 140,
    total: 320,
    exam: null as number | null,
    reflections: 8,
    weekly: 80,
    reviews: 2,
  },
  {
    bookId: 'book-purification',
    status: 'completed',
    pagesRead: 180,
    total: 180,
    exam: null as number | null,
    reflections: 6,
    weekly: 100,
    reviews: 3,
  },
  {
    bookId: 'book-quran-companion',
    status: 'completed',
    pagesRead: 240,
    total: 240,
    exam: 100 as number | null,
    reflections: 10,
    weekly: 100,
    reviews: 4,
  },
];
const seedReflections: MemberReflection[] = [
  {
    id: 'r1',
    bookId: ACTIVE_BOOK_ID,
    title: 'Patience is an everyday practice',
    text: 'What stayed with me was the quiet consistency of the early believers. I want to carry that patience into my own routines, especially when progress feels slow.',
    date: '2026-12-03',
    week: null,
    visibility: 'private',
    scheduledFor: null,
  },
  {
    id: 'r2',
    bookId: ACTIVE_BOOK_ID,
    title: 'Small steps, taken together',
    text: 'Reading with the group has reminded me that support matters. This week I made time before the day became busy, and it changed how I approached the reading.',
    date: '2026-11-27',
    week: '2026-11-23',
    visibility: 'public',
    scheduledFor: null,
  },
  {
    id: 'r3',
    bookId: 'book-purification',
    title: 'Choosing gratitude',
    text: 'The chapter on envy made me pause. Gratitude is not just something to feel; it is something to practise, even in small moments.',
    date: '2026-10-16',
    week: '2026-10-12',
    visibility: 'private',
    scheduledFor: null,
  },
  {
    id: 'r4',
    bookId: 'book-quran-companion',
    title: 'Reading with attention',
    text: 'I learned to slow down and reflect on the meaning rather than simply count the pages. This is a habit I want to keep.',
    date: '2026-09-18',
    week: '2026-09-14',
    visibility: 'public',
    scheduledFor: null,
  },
];
export interface MoveRequest {
  id: string;
  group: string;
  preference: string;
  note: string;
}
interface MemberState {
  readToday: boolean;
  markRead: () => void;
  reflections: MemberReflection[];
  saveReflection: (reflection: MemberReflection) => void;
  examResults: Record<string, number>;
  setExamResult: (bookId: string, result: number) => void;
  requests: MoveRequest[];
  requestMove: (request: MoveRequest) => void;
}
const Context = createContext<MemberState | null>(null);
export function MemberProvider({ children }: { children: ReactNode }) {
  const [readToday, setReadToday] = useState(false);
  const [reflections, setReflections] = useState(seedReflections);
  const [examResults, setExamResults] = useState<Record<string, number>>({
    'book-quran-companion': 100,
  });
  const [requests, setRequests] = useState<MoveRequest[]>([]);
  return (
    <Context.Provider
      value={{
        readToday,
        markRead: () => setReadToday(true),
        reflections,
        saveReflection: (reflection) =>
          setReflections((items) => [
            {
              ...reflection,
              scheduledFor: canScheduleReflection(reflection.visibility)
                ? reflection.scheduledFor
                : null,
            },
            ...items.filter((item) => item.id !== reflection.id),
          ]),
        examResults,
        setExamResult: (bookId, result) =>
          setExamResults((items) => ({ ...items, [bookId]: result })),
        requests,
        requestMove: (request) => setRequests((items) => [request, ...items]),
      }}
    >
      {children}
    </Context.Provider>
  );
}
export function useMember() {
  const context = useContext(Context);
  if (!context) throw new Error('Member workspace provider is required');
  return context;
}
