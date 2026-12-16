'use server';

import { revalidatePath } from 'next/cache';
import {
  AuthzError,
  requireRole,
  requireBatchAccess,
  requireBatchAccessForMoveRequest,
  requireBatchAccessForPaceGroup,
  requireSession,
} from '@/lib/auth/authorize';
import {
  assignMemberToPaceGroup,
  moveMemberToPaceGroup,
  bulkAssignMembersToPaceGroup,
  createMoveRequest,
  approveMoveRequest,
  rejectMoveRequest,
  PlacementError,
  getBatchRoster,
} from '@/lib/services/pace-groups/placement';
import { listPaceGroupsForBatch } from '@/lib/services/pace-groups/pace-group';
import {
  autoPlaceMatchedMembersSchema,
  assignMemberPaceGroupSchema,
  moveMemberPaceGroupSchema,
  bulkAssignMembersPaceGroupSchema,
  createMoveRequestSchema,
  approveMoveRequestSchema,
  rejectMoveRequestSchema,
} from '@/lib/validations/placement';

export async function autoPlaceMatchedMembersAction(rawInput: unknown) {
  await requireRole(['batch_admin', 'super_admin']);

  const parsed = autoPlaceMatchedMembersSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false as const, errors: parsed.error.flatten() };
  }

  try {
    const actor = await requireBatchAccess(parsed.data.batchId);
    const [roster, groups] = await Promise.all([
      getBatchRoster({ batchId: parsed.data.batchId }),
      listPaceGroupsForBatch({
        batchId: parsed.data.batchId,
        includeArchived: false,
      }),
    ]);

    const unplaced = roster.members.filter(
      (member) => member.placementStatus === 'unplaced',
    );
    const groupedProfileIds = new Map<string, string[]>();

    for (const member of unplaced) {
      if (!member.pacePreference) continue;
      const requestedPace = Number(member.pacePreference);
      if (!Number.isInteger(requestedPace) || requestedPace <= 0) continue;

      const matches = groups.filter(
        (group) =>
          requestedPace >= group.minPages && requestedPace <= group.maxPages,
      );
      if (matches.length !== 1) continue;

      const target = matches[0];
      if (!target) continue;
      const profileIds = groupedProfileIds.get(target.id) ?? [];
      profileIds.push(member.profileId);
      groupedProfileIds.set(target.id, profileIds);
    }

    let placedCount = 0;
    for (const [targetGroupId, profileIds] of groupedProfileIds) {
      const result = await bulkAssignMembersToPaceGroup(
        {
          batchId: parsed.data.batchId,
          targetGroupId,
          profileIds,
          notes: 'Automatic placement for uniquely matched pace preference',
        },
        actor.profile.id,
      );
      placedCount += result.processedCount;
    }

    revalidatePath(`/admin/b/${parsed.data.batchId}`);
    revalidatePath(`/admin/b/${parsed.data.batchId}/members`);

    return {
      ok: true as const,
      data: { placedCount, leftUnplaced: unplaced.length - placedCount },
    };
  } catch (error) {
    if (
      error instanceof AuthzError ||
      (error instanceof Error && error.name === 'AuthzError')
    ) {
      return {
        ok: false as const,
        errors: { formErrors: [error.message], fieldErrors: {} },
      };
    }
    return {
      ok: false as const,
      errors: {
        formErrors: ['Unable to auto-place matched members. Please try again.'],
        fieldErrors: {},
      },
    };
  }
}

export async function assignMemberAction(rawInput: unknown) {
  const parsed = assignMemberPaceGroupSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false as const, errors: parsed.error.flatten() };
  }

  try {
    const actor = await requireBatchAccessForPaceGroup(
      parsed.data.paceGroupId,
      parsed.data.batchId,
    );
    const result = await assignMemberToPaceGroup(parsed.data, actor.profile.id);

    revalidatePath(`/admin/b/${parsed.data.batchId}`);
    revalidatePath('/admin/pace-groups');

    return { ok: true as const, data: result };
  } catch (e) {
    if (
      e instanceof AuthzError ||
      (e instanceof Error && e.name === 'AuthzError')
    ) {
      return {
        ok: false as const,
        errors: { formErrors: [e.message], fieldErrors: {} },
      };
    }
    if (
      e instanceof PlacementError ||
      (e instanceof Error && e.name === 'PlacementError')
    ) {
      const err = e as PlacementError;
      if (
        err.code === 'PACE_GROUP_NOT_FOUND' ||
        err.code === 'PACE_GROUP_ARCHIVED'
      ) {
        return {
          ok: false as const,
          errors: {
            formErrors: [],
            fieldErrors: { paceGroupId: [err.message] },
          },
        };
      }
      if (
        err.code === 'MEMBER_NOT_ENROLLED' ||
        err.code === 'MEMBER_ALREADY_PLACED'
      ) {
        return {
          ok: false as const,
          errors: {
            formErrors: [],
            fieldErrors: { profileId: [err.message] },
          },
        };
      }
      return {
        ok: false as const,
        errors: { formErrors: [err.message], fieldErrors: {} },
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

export async function moveMemberAction(rawInput: unknown) {
  const parsed = moveMemberPaceGroupSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false as const, errors: parsed.error.flatten() };
  }

  try {
    const actor = await requireBatchAccessForPaceGroup(
      parsed.data.toPaceGroupId,
      parsed.data.batchId,
    );
    const result = await moveMemberToPaceGroup(parsed.data, actor.profile.id);

    revalidatePath(`/admin/b/${parsed.data.batchId}`);
    revalidatePath('/admin/pace-groups');

    return { ok: true as const, data: result };
  } catch (e) {
    if (
      e instanceof AuthzError ||
      (e instanceof Error && e.name === 'AuthzError')
    ) {
      return {
        ok: false as const,
        errors: { formErrors: [e.message], fieldErrors: {} },
      };
    }
    if (
      e instanceof PlacementError ||
      (e instanceof Error && e.name === 'PlacementError')
    ) {
      const err = e as PlacementError;
      if (
        err.code === 'PACE_GROUP_NOT_FOUND' ||
        err.code === 'PACE_GROUP_ARCHIVED' ||
        err.code === 'SAME_PACE_GROUP'
      ) {
        return {
          ok: false as const,
          errors: {
            formErrors: [],
            fieldErrors: { toPaceGroupId: [err.message] },
          },
        };
      }
      if (
        err.code === 'MEMBER_NOT_ENROLLED' ||
        err.code === 'MEMBER_NOT_PLACED'
      ) {
        return {
          ok: false as const,
          errors: {
            formErrors: [],
            fieldErrors: { profileId: [err.message] },
          },
        };
      }
      return {
        ok: false as const,
        errors: { formErrors: [err.message], fieldErrors: {} },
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

export async function bulkAssignMembersAction(rawInput: unknown) {
  const parsed = bulkAssignMembersPaceGroupSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false as const, errors: parsed.error.flatten() };
  }

  try {
    const actor = await requireBatchAccessForPaceGroup(
      parsed.data.targetGroupId,
      parsed.data.batchId,
    );
    const result = await bulkAssignMembersToPaceGroup(
      parsed.data,
      actor.profile.id,
    );

    revalidatePath(`/admin/b/${parsed.data.batchId}`);
    revalidatePath('/admin/pace-groups');

    return { ok: true as const, data: result };
  } catch (e) {
    if (
      e instanceof AuthzError ||
      (e instanceof Error && e.name === 'AuthzError')
    ) {
      return {
        ok: false as const,
        errors: { formErrors: [e.message], fieldErrors: {} },
      };
    }
    if (
      e instanceof PlacementError ||
      (e instanceof Error && e.name === 'PlacementError')
    ) {
      const err = e as PlacementError;
      if (
        err.code === 'PACE_GROUP_NOT_FOUND' ||
        err.code === 'PACE_GROUP_ARCHIVED'
      ) {
        return {
          ok: false as const,
          errors: {
            formErrors: [],
            fieldErrors: { targetGroupId: [err.message] },
          },
        };
      }
      if (err.code === 'MEMBER_NOT_ENROLLED') {
        return {
          ok: false as const,
          errors: {
            formErrors: [],
            fieldErrors: { profileIds: [err.message] },
          },
        };
      }
      return {
        ok: false as const,
        errors: { formErrors: [err.message], fieldErrors: {} },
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

export async function approveMoveRequestAction(rawInput: unknown) {
  const parsed = approveMoveRequestSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false as const, errors: parsed.error.flatten() };
  }

  try {
    const actor = await requireBatchAccessForMoveRequest(
      parsed.data.requestId,
      parsed.data.batchId,
    );
    const result = await approveMoveRequest(parsed.data, actor.profile.id);

    revalidatePath(`/admin/b/${parsed.data.batchId}`);
    revalidatePath('/admin/pace-groups');

    return { ok: true as const, data: result };
  } catch (e) {
    if (
      e instanceof AuthzError ||
      (e instanceof Error && e.name === 'AuthzError')
    ) {
      return {
        ok: false as const,
        errors: { formErrors: [e.message], fieldErrors: {} },
      };
    }
    if (
      e instanceof PlacementError ||
      (e instanceof Error && e.name === 'PlacementError')
    ) {
      const err = e as PlacementError;
      return {
        ok: false as const,
        errors: { formErrors: [err.message], fieldErrors: {} },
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

export async function rejectMoveRequestAction(rawInput: unknown) {
  const parsed = rejectMoveRequestSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false as const, errors: parsed.error.flatten() };
  }

  try {
    const actor = await requireBatchAccessForMoveRequest(
      parsed.data.requestId,
      parsed.data.batchId,
    );
    const result = await rejectMoveRequest(parsed.data, actor.profile.id);

    revalidatePath(`/admin/b/${parsed.data.batchId}`);
    revalidatePath('/admin/pace-groups');

    return { ok: true as const, data: result };
  } catch (e) {
    if (
      e instanceof AuthzError ||
      (e instanceof Error && e.name === 'AuthzError')
    ) {
      return {
        ok: false as const,
        errors: { formErrors: [e.message], fieldErrors: {} },
      };
    }
    if (
      e instanceof PlacementError ||
      (e instanceof Error && e.name === 'PlacementError')
    ) {
      const err = e as PlacementError;
      return {
        ok: false as const,
        errors: { formErrors: [err.message], fieldErrors: {} },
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

export async function createMoveRequestAction(rawInput: unknown) {
  const parsed = createMoveRequestSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false as const, errors: parsed.error.flatten() };
  }

  try {
    const session = await requireSession();
    if (parsed.data.profileId !== session.profile.id) {
      await requireBatchAccessForPaceGroup(
        parsed.data.toPaceGroupId,
        parsed.data.batchId,
      );
    }

    const result = await createMoveRequest(parsed.data);

    revalidatePath(`/admin/b/${parsed.data.batchId}`);
    revalidatePath('/admin/pace-groups');

    return { ok: true as const, data: result };
  } catch (e) {
    if (
      e instanceof AuthzError ||
      (e instanceof Error && e.name === 'AuthzError')
    ) {
      return {
        ok: false as const,
        errors: { formErrors: [e.message], fieldErrors: {} },
      };
    }
    if (
      e instanceof PlacementError ||
      (e instanceof Error && e.name === 'PlacementError')
    ) {
      const err = e as PlacementError;
      return {
        ok: false as const,
        errors: { formErrors: [err.message], fieldErrors: {} },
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
