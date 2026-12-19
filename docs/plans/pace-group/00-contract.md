# 00-contract

role: writer  
status: done  
epic: pace-group  
branch: task/pace-group-00-contract

## Goal

Record the existing pace-group data, permission, and service contract for later task sessions.
Keep the fixed-start and member-ownership decisions already recorded in prior plans.

## Inputs

- `docs/PRD.md`, `docs/requirements/module-map.md`, `docs/domain/`
- `docs/plans/2026-12-04-gitnexus-plan-pace-group-task-scheduling.md`
- `docs/plans/2026-12-05-gitnexus-plan-reflection-attendance-decay-member-assignment.md`
- Current schema and service files listed in Done so far.

## Allowed files

- `docs/plans/pace-group/00-contract.md`

## Do NOT touch

- Any application source, schema, migration, tests, or `ui-source/`.
- Existing plans; cite them rather than rewriting their decisions.

## Done when

- The schema, service names, permission boundary, and unresolved policies are recorded from current source/docs.
- Future implementation tasks preserve current progress, move history, and task completion history.
- Implementation tasks pass `pnpm typecheck` and `pnpm lint`.
- A manual browser check is included in each user-facing implementation task.

## Done so far

- `db/schema/pace-groups.ts`: `pace_groups` has `activeCatalogSlotId`, name, batch, page range, and archive fields; no immutable starting-slot field yet.
- `db/schema/pace-admin-assignments.ts`: pace-admin assignment grants access to a group, with one row per profile/group pair. Multiple profiles may be assigned to a group; assignments have no duty or book scope.
- `db/schema/pace-group-memberships.ts`, `db/schema/pace-group-move-requests.ts`: active membership and move-request persistence exist.
- Membership status is `active | switched | removed`; move-request status is `pending | approved | rejected | cancelled`.
- `lib/services/pace-groups/pace-group.ts` current exported signatures:
  - `getPaceGroupById(paceGroupId: string)` returns a group row or `null` (inferred from source).
  - `createPaceGroup(input: CreatePaceGroupInput): Promise<PaceGroupRow>`
  - `createPaceGroupInTransaction(tx: DbTransaction, input: CreatePaceGroupInput): Promise<PaceGroupRow>`
  - `updatePaceGroup(input: UpdatePaceGroupInput): Promise<PaceGroupRow>`
  - `archivePaceGroup(input: ArchivePaceGroupInput): Promise<PaceGroupRow>`
  - `listPaceGroupsForBatch(input: ListPaceGroupsInput): Promise<PaceGroupRow[]>`
- `lib/services/pace-groups/placement.ts` current exported service signatures:
  - `getBatchRoster(input: GetBatchRosterFilterInput, executor: DbOrTx = db): Promise<BatchRosterSummary>`
  - `getBatchPlacementStats(batchId: string, executor: DbOrTx = db): Promise<{ total: number; placed: number; unplaced: number }>`
  - `assignMemberToPaceGroup(input: AssignMemberPaceGroupInput, actorProfileId: string | null, executor: DbOrTx = db): Promise<AssignmentResult>`
  - `moveMemberToPaceGroup(input: MoveMemberPaceGroupInput, actorProfileId: string, executor: DbOrTx = db): Promise<MoveResult>`
  - `bulkAssignMembersToPaceGroup(input: BulkAssignMembersPaceGroupInput, actorProfileId: string, executor: DbOrTx = db): Promise<BulkAssignmentResult>`
  - `createMoveRequest(input: CreateMoveRequestInput, executor: DbOrTx = db): Promise<typeof paceGroupMoveRequests.$inferSelect>`
  - `getPendingMoveRequests(batchId: string, executor: DbOrTx = db): Promise<PendingMoveRequestItem[]>`
  - `approveMoveRequest(input: ApproveMoveRequestInput, actorProfileId: string, executor: DbOrTx = db): Promise<ApproveMoveRequestResult>`
  - `rejectMoveRequest(input: RejectMoveRequestInput, actorProfileId: string, executor: DbOrTx = db): Promise<RejectMoveRequestResult>`
  - `getBatchMoveHistory(input: GetMoveHistoryFilterInput, executor: DbOrTx = db): Promise<MoveHistoryResult>`
- `lib/services/admin/pace-admin-assignment.ts` current exported signatures:
  - `getPaceAdminAssignmentById(assignmentId: string)` returns the selected assignment identity or `null` (inferred from source).
  - `assignPaceAdmin(input: AssignPaceAdminInput, assignedByProfileId: string): Promise<PaceAdminAssignmentRow>` creates a group-level assignment and rejects a duplicate profile/group pair.
  - `removePaceAdminAssignment(input: RemovePaceAdminAssignmentInput): Promise<{ id: string }>`
  - `listPaceAdminAssignments(input: ListPaceAdminAssignmentsInput): Promise<PaceAdminAssignmentDetailRow[]>` returns group-level admin identity without duty or book details.
- `lib/services/telegram/task-delivery.ts`: `dispatchDueTelegramTaskDeliveries(now = new Date(), limit = 25)` validates a batch size and returns claimed/sent/failed counts plus failures.
- `lib/services/telegram/task-completion.ts`: `completeTelegramTask(input: { taskId: string; telegramUserId: number; telegramChatId: number; messageThreadId: number; telegramMessageId: number; now?: Date })` validates the sent message, active pace-group topic, Telegram member, and published task before recording completion.
- Role boundaries from requirements and current actions: batch/super admins configure groups, pace-admin assignments, and placement; pace/super admins author/manage group tasks; members may request a move for themselves and complete their own eligible task. Admin-only server actions must call `requireRole(...)` before parsing input.
- Pace-admin group access is not partitioned by operational duty; assignment to a group grants the existing group-level access without changing member ownership or task-completion rules.
- Current action gaps: archive, pace-admin assignment, and placement admin actions parse before role enforcement; address them in the relevant capability tasks.
- Fixed-start decision: catalog slot 1 is immutable start; `activeCatalogSlotId` remains current progress. Migration safeguards are already documented in the 2026-12-04 plan.
- Member-ownership separation and attendance OD-009 are already documented in the 2026-12-05 plan and domain docs; do not invent alternatives.

## Left

- Implementation remains in the numbered tasks; this file is the contract only.
- Confirm authoritative group cardinality and resolve OD-009 before changing affected behavior.

## Next step

Start `01-fixed-starting-book`: inspect current dirty changes first, then reconcile the existing start-slot assertion with the schema and migration plan.

## Decisions

- This contract reflects current signatures and decisions, not a new API design.
- Keep undocumented function return types as source-owned types; do not duplicate or weaken them.
