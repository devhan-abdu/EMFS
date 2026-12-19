import { expect, test } from 'vitest';
import {
  BOOK_CHECK_PASS_MARK,
  activityFor,
  bookQuestions,
  getGroupMembers,
  gradeAssessment,
  hasFullWeekReadMark,
  isPresent,
  readingDatesForWeek,
  weeklySummary,
} from './member-activity';

const member = getGroupMembers('g-b4-10')[0]!;

test('only a reflection counts as attendance; a read mark alone does not', () => {
  expect(isPresent({ date: '2026-12-01', read: true, reflection: false })).toBe(
    false,
  );
  expect(isPresent({ date: '2026-12-01', read: false, reflection: true })).toBe(
    true,
  );
  expect(
    isPresent({ date: '2026-12-01', read: false, reflection: false }),
  ).toBe(false);
});

test('weekly attendance excludes future reading days', () => {
  const dates = readingDatesForWeek('2026-11-30');
  const summary = weeklySummary(member, dates, '2026-12-01');
  expect(summary.possible).toBe(2);
  expect(summary.percent).toBe(Math.round((summary.present / 2) * 100));
});

test('full-week recognition needs five daily read marks', () => {
  const read = { date: '2026-12-01', read: true, reflection: false };
  expect(hasFullWeekReadMark(Array.from({ length: 5 }, () => read))).toBe(true);
  expect(hasFullWeekReadMark(Array.from({ length: 4 }, () => read))).toBe(
    false,
  );
  expect(
    hasFullWeekReadMark([
      read,
      read,
      read,
      read,
      { ...read, read: false, reflection: true },
    ]),
  ).toBe(false);
});

test('book checks are automatically marked with a 70 percent pass mark', () => {
  const answers = Object.fromEntries(
    bookQuestions.map((question) => [question.id, question.correctIndex]),
  );
  expect(gradeAssessment(answers, bookQuestions)).toEqual({
    correct: 3,
    total: 3,
    score: 100,
    passed: true,
  });
  expect(gradeAssessment({}, bookQuestions)).toEqual({
    correct: 0,
    total: 3,
    score: 0,
    passed: false,
  });
  expect(BOOK_CHECK_PASS_MARK).toBe(70);
});

test('sample activity remains tied to the selected member', () => {
  expect(activityFor(member, '2026-12-01').date).toBe('2026-12-01');
  expect(member.groupId).toBe('g-b4-10');
});
