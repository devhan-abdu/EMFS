import 'server-only';

import { and, eq, isNull } from 'drizzle-orm';

import { db } from '@/db';
import { books, paceMemberAssignments, profiles } from '@/db/schema';
import { toDateKey } from '@/lib/curriculum/schedule';
import { resolveMemberActiveContext } from '@/lib/services/progress/member-context';

export type MemberGroupInfoResult =
  | { kind: 'not_placed' }
  | {
      kind: 'ready';
      batchName: string;
      batchStartDate: string | null;
      readingDaysPerWeek: number;
      paceGroupName: string;
      paceGroupMinPages: number;
      paceGroupMaxPages: number;
      joinedAt: Date;
      assignedAdminName: string | null;
      activeBook: {
        id: string;
        title: string;
        author: string | null;
        coverUrl: string | null;
        pageCount: number | null;
      } | null;
    };

function formatDisplayName(
  parts: Array<string | null | undefined>,
): string | null {
  const joined = parts
    .filter((part): part is string => Boolean(part?.trim()))
    .map((part) => part.trim())
    .join(' ');
  return joined.length > 0 ? joined : null;
}

export async function getMemberGroupInfo(
  profileId: string,
): Promise<MemberGroupInfoResult> {
  const context = await resolveMemberActiveContext(profileId);
  if (!context) {
    return { kind: 'not_placed' };
  }

  const [activeBook, assignmentRows] = await Promise.all([
    db.query.books.findFirst({
      where: eq(books.catalogSlotId, context.paceGroup.activeCatalogSlotId),
    }),
    db
      .select({
        firstName: profiles.firstName,
        fatherName: profiles.fatherName,
      })
      .from(paceMemberAssignments)
      .innerJoin(
        profiles,
        eq(profiles.id, paceMemberAssignments.paceAdminProfileId),
      )
      .where(
        and(
          eq(paceMemberAssignments.profileId, profileId),
          eq(paceMemberAssignments.paceGroupId, context.paceGroup.id),
          isNull(paceMemberAssignments.endedAt),
        ),
      )
      .limit(1),
  ]);

  const adminRow = assignmentRows[0];
  const assignedAdminName = adminRow
    ? formatDisplayName([adminRow.firstName, adminRow.fatherName])
    : null;

  return {
    kind: 'ready',
    batchName: context.batch.name,
    batchStartDate: context.batch.startDate
      ? toDateKey(context.batch.startDate)
      : null,
    readingDaysPerWeek: context.batch.readingDaysPerWeek,
    paceGroupName: context.paceGroup.name,
    paceGroupMinPages: context.paceGroup.minPages,
    paceGroupMaxPages: context.paceGroup.maxPages,
    joinedAt: context.paceGroupMembership.startDate,
    assignedAdminName,
    activeBook: activeBook
      ? {
          id: activeBook.id,
          title: activeBook.title,
          author: activeBook.author,
          coverUrl: activeBook.coverUrl,
          pageCount: activeBook.pageCount,
        }
      : null,
  };
}
