import 'server-only';

import { and, desc, eq, gt, inArray, isNull, lte, or } from 'drizzle-orm';

import { db } from '@/db';
import {
  attendanceLatePermissions,
  attendanceWeeks,
  batchDailyTasks,
  bookReflections,
  books,
  curriculumSteps,
  dailyProgress,
  profiles,
} from '@/db/schema';
import { getMemberAttendanceStats } from '@/lib/services/curriculum/attendance';
import {
  getMembersForViewer,
  type MemberScope,
} from '@/lib/services/curriculum/members';
import { getPaceDayContext } from '@/lib/services/curriculum/pace-day';

export type MemberActivityRow = {
  id: string;
  name: string;
  telegramUsername: string | null;
  phone: string | null;
  tasksDone: number;
  totalTasks: number;
  readingStreak: number;
  attendanceRate: number | null;
  attendedWeeks: number;
  totalWeeks: number;
  missedInARow: number;
  needsFollowUp: boolean;
};

export type PaceGroupMembersData = {
  group: {
    id: string;
    name: string;
    batchId: string;
    batchName: string;
  };
  book: {
    id: string;
    title: string;
    author: string | null;
  };
  scope: MemberScope['kind'];
  groupSize: number;
  totalPublishedTasks: number;
  weeksCounted: number;
  groupAttendanceRate: number | null;
  members: MemberActivityRow[];
};

/**
 * Counts consecutive published reading tasks from the latest backwards that are
 * marked done. Break, rest, and attendance days have no published task, so they
 * do not break streaks.
 */
export function computeReadingStreak(
  orderedPublishedTaskIdsDesc: string[],
  doneTaskIds: Set<string>,
): number {
  let streak = 0;
  for (const taskId of orderedPublishedTaskIdsDesc) {
    if (!doneTaskIds.has(taskId)) break;
    streak += 1;
  }
  return streak;
}

/**
 * Loads the authorized members roster for a pace group, including contact info,
 * active-book daily reading completion, reading streak, and attendance stats.
 */
export async function getPaceGroupMembersData(
  groupId: string,
  today: string,
  scope: MemberScope,
): Promise<PaceGroupMembersData | null> {
  const ctx = await getPaceDayContext(groupId, today);
  if (!ctx) return null;

  const viewerMembers = await getMembersForViewer(groupId, scope);
  const memberIds = viewerMembers.mine.map((m) => m.id);

  const publishedTasks = await db
    .select({ id: batchDailyTasks.id })
    .from(batchDailyTasks)
    .innerJoin(
      curriculumSteps,
      eq(curriculumSteps.id, batchDailyTasks.curriculumStepId),
    )
    .where(
      and(
        eq(batchDailyTasks.paceGroupId, groupId),
        eq(batchDailyTasks.publicationStatus, 'published'),
        eq(curriculumSteps.catalogSlotId, ctx.group.activeCatalogSlotId),
        lte(batchDailyTasks.scheduledDate, today),
      ),
    )
    .orderBy(
      desc(batchDailyTasks.scheduledDate),
      desc(batchDailyTasks.batchDayNumber),
    );

  const orderedTaskIdsDesc = publishedTasks.map((t) => t.id);

  const [contactRows, doneRows, attendanceSummary] = await Promise.all([
    memberIds.length > 0
      ? db
          .select({
            id: profiles.id,
            telegramUsername: profiles.telegramUsername,
            phone: profiles.phone,
          })
          .from(profiles)
          .where(inArray(profiles.id, memberIds))
      : Promise.resolve([]),
    memberIds.length > 0 && orderedTaskIdsDesc.length > 0
      ? db
          .select({
            profileId: dailyProgress.profileId,
            taskId: dailyProgress.taskId,
          })
          .from(dailyProgress)
          .where(
            and(
              inArray(dailyProgress.profileId, memberIds),
              inArray(dailyProgress.taskId, orderedTaskIdsDesc),
              eq(dailyProgress.status, 'done'),
            ),
          )
      : Promise.resolve([]),
    getMemberAttendanceStats(ctx, viewerMembers),
  ]);

  const contactByProfileId = new Map(contactRows.map((c) => [c.id, c]));
  const doneTasksByProfileId = new Map<string, Set<string>>();
  for (const row of doneRows) {
    const existing = doneTasksByProfileId.get(row.profileId);
    if (existing) {
      existing.add(row.taskId);
    } else {
      doneTasksByProfileId.set(row.profileId, new Set([row.taskId]));
    }
  }
  const attendanceByProfileId = new Map(
    attendanceSummary.stats.map((s) => [s.id, s]),
  );

  const members: MemberActivityRow[] = viewerMembers.mine.map((member) => {
    const contact = contactByProfileId.get(member.id);
    const doneSet = doneTasksByProfileId.get(member.id) ?? new Set<string>();
    const attendance = attendanceByProfileId.get(member.id);

    return {
      id: member.id,
      name: member.name,
      telegramUsername: contact?.telegramUsername ?? null,
      phone: contact?.phone ?? null,
      tasksDone: doneSet.size,
      totalTasks: orderedTaskIdsDesc.length,
      readingStreak: computeReadingStreak(orderedTaskIdsDesc, doneSet),
      attendanceRate: attendance?.rate ?? null,
      attendedWeeks: attendance?.attended ?? 0,
      totalWeeks: attendance?.weeks ?? attendanceSummary.weeksCounted,
      missedInARow: attendance?.missedInARow ?? 0,
      needsFollowUp: attendance?.needsFollowUp ?? false,
    };
  });

  return {
    group: {
      id: ctx.group.id,
      name: ctx.group.name,
      batchId: ctx.group.batchId,
      batchName: ctx.group.batchName,
    },
    book: {
      id: ctx.book.id,
      title: ctx.book.title,
      author: ctx.book.author,
    },
    scope: viewerMembers.scope.kind,
    groupSize: viewerMembers.groupSize,
    totalPublishedTasks: orderedTaskIdsDesc.length,
    weeksCounted: attendanceSummary.weeksCounted,
    groupAttendanceRate: attendanceSummary.rate,
    members,
  };
}

export type MemberWeekAttendanceStatus =
  'submitted' | 'late_permitted' | 'missed' | 'open';

export type MemberDetailWeek = {
  id: string;
  attendanceNumber: number;
  attendanceDate: string;
  closesAt: Date | null;
  isClosed: boolean;
  submittedAt: Date | null;
  hasLatePermission: boolean;
  status: MemberWeekAttendanceStatus;
};

export type MemberDetailDailyTask = {
  id: string;
  stepNumber: number;
  startPage: number;
  endPage: number;
  scheduledDate: string;
  done: boolean;
};

export type MemberDetailBookSummary = {
  bookId: string;
  bookTitle: string;
  attended: number;
  totalWeeks: number;
  rate: number | null;
};

export type PaceGroupMemberDetail = {
  group: {
    id: string;
    name: string;
    batchId: string;
    batchName: string;
  };
  member: {
    id: string;
    name: string;
    telegramUsername: string | null;
    phone: string | null;
  };
  stats: {
    currentStreak: number;
    tasksDone: number;
    totalTasks: number;
    currentBookRate: number | null;
    overallRate: number | null;
    missedInARow: number;
  };
  currentBook: {
    id: string;
    title: string;
    author: string | null;
    weeks: MemberDetailWeek[];
    dailyTasks: MemberDetailDailyTask[];
  };
  allBooks: MemberDetailBookSummary[];
};

/**
 * Resolves a member's attendance status for a single published week.
 */
export function resolveWeekAttendanceStatus(params: {
  submitted: boolean;
  isClosed: boolean;
  hasLatePermission: boolean;
}): MemberWeekAttendanceStatus {
  if (params.submitted) return 'submitted';
  if (!params.isClosed) return 'open';
  if (params.hasLatePermission) return 'late_permitted';
  return 'missed';
}

/**
 * Summarizes attendance across closed weeks (ordered newest first) for a book.
 */
export function summarizeBookAttendance(
  orderedWeeksDesc: Array<{ id: string; isClosed: boolean }>,
  submittedWeekIds: Set<string>,
) {
  const closedWeeks = orderedWeeksDesc.filter((w) => w.isClosed);
  let attended = 0;
  let missedInARow = 0;

  for (const week of closedWeeks) {
    if (submittedWeekIds.has(week.id)) {
      attended += 1;
    } else if (attended === 0) {
      missedInARow += 1;
    }
  }

  const totalWeeks = closedWeeks.length;
  return {
    attended,
    totalWeeks,
    rate: totalWeeks > 0 ? Math.round((attended / totalWeeks) * 100) : null,
    missedInARow,
  };
}

/**
 * Loads detailed activity, attendance, and reading history for one member
 * within the caller's authorized scope. Returns null if the group or member
 * is outside the caller's scope.
 */
export async function getPaceGroupMemberDetail(
  groupId: string,
  memberId: string,
  today: string,
  scope: MemberScope,
): Promise<PaceGroupMemberDetail | null> {
  const ctx = await getPaceDayContext(groupId, today);
  if (!ctx) return null;

  const viewerMembers = await getMembersForViewer(groupId, scope);
  const authorizedMember = viewerMembers.mine.find((m) => m.id === memberId);
  if (!authorizedMember) return null;

  const now = new Date();

  const [profileRows, publishedTasks, allGroupWeeks] = await Promise.all([
    db
      .select({
        id: profiles.id,
        firstName: profiles.firstName,
        fatherName: profiles.fatherName,
        grandfatherName: profiles.grandfatherName,
        telegramUsername: profiles.telegramUsername,
        phone: profiles.phone,
      })
      .from(profiles)
      .where(eq(profiles.id, memberId)),
    db
      .select({
        id: batchDailyTasks.id,
        stepNumber: curriculumSteps.stepNumber,
        startPage: curriculumSteps.startPage,
        endPage: curriculumSteps.endPage,
        scheduledDate: batchDailyTasks.scheduledDate,
      })
      .from(batchDailyTasks)
      .innerJoin(
        curriculumSteps,
        eq(curriculumSteps.id, batchDailyTasks.curriculumStepId),
      )
      .where(
        and(
          eq(batchDailyTasks.paceGroupId, groupId),
          eq(batchDailyTasks.publicationStatus, 'published'),
          eq(curriculumSteps.catalogSlotId, ctx.group.activeCatalogSlotId),
          lte(batchDailyTasks.scheduledDate, today),
        ),
      )
      .orderBy(
        desc(batchDailyTasks.scheduledDate),
        desc(batchDailyTasks.batchDayNumber),
      ),
    db
      .select({
        id: attendanceWeeks.id,
        bookId: attendanceWeeks.bookId,
        bookTitle: books.title,
        attendanceNumber: attendanceWeeks.attendanceNumber,
        attendanceDate: attendanceWeeks.attendanceDate,
        closesAt: attendanceWeeks.closesAt,
      })
      .from(attendanceWeeks)
      .innerJoin(books, eq(books.id, attendanceWeeks.bookId))
      .where(
        and(
          eq(attendanceWeeks.paceGroupId, groupId),
          eq(attendanceWeeks.status, 'published'),
        ),
      )
      .orderBy(
        desc(attendanceWeeks.attendanceDate),
        desc(attendanceWeeks.attendanceNumber),
      ),
  ]);

  const orderedTaskIdsDesc = publishedTasks.map((t) => t.id);
  const allWeekIds = allGroupWeeks.map((w) => w.id);
  const currentBookWeekIds = allGroupWeeks
    .filter((w) => w.bookId === ctx.book.id)
    .map((w) => w.id);

  const [doneRows, reflectionRows, latePermissionRows] = await Promise.all([
    orderedTaskIdsDesc.length > 0
      ? db
          .select({ taskId: dailyProgress.taskId })
          .from(dailyProgress)
          .where(
            and(
              eq(dailyProgress.profileId, memberId),
              inArray(dailyProgress.taskId, orderedTaskIdsDesc),
              eq(dailyProgress.status, 'done'),
            ),
          )
      : Promise.resolve([]),
    allWeekIds.length > 0
      ? db
          .select({
            weekId: bookReflections.weekId,
            postedAt: bookReflections.postedAt,
          })
          .from(bookReflections)
          .where(
            and(
              eq(bookReflections.profileId, memberId),
              eq(bookReflections.visibility, 'public'),
              inArray(bookReflections.weekId, allWeekIds),
            ),
          )
      : Promise.resolve([]),
    currentBookWeekIds.length > 0
      ? db
          .select({ weekId: attendanceLatePermissions.weekId })
          .from(attendanceLatePermissions)
          .where(
            and(
              eq(attendanceLatePermissions.profileId, memberId),
              inArray(attendanceLatePermissions.weekId, currentBookWeekIds),
              or(
                isNull(attendanceLatePermissions.expiresAt),
                gt(attendanceLatePermissions.expiresAt, now),
              ),
            ),
          )
      : Promise.resolve([]),
  ]);

  const doneTaskIds = new Set(doneRows.map((r) => r.taskId));
  const submittedAtByWeekId = new Map<string, Date>();
  for (const row of reflectionRows) {
    if (row.weekId !== null) {
      submittedAtByWeekId.set(row.weekId, row.postedAt);
    }
  }
  const submittedWeekIds = new Set(submittedAtByWeekId.keys());
  const latePermissionWeekIds = new Set(
    latePermissionRows.map((r) => r.weekId),
  );

  const weeksWithClosedFlag = allGroupWeeks.map((w) => ({
    ...w,
    isClosed: w.closesAt !== null && w.closesAt <= now,
  }));

  const currentBookWeeksRaw = weeksWithClosedFlag.filter(
    (w) => w.bookId === ctx.book.id,
  );
  const currentBookWeeks: MemberDetailWeek[] = currentBookWeeksRaw.map((w) => {
    const submittedAt = submittedAtByWeekId.get(w.id) ?? null;
    const hasLatePermission = latePermissionWeekIds.has(w.id);
    return {
      id: w.id,
      attendanceNumber: w.attendanceNumber,
      attendanceDate: w.attendanceDate,
      closesAt: w.closesAt,
      isClosed: w.isClosed,
      submittedAt,
      hasLatePermission,
      status: resolveWeekAttendanceStatus({
        submitted: submittedAt !== null,
        isClosed: w.isClosed,
        hasLatePermission,
      }),
    };
  });

  const currentBookSummary = summarizeBookAttendance(
    currentBookWeeksRaw,
    submittedWeekIds,
  );

  const weeksByBookId = new Map<
    string,
    {
      bookTitle: string;
      weeks: typeof weeksWithClosedFlag;
    }
  >();
  for (const week of weeksWithClosedFlag) {
    const existing = weeksByBookId.get(week.bookId);
    if (existing) {
      existing.weeks.push(week);
    } else {
      weeksByBookId.set(week.bookId, {
        bookTitle: week.bookTitle,
        weeks: [week],
      });
    }
  }

  const allBooks: MemberDetailBookSummary[] = [];
  let totalClosedWeeksAllBooks = 0;
  let totalAttendedAllBooks = 0;

  for (const [bookId, entry] of weeksByBookId) {
    const hasMemberSubmission = entry.weeks.some((w) =>
      submittedWeekIds.has(w.id),
    );
    if (bookId !== ctx.book.id && !hasMemberSubmission) continue;

    const summary = summarizeBookAttendance(entry.weeks, submittedWeekIds);
    allBooks.push({
      bookId,
      bookTitle: entry.bookTitle,
      attended: summary.attended,
      totalWeeks: summary.totalWeeks,
      rate: summary.rate,
    });
    totalClosedWeeksAllBooks += summary.totalWeeks;
    totalAttendedAllBooks += summary.attended;
  }

  const overallRate =
    totalClosedWeeksAllBooks > 0
      ? Math.round((totalAttendedAllBooks / totalClosedWeeksAllBooks) * 100)
      : null;

  const profileRow = profileRows[0];
  const fullName = profileRow
    ? [profileRow.firstName, profileRow.fatherName, profileRow.grandfatherName]
        .filter(Boolean)
        .join(' ') || authorizedMember.name
    : authorizedMember.name;

  return {
    group: {
      id: ctx.group.id,
      name: ctx.group.name,
      batchId: ctx.group.batchId,
      batchName: ctx.group.batchName,
    },
    member: {
      id: authorizedMember.id,
      name: fullName,
      telegramUsername: profileRow?.telegramUsername ?? null,
      phone: profileRow?.phone ?? null,
    },
    stats: {
      currentStreak: computeReadingStreak(orderedTaskIdsDesc, doneTaskIds),
      tasksDone: doneTaskIds.size,
      totalTasks: publishedTasks.length,
      currentBookRate: currentBookSummary.rate,
      overallRate,
      missedInARow: currentBookSummary.missedInARow,
    },
    currentBook: {
      id: ctx.book.id,
      title: ctx.book.title,
      author: ctx.book.author,
      weeks: currentBookWeeks,
      dailyTasks: publishedTasks.map((t) => ({
        ...t,
        done: doneTaskIds.has(t.id),
      })),
    },
    allBooks,
  };
}
