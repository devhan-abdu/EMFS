import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
  getPaceDayContext,
  getMembersForViewer,
  getMemberAttendanceStats,
  mockSelect,
} = vi.hoisted(() => ({
  getPaceDayContext: vi.fn(),
  getMembersForViewer: vi.fn(),
  getMemberAttendanceStats: vi.fn(),
  mockSelect: vi.fn(),
}));

vi.mock('server-only', () => ({}));

vi.mock('@/db', () => ({
  db: {
    select: (...args: unknown[]) => mockSelect(...args),
  },
}));

vi.mock('@/lib/services/curriculum/pace-day', () => ({
  getPaceDayContext: (...args: unknown[]) => getPaceDayContext(...args),
}));

vi.mock('@/lib/services/curriculum/members', () => ({
  getMembersForViewer: (...args: unknown[]) => getMembersForViewer(...args),
}));

vi.mock('@/lib/services/curriculum/attendance', () => ({
  getMemberAttendanceStats: (...args: unknown[]) =>
    getMemberAttendanceStats(...args),
}));

import {
  computeReadingStreak,
  getPaceGroupMemberDetail,
  getPaceGroupMembersData,
  resolveWeekAttendanceStatus,
  summarizeBookAttendance,
} from '@/lib/services/curriculum/member-activity';

function createQueryChain(result: unknown) {
  const chain: Record<string, unknown> = {};
  const methods = ['from', 'innerJoin', 'where', 'orderBy'];
  for (const method of methods) {
    chain[method] = vi.fn(() => chain);
  }
  chain.then = (resolve: (value: unknown) => unknown) =>
    Promise.resolve(result).then(resolve);
  return chain;
}

describe('computeReadingStreak', () => {
  it('returns 0 when there are no published tasks', () => {
    expect(computeReadingStreak([], new Set(['t1']))).toBe(0);
  });

  it('returns 0 when the latest published task is not done', () => {
    expect(
      computeReadingStreak(['t3', 't2', 't1'], new Set(['t2', 't1'])),
    ).toBe(0);
  });

  it('counts consecutive published tasks from latest backwards', () => {
    expect(
      computeReadingStreak(
        ['t4', 't3', 't2', 't1'],
        new Set(['t4', 't3', 't1']),
      ),
    ).toBe(2);
  });

  it('does not break streaks across break, rest, or attendance days with no published task', () => {
    // Only reading days have published task IDs; break/rest/attendance days are absent.
    const publishedAfterBreak = ['mon-task', 'fri-task', 'thu-task'];
    const done = new Set(['mon-task', 'fri-task', 'thu-task']);
    expect(computeReadingStreak(publishedAfterBreak, done)).toBe(3);
  });
});

describe('getPaceGroupMembersData', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns null when the pace group does not exist', async () => {
    getPaceDayContext.mockResolvedValueOnce(null);

    const result = await getPaceGroupMembersData(
      'missing-group',
      '2026-04-10',
      {
        kind: 'all',
      },
    );

    expect(result).toBeNull();
    expect(getMembersForViewer).not.toHaveBeenCalled();
  });

  it('enforces member scope isolation and computes reading streaks and contact info', async () => {
    const ctx = {
      today: '2026-04-10',
      group: {
        id: 'group-1',
        name: 'Morning Readers',
        batchId: 'batch-1',
        batchName: 'Batch 1',
        activeCatalogSlotId: 'slot-1',
      },
      book: {
        id: 'book-1',
        title: 'Mere Christianity',
        author: 'C.S. Lewis',
      },
    };
    getPaceDayContext.mockResolvedValueOnce(ctx);

    const assignedScope = {
      kind: 'assigned' as const,
      adminProfileId: 'admin-1',
    };
    getMembersForViewer.mockResolvedValueOnce({
      scope: assignedScope,
      mine: [
        { id: 'm1', name: 'Abebe Bikila' },
        { id: 'm2', name: 'Tigist Haile' },
      ],
      groupSize: 12,
    });

    // 1st select: publishedTasks
    // 2nd select: profiles (contact info)
    // 3rd select: dailyProgress (done rows)
    mockSelect
      .mockReturnValueOnce(
        createQueryChain([{ id: 't3' }, { id: 't2' }, { id: 't1' }]),
      )
      .mockReturnValueOnce(
        createQueryChain([
          { id: 'm1', telegramUsername: 'abebe_tg', phone: '+251911000001' },
          { id: 'm2', telegramUsername: null, phone: null },
        ]),
      )
      .mockReturnValueOnce(
        createQueryChain([
          { profileId: 'm1', taskId: 't3' },
          { profileId: 'm1', taskId: 't2' },
          { profileId: 'm2', taskId: 't2' },
          { profileId: 'm2', taskId: 't1' },
        ]),
      );

    getMemberAttendanceStats.mockResolvedValueOnce({
      weeksCounted: 4,
      latestCountedNumber: 4,
      rate: 50,
      followUp: [],
      stats: [
        {
          id: 'm1',
          name: 'Abebe Bikila',
          attended: 4,
          weeks: 4,
          rate: 100,
          missedInARow: 0,
          lastAttendedNumber: 4,
          needsFollowUp: false,
        },
        {
          id: 'm2',
          name: 'Tigist Haile',
          attended: 1,
          weeks: 4,
          rate: 25,
          missedInARow: 3,
          lastAttendedNumber: 1,
          needsFollowUp: true,
        },
      ],
    });

    const data = await getPaceGroupMembersData(
      'group-1',
      '2026-04-10',
      assignedScope,
    );

    expect(getMembersForViewer).toHaveBeenCalledWith('group-1', assignedScope);
    expect(data).not.toBeNull();
    expect(data?.scope).toBe('assigned');
    expect(data?.groupSize).toBe(12);
    expect(data?.totalPublishedTasks).toBe(3);
    expect(data?.members).toEqual([
      {
        id: 'm1',
        name: 'Abebe Bikila',
        telegramUsername: 'abebe_tg',
        phone: '+251911000001',
        tasksDone: 2,
        totalTasks: 3,
        readingStreak: 2,
        attendanceRate: 100,
        attendedWeeks: 4,
        totalWeeks: 4,
        missedInARow: 0,
        needsFollowUp: false,
      },
      {
        id: 'm2',
        name: 'Tigist Haile',
        telegramUsername: null,
        phone: null,
        tasksDone: 2,
        totalTasks: 3,
        readingStreak: 0,
        attendanceRate: 25,
        attendedWeeks: 1,
        totalWeeks: 4,
        missedInARow: 3,
        needsFollowUp: true,
      },
    ]);
  });

  it('handles an empty authorized member list without querying profiles or progress', async () => {
    getPaceDayContext.mockResolvedValueOnce({
      today: '2026-04-10',
      group: {
        id: 'group-1',
        name: 'Morning Readers',
        batchId: 'batch-1',
        batchName: 'Batch 1',
        activeCatalogSlotId: 'slot-1',
      },
      book: {
        id: 'book-1',
        title: 'Mere Christianity',
        author: 'C.S. Lewis',
      },
    });
    getMembersForViewer.mockResolvedValueOnce({
      scope: { kind: 'assigned', adminProfileId: 'admin-1' },
      mine: [],
      groupSize: 5,
    });
    mockSelect.mockReturnValueOnce(createQueryChain([{ id: 't1' }]));
    getMemberAttendanceStats.mockResolvedValueOnce({
      weeksCounted: 0,
      latestCountedNumber: null,
      rate: null,
      followUp: [],
      stats: [],
    });

    const data = await getPaceGroupMembersData('group-1', '2026-04-10', {
      kind: 'assigned',
      adminProfileId: 'admin-1',
    });

    expect(mockSelect).toHaveBeenCalledTimes(1);
    expect(data?.members).toEqual([]);
    expect(data?.groupSize).toBe(5);
  });
});

describe('resolveWeekAttendanceStatus', () => {
  it('returns submitted when a reflection was posted even if closed', () => {
    expect(
      resolveWeekAttendanceStatus({
        submitted: true,
        isClosed: true,
        hasLatePermission: false,
      }),
    ).toBe('submitted');
  });

  it('returns open when week is not closed and not submitted', () => {
    expect(
      resolveWeekAttendanceStatus({
        submitted: false,
        isClosed: false,
        hasLatePermission: false,
      }),
    ).toBe('open');
  });

  it('returns late_permitted when closed, not submitted, and has late permission', () => {
    expect(
      resolveWeekAttendanceStatus({
        submitted: false,
        isClosed: true,
        hasLatePermission: true,
      }),
    ).toBe('late_permitted');
  });

  it('returns missed when closed, not submitted, and no late permission', () => {
    expect(
      resolveWeekAttendanceStatus({
        submitted: false,
        isClosed: true,
        hasLatePermission: false,
      }),
    ).toBe('missed');
  });
});

describe('summarizeBookAttendance', () => {
  it('counts only closed weeks and computes rate and missedInARow from newest closed week', () => {
    const summary = summarizeBookAttendance(
      [
        { id: 'w4', isClosed: false },
        { id: 'w3', isClosed: true },
        { id: 'w2', isClosed: true },
        { id: 'w1', isClosed: true },
      ],
      new Set(['w1']),
    );
    expect(summary).toEqual({
      attended: 1,
      totalWeeks: 3,
      rate: 33,
      missedInARow: 2,
    });
  });

  it('returns null rate when no closed weeks exist', () => {
    const summary = summarizeBookAttendance(
      [{ id: 'w1', isClosed: false }],
      new Set(),
    );
    expect(summary).toEqual({
      attended: 0,
      totalWeeks: 0,
      rate: null,
      missedInARow: 0,
    });
  });
});

describe('getPaceGroupMemberDetail', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns null when the pace group does not exist', async () => {
    getPaceDayContext.mockResolvedValueOnce(null);

    const result = await getPaceGroupMemberDetail(
      'missing-group',
      'm1',
      '2026-04-10',
      { kind: 'all' },
    );

    expect(result).toBeNull();
    expect(getMembersForViewer).not.toHaveBeenCalled();
  });

  it('returns null for an unauthorized/unassigned memberId under pace_admin scope', async () => {
    getPaceDayContext.mockResolvedValueOnce({
      today: '2026-04-10',
      group: {
        id: 'group-1',
        name: 'Morning Readers',
        batchId: 'batch-1',
        batchName: 'Batch 1',
        activeCatalogSlotId: 'slot-1',
      },
      book: {
        id: 'book-1',
        title: 'Mere Christianity',
        author: 'C.S. Lewis',
      },
    });
    const assignedScope = {
      kind: 'assigned' as const,
      adminProfileId: 'admin-1',
    };
    getMembersForViewer.mockResolvedValueOnce({
      scope: assignedScope,
      mine: [{ id: 'm1', name: 'Abebe Bikila' }],
      groupSize: 10,
    });

    const result = await getPaceGroupMemberDetail(
      'group-1',
      'unassigned-member',
      '2026-04-10',
      assignedScope,
    );

    expect(getMembersForViewer).toHaveBeenCalledWith('group-1', assignedScope);
    expect(result).toBeNull();
    expect(mockSelect).not.toHaveBeenCalled();
  });

  it('returns summary stats, currentBook weeks/tasks, and allBooks history for an authorized member', async () => {
    getPaceDayContext.mockResolvedValueOnce({
      today: '2026-04-10',
      group: {
        id: 'group-1',
        name: 'Morning Readers',
        batchId: 'batch-1',
        batchName: 'Batch 1',
        activeCatalogSlotId: 'slot-1',
      },
      book: {
        id: 'book-2',
        title: 'Mere Christianity',
        author: 'C.S. Lewis',
      },
    });
    const allScope = { kind: 'all' as const };
    getMembersForViewer.mockResolvedValueOnce({
      scope: allScope,
      mine: [{ id: 'm1', name: 'Abebe Bikila' }],
      groupSize: 10,
    });

    const pastClosed = new Date('2026-04-01T20:59:00Z');
    const futureOpen = new Date('2099-04-17T20:59:00Z');
    const postedAt1 = new Date('2026-04-01T18:00:00Z');
    const postedAtPrev = new Date('2026-03-01T18:00:00Z');

    // 1. profile contact row
    // 2. published reading tasks for active book
    // 3. all published attendance_weeks for this paceGroupId joined with books
    // 4. dailyProgress done rows for member
    // 5. bookReflections public rows for member across group weeks
    // 6. attendanceLatePermissions active rows for member across current book weeks
    mockSelect
      .mockReturnValueOnce(
        createQueryChain([
          {
            id: 'm1',
            name: 'Abebe Bikila',
            telegramUsername: 'abebe_tg',
            phone: '+251911000001',
          },
        ]),
      )
      .mockReturnValueOnce(
        createQueryChain([
          {
            id: 't2',
            stepNumber: 2,
            startPage: 11,
            endPage: 20,
            scheduledDate: '2026-04-09',
          },
          {
            id: 't1',
            stepNumber: 1,
            startPage: 1,
            endPage: 10,
            scheduledDate: '2026-04-08',
          },
        ]),
      )
      .mockReturnValueOnce(
        createQueryChain([
          {
            id: 'w-cur-3',
            bookId: 'book-2',
            bookTitle: 'Mere Christianity',
            attendanceNumber: 3,
            attendanceDate: '2026-04-10',
            closesAt: futureOpen,
          },
          {
            id: 'w-cur-2',
            bookId: 'book-2',
            bookTitle: 'Mere Christianity',
            attendanceNumber: 2,
            attendanceDate: '2026-04-03',
            closesAt: pastClosed,
          },
          {
            id: 'w-cur-1',
            bookId: 'book-2',
            bookTitle: 'Mere Christianity',
            attendanceNumber: 1,
            attendanceDate: '2026-03-27',
            closesAt: pastClosed,
          },
          {
            id: 'w-old-1',
            bookId: 'book-1',
            bookTitle: 'The Screwtape Letters',
            attendanceNumber: 1,
            attendanceDate: '2026-02-27',
            closesAt: pastClosed,
          },
        ]),
      )
      .mockReturnValueOnce(createQueryChain([{ taskId: 't2' }]))
      .mockReturnValueOnce(
        createQueryChain([
          { weekId: 'w-cur-1', postedAt: postedAt1 },
          { weekId: 'w-old-1', postedAt: postedAtPrev },
        ]),
      )
      .mockReturnValueOnce(createQueryChain([{ weekId: 'w-cur-2' }]));

    const detail = await getPaceGroupMemberDetail(
      'group-1',
      'm1',
      '2026-04-10',
      allScope,
    );

    expect(detail).not.toBeNull();
    expect(detail?.member).toEqual({
      id: 'm1',
      name: 'Abebe Bikila',
      telegramUsername: 'abebe_tg',
      phone: '+251911000001',
    });
    expect(detail?.stats).toEqual({
      currentStreak: 1,
      tasksDone: 1,
      totalTasks: 2,
      currentBookRate: 50,
      overallRate: 67,
      missedInARow: 1,
    });
    expect(detail?.currentBook.weeks).toEqual([
      {
        id: 'w-cur-3',
        attendanceNumber: 3,
        attendanceDate: '2026-04-10',
        closesAt: futureOpen,
        isClosed: false,
        submittedAt: null,
        hasLatePermission: false,
        status: 'open',
      },
      {
        id: 'w-cur-2',
        attendanceNumber: 2,
        attendanceDate: '2026-04-03',
        closesAt: pastClosed,
        isClosed: true,
        submittedAt: null,
        hasLatePermission: true,
        status: 'late_permitted',
      },
      {
        id: 'w-cur-1',
        attendanceNumber: 1,
        attendanceDate: '2026-03-27',
        closesAt: pastClosed,
        isClosed: true,
        submittedAt: postedAt1,
        hasLatePermission: false,
        status: 'submitted',
      },
    ]);
    expect(detail?.currentBook.dailyTasks).toEqual([
      {
        id: 't2',
        stepNumber: 2,
        startPage: 11,
        endPage: 20,
        scheduledDate: '2026-04-09',
        done: true,
      },
      {
        id: 't1',
        stepNumber: 1,
        startPage: 1,
        endPage: 10,
        scheduledDate: '2026-04-08',
        done: false,
      },
    ]);
    expect(detail?.allBooks).toEqual([
      {
        bookId: 'book-2',
        bookTitle: 'Mere Christianity',
        attended: 1,
        totalWeeks: 2,
        rate: 50,
      },
      {
        bookId: 'book-1',
        bookTitle: 'The Screwtape Letters',
        attended: 1,
        totalWeeks: 1,
        rate: 100,
      },
    ]);
  });
});
