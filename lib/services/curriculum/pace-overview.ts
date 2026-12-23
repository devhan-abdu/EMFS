import { and, count, desc, eq, lte, sql } from 'drizzle-orm';

import { db } from '@/db';
import type { DateKey } from '@/lib/curriculum/types';
import {
  batchDailyTasks,
  batches,
  books,
  curriculumSteps,
  dailyProgress,
  paceGroupMemberships,
  paceGroups,
  profiles,
} from '@/db/schema';

export async function getPaceGroupOverviewData(
  groupId: string,
  today: DateKey,
) {
  const [group] = await db
    .select({
      id: paceGroups.id,
      name: paceGroups.name,
      batchName: batches.name,
      archived: paceGroups.archived,
      minPages: paceGroups.minPages,
      maxPages: paceGroups.maxPages,
      readingDaysPerWeek: batches.readingDaysPerWeek,
      bookTitle: books.title,
      bookAuthor: books.author,
      pageCount: books.pageCount,
    })
    .from(paceGroups)
    .innerJoin(batches, eq(batches.id, paceGroups.batchId))
    .innerJoin(books, eq(books.catalogSlotId, paceGroups.activeCatalogSlotId))
    .where(eq(paceGroups.id, groupId))
    .limit(1);

  if (!group) return null;

  const [members, todayTaskRows, latestPublishedStepRows] = await Promise.all([
    db
      .select({
        id: profiles.id,
        firstName: profiles.firstName,
        fatherName: profiles.fatherName,
        grandfatherName: profiles.grandfatherName,
      })
      .from(paceGroupMemberships)
      .innerJoin(profiles, eq(profiles.id, paceGroupMemberships.profileId))
      .where(
        and(
          eq(paceGroupMemberships.paceGroupId, groupId),
          eq(paceGroupMemberships.status, 'active'),
        ),
      ),
    db
      .select({
        id: batchDailyTasks.id,
        step: curriculumSteps.stepNumber,
        status: batchDailyTasks.publicationStatus,
        startPage: curriculumSteps.startPage,
        endPage: curriculumSteps.endPage,
        scheduledDate: batchDailyTasks.scheduledDate,
        content: sql<string | null>`coalesce(
            ${batchDailyTasks.localCaptionOverride},
            ${curriculumSteps.content}
          )`,
      })
      .from(batchDailyTasks)
      .innerJoin(
        curriculumSteps,
        eq(curriculumSteps.id, batchDailyTasks.curriculumStepId),
      )
      .where(
        and(
          eq(batchDailyTasks.paceGroupId, groupId),
          eq(batchDailyTasks.scheduledDate, today),
        ),
      )
      .limit(1),
    db
      .select({
        endPage: curriculumSteps.endPage,
        step: curriculumSteps.stepNumber,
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
          lte(batchDailyTasks.scheduledDate, today),
        ),
      )
      .orderBy(desc(batchDailyTasks.scheduledDate))
      .limit(1),
  ]);

  const todayTask = todayTaskRows[0] ?? null;
  const [completionCountRow] = todayTask
    ? await db
        .select({ count: count() })
        .from(dailyProgress)
        .where(
          and(
            eq(dailyProgress.taskId, todayTask.id),
            eq(dailyProgress.status, 'done'),
          ),
        )
    : [{ count: 0 }];
  const taskCompletionCount = completionCountRow?.count ?? 0;

  const pagesRemaining =
    group.pageCount === null
      ? null
      : Math.max(
          0,
          group.pageCount - (latestPublishedStepRows[0]?.endPage ?? 0),
        );
  const readingDaysPerWeek = Math.max(1, Math.min(7, group.readingDaysPerWeek));
  const cursor = latestPublishedStepRows[0]?.endPage ?? 0;
  const daysRemaining =
    pagesRemaining === null
      ? null
      : Math.ceil(
          (Math.ceil(pagesRemaining / group.maxPages) * 7) / readingDaysPerWeek,
        );

  return {
    ...group,
    members: members.map((member) => ({
      id: member.id,
      name:
        [member.firstName, member.fatherName, member.grandfatherName]
          .filter(Boolean)
          .join(' ') || 'Member',
    })),
    cursor,
    currentStep: latestPublishedStepRows[0]
      ? latestPublishedStepRows[0].step + 1
      : null,
    pagesRemaining,
    daysRemaining,
    todayTask: todayTask
      ? {
          step: todayTask.step,
          status: todayTask.status,
          startPage: todayTask.startPage,
          endPage: todayTask.endPage,
          content: todayTask.content,
          completedMembers: taskCompletionCount,
        }
      : null,
  };
}
