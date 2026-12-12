'use server';

import { revalidatePath } from 'next/cache';
import {
  AuthzError,
  requireBatchAccess,
  requireRole,
} from '@/lib/auth/authorize';
import {
  assignPaceMemberToAdmin,
  autoAssignUnassignedPaceMembers,
  bulkAssignPaceMembersToAdmin,
  confirmPaceMemberRebalance,
  PaceMemberAssignmentError,
  previewPaceMemberRebalance,
  type PaceMemberRebalancePreview,
} from '@/lib/services/pace-groups/pace-member-assignment';
import {
  assignPaceMemberSchema,
  autoAssignPaceMembersSchema,
  bulkAssignPaceMembersSchema,
  confirmPaceMemberRebalanceSchema,
  previewPaceMemberRebalanceSchema,
} from '@/lib/validations/pace-member-assignment';

export type PaceMemberAssignmentActionState =
  | {
      ok: true;
      message: string;
      preview?: PaceMemberRebalancePreview;
    }
  | {
      ok: false;
      errors: Array<{ field: string; message: string; code: string }>;
    }
  | null;

function formFields(formData: FormData) {
  return Object.fromEntries(formData.entries());
}

function validationErrors(error: {
  issues: Array<{ path: PropertyKey[]; message: string; code: string }>;
}) {
  return error.issues.map((issue) => ({
    field: issue.path.map(String).join('.') || 'form',
    message: issue.message,
    code: issue.code,
  }));
}

function errorState(error: unknown): PaceMemberAssignmentActionState {
  if (error instanceof AuthzError) {
    return {
      ok: false,
      errors: [{ field: 'form', message: error.message, code: error.code }],
    };
  }
  if (error instanceof PaceMemberAssignmentError) {
    return {
      ok: false,
      errors: [{ field: 'form', message: error.message, code: error.code }],
    };
  }
  throw error;
}

export async function assignPaceMemberAction(
  _previousState: PaceMemberAssignmentActionState,
  formData: FormData,
): Promise<PaceMemberAssignmentActionState> {
  const actor = await requireRole(['batch_admin', 'super_admin']);
  const parsed = assignPaceMemberSchema.safeParse(formFields(formData));
  if (!parsed.success) {
    return { ok: false, errors: validationErrors(parsed.error) };
  }

  try {
    await requireBatchAccess(parsed.data.batchId);
    await assignPaceMemberToAdmin(parsed.data, actor.profile.id);
    revalidatePath(`/admin/b/${parsed.data.batchId}/members`);
    return { ok: true, message: 'Member assignment saved.' };
  } catch (error) {
    return errorState(error);
  }
}

export async function bulkAssignPaceMembersAction(
  _previousState: PaceMemberAssignmentActionState,
  formData: FormData,
): Promise<PaceMemberAssignmentActionState> {
  const actor = await requireRole(['batch_admin', 'super_admin']);
  const parsed = bulkAssignPaceMembersSchema.safeParse({
    ...formFields(formData),
    profileIds: formData.getAll('profileIds'),
  });
  if (!parsed.success) {
    return { ok: false, errors: validationErrors(parsed.error) };
  }

  try {
    await requireBatchAccess(parsed.data.batchId);
    const result = await bulkAssignPaceMembersToAdmin(
      parsed.data,
      actor.profile.id,
    );
    revalidatePath(`/admin/b/${parsed.data.batchId}/members`);
    return {
      ok: true,
      message: `${result.assignedCount} member assignment(s) saved.`,
    };
  } catch (error) {
    return errorState(error);
  }
}

export async function autoAssignPaceMembersAction(
  _previousState: PaceMemberAssignmentActionState,
  formData: FormData,
): Promise<PaceMemberAssignmentActionState> {
  const actor = await requireRole(['batch_admin', 'super_admin']);
  const parsed = autoAssignPaceMembersSchema.safeParse(formFields(formData));
  if (!parsed.success) {
    return { ok: false, errors: validationErrors(parsed.error) };
  }

  try {
    await requireBatchAccess(parsed.data.batchId);
    const result = await autoAssignUnassignedPaceMembers(
      parsed.data,
      actor.profile.id,
    );
    revalidatePath(`/admin/b/${parsed.data.batchId}/members`);
    return {
      ok: true,
      message: `${result.assignedCount} unassigned member(s) distributed.`,
    };
  } catch (error) {
    return errorState(error);
  }
}

export async function previewPaceMemberRebalanceAction(
  _previousState: PaceMemberAssignmentActionState,
  formData: FormData,
): Promise<PaceMemberAssignmentActionState> {
  await requireRole(['batch_admin', 'super_admin']);
  const parsed = previewPaceMemberRebalanceSchema.safeParse({
    ...formFields(formData),
    profileIds: formData.getAll('profileIds'),
  });
  if (!parsed.success) {
    return { ok: false, errors: validationErrors(parsed.error) };
  }

  try {
    await requireBatchAccess(parsed.data.batchId);
    const preview = await previewPaceMemberRebalance(parsed.data);
    return {
      ok: true,
      message: 'Review the proposed owner changes before confirming.',
      preview,
    };
  } catch (error) {
    return errorState(error);
  }
}

export async function confirmPaceMemberRebalanceAction(
  _previousState: PaceMemberAssignmentActionState,
  formData: FormData,
): Promise<PaceMemberAssignmentActionState> {
  const actor = await requireRole(['batch_admin', 'super_admin']);
  let plan: unknown;
  try {
    plan = JSON.parse(String(formData.get('plan') ?? ''));
  } catch {
    return {
      ok: false,
      errors: [
        {
          field: 'plan',
          message: 'The rebalance preview is invalid.',
          code: 'INVALID_INPUT',
        },
      ],
    };
  }

  const parsed = confirmPaceMemberRebalanceSchema.safeParse({
    batchId: formData.get('batchId'),
    paceGroupId: formData.get('paceGroupId'),
    plan,
  });
  if (!parsed.success) {
    return { ok: false, errors: validationErrors(parsed.error) };
  }

  try {
    await requireBatchAccess(parsed.data.batchId);
    const result = await confirmPaceMemberRebalance(
      parsed.data,
      actor.profile.id,
    );
    revalidatePath(`/admin/b/${parsed.data.batchId}/members`);
    return {
      ok: true,
      message: `${result.movedCount} automatic assignment(s) rebalanced.`,
    };
  } catch (error) {
    return errorState(error);
  }
}
