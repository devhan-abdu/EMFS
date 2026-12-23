import { describe, it, expect } from 'vitest';
import {
  setBatchScheduleSchema,
  createPacingOffsetSchema,
} from '../lib/validations/batch-schedule';

const validSchedule = {
  batchId: '550e8400-e29b-41d4-a716-446655440000',
  startDate: '2026-01-15',
  readingDays: [1, 2, 3, 4, 5],
  attendanceDay: 6,
};

const validOffset = {
  batchId: '550e8400-e29b-41d4-a716-446655440000',
  effectiveFromDayNumber: 1,
  offsetDays: -2,
  reason: 'Holiday fell on reading day',
  editorId: '660e8400-e29b-41d4-a716-446655440000',
};

describe('setBatchScheduleSchema', () => {
  it('parses valid input', () => {
    const result = setBatchScheduleSchema.safeParse(validSchedule);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.batchId).toBe(validSchedule.batchId);
      expect(result.data.readingDays).toEqual([1, 2, 3, 4, 5]);
      expect(result.data.attendanceDay).toBe(6);
      expect(result.data.startDate).toBeInstanceOf(Date);
    }
  });

  it('deduplicates and sorts readingDays', () => {
    const result = setBatchScheduleSchema.safeParse({
      ...validSchedule,
      readingDays: [5, 1, 3, 1],
      attendanceDay: 6,
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.readingDays).toEqual([1, 3, 5]);
    }
  });

  it('rejects empty readingDays', () => {
    const result = setBatchScheduleSchema.safeParse({
      ...validSchedule,
      readingDays: [],
    });
    expect(result.success).toBe(false);
  });

  it('rejects out-of-range weekday numbers', () => {
    expect(
      setBatchScheduleSchema.safeParse({
        ...validSchedule,
        readingDays: [-1, 2],
      }).success,
    ).toBe(false);
    expect(
      setBatchScheduleSchema.safeParse({
        ...validSchedule,
        readingDays: [1, 7],
      }).success,
    ).toBe(false);
    expect(
      setBatchScheduleSchema.safeParse({
        ...validSchedule,
        attendanceDay: 7,
      }).success,
    ).toBe(false);
  });

  it('rejects attendanceDay that is also a readingDay', () => {
    const result = setBatchScheduleSchema.safeParse({
      ...validSchedule,
      readingDays: [1, 2, 3, 4, 5],
      attendanceDay: 3,
    });
    expect(result.success).toBe(false);
  });

  it('rejects invalid date string for startDate', () => {
    const result = setBatchScheduleSchema.safeParse({
      ...validSchedule,
      startDate: 'not-a-date',
    });
    expect(result.success).toBe(false);
  });

  it('rejects missing batchId', () => {
    const rest = { ...validSchedule };
    Reflect.deleteProperty(rest, 'batchId');
    expect(setBatchScheduleSchema.safeParse(rest).success).toBe(false);
  });

  it('rejects missing startDate', () => {
    const rest = { ...validSchedule };
    Reflect.deleteProperty(rest, 'startDate');
    expect(setBatchScheduleSchema.safeParse(rest).success).toBe(false);
  });

  it('rejects missing readingDays', () => {
    const rest = { ...validSchedule };
    Reflect.deleteProperty(rest, 'readingDays');
    expect(setBatchScheduleSchema.safeParse(rest).success).toBe(false);
  });

  it('rejects invalid batchId (not a UUID)', () => {
    const result = setBatchScheduleSchema.safeParse({
      ...validSchedule,
      batchId: 'abc',
    });
    expect(result.success).toBe(false);
  });
});

describe('createPacingOffsetSchema', () => {
  it('parses valid input with negative offset', () => {
    const result = createPacingOffsetSchema.safeParse(validOffset);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.offsetDays).toBe(-2);
      expect(result.data.reason).toBe('Holiday fell on reading day');
    }
  });

  it('parses valid input with positive offset', () => {
    const result = createPacingOffsetSchema.safeParse({
      ...validOffset,
      offsetDays: 3,
    });
    expect(result.success).toBe(true);
  });

  it('rejects zero offsetDays', () => {
    expect(
      createPacingOffsetSchema.safeParse({ ...validOffset, offsetDays: 0 })
        .success,
    ).toBe(false);
  });

  it('rejects non-integer offsetDays', () => {
    expect(
      createPacingOffsetSchema.safeParse({ ...validOffset, offsetDays: 1.5 })
        .success,
    ).toBe(false);
  });

  it('rejects missing reason', () => {
    const rest = { ...validOffset };
    Reflect.deleteProperty(rest, 'reason');
    expect(createPacingOffsetSchema.safeParse(rest).success).toBe(false);
  });

  it('rejects empty reason', () => {
    expect(
      createPacingOffsetSchema.safeParse({ ...validOffset, reason: '' })
        .success,
    ).toBe(false);
  });

  it('rejects missing editorId', () => {
    const rest = { ...validOffset };
    Reflect.deleteProperty(rest, 'editorId');
    expect(createPacingOffsetSchema.safeParse(rest).success).toBe(false);
  });

  it('rejects invalid editorId (not a UUID)', () => {
    expect(
      createPacingOffsetSchema.safeParse({
        ...validOffset,
        editorId: 'not-a-uuid',
      }).success,
    ).toBe(false);
  });

  it('rejects zero effectiveFromDayNumber', () => {
    expect(
      createPacingOffsetSchema.safeParse({
        ...validOffset,
        effectiveFromDayNumber: 0,
      }).success,
    ).toBe(false);
  });

  it('rejects negative effectiveFromDayNumber', () => {
    expect(
      createPacingOffsetSchema.safeParse({
        ...validOffset,
        effectiveFromDayNumber: -1,
      }).success,
    ).toBe(false);
  });

  it('rejects non-integer effectiveFromDayNumber', () => {
    expect(
      createPacingOffsetSchema.safeParse({
        ...validOffset,
        effectiveFromDayNumber: 1.5,
      }).success,
    ).toBe(false);
  });

  it('rejects missing batchId', () => {
    const rest = { ...validOffset };
    Reflect.deleteProperty(rest, 'batchId');
    expect(createPacingOffsetSchema.safeParse(rest).success).toBe(false);
  });

  it('rejects invalid batchId (not a UUID)', () => {
    expect(
      createPacingOffsetSchema.safeParse({ ...validOffset, batchId: 'abc' })
        .success,
    ).toBe(false);
  });
});
