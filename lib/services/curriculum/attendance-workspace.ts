import {
  getAttendanceHistory,
  getAttendanceMatrix,
  getAttendanceState,
  getMemberAttendanceStats,
} from '@/lib/services/curriculum/attendance';
import {
  getMembersForViewer,
  type MemberScope,
} from '@/lib/services/curriculum/members';
import { getPaceDayContext } from '@/lib/services/curriculum/pace-day';

export async function getPaceGroupAttendanceWorkspaceData(
  groupId: string,
  today: string,
  scope: MemberScope,
  selectedWeekId?: string,
) {
  const ctx = await getPaceDayContext(groupId, today);
  if (!ctx) return null;
  const members = await getMembersForViewer(ctx.group.id, scope);
  const [state, history, memberAttendance, matrix] = await Promise.all([
    getAttendanceState(ctx, members, selectedWeekId),
    getAttendanceHistory(ctx, members),
    getMemberAttendanceStats(ctx, members),
    getAttendanceMatrix(ctx, members),
  ]);
  return {
    today,
    scope: scope.kind,
    group: ctx.group,
    book: ctx.book,
    day: ctx.status,
    nextDay: ctx.nextDay,
    state,
    history,
    memberAttendance,
    matrix,
  };
}

export type AttendanceWorkspaceData = NonNullable<
  Awaited<ReturnType<typeof getPaceGroupAttendanceWorkspaceData>>
>;
