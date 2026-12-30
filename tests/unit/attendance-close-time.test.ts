import { describe, expect, it } from 'vitest';

import { attendanceCloseAtForDate } from '@/lib/curriculum/schedule';
import {
  DEFAULT_ATTENDANCE_CLOSE_TIME,
  updateScheduleSettingsSchema,
} from '@/lib/validations/batch-settings';

const BATCH_ID = '11111111-1111-4111-8111-111111111111';

describe('attendance close time validation', () => {
  it('defaults attendanceCloseTime to 23:59 when omitted', () => {
    expect(DEFAULT_ATTENDANCE_CLOSE_TIME).toBe('23:59');

    const parsed = updateScheduleSettingsSchema.safeParse({
      batchId: BATCH_ID,
      readingDays: [1, 2, 3, 4, 5],
      attendanceDay: 6,
      attendanceTime: '20:00',
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.attendanceCloseTime).toBe('23:59');
    }
  });

  it.each(['00:00', '09:05', '20:00', '23:59', ' 22:30 '])(
    'accepts valid HH:MM close time %s',
    (value) => {
      const parsed = updateScheduleSettingsSchema.safeParse({
        batchId: BATCH_ID,
        readingDays: [1, 2, 3, 4, 5],
        attendanceDay: 6,
        attendanceTime: '20:00',
        attendanceCloseTime: value,
      });

      expect(parsed.success).toBe(true);
      if (parsed.success) {
        expect(parsed.data.attendanceCloseTime).toBe(value.trim());
      }
    },
  );

  it.each(['24:00', '23:60', '9:00', '12:5', '12:00:00', 'not-a-time', ''])(
    'rejects invalid HH:MM close time %s',
    (value) => {
      const parsed = updateScheduleSettingsSchema.safeParse({
        batchId: BATCH_ID,
        readingDays: [1, 2, 3, 4, 5],
        attendanceDay: 6,
        attendanceTime: '20:00',
        attendanceCloseTime: value,
      });

      expect(parsed.success).toBe(false);
      if (!parsed.success) {
        expect(
          parsed.error.flatten().fieldErrors.attendanceCloseTime,
        ).toBeDefined();
      }
    },
  );
});

describe('attendanceCloseAtForDate', () => {
  it('computes UTC Date for Africa/Addis_Ababa (+03:00) end of day', () => {
    const result = attendanceCloseAtForDate('2026-05-02', '23:59');
    expect(result).toBeInstanceOf(Date);
    expect(result.toISOString()).toBe('2026-05-02T20:59:00.000Z');
  });

  it('handles early morning times that cross UTC midnight', () => {
    const result = attendanceCloseAtForDate('2026-05-02', '01:30');
    expect(result.toISOString()).toBe('2026-05-01T22:30:00.000Z');
  });

  it('handles 00:00 midnight in Africa/Addis_Ababa', () => {
    const result = attendanceCloseAtForDate('2026-05-02', '00:00');
    expect(result.toISOString()).toBe('2026-05-01T21:00:00.000Z');
  });

  it('throws on invalid closeTime or dateKey', () => {
    expect(() => attendanceCloseAtForDate('2026-05-02', '25:00')).toThrow();
    expect(() => attendanceCloseAtForDate('bad-date', '23:59')).toThrow();
  });
});
