'use server';

import { revalidatePath } from 'next/cache';

import {
  AuthzError,
  requireBatchAccess,
  requirePaceGroupAccess,
} from '@/lib/auth/authorize';
import {
  ScheduleSettingsError,
  updateBatchSchedule,
  updatePaceGroupSchedule,
} from '@/lib/services/batches/batch-settings';
import {
  BatchBreakError,
  createBatchBreak,
  deleteBatchBreak,
  getBatchBreakById,
} from '@/lib/services/batches/breaks';
import {
  createBatchBreakSchema,
  deleteBatchBreakSchema,
  updateScheduleSettingsSchema,
} from '@/lib/validations/batch-settings';

function parseReadingDays(formData: FormData): number[] {
  return formData
    .getAll('readingDays')
    .map((val) => (typeof val === 'string' && val !== '' ? Number(val) : NaN))
    .filter((num) => Number.isInteger(num));
}

export type ScheduleSettingsActionState = {
  ok: boolean;
  message?: string;
  errors?: {
    formErrors: string[];
    fieldErrors: Record<string, string[]>;
  };
  data?: {
    scope: 'batch' | 'group';
    batchId: string;
    paceGroupId: string | null;
    readingDays: number[];
    attendanceDay: number;
    attendanceTime: string;
    attendanceCloseTime: string;
    updatedPaceGroupCount?: number;
  };
} | null;

export async function saveScheduleSettingsAction(
  _prevState: ScheduleSettingsActionState,
  formData: FormData,
): Promise<ScheduleSettingsActionState> {
  const batchIdRaw = formData.get('batchId');
  const paceGroupIdRaw = formData.get('paceGroupId');
  const batchId = typeof batchIdRaw === 'string' ? batchIdRaw.trim() : '';
  const paceGroupId =
    typeof paceGroupIdRaw === 'string' &&
    paceGroupIdRaw.trim() !== '' &&
    paceGroupIdRaw !== 'all'
      ? paceGroupIdRaw.trim()
      : null;

  // 1. Server-side authorization guard FIRST
  try {
    if (paceGroupId) {
      await requirePaceGroupAccess(paceGroupId);
    } else {
      if (!batchId) {
        return {
          ok: false,
          errors: { formErrors: ['Missing batch ID.'], fieldErrors: {} },
        };
      }
      await requireBatchAccess(batchId);
    }
  } catch (error) {
    if (error instanceof AuthzError) {
      return {
        ok: false,
        errors: { formErrors: [error.message], fieldErrors: {} },
      };
    }
    throw error;
  }

  // 2. Validate input with Zod
  const attendanceDayRaw = formData.get('attendanceDay');
  const attendanceTimeRaw = formData.get('attendanceTime');
  const attendanceCloseTimeRaw = formData.get('attendanceCloseTime');

  const parsed = updateScheduleSettingsSchema.safeParse({
    batchId,
    paceGroupId,
    readingDays: parseReadingDays(formData),
    attendanceDay:
      typeof attendanceDayRaw === 'string' && attendanceDayRaw !== ''
        ? Number(attendanceDayRaw)
        : undefined,
    attendanceTime:
      typeof attendanceTimeRaw === 'string' && attendanceTimeRaw.trim() !== ''
        ? attendanceTimeRaw.trim()
        : undefined,
    attendanceCloseTime:
      typeof attendanceCloseTimeRaw === 'string' &&
      attendanceCloseTimeRaw.trim() !== ''
        ? attendanceCloseTimeRaw.trim()
        : undefined,
  });

  if (!parsed.success) {
    return {
      ok: false,
      errors: parsed.error.flatten(),
    };
  }

  const {
    batchId: validBatchId,
    paceGroupId: validGroupId,
    readingDays,
    attendanceDay,
    attendanceTime,
    attendanceCloseTime,
  } = parsed.data;

  // 3. Persist directly in PostgreSQL
  try {
    if (validGroupId) {
      const updated = await updatePaceGroupSchedule(
        validBatchId,
        validGroupId,
        {
          readingDays,
          attendanceDay,
          attendanceTime,
          attendanceCloseTime,
        },
      );

      revalidatePath(`/admin/b/${validBatchId}`);
      revalidatePath(`/admin/b/${validBatchId}/settings`);
      revalidatePath(`/admin/g/${validGroupId}`);
      revalidatePath(`/admin/g/${validGroupId}/settings`);

      return {
        ok: true,
        message: 'Schedule updated for this pace group.',
        data: {
          scope: 'group',
          batchId: validBatchId,
          paceGroupId: updated.id,
          readingDays: updated.readingDays,
          attendanceDay: updated.attendanceDay,
          attendanceTime: updated.attendanceTime,
          attendanceCloseTime: updated.attendanceCloseTime,
        },
      };
    }

    const updated = await updateBatchSchedule(validBatchId, {
      readingDays,
      attendanceDay,
      attendanceTime,
      attendanceCloseTime,
    });

    revalidatePath(`/admin/b/${validBatchId}`);
    revalidatePath(`/admin/b/${validBatchId}/settings`);
    revalidatePath(`/admin/platform/batches`);
    revalidatePath(`/batches`);

    return {
      ok: true,
      message: `Batch schedule updated and propagated to ${updated.updatedPaceGroupCount} pace group(s).`,
      data: {
        scope: 'batch',
        batchId: validBatchId,
        paceGroupId: null,
        readingDays: updated.readingDays,
        attendanceDay: updated.attendanceDay,
        attendanceTime: updated.attendanceTime,
        attendanceCloseTime: updated.attendanceCloseTime,
        updatedPaceGroupCount: updated.updatedPaceGroupCount,
      },
    };
  } catch (error) {
    if (error instanceof ScheduleSettingsError) {
      return {
        ok: false,
        errors: { formErrors: [error.message], fieldErrors: {} },
      };
    }
    throw error;
  }
}

/* -------------------------------------------------------------------------- */
/* Breaks Management Actions                                                  */
/* -------------------------------------------------------------------------- */

export type BreakActionState = {
  ok: boolean;
  message?: string;
  errors?: {
    formErrors: string[];
    fieldErrors: Record<string, string[]>;
  };
  data?: {
    id: string;
    title: string;
    startDate: string;
    endDate: string;
    paceGroupId: string | null;
  };
} | null;

export async function createBatchBreakAction(
  _prevState: BreakActionState,
  formData: FormData,
): Promise<BreakActionState> {
  const batchIdRaw = formData.get('batchId');
  const paceGroupIdRaw = formData.get('paceGroupId');
  const title = formData.get('title');
  const startDate = formData.get('startDate');
  const endDate = formData.get('endDate');

  const batchId = typeof batchIdRaw === 'string' ? batchIdRaw.trim() : '';
  const paceGroupId =
    typeof paceGroupIdRaw === 'string' &&
    paceGroupIdRaw.trim() !== '' &&
    paceGroupIdRaw !== 'all'
      ? paceGroupIdRaw.trim()
      : null;

  // 1. Server-side authorization guard FIRST
  let currentUser;
  try {
    if (paceGroupId) {
      currentUser = await requirePaceGroupAccess(paceGroupId);
    } else {
      if (!batchId) {
        return {
          ok: false,
          errors: { formErrors: ['Missing batch ID.'], fieldErrors: {} },
        };
      }
      currentUser = await requireBatchAccess(batchId);
    }
  } catch (error) {
    if (error instanceof AuthzError) {
      return {
        ok: false,
        errors: { formErrors: [error.message], fieldErrors: {} },
      };
    }
    throw error;
  }

  // 2. Validate input with Zod
  const parsed = createBatchBreakSchema.safeParse({
    batchId,
    paceGroupId,
    title: typeof title === 'string' ? title : '',
    startDate: typeof startDate === 'string' ? startDate : '',
    endDate: typeof endDate === 'string' ? endDate : '',
  });

  if (!parsed.success) {
    return {
      ok: false,
      errors: parsed.error.flatten(),
    };
  }

  // 3. Persist break (service also verifies paceGroupId belongs to batchId)
  try {
    const created = await createBatchBreak(parsed.data, currentUser.profile.id);

    revalidatePath(`/admin/b/${parsed.data.batchId}`);
    revalidatePath(`/admin/b/${parsed.data.batchId}/settings`);
    if (parsed.data.paceGroupId) {
      revalidatePath(`/admin/g/${parsed.data.paceGroupId}`);
      revalidatePath(`/admin/g/${parsed.data.paceGroupId}/settings`);
    }

    return {
      ok: true,
      message: 'Break added successfully.',
      data: {
        id: created.id,
        title: created.title,
        startDate: created.startDate,
        endDate: created.endDate,
        paceGroupId: created.paceGroupId,
      },
    };
  } catch (error) {
    if (error instanceof BatchBreakError) {
      return {
        ok: false,
        errors: {
          formErrors: [error.message],
          fieldErrors:
            error.code === 'PACE_GROUP_BATCH_MISMATCH'
              ? { paceGroupId: [error.message] }
              : { endDate: [error.message] },
        },
      };
    }
    throw error;
  }
}

export async function deleteBatchBreakAction(
  _prevState: BreakActionState,
  formData: FormData,
): Promise<BreakActionState> {
  const breakId = formData.get('breakId');
  const batchId = formData.get('batchId');

  const parsed = deleteBatchBreakSchema.safeParse({
    breakId: typeof breakId === 'string' ? breakId : undefined,
    batchId: typeof batchId === 'string' ? batchId : undefined,
  });

  if (!parsed.success) {
    return {
      ok: false,
      errors: parsed.error.flatten(),
    };
  }

  // 1. Lookup target break to verify scope & ownership
  const targetBreak = await getBatchBreakById(parsed.data.breakId);
  if (!targetBreak || targetBreak.batchId !== parsed.data.batchId) {
    return {
      ok: false,
      errors: {
        formErrors: ['Break not found or does not belong to this batch.'],
        fieldErrors: {},
      },
    };
  }

  // 2. Authorization check:
  // Whole-batch break -> requireBatchAccess (rejects Pace Admins)
  // Group break -> requirePaceGroupAccess (allows assigned Pace Admin or Batch Admin)
  try {
    if (targetBreak.paceGroupId) {
      await requirePaceGroupAccess(targetBreak.paceGroupId);
    } else {
      await requireBatchAccess(targetBreak.batchId);
    }
  } catch (error) {
    if (error instanceof AuthzError) {
      return {
        ok: false,
        errors: { formErrors: [error.message], fieldErrors: {} },
      };
    }
    throw error;
  }

  // 3. Delete
  await deleteBatchBreak(targetBreak.id, targetBreak.batchId);

  revalidatePath(`/admin/b/${targetBreak.batchId}`);
  revalidatePath(`/admin/b/${targetBreak.batchId}/settings`);
  if (targetBreak.paceGroupId) {
    revalidatePath(`/admin/g/${targetBreak.paceGroupId}`);
    revalidatePath(`/admin/g/${targetBreak.paceGroupId}/settings`);
  }

  return {
    ok: true,
    message: 'Break removed successfully.',
  };
}

export type VolunteerRequestActionState = {
  ok: boolean;
  errors?: {
    formErrors: string[];
    fieldErrors: Record<string, string[]>;
  };
  data?: {
    id: string;
    batchId: string;
    decision: 'approved' | 'rejected';
  };
} | null;

export async function updateVolunteerRequestStatusAction(
  _prevState: VolunteerRequestActionState,
  formData: FormData,
): Promise<VolunteerRequestActionState> {
  const batchId = formData.get('batchId');
  const requestId = formData.get('requestId');
  const decision = formData.get('decision');

  if (
    typeof batchId !== 'string' ||
    typeof requestId !== 'string' ||
    (decision !== 'approved' && decision !== 'rejected')
  ) {
    return {
      ok: false,
      errors: {
        formErrors: ['Invalid volunteer request action.'],
        fieldErrors: {},
      },
    };
  }

  await requireBatchAccess(batchId);

  revalidatePath(`/admin/b/${batchId}`);
  revalidatePath(`/admin/b/${batchId}/volunteers`);

  return {
    ok: true,
    data: {
      id: requestId,
      batchId,
      decision,
    },
  };
}
