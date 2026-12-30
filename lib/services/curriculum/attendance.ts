import { and, desc, eq, gt, inArray, isNull, or } from 'drizzle-orm';

import { db } from '@/db';
import {
  attendanceLatePermissions,
  attendanceWeeks,
  bookReflections,
} from '@/db/schema';
import { buildDefaultAttendanceReminderHtml } from '@/lib/curriculum/day-status';
import type {
  GroupMember,
  ViewerMembers,
} from '@/lib/services/curriculum/members';
import type { PaceDayContext } from '@/lib/services/curriculum/pace-day';

type Week = typeof attendanceWeeks.$inferSelect;

export type SendReminder = (
  html: string,
  weekId: string,
) => Promise<{ chatId: string; messageId: number }>;

export type Result<T = object> =
  ({ ok: true } & T) | { ok: false; error: string };

function isClosed(week: Week, at = new Date()) {
  return week.closesAt !== null && week.closesAt <= at;
}

// Published weeks of the current book
function getPublishedWeeks(ctx: PaceDayContext) {
  return db
    .select()
    .from(attendanceWeeks)
    .where(
      and(
        eq(attendanceWeeks.paceGroupId, ctx.group.id),
        eq(attendanceWeeks.bookId, ctx.book.id),
        eq(attendanceWeeks.status, 'published'),
      ),
    )
    .orderBy(desc(attendanceWeeks.attendanceNumber));
}

async function getSubmissions(weekIds: string[], memberIds: string[]) {
  if (weekIds.length === 0 || memberIds.length === 0)
    return new Map<string, Date>();

  const rows = await db
    .select({
      profileId: bookReflections.profileId,
      weekId: bookReflections.weekId,
      postedAt: bookReflections.postedAt,
    })
    .from(bookReflections)
    .where(
      and(
        eq(bookReflections.visibility, 'public'),
        inArray(bookReflections.weekId, weekIds),
        inArray(bookReflections.profileId, memberIds),
      ),
    );

  return new Map(
    rows.map((row) => [`${row.profileId}:${row.weekId}`, row.postedAt]),
  );
}

async function getLatePermissionsForWeeks(
  weekIds: string[],
  memberIds: string[],
) {
  if (weekIds.length === 0 || memberIds.length === 0) return new Set<string>();

  const now = new Date();
  const rows = await db
    .select({
      profileId: attendanceLatePermissions.profileId,
      weekId: attendanceLatePermissions.weekId,
    })
    .from(attendanceLatePermissions)
    .where(
      and(
        inArray(attendanceLatePermissions.weekId, weekIds),
        inArray(attendanceLatePermissions.profileId, memberIds),
        or(
          isNull(attendanceLatePermissions.expiresAt),
          gt(attendanceLatePermissions.expiresAt, now),
        ),
      ),
    );

  return new Set(rows.map((row) => `${row.profileId}:${row.weekId}`));
}

async function getLatePermissions(weekId: string, memberIds: string[]) {
  if (memberIds.length === 0) return new Set<string>();

  const keys = await getLatePermissionsForWeeks([weekId], memberIds);
  return new Set([...keys].map((key) => key.slice(0, key.indexOf(':'))));
}
function countSubmitted(
  first: Map<string, Date>,
  members: GroupMember[],
  weekId: string,
) {
  return members.filter((m) => first.has(`${m.id}:${weekId}`)).length;
}

export async function publishAttendanceWeek(
  ctx: PaceDayContext,
  input: { html: string; closesAt?: Date | null },
  send: SendReminder,
): Promise<Result<{ weekId: string }>> {
  if (ctx.group.archived || !ctx.status.canSendAttendanceReminder) {
    return { ok: false, error: 'A reminder cannot be sent now.' };
  }
  if (!input.html.trim()) return { ok: false, error: 'The message is empty.' };
  if (input.closesAt && input.closesAt <= new Date()) {
    return { ok: false, error: 'The closing time must be in the future.' };
  }

  // Next number = last published number of this book + 1.
  const [latest] = await getPublishedWeeks(ctx).limit(1);
  const attendanceNumber = (latest?.attendanceNumber ?? 0) + 1;

  // Remove only a FAILED try of this week, so it can be sent again.
  await db
    .delete(attendanceWeeks)
    .where(
      and(
        eq(attendanceWeeks.paceGroupId, ctx.group.id),
        eq(attendanceWeeks.status, 'failed'),
        or(
          and(
            eq(attendanceWeeks.bookId, ctx.book.id),
            eq(attendanceWeeks.attendanceNumber, attendanceNumber),
          ),
          eq(attendanceWeeks.attendanceDate, ctx.today),
        ),
      ),
    );

  const [week] = await db
    .insert(attendanceWeeks)
    .values({
      paceGroupId: ctx.group.id,
      bookId: ctx.book.id,
      attendanceNumber,
      attendanceDate: ctx.today,
      status: 'sending',
      closesAt: input.closesAt ?? null,
    })
    .onConflictDoNothing()
    .returning();

  if (!week)
    return {
      ok: false,
      error: 'This attendance is already posted or being posted.',
    };

  let post: Awaited<ReturnType<SendReminder>>;
  try {
    post = await send(input.html, week.id);
  } catch (error) {
    console.error('Attendance reminder failed', error);
    await db
      .update(attendanceWeeks)
      .set({ status: 'failed' })
      .where(eq(attendanceWeeks.id, week.id));
    return {
      ok: false,
      error: 'Telegram did not accept the message. Please try again.',
    };
  }

  await db
    .update(attendanceWeeks)
    .set({
      status: 'published',
      publishedAt: new Date(),
      telegramChatId: post.chatId,
      telegramMessageId: post.messageId,
    })
    .where(eq(attendanceWeeks.id, week.id));

  return { ok: true, weekId: week.id };
}

export async function resolveStuckWeek(
  ctx: PaceDayContext,
  weekId: string,
  posted: boolean,
): Promise<Result> {
  const rows = await db
    .update(attendanceWeeks)
    .set(
      posted
        ? { status: 'published', publishedAt: new Date() }
        : { status: 'failed' },
    )
    .where(
      and(
        eq(attendanceWeeks.id, weekId),
        eq(attendanceWeeks.paceGroupId, ctx.group.id),
        eq(attendanceWeeks.status, 'sending'),
      ),
    )
    .returning({ id: attendanceWeeks.id });

  return rows.length
    ? { ok: true }
    : { ok: false, error: 'This week is not stuck.' };
}

export async function closeAttendanceWeek(
  ctx: PaceDayContext,
  weekId: string,
): Promise<Result> {
  const now = new Date();
  const rows = await db
    .update(attendanceWeeks)
    .set({ closesAt: now })
    .where(
      and(
        eq(attendanceWeeks.id, weekId),
        eq(attendanceWeeks.paceGroupId, ctx.group.id),
        eq(attendanceWeeks.status, 'published'),
        or(isNull(attendanceWeeks.closesAt), gt(attendanceWeeks.closesAt, now)),
      ),
    )
    .returning({ id: attendanceWeeks.id });

  return rows.length
    ? { ok: true }
    : { ok: false, error: 'This week is not open.' };
}

/** Lets one member send a reflection for a closed week. */
export async function grantLatePermission(input: {
  weekId: string;
  profileIds: string[];
  grantedBy: string;
  expiresAt?: Date | null;
}): Promise<Result> {
  const profileIds = [...new Set(input.profileIds)];
  if (profileIds.length === 0)
    return { ok: false, error: 'No members selected.' };

  const values = {
    grantedBy: input.grantedBy,
    grantedAt: new Date(),
    expiresAt: input.expiresAt ?? null,
  };

  await db
    .insert(attendanceLatePermissions)
    .values(
      profileIds.map((profileId) => ({
        weekId: input.weekId,
        profileId,
        ...values,
      })),
    )
    .onConflictDoUpdate({
      target: [
        attendanceLatePermissions.weekId,
        attendanceLatePermissions.profileId,
      ],
      set: values,
    });

  return { ok: true };
}

/** Is this week part of this pace group? Check it before giving late permission. */
export async function isWeekInGroup(weekId: string, paceGroupId: string) {
  const [week] = await db
    .select({ id: attendanceWeeks.id })
    .from(attendanceWeeks)
    .where(
      and(
        eq(attendanceWeeks.id, weekId),
        eq(attendanceWeeks.paceGroupId, paceGroupId),
      ),
    );
  return Boolean(week);
}

export async function revokeLatePermission(
  ctx: PaceDayContext,
  members: ViewerMembers,
  input: { weekId: string; profileId: string },
): Promise<Result> {
  const weeks = await getPublishedWeeks(ctx);
  const allowed =
    weeks.some((w) => w.id === input.weekId) &&
    members.mine.some((m) => m.id === input.profileId);
  if (!allowed) return { ok: false, error: 'Not found.' };

  await db
    .delete(attendanceLatePermissions)
    .where(
      and(
        eq(attendanceLatePermissions.weekId, input.weekId),
        eq(attendanceLatePermissions.profileId, input.profileId),
      ),
    );
  return { ok: true };
}

export type AttendanceSubmissionMember = GroupMember & {
  submitted: boolean;
  submittedAt: Date | null;
  hasLatePermission: boolean;
};

/**
 * For the overview and attendance pages.
 * Shows the selected week (defaulting to today's week or the latest published week).
 */
export async function getAttendanceState(
  ctx: PaceDayContext,
  members: ViewerMembers,
  selectedWeekId?: string,
) {
  const weeks = await getPublishedWeeks(ctx);
  const todayWeek = weeks.find((w) => w.attendanceDate === ctx.today) ?? null;
  const focusWeek =
    todayWeek ?? (ctx.status.isAttendanceDay ? null : (weeks[0] ?? null));
  const selectedWeek =
    (selectedWeekId ? weeks.find((w) => w.id === selectedWeekId) : undefined) ??
    focusWeek;
  const nextAttendanceNumber =
    todayWeek?.attendanceNumber ?? (weeks[0]?.attendanceNumber ?? 0) + 1;

  const [unpostedWeek] = await db
    .select()
    .from(attendanceWeeks)
    .where(
      and(
        eq(attendanceWeeks.paceGroupId, ctx.group.id),
        inArray(attendanceWeeks.status, ['sending', 'failed']),
      ),
    )
    .orderBy(desc(attendanceWeeks.createdAt))
    .limit(1);

  const memberIds = members.mine.map((m) => m.id);
  const [submitted, latePermitted] = selectedWeek
    ? await Promise.all([
        getSubmissions([selectedWeek.id], memberIds),
        getLatePermissions(selectedWeek.id, memberIds),
      ])
    : [new Map<string, Date>(), new Set<string>()];

  // Viewer's members, the missing ones first.
  const submissions: AttendanceSubmissionMember[] = selectedWeek
    ? members.mine
        .map((m) => {
          const at = submitted.get(`${m.id}:${selectedWeek.id}`) ?? null;
          return {
            ...m,
            submitted: at !== null,
            submittedAt: at,
            hasLatePermission: latePermitted.has(m.id),
          };
        })
        .sort(
          (a, b) =>
            Number(a.submitted) - Number(b.submitted) ||
            a.name.localeCompare(b.name),
        )
    : [];

  return {
    isAttendanceDay: ctx.status.isAttendanceDay,
    canSendReminder:
      ctx.status.canSendAttendanceReminder && !ctx.group.archived && !todayWeek,
    todayWeek,
    unpostedWeek: unpostedWeek ?? null,
    weeks: weeks.map((w) => ({ ...w, isClosed: isClosed(w) })),
    focusWeek,
    selectedWeek,
    isFocusWeekClosed: focusWeek ? isClosed(focusWeek) : false,
    isSelectedWeekClosed: selectedWeek ? isClosed(selectedWeek) : false,
    nextAttendanceNumber,
    defaultReminderHtml: buildDefaultAttendanceReminderHtml({
      groupName: ctx.group.name,
      bookTitle: ctx.book.title,
      attendanceNumber: nextAttendanceNumber,
    }),
    submissions,
    submittedCount: submissions.filter((s) => s.submitted).length,
    memberCount: members.mine.length,
    missing: submissions.filter((s) => !s.submitted),
  };
}

export type MemberAttendanceStats = GroupMember & {
  attended: number;
  weeks: number;
  /** 0-100, or null when no week is closed yet. */
  rate: number | null;
  missedInARow: number;
  lastAttendedNumber: number | null;
  needsFollowUp: boolean;
};

/**
 * Stats use closed weeks only, so nobody is "missed" while they can still submit.
 * Note: a member who joined late is still counted for earlier weeks.
 */
export async function getMemberAttendanceStats(
  ctx: PaceDayContext,
  members: ViewerMembers,
) {
  const counted = (await getPublishedWeeks(ctx)).filter((w) => isClosed(w)); // newest first
  const first = await getSubmissions(
    counted.map((w) => w.id),
    members.mine.map((m) => m.id),
  );

  const stats: MemberAttendanceStats[] = members.mine.map((m) => {
    let attended = 0;
    let missedInARow = 0;
    let lastAttendedNumber: number | null = null;

    for (const week of counted) {
      if (first.has(`${m.id}:${week.id}`)) {
        attended += 1;
        lastAttendedNumber ??= week.attendanceNumber;
      } else if (attended === 0) {
        missedInARow += 1;
      }
    }

    return {
      ...m,
      attended,
      weeks: counted.length,
      rate: counted.length
        ? Math.round((attended / counted.length) * 100)
        : null,
      missedInARow,
      lastAttendedNumber,
      needsFollowUp: missedInARow >= 1,
    };
  });

  const totalAttended = stats.reduce((sum, s) => sum + s.attended, 0);
  const possible = counted.length * members.mine.length;

  return {
    weeksCounted: counted.length,
    latestCountedNumber: counted[0]?.attendanceNumber ?? null,
    stats,
    followUp: stats
      .filter((s) => s.needsFollowUp)
      .sort(
        (a, b) =>
          b.missedInARow - a.missedInARow || a.name.localeCompare(b.name),
      ),
    /** Average for the admin's members. */
    rate: possible ? Math.round((totalAttended / possible) * 100) : null,
  };
}

export async function getAttendanceHistory(
  ctx: PaceDayContext,
  members: ViewerMembers,
) {
  const weeks = await getPublishedWeeks(ctx);
  const first = await getSubmissions(
    weeks.map((w) => w.id),
    members.mine.map((m) => m.id),
  );

  return weeks.map((w) => ({
    ...w,
    isClosed: isClosed(w),
    submittedCount: countSubmitted(first, members.mine, w.id),
    memberCount: members.mine.length,
  }));
}

export type AttendanceMatrixMember = {
  id: string;
  name: string;
  submittedWeekIds: string[];
  latePermittedWeekIds: string[];
  attended: number;
  totalWeeks: number;
  rate: number | null;
};

export async function getAttendanceMatrix(
  ctx: PaceDayContext,
  members: ViewerMembers,
) {
  const weeks = [...(await getPublishedWeeks(ctx))].sort(
    (a, b) => a.attendanceNumber - b.attendanceNumber,
  );
  const weekIds = weeks.map((w) => w.id);
  const memberIds = members.mine.map((m) => m.id);

  const [submissions, latePermissions] = await Promise.all([
    getSubmissions(weekIds, memberIds),
    getLatePermissionsForWeeks(weekIds, memberIds),
  ]);

  const closedWeekIds = new Set(
    weeks.filter((w) => isClosed(w)).map((w) => w.id),
  );
  const totalWeeks = closedWeekIds.size;

  const matrixMembers: AttendanceMatrixMember[] = [...members.mine]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((m) => {
      const submittedWeekIds = weeks
        .filter((w) => submissions.has(`${m.id}:${w.id}`))
        .map((w) => w.id);
      const latePermittedWeekIds = weeks
        .filter((w) => latePermissions.has(`${m.id}:${w.id}`))
        .map((w) => w.id);
      const attended = submittedWeekIds.filter((id) =>
        closedWeekIds.has(id),
      ).length;

      return {
        id: m.id,
        name: m.name,
        submittedWeekIds,
        latePermittedWeekIds,
        attended,
        totalWeeks,
        rate: totalWeeks ? Math.round((attended / totalWeeks) * 100) : null,
      };
    });

  return {
    weeks: weeks.map((w) => ({
      id: w.id,
      attendanceNumber: w.attendanceNumber,
      attendanceDate: w.attendanceDate,
    })),
    members: matrixMembers,
  };
}

export type AttendanceState = Awaited<ReturnType<typeof getAttendanceState>>;
export type MemberAttendanceSummary = Awaited<
  ReturnType<typeof getMemberAttendanceStats>
>;
export type AttendanceMatrix = Awaited<ReturnType<typeof getAttendanceMatrix>>;
