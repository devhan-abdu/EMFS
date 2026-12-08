'use server';

import { revalidatePath } from 'next/cache';
import {
  AuthzError,
  requireBatchAccess,
  requireRole,
} from '@/lib/auth/authorize';
import {
  createPaceGroup,
  updatePaceGroup,
  archivePaceGroup,
  reactivatePaceGroup,
  listPaceGroupsForBatch,
  getPaceGroupById,
  PaceGroupError,
} from '@/lib/services/pace-groups/pace-group';
import {
  normalizePaceGroupInput,
  createPaceGroupSchema,
  updatePaceGroupSchema,
  archivePaceGroupSchema,
  listPaceGroupsSchema,
} from '@/lib/validations/pace-group';

export async function createPaceGroupAction(rawInput: unknown) {
  await requireRole(['batch_admin', 'super_admin']);
  const parsed = createPaceGroupSchema.safeParse(
    normalizePaceGroupInput(rawInput),
  );
  if (!parsed.success) {
    return { ok: false as const, errors: parsed.error.flatten() };
  }

  try {
    await requireBatchAccess(parsed.data.batchId);
    const result = await createPaceGroup(parsed.data);

    revalidatePath('/admin/pace-groups');
    revalidatePath(`/admin/b/${parsed.data.batchId}`);

    return { ok: true as const, data: result };
  } catch (e) {
    if (e instanceof AuthzError) {
      return {
        ok: false as const,
        errors: { formErrors: [e.message], fieldErrors: {} },
      };
    }
    if (e instanceof PaceGroupError) {
      if (e.code === 'INVALID_PACE_RANGE') {
        return {
          ok: false as const,
          errors: {
            formErrors: [],
            fieldErrors: { minPages: [e.message] },
          },
        };
      }
      if (e.code === 'BATCH_NOT_FOUND') {
        return {
          ok: false as const,
          errors: { formErrors: [], fieldErrors: { batchId: [e.message] } },
        };
      }
      return {
        ok: false as const,
        errors: { formErrors: [e.message], fieldErrors: {} },
      };
    }
    return {
      ok: false as const,
      errors: {
        formErrors: [
          'An unexpected server error occurred. Please try again later.',
        ],
        fieldErrors: {},
      },
    };
  }
}

export async function updatePaceGroupAction(rawInput: unknown) {
  await requireRole(['batch_admin', 'super_admin']);
  const parsed = updatePaceGroupSchema.safeParse(
    normalizePaceGroupInput(rawInput),
  );
  if (!parsed.success) {
    return { ok: false as const, errors: parsed.error.flatten() };
  }

  try {
    const existing = await getPaceGroupById(parsed.data.paceGroupId);
    if (!existing) {
      return {
        ok: false as const,
        errors: {
          formErrors: [],
          fieldErrors: { paceGroupId: ['Pace group not found.'] },
        },
      };
    }

    await requireBatchAccess(existing.batchId);
    const result = await updatePaceGroup(parsed.data);

    revalidatePath('/admin/pace-groups');
    return { ok: true as const, data: result };
  } catch (e) {
    if (e instanceof PaceGroupError && e.code === 'INVALID_PACE_RANGE') {
      return {
        ok: false as const,
        errors: {
          formErrors: [],
          fieldErrors: { minPages: [e.message] },
        },
      };
    }
    if (e instanceof AuthzError || e instanceof PaceGroupError) {
      return {
        ok: false as const,
        errors: { formErrors: [e.message], fieldErrors: {} },
      };
    }
    return {
      ok: false as const,
      errors: {
        formErrors: [
          'An unexpected server error occurred. Please try again later.',
        ],
        fieldErrors: {},
      },
    };
  }
}

export async function archivePaceGroupAction(rawInput: unknown) {
  await requireRole(['batch_admin', 'super_admin']);
  const parsed = archivePaceGroupSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false as const, errors: parsed.error.flatten() };
  }

  try {
    const existing = await getPaceGroupById(parsed.data.paceGroupId);
    if (!existing) {
      return {
        ok: false as const,
        errors: {
          formErrors: [],
          fieldErrors: { paceGroupId: ['Pace group not found.'] },
        },
      };
    }

    await requireBatchAccess(existing.batchId);
    const result = await archivePaceGroup(parsed.data);

    revalidatePath('/admin/pace-groups');
    return { ok: true as const, data: result };
  } catch (e) {
    if (e instanceof AuthzError || e instanceof PaceGroupError) {
      return {
        ok: false as const,
        errors: { formErrors: [e.message], fieldErrors: {} },
      };
    }
    return {
      ok: false as const,
      errors: {
        formErrors: [
          'An unexpected server error occurred. Please try again later.',
        ],
        fieldErrors: {},
      },
    };
  }
}

export async function reactivatePaceGroupAction(rawInput: unknown) {
  await requireRole(['batch_admin', 'super_admin']);
  const parsed = archivePaceGroupSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false as const, errors: parsed.error.flatten() };
  }

  try {
    const existing = await getPaceGroupById(parsed.data.paceGroupId);
    if (!existing) {
      return {
        ok: false as const,
        errors: {
          formErrors: [],
          fieldErrors: { paceGroupId: ['Pace group not found.'] },
        },
      };
    }

    await requireBatchAccess(existing.batchId);
    const result = await reactivatePaceGroup(parsed.data);

    revalidatePath('/admin/pace-groups');
    revalidatePath(`/admin/b/${existing.batchId}/groups`);
    return { ok: true as const, data: result };
  } catch (e) {
    if (e instanceof AuthzError || e instanceof PaceGroupError) {
      return {
        ok: false as const,
        errors: { formErrors: [e.message], fieldErrors: {} },
      };
    }
    return {
      ok: false as const,
      errors: {
        formErrors: [
          'An unexpected server error occurred. Please try again later.',
        ],
        fieldErrors: {},
      },
    };
  }
}

export async function getPaceGroupsAction(rawInput: unknown) {
  const parsed = listPaceGroupsSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false as const, errors: parsed.error.flatten() };
  }

  try {
    await requireBatchAccess(parsed.data.batchId);
    const result = await listPaceGroupsForBatch(parsed.data);

    return { ok: true as const, data: result };
  } catch (e) {
    if (e instanceof AuthzError || e instanceof PaceGroupError) {
      return {
        ok: false as const,
        errors: { formErrors: [e.message], fieldErrors: {} },
      };
    }
    return {
      ok: false as const,
      errors: {
        formErrors: [
          'An unexpected server error occurred. Please try again later.',
        ],
        fieldErrors: {},
      },
    };
  }
}
