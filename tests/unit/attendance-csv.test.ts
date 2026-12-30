import { describe, expect, it } from 'vitest';

import {
  buildBookMatrixCsv,
  buildWeekAttendanceCsv,
  escapeCsvCell,
} from '@/lib/curriculum/attendance-csv';

describe('escapeCsvCell', () => {
  it('returns plain strings unchanged', () => {
    expect(escapeCsvCell('Abebe Bikila')).toBe('Abebe Bikila');
    expect(escapeCsvCell('Submitted')).toBe('Submitted');
  });

  it('wraps values containing commas, quotes, or newlines in double quotes and doubles inner quotes', () => {
    expect(escapeCsvCell('Doe, Jane')).toBe('"Doe, Jane"');
    expect(escapeCsvCell('He said "hello"')).toBe('"He said ""hello"""');
    expect(escapeCsvCell('Line 1\nLine 2')).toBe('"Line 1\nLine 2"');
    expect(escapeCsvCell('Line 1\r\nLine 2')).toBe('"Line 1\r\nLine 2"');
  });

  it('neutralizes formula injection prefixes (=, +, -, @)', () => {
    expect(escapeCsvCell('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)");
    expect(escapeCsvCell('+1234')).toBe("'+1234");
    expect(escapeCsvCell('-cmd')).toBe("'-cmd");
    expect(escapeCsvCell('@SUM(A1)')).toBe("'@SUM(A1)");
  });

  it('quotes formula-prefixed values that also contain commas or quotes', () => {
    expect(escapeCsvCell('=HYPERLINK("a","b")')).toBe(
      '"\'=HYPERLINK(""a"",""b"")"',
    );
  });
});

describe('buildWeekAttendanceCsv', () => {
  it('formats headers and Submitted, Late permitted, and Missed status cells', () => {
    const submittedAt = new Date('2026-05-02T17:30:00.000Z');
    const csv = buildWeekAttendanceCsv({
      weekNumber: 3,
      attendanceDate: '2026-05-02',
      rows: [
        {
          name: 'Almaz, Tadesse',
          submitted: true,
          hasLatePermission: false,
          submittedAt,
        },
        {
          name: 'Bereket',
          submitted: false,
          hasLatePermission: true,
          submittedAt: null,
        },
        {
          name: 'Chaltu',
          submitted: false,
          hasLatePermission: false,
          submittedAt: null,
        },
      ],
    });

    const lines = csv.split('\r\n');
    expect(lines).toEqual([
      'Week,Date,Member,Status,Submitted At',
      'Week 3,2026-05-02,"Almaz, Tadesse",Submitted,2026-05-02T17:30:00.000Z',
      'Week 3,2026-05-02,Bereket,Late permitted,',
      'Week 3,2026-05-02,Chaltu,Missed,',
    ]);
  });
});

describe('buildBookMatrixCsv', () => {
  it('formats book matrix headers, per-week statuses, attended count, total weeks, and rate', () => {
    const csv = buildBookMatrixCsv({
      bookTitle: 'The Purpose Driven Life',
      weeks: [
        { id: 'w1', attendanceNumber: 1, attendanceDate: '2026-05-02' },
        { id: 'w2', attendanceNumber: 2, attendanceDate: '2026-05-09' },
        { id: 'w3', attendanceNumber: 3, attendanceDate: '2026-05-16' },
      ],
      members: [
        {
          id: 'm1',
          name: 'Almaz',
          submittedWeekIds: ['w1', 'w3'],
          latePermittedWeekIds: ['w2'],
          attended: 2,
          totalWeeks: 3,
          rate: 67,
        },
        {
          id: 'm2',
          name: 'Dawit "D"',
          submittedWeekIds: [],
          latePermittedWeekIds: [],
          attended: 0,
          totalWeeks: 0,
          rate: null,
        },
      ],
    });

    const lines = csv.split('\r\n');
    expect(lines).toEqual([
      'Member,Week 1 (2026-05-02),Week 2 (2026-05-09),Week 3 (2026-05-16),Attended,Total Weeks,Rate',
      'Almaz,Submitted,Late permitted,Submitted,2,3,67%',
      '"Dawit ""D""",Missed,Missed,Missed,0,0,',
    ]);
  });
});
