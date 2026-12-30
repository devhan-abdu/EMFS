import { and, eq, sql } from 'drizzle-orm';

import { db } from '@/db';
import {
  batchDailyTasks,
  curriculumSteps,
  telegramTaskDeliveries,
} from '@/db/schema';
import type { DateKey } from '@/lib/curriculum/types';
import { nextRange } from '@/lib/curriculum/task-engine';
import {
  getAttendanceState,
  getMemberAttendanceStats,
} from '@/lib/services/curriculum/attendance';
import { getBookRunway } from '@/lib/services/curriculum/book-runway';
import {
  countTaskDone,
  getMembersForViewer,
  type MemberScope,
  type ViewerMembers,
} from '@/lib/services/curriculum/members';
import {
  getPaceDayContext,
  type PaceDayContext,
} from '@/lib/services/curriculum/pace-day';

async function getTodayTask(ctx: PaceDayContext, members: ViewerMembers) {
  const [task] = await db
    .select({
      id: batchDailyTasks.id,
      step: curriculumSteps.stepNumber,
      status: batchDailyTasks.publicationStatus,
      deliveryStatus: telegramTaskDeliveries.status,
      startPage: curriculumSteps.startPage,
      endPage: curriculumSteps.endPage,
      content: sql<
        string | null
      >`coalesce(${batchDailyTasks.localCaptionOverride}, ${curriculumSteps.content})`,
    })
    .from(batchDailyTasks)
    .innerJoin(
      curriculumSteps,
      eq(curriculumSteps.id, batchDailyTasks.curriculumStepId),
    )
    .leftJoin(
      telegramTaskDeliveries,
      eq(telegramTaskDeliveries.taskId, batchDailyTasks.id),
    )
    .where(
      and(
        eq(batchDailyTasks.paceGroupId, ctx.group.id),
        eq(batchDailyTasks.scheduledDate, ctx.today),
      ),
    )
    .limit(1);
  if (!task) return null;

  return {
    ...task,
    completedMembers: await countTaskDone(task.id, members.mine),
  };
}

export async function getPaceGroupOverviewData(
  groupId: string,
  today: DateKey,
  scope: MemberScope,
) {
  const ctx = await getPaceDayContext(groupId, today);
  if (!ctx) return null;

  const members = await getMembersForViewer(ctx.group.id, scope);
  const [todayTask, attendance, memberAttendance, runway] = await Promise.all([
    ctx.status.isReadingDay
      ? getTodayTask(ctx, members)
      : Promise.resolve(null),
    getAttendanceState(ctx, members),
    getMemberAttendanceStats(ctx, members),
    getBookRunway(ctx),
  ]);

  const nextReadingRange =
    ctx.book.pageCount === null || runway.pagesRemaining === 0
      ? null
      : nextRange(
          ctx.cursor,
          ctx.group.minPages,
          ctx.group.maxPages,
          ctx.book.pageCount,
        );

  return {
    today,
    scope: scope.kind,
    group: ctx.group,
    book: ctx.book,
    day: ctx.status,
    activeBreak: ctx.activeBreak,
    upcomingBreak: ctx.upcomingBreak,
    nextDay: ctx.nextDay,
    cursor: ctx.cursor,
    currentStep: (ctx.lastPublished?.stepNumber ?? 0) + 1,
    nextReadingRange,
    todayTask,
    attendance,
    memberAttendance,
    runway,
    memberCount: members.mine.length,
  };
}

export type PaceOverviewData = NonNullable<
  Awaited<ReturnType<typeof getPaceGroupOverviewData>>
>;
