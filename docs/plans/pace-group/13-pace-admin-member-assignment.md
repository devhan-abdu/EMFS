# 13-pace-admin-member-assignment

role: writer  
status: done  
epic: pace-group  
branch: task/pace-group-13-pace-admin-member-assignment

## Goal

Let batch admins assign members who are already placed in a pace group to that
group's Pace Admins. Support manual assignment, fair automatic distribution,
and explicit rebalancing while preserving ownership history and member
continuity.

## Inputs

- `00-contract.md`
- `02-group-admin-configuration.md`
- `03-member-placement.md`
- `06-admin-member-activity.md`
- `docs/plans/2026-12-05-gitnexus-plan-reflection-attendance-decay-member-assignment.md`
- Existing pace-admin group assignments and pace-group placement services

## Allowed files

- `db/schema/pace-member-assignments.ts`
- `db/schema/index.ts`
- `db/migrations/<generated pace-member-assignment migration>`
- `db/migrations/meta/_journal.json`
- `db/migrations/meta/<generated pace-member-assignment snapshot>`
- `lib/validations/pace-member-assignment.ts`
- `lib/services/admin/pace-member-assignment.ts`
- `lib/services/admin/pace-member-allocation.ts`
- `actions/pace-member-assignment.ts`
- `actions/placement.ts`
- `lib/services/pace-groups/placement.ts`
- `lib/services/admin/pace-admin-assignment.ts` (surface current group-admin
  eligibility and close active ownership history when a group admin is removed)
- `actions/pace-admin.ts` (refresh the member-assignment view when a group
  admin is added or removed)
- `app/admin/b/[batchId]/members/page.tsx`
- `components/features/pace-group/pace-member-assignment-panel.tsx`
- `components/admin/pace-groups/batch-members-workspace.tsx`
- `components/admin/pace-groups/member-placement-panel.tsx`
- `components/admin/pace-groups/member-placement-section.tsx`
- `components/admin/pace-groups/member-placement-secondary-panels.tsx`
- `components/admin/pace-groups/member-placement-filters.tsx`
- `components/admin/pace-groups/member-roster-table.tsx`
- `components/admin/pace-groups/pace-member-assignment-panel.tsx`
- `tests/unit/pace-member-assignment.test.ts`
- `tests/unit/pace-member-allocation.test.ts`
- `tests/unit/pace-member-assignment-actions.test.ts`
- `tests/unit/pace-member-placement-integration.test.ts`
- `tests/unit/pace-member-assignment-test-utils.ts`
- `tests/unit/pace-admin-assignment.test.ts`
- `tests/unit/placement-operations.test.ts`
- `tests/unit/bulk-placement.test.ts`
- `tests/unit/placement-security-and-concurrency.test.ts`
- `tests/unit/placement-actions.test.ts`

## Do NOT touch

- `ui-source/`.
- Group-level Pace Admin authorization semantics or `requirePaceGroupAccess`.
- Pace Admin duty/book scope or task authoring permissions.
- Attendance timing, reflections, or member progress semantics.
- Member-placement history or progress when a member moves groups.
- `06-admin-member-activity.md` UI implementation; it consumes this ownership
  contract but remains a separate screen task.

## Ownership and access contract

- A member must have an active membership in a pace group before an owner can
  be assigned. Members waiting for group placement stay outside this workflow.
- An owner must be an active Pace Admin assigned to that same group. A
  group-level access assignment is not itself ownership of any member.
- Each active member/group pair has at most one active Pace Admin owner.
  Reassignment ends the previous ownership record and creates a new one; it
  never deletes history.
- Batch admins and super admins manage assignments within their authorized
  batch. Pace Admins only see members within their ownership scope; assigning
  ownership does not grant additional group access.
- Member moves/removal close the old group's active ownership. A move into a
  new group requires a new owner or appears in that group's unassigned queue.

## Fair allocation policy

Use **least-loaded assignment within each pace group** as the default. Load is
the number of active owned members; all eligible Pace Admins have equal
capacity initially. For each member being auto-assigned, choose the eligible
admin with the lowest current load, then break ties by stable profile ID. Update
the in-transaction load after each choice so bulk distribution remains balanced.

Support these batch-admin workflows:

1. **Assign one member** to a selected eligible Pace Admin; this is a manual,
   pinned assignment.
2. **Bulk assign selected members** to a selected Pace Admin; this is manual
   and pinned.
3. **Auto-distribute unassigned members** across eligible admins using the
   least-loaded policy.
4. **Preview and confirm rebalance** when a group gains an admin or its
   workload becomes uneven. Rebalance only automatic, unpinned assignments by
   default; show the proposed old/new owner and resulting member counts before
   applying. Never silently move a manually pinned member.

When a member is placed into a group, auto-assign to the least-loaded eligible
admin as part of the placement transaction. If the group has no eligible admin,
allow placement and show the member in an actionable unassigned queue. A
failure to persist an attempted assignment must fail the transaction and be
reported; it must not return success-shaped data.

When a new Pace Admin is assigned to a group, keep existing ownership stable
and show the updated workload plus a rebalance preview. The batch admin decides
whether to redistribute automatic assignments. Existing assignments are never
rebalanced as a hidden side effect of adding an admin.

### Fairness options considered

| Policy            | Benefit                                               | Limitation                                               | Decision                                                             |
| ----------------- | ----------------------------------------------------- | -------------------------------------------------------- | -------------------------------------------------------------------- |
| Manual-only       | Full human control                                    | Does not ensure an even caseload                         | Keep as an explicit override                                         |
| Round-robin       | Simple, equal turns for a fixed roster                | Adding/removing admins or members can leave loads uneven | Do not use as the balancing rule                                     |
| Least-loaded      | Adapts to current roster and new admins; predictable  | Assumes equal capacity and member effort                 | Recommended default                                                  |
| Weighted capacity | Can account for part-time admins or special caseloads | Requires capacity inputs and governance                  | Defer; keep equal capacity until product requirements define weights |

## Implementation sequence

1. Add ownership persistence with assignment source, assigning actor, start/end
   timestamps, and history. Enforce one active owner per member/group in the
   database and service. Do not backfill existing members to arbitrary admins
   during migration; expose them as unassigned for an intentional first
   distribution.
2. Implement one transactional service path for individual, bulk, automatic,
   reassignment, and confirmed rebalance operations. Validate active member
   placement, same-group admin eligibility, batch authorization, and
   concurrency-safe load selection.
3. Integrate first-time auto-assignment into member placement. Preserve the
   existing placement transaction and move-history behavior; leave members
   unassigned when no eligible admin exists.
4. Add the batch-admin member roster controls: per-admin workload counts,
   unassigned queue, manual assignment, bulk distribution, and a rebalance
   preview/confirmation. Provide paginated or explicitly capped lists and
   explicit loading, empty, and error states.
5. When a Pace Admin is added to a group, surface the updated loads and
   available rebalance action without changing member owners automatically.
6. Add focused service, action, allocation, placement, history, authorization,
   and concurrency tests. Manually verify the batch-admin workflow in light and
   dark modes.

## Done when

- Batch admins can manually assign one or many active group members to eligible
  Pace Admins, and can auto-distribute unassigned members fairly.
- Auto-assignment produces the lowest possible workload spread for equal
  capacity, with deterministic tie-breaking; manual assignments remain pinned.
- Adding a new group Pace Admin updates the fairness view and offers an
  explicit preview/rebalance without silently moving existing members.
- A group with no eligible Pace Admin retains placed members in an actionable
  unassigned queue.
- Reassignments and group moves preserve historical ownership records; there
  is never more than one active owner per member/group.
- Placement plus automatic ownership assignment is atomic when an eligible
  admin exists; failures are explicit.
- Admin actions enforce role before parsing and object-level batch access.
- Focused tests pass; `pnpm typecheck` and `pnpm lint` pass.
- Manually check the workflow in a browser in light and dark modes.

## Done so far

- Implemented one `/admin/b/[batchId]/members` workspace with `Group placements`
  and `Admin delegation` tabs, backed by the existing real placement,
  move-history, group-creation, and Pace Admin assignment services.
- Added a top-right Move history drawer, a live unplaced/custom-pace placement
  summary, and a 1-click auto-place action that only places preferences with
  exactly one matching active pace-group range.
- Updated the delegation view with compact group selector, Pace Admin workload
  chips, auto-distribute action, selected-member bulk assignment, and inline
  admin assignment dropdowns.
- Added history-backed ownership records, the least-loaded allocator,
  transactional manual/bulk/automatic assignment and rebalance services, and
  their Zod input schemas.
- Added the ownership migration, complete Drizzle snapshot, and journal entry;
  `drizzle-kit check` passes.
- Initial placement, bulk placement, moves, and approved move requests now
  update ownership within their placement transaction. Placement callers are
  `assignMemberAction` and `createApplication` (which runs under
  `submitApplicationAction`), `moveMemberAction`, `bulkAssignMembersAction`,
  and `approveMoveRequestAction`.
- Removing a Pace Admin closes that admin's active ownership histories in the
  same transaction. The direct caller is `removePaceAdminAssignmentAction`.
  Adding/removing a Pace Admin also refreshes the batch members route; adding
  an admin serializes against ownership allocation without silently rebalancing.
- Added batch-admin actions, the paginated workload/unassigned/member panel,
  manual and bulk assignment, auto-distribution, and explicit rebalance
  preview/confirmation. Direct admin-assignment callers include
  `assignPaceAdminAction` and the Pace Admin assignment dialog.
- Added allocator, action authorization, placement-atomicity, and Pace Admin
  assignment/removal tests. The targeted 4-file test batch passes (24 tests),
  and the expanded placement/ownership regression batch passes (79 tests).
- The feature-targeted TypeScript check, repository `pnpm typecheck`,
  feature-targeted ESLint, and `drizzle-kit check` pass. Rebalance confirmation
  now recomputes its preview from the selected profile IDs before applying it.
- GitNexus placement impact results were LOW for moves, bulk placement,
  approved requests, Pace Admin removal, and Pace Admin addition; initial
  placement was MEDIUM because it also reaches application submission.
  `lockPaceGroupsForMemberOwnership` is HIGH risk and remains the shared
  serialization gate; all current callers were inspected before reuse.

## Left

- The current full-repository lint remains blocked by unrelated existing lint
  errors outside this task's files.
- The full light/dark browser pass could not be completed because the theme
  toggle in this environment remained unavailable; the Members screen was
  visually checked in the current theme and in both tab/drawer states.
- Do not commit while the worktree contains unrelated edits across many files;
  task changes cannot be safely committed as a whole without staging unrelated
  work.

## Next step

Run the final graph check, verify the two-tab screen in light/dark modes, and
commit only task 13 files once the shared worktree can be safely staged.

## Decisions

- Fairness is measured per pace group by active member count, with equal admin
  capacity by default.
- Manual assignments are pinned; automatic assignments may be moved only by a
  confirmed rebalance.
- New admins do not cause silent reassignment.
- Capacity weights and cross-group workload balancing are out of scope until
  their policy and data are defined.
