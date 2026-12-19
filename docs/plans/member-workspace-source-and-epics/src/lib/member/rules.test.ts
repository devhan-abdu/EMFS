import { describe, expect, it } from 'vitest';
import {
  canScheduleReflection,
  examScore,
  reflectionAttendance,
  type MemberReflection,
} from './rules';
describe('member rules', () => {
  it('only public reflections can be scheduled to the group', () => {
    expect(canScheduleReflection('private')).toBe(false);
    expect(canScheduleReflection('public')).toBe(true);
  });
  it('attendance uses the submitted weekly reflection', () => {
    const reflection: MemberReflection = {
      id: '1',
      bookId: 'book',
      title: 'Lesson',
      text: 'My lesson',
      date: '2026-12-05',
      week: '2026-11-30',
      visibility: 'private',
      scheduledFor: null,
    };
    expect(reflectionAttendance([], '2026-11-30')).toBe(false);
    expect(reflectionAttendance([reflection], '2026-11-30')).toBe(true);
    expect(reflectionAttendance([reflection], '2026-12-07')).toBe(false);
  });
  it('exam scores are out of 100', () => {
    const questions = [
      { id: 'a', correctIndex: 0 },
      { id: 'b', correctIndex: 1 },
    ];
    expect(examScore({ a: 0, b: 1 }, questions).percent).toBe(100);
    expect(examScore({ a: 1, b: 1 }, questions).percent).toBe(50);
  });
});
