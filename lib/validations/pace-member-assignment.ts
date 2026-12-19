import { z } from 'zod';

export const PACE_MEMBER_ASSIGNMENT_PAGE_SIZE = 25;
export const MAX_PACE_MEMBER_ASSIGNMENT_BATCH_SIZE = 100;

const memberProfileIdsSchema = z
  .array(z.string().uuid('Invalid member profile ID'))
  .min(1, 'Select at least one member')
  .max(
    MAX_PACE_MEMBER_ASSIGNMENT_BATCH_SIZE,
    `Select no more than ${MAX_PACE_MEMBER_ASSIGNMENT_BATCH_SIZE} members at a time`,
  )
  .refine((profileIds) => new Set(profileIds).size === profileIds.length, {
    message: 'A member can only be selected once',
  });

export const paceMemberAssignmentWorkspaceSchema = z.object({
  batchId: z.string().uuid('Invalid batch ID'),
  paceGroupId: z.string().uuid('Invalid pace group ID'),
  page: z.coerce.number().int().min(1).default(1),
  search: z.string().trim().max(100).optional(),
});
export type PaceMemberAssignmentWorkspaceInput = z.infer<
  typeof paceMemberAssignmentWorkspaceSchema
>;

export const assignPaceMemberSchema = z.object({
  batchId: z.string().uuid('Invalid batch ID'),
  paceGroupId: z.string().uuid('Invalid pace group ID'),
  profileId: z.string().uuid('Invalid member profile ID'),
  paceAdminProfileId: z.string().uuid('Invalid Pace Admin profile ID'),
});
export type AssignPaceMemberInput = z.infer<typeof assignPaceMemberSchema>;

export const bulkAssignPaceMembersSchema = z.object({
  batchId: z.string().uuid('Invalid batch ID'),
  paceGroupId: z.string().uuid('Invalid pace group ID'),
  profileIds: memberProfileIdsSchema,
  paceAdminProfileId: z.string().uuid('Invalid Pace Admin profile ID'),
});
export type BulkAssignPaceMembersInput = z.infer<
  typeof bulkAssignPaceMembersSchema
>;

export const autoAssignPaceMembersSchema = z.object({
  batchId: z.string().uuid('Invalid batch ID'),
  paceGroupId: z.string().uuid('Invalid pace group ID'),
});
export type AutoAssignPaceMembersInput = z.infer<
  typeof autoAssignPaceMembersSchema
>;

const rebalancePlanEntrySchema = z.object({
  profileId: z.string().uuid('Invalid member profile ID'),
  fromPaceAdminProfileId: z.string().uuid('Invalid current Pace Admin ID'),
  toPaceAdminProfileId: z.string().uuid('Invalid proposed Pace Admin ID'),
});

export const previewPaceMemberRebalanceSchema = z.object({
  batchId: z.string().uuid('Invalid batch ID'),
  paceGroupId: z.string().uuid('Invalid pace group ID'),
  profileIds: memberProfileIdsSchema,
});
export type PreviewPaceMemberRebalanceInput = z.infer<
  typeof previewPaceMemberRebalanceSchema
>;

export const confirmPaceMemberRebalanceSchema = z.object({
  batchId: z.string().uuid('Invalid batch ID'),
  paceGroupId: z.string().uuid('Invalid pace group ID'),
  plan: z
    .array(rebalancePlanEntrySchema)
    .min(1, 'The rebalance preview is empty')
    .max(
      MAX_PACE_MEMBER_ASSIGNMENT_BATCH_SIZE,
      `Rebalance no more than ${MAX_PACE_MEMBER_ASSIGNMENT_BATCH_SIZE} members at a time`,
    )
    .refine(
      (entries) =>
        new Set(entries.map((entry) => entry.profileId)).size ===
        entries.length,
      { message: 'A member can only appear once in the rebalance preview' },
    ),
});
export type ConfirmPaceMemberRebalanceInput = z.infer<
  typeof confirmPaceMemberRebalanceSchema
>;

export type PaceMemberRebalancePlanEntry = z.infer<
  typeof rebalancePlanEntrySchema
>;
