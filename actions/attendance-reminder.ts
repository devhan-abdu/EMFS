'use server';

import { revalidatePath } from 'next/cache';

import {
  ADMIN_ROLES,
  requirePaceGroupAccess,
  requireRole,
} from '@/lib/auth/authorize';
import {
  attendanceCloseAtForDate,
  productDateKey,
} from '@/lib/curriculum/schedule';
import {
  closeAttendanceWeek,
  grantLatePermission,
  isWeekInGroup,
  publishAttendanceWeek,
  resolveStuckWeek,
  revokeLatePermission,
} from '@/lib/services/curriculum/attendance';
import {
  getMembersForViewer,
  resolveMemberScope,
  type ViewerMembers,
} from '@/lib/services/curriculum/members';
import { getPaceDayContext } from '@/lib/services/curriculum/pace-day';
import { sendAttendanceReminder } from '@/lib/services/telegram/attendance-reminder';
import {
  closeAttendanceWeekSchema,
  latePermissionSchema,
  resolveStuckWeekSchema,
  sendAttendanceReminderSchema,
} from '@/lib/validations/curriculum';

export type AttendanceReminderActionState = {
  ok: boolean;
  message?: string;
  error?: string;
} | null;

export async function sendAttendanceReminderAction(
  _previousState: AttendanceReminderActionState,
  formData: FormData,
): Promise<AttendanceReminderActionState> {
  await requireRole(ADMIN_ROLES);
  const parsed = sendAttendanceReminderSchema.safeParse(
    Object.fromEntries(formData.entries()),
  );
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid reminder input.',
    };
  }

  try {
    await requirePaceGroupAccess(parsed.data.paceGroupId);
    const ctx = await getPaceDayContext(
      parsed.data.paceGroupId,
      productDateKey(new Date()),
    );
    if (!ctx) {
      return { ok: false, error: 'Pace group not found.' };
    }

    const closesAt = attendanceCloseAtForDate(
      ctx.today,
      ctx.group.attendanceCloseTime,
    );

    const result = await publishAttendanceWeek(
      ctx,
      { html: parsed.data.content, closesAt },
      (html, weekId) =>
        sendAttendanceReminder({
          paceGroupId: ctx.group.id,
          weekId,
          content: html,
        }),
    );

    if (!result.ok) {
      return { ok: false, error: result.error };
    }

    revalidatePath(`/admin/g/${parsed.data.paceGroupId}`);
    revalidatePath(`/admin/g/${parsed.data.paceGroupId}/attendance`);
    revalidatePath(`/admin/g/${parsed.data.paceGroupId}/task`);
    return {
      ok: true,
      message: 'Attendance reminder published to Telegram.',
    };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : 'Could not send attendance reminder.',
    };
  }
}

export async function resolveStuckAttendanceWeekAction(
  _previousState: AttendanceReminderActionState,
  formData: FormData,
): Promise<AttendanceReminderActionState> {
  await requireRole(ADMIN_ROLES);
  const parsed = resolveStuckWeekSchema.safeParse(
    Object.fromEntries(formData.entries()),
  );
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid request.',
    };
  }

  try {
    await requirePaceGroupAccess(parsed.data.paceGroupId);
    const ctx = await getPaceDayContext(
      parsed.data.paceGroupId,
      productDateKey(new Date()),
    );
    if (!ctx) {
      return { ok: false, error: 'Pace group not found.' };
    }

    const result = await resolveStuckWeek(
      ctx,
      parsed.data.weekId,
      parsed.data.posted,
    );
    if (!result.ok) {
      return { ok: false, error: result.error };
    }

    revalidatePath(`/admin/g/${parsed.data.paceGroupId}`);
    revalidatePath(`/admin/g/${parsed.data.paceGroupId}/attendance`);
    revalidatePath(`/admin/g/${parsed.data.paceGroupId}/task`);
    return {
      ok: true,
      message: parsed.data.posted
        ? 'Marked attendance week as published.'
        : 'Reset stuck attendance post. You can send it again now.',
    };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : 'Could not update stuck attendance week.',
    };
  }
}

export async function closeAttendanceWeekAction(
  _previousState: AttendanceReminderActionState,
  formData: FormData,
): Promise<AttendanceReminderActionState> {
  const user = await requireRole(ADMIN_ROLES);
  const parsed = closeAttendanceWeekSchema.safeParse(
    Object.fromEntries(formData.entries()),
  );
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid request.',
    };
  }

  try {
    await requirePaceGroupAccess(parsed.data.paceGroupId);
    await resolveMemberScope(user, parsed.data.paceGroupId);

    const ctx = await getPaceDayContext(
      parsed.data.paceGroupId,
      productDateKey(new Date()),
    );
    if (!ctx) {
      return { ok: false, error: 'Pace group not found.' };
    }

    const result = await closeAttendanceWeek(ctx, parsed.data.weekId);
    if (!result.ok) {
      return { ok: false, error: result.error };
    }

    revalidatePath(`/admin/g/${parsed.data.paceGroupId}`);
    revalidatePath(`/admin/g/${parsed.data.paceGroupId}/attendance`);
    revalidatePath(`/admin/g/${parsed.data.paceGroupId}/members`);
    return {
      ok: true,
      message: 'Attendance week closed.',
    };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : 'Could not close attendance week.',
    };
  }
}

type AuthorizedLatePermissionTarget =
  | {
      ok: true;
      data: { paceGroupId: string; weekId: string; profileId: string };
      members: ViewerMembers;
    }
  | { ok: false; error: string };

async function authorizeLatePermissionTarget(
  user: Awaited<ReturnType<typeof requireRole>>,
  formData: FormData,
): Promise<AuthorizedLatePermissionTarget> {
  const parsed = latePermissionSchema.safeParse(
    Object.fromEntries(formData.entries()),
  );
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid request.',
    };
  }

  await requirePaceGroupAccess(parsed.data.paceGroupId);
  const scope = await resolveMemberScope(user, parsed.data.paceGroupId);

  const inGroup = await isWeekInGroup(
    parsed.data.weekId,
    parsed.data.paceGroupId,
  );
  if (!inGroup) {
    return {
      ok: false,
      error: 'Attendance week not found in this pace group.',
    };
  }

  const members = await getMembersForViewer(parsed.data.paceGroupId, scope);
  if (!members.mine.some((m) => m.id === parsed.data.profileId)) {
    return {
      ok: false,
      error: 'Member not found in your scope.',
    };
  }

  return { ok: true, data: parsed.data, members };
}

function revalidateLatePermissionPaths(paceGroupId: string, profileId: string) {
  revalidatePath(`/admin/g/${paceGroupId}`);
  revalidatePath(`/admin/g/${paceGroupId}/attendance`);
  revalidatePath(`/admin/g/${paceGroupId}/members`);
  revalidatePath(`/admin/g/${paceGroupId}/members/${profileId}`);
}

export async function grantLatePermissionAction(
  _previousState: AttendanceReminderActionState,
  formData: FormData,
): Promise<AttendanceReminderActionState> {
  const user = await requireRole(ADMIN_ROLES);

  try {
    const target = await authorizeLatePermissionTarget(user, formData);
    if (!target.ok) {
      return { ok: false, error: target.error };
    }

    const result = await grantLatePermission({
      weekId: target.data.weekId,
      profileIds: [target.data.profileId],
      grantedBy: user.profile.id,
    });
    if (!result.ok) {
      return { ok: false, error: result.error };
    }

    revalidateLatePermissionPaths(
      target.data.paceGroupId,
      target.data.profileId,
    );
    return {
      ok: true,
      message: 'Late submission permission granted.',
    };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : 'Could not grant late permission.',
    };
  }
}

export async function revokeLatePermissionAction(
  _previousState: AttendanceReminderActionState,
  formData: FormData,
): Promise<AttendanceReminderActionState> {
  const user = await requireRole(ADMIN_ROLES);

  try {
    const target = await authorizeLatePermissionTarget(user, formData);
    if (!target.ok) {
      return { ok: false, error: target.error };
    }

    const ctx = await getPaceDayContext(
      target.data.paceGroupId,
      productDateKey(new Date()),
    );
    if (!ctx) {
      return { ok: false, error: 'Pace group not found.' };
    }

    const result = await revokeLatePermission(ctx, target.members, {
      weekId: target.data.weekId,
      profileId: target.data.profileId,
    });
    if (!result.ok) {
      return { ok: false, error: result.error };
    }

    revalidateLatePermissionPaths(
      target.data.paceGroupId,
      target.data.profileId,
    );
    return {
      ok: true,
      message: 'Late submission permission revoked.',
    };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : 'Could not revoke late permission.',
    };
  }
}
