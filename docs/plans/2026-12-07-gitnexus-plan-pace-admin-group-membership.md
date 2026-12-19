# GitNexus Engineering Plan

> Task: Replace duty- and book-scoped pace-admin assignments with group-level assignments while keeping multiple admins per group.
> Evidence verified at commit 024b6601370a767763253309ae02d995d3aedb2c; GitNexus index is stale for the dirty worktree and analyzer dependency provenance differs, so graph findings are source-weighted.
> Evidence provenance schema 2; global dirty digest e7cbab215276e85fdd149552ed731bb878ab1daa6aca30fcb8f5950cba731232; 28 sorted cited paths; exact generated plan path excluded.

## 1. Objective

Replace the current pace-admin assignment model with one assignment per profile/group pair. Many distinct pace admins may be assigned to one group. Remove assignment duties (`reflection`, `inspiration`, `attendance`, `daily_task`) and optional assigned-book scope from persistence, validation, actions, and UI. Preserve batch/group authorization and keep member-to-pace-admin ownership separate.

## 2. Current Behaviour

- [verified] `pace_admin_assignments` stores a required `duty`, optional `assigned_book_id`, and uniqueness by profile/group/duty; schema and initial migration are [db/schema/pace-admin-assignments.ts:15] and [db/migrations/0007_dry_tempest.sql:1].
- [verified] `assignPaceAdmin` checks duplicates by profile/group/duty and returns duty/book fields; `listPaceAdminAssignments` joins books and returns those fields [lib/services/admin/pace-admin-assignment.ts:76] [lib/services/admin/pace-admin-assignment.ts:155].
- [verified] The action validates duty and optional book scope, checks batch access, and maps duplicate errors to the duty field [lib/services/admin/pace-admin-validation.ts:4] [actions/pace-admin.ts:21].
- [verified] The assignment dialog requires a duty and renders duty/book badges; cards and the daily-task preview also use duty/book data [components/admin/pace-groups/pace-admin-assign-dialog.tsx:59] [components/admin/pace-groups/pace-group-card.tsx:58] [components/admin/pace-groups/daily-task-panel.tsx:37].
- [verified] Batch overview marks groups as needing a daily-task lead based on assigned duty [components/admin/batch-workspace-page.tsx:205]. Group and member routes load the same assignment details [app/admin/b/[batchId]/groups/page.tsx:24] [app/admin/b/[batchId]/members/page.tsx:28].
- [verified] `requirePaceGroupAccess` grants access when a profile has any assignment to that group; no duty check narrows that access [lib/auth/authorize.ts:213].
- [verified] The current epic and contract explicitly require duty-scoped assignments, so documentation/task ownership must be revised before implementation [docs/plans/pace-group/EPIC.md:27] [docs/plans/pace-group/00-contract.md:23] [docs/plans/pace-group/02-group-admin-configuration.md:33].

## 3. Relevant Architecture

- [verified] Assignment UI → `assignPaceAdminAction` → `assignPaceAdmin`; list consumers use `listPaceAdminAssignments`. Actions enforce batch access; service owns database writes and duplicate handling.
- [verified] Group-level pace-admin access and member ownership are separate concepts. Preserve that boundary; do not repurpose the group assignment table as member ownership [docs/plans/2026-12-05-gitnexus-plan-reflection-attendance-decay-member-assignment.md:9] [docs/plans/2026-12-05-gitnexus-plan-reflection-attendance-decay-member-assignment.md:32].
- [verified] The schema currently has one row per admin/group/duty, so migrating to one row per admin/group requires deduplicating old rows before adding the new unique constraint.

## 4. GitNexus Findings

- [graph, stale index] `query "pace admin duty scoped assignment optional book scope pace group"` found the path `PaceAdminAssignDialog.handleAssign → assignPaceAdminAction → assignPaceAdmin`; source confirms this path.
- [graph, stale index] `context assignPaceAdmin --file lib/services/admin/pace-admin-assignment.ts` found callers in the action and service test; source confirms both.
- [graph, stale index] `impact --uid Function:lib/services/admin/pace-admin-assignment.ts:assignPaceAdmin --direction upstream --depth 3` reported LOW risk, with the action as the sole direct caller and the dialog upstream through the action.
- [graph, stale index] `impact listPaceAdminAssignments --direction upstream --depth 3` reported HIGH risk and four direct callers: `getPaceAdminAssignmentsAction`, `BatchGroupsPage`, `BatchMembersPage`, and `getBatchOverviewData`. Source reads confirm all four call paths. Update the returned row contract consistently across them.
- [graph, stale index] `impact paceAdminAssignments` returned UNKNOWN. A source text search confirmed schema usage in the assignment service, validation/UI duty choices, and group status displays; do not treat UNKNOWN as unused.
- [verified] The GitNexus index is behind the dirty worktree, and the recorded/current dependency-runtime identities differ. No index refresh was run; graph results are navigation only. No `pdg_query` tool is available in this environment, so no statement-level slice is claimed.

## 5. Statement-Level PDG Findings

No PDG slice: the GitNexus PDG query capability was unavailable. Source-verified constraints:

- Assignment validation must retain `profileId` and `paceGroupId`; remove `duty` and `assignedBookId`.
- Service duplicate detection and the database uniqueness constraint must use the same profile/group key.
- The new uniqueness constraint must follow deduplication of existing rows.
- Keep `requireRole(['batch_admin', 'super_admin'])` before parsing and retain `requireBatchAccess(group.batchId)` before writes [actions/pace-admin.ts:21] [actions/pace-admin.ts:36].
- Keep `requirePaceGroupAccess` group-based; task-authoring authorization must not depend on a deleted duty.

## 6. Proposed Changes

1. **Contract and task scope**
   - Update `docs/plans/pace-group/EPIC.md`, `docs/plans/pace-group/00-contract.md`, and `docs/plans/pace-group/02-group-admin-configuration.md` to make group-level access the policy and remove duty/book-scope acceptance criteria.
   - Revise Task 02's allowed-file ownership before code work, or create a dedicated task for the schema/service/UI files below. The present Task 02 allowlist does not authorize most of this change.
   - Keep the unresolved group-count/cardinality behavior out of this change.
2. **Schema and migration**
   - In `db/schema/pace-admin-assignments.ts`, remove the duty enum/column and assigned-book field/index/relation. Add uniqueness on `(profileId, paceGroupId)`; retain assignment actor, notes, and timestamps.
   - Generate and review a Drizzle migration. Deduplicate rows by profile/group before creating the unique constraint; drop the old constraint, assigned-book FK/index/column, duty column, and enum.
   - Preserve one row for every existing profile/group pair, so prior group access remains. Suggested deterministic consolidation: keep the earliest row by `(created_at, id)`, preserve its ID/actor/created timestamp, keep the maximum `updated_at`, and concatenate distinct non-empty notes in chronological order. Drop only the obsolete duty/book distinctions.
3. **Service, validation, and actions**
   - In `lib/services/admin/pace-admin-assignment.ts`, make assignment input and output group-level, check duplicates by profile/group, and remove duty/book projections and the books join from listing.
   - In `lib/services/admin/pace-admin-validation.ts`, validate only profile/group (plus existing optional notes if retained).
   - In `actions/pace-admin.ts`, preserve role-before-parse and object-level batch authorization; map duplicate assignment to the profile field rather than a duty field.
   - In `lib/services/user-search.ts`, update the stale “any group / duty” comment; keep the existing previously-assigned-admin lookup.
4. **UI and all current consumers**
   - In `PaceAdminAssignDialog`, remove duty selection, duty error state, and duty-based success copy. Keep profile search, assigned-admin exclusion, assign/remove actions, and loading/error behavior.
   - In `PaceGroupCard`, show assigned admin names without duty or book badges.
   - In `BatchWorkspacePage`, remove the daily-task-lead status check; show group/admin information without implying a duty requirement.
   - In `DailyTaskPanel`, remove duty-based disabling/status; retain only the clearly labeled preview behavior, not a new task-publishing permission path.
   - In `VolunteerRequestsPanel`, remove duty chips from its mock request data/UI so deleting the shared duty type does not preserve a duty-based assignment UX. Do not implement volunteer persistence in this task.
   - Remove `components/admin/pace-groups/duty-labels.ts` once its imports are gone.
   - Keep `BatchGroupsPage`, `BatchMembersPage`, and `getBatchOverviewData` compiling against the new detail-row type; their group/member access and assignment list behavior remain.
5. **Ownership and authorization boundary**
   - Do not change member ownership tables/services, group access checks, task-authoring roles, or attendance timing policy.
   - Do not touch `ui-source/`.

## 7. Implementation Sequence

1. Resolve task ownership first: revise the epic/contract/Task 02 allowlist or add a dedicated task. Preserve unrelated dirty hunks in the existing action, batch overview, batch page, and test files.
2. Update the schema and generate the migration. Add deterministic duplicate consolidation before the new profile/group unique constraint; review SQL, FK/index/enum drops, and data retention.
3. Update assignment service and validation; add focused service/schema tests for duplicate handling and the new detail-row shape.
4. Update action input/error mapping without weakening role-before-parse or batch/group checks; add action boundary tests.
5. Update the dialog, cards, batch overview, daily-task preview, and volunteer mock UI to remove duty/book concepts; update `PaceAdminAssignmentDetailRow` consumers.
6. Search the complete production tree for `PACE_ADMIN_DUTIES`, `PaceAdminDuty`, `pace_admin_duty`, `assignedBookId`, `assigned_book_id`, and `admin.duty` and remove remaining assignment-related references. Confirm any remaining references are outside the approved scope before changing them.
7. Run focused tests, then `pnpm test`, `pnpm typecheck`, and `pnpm lint`. Manually check the assignment UI in light and dark modes.

## 8. Test Strategy

- Update `tests/unit/pace-admin-assignment.test.ts`:
  - Two different profiles can be assigned to one group.
  - A second assignment for the same profile/group is a duplicate regardless of legacy duty.
  - Missing group/profile and removal behavior remain intact.
  - List results expose group-level admin identity without duty/book properties.
- Update `tests/unit/pace-admin-actions.test.ts`:
  - Minimal profile/group input succeeds through the existing auth/batch checks.
  - Role is checked before parsing; batch access denial prevents service mutation.
  - Duplicate errors map to the profile field.
- Add/update a focused UI/domain assertion that no task-access behavior depends on an assignment duty. Existing workspace permission tests are in `tests/unit/pace-workspace-domain.test.ts`.
- Review the generated migration against duplicate profile/group rows and ensure every old assigned profile/group pair remains present exactly once.
- Manual browser check: assign two admins to one group; confirm there is no duty or book control/badge; remove one and verify the other remains; check group listing and daily-task preview in light and dark modes.
- Available package scripts: `pnpm db:generate`, `pnpm test`, `pnpm typecheck`, and `pnpm lint` [package.json:7].

## 9. Risk and Impact Analysis

- **High consumer impact:** `listPaceAdminAssignments` directly feeds the assignment action, batch group page, batch member page, and batch overview. All must adopt the new row shape.
- **Database migration:** rows for the same profile/group may exist under several duties. Failing to dedupe before the new unique constraint will make migration fail. Consolidation must preserve the union of existing group access.
- **Permission boundary:** current `requirePaceGroupAccess` already grants access for any assignment in a group. Removing duty/book metadata does not broaden its current decision; preserve batch isolation and the existing role and group-access checks.
- **User-owned dirty tree:** `actions/pace-admin.ts`, batch overview/UI and tests already have unstaged changes. Inspect/rebase hunks before implementation; do not overwrite them.
- **Verification baseline:** earlier full checks on this dirty worktree reported 32 failing tests, malformed generated `.next/dev/types/validator.ts` errors in typecheck, and 3 unrelated `.gitnexus/run.cjs` lint errors. Re-run gates after implementation and distinguish these existing failures from new failures; do not edit unrelated files.
- **Irreversible metadata:** dropping duty/book values and merging rows loses the old per-duty/book distinctions. Confirm the consolidation policy and any required backup/retention before applying the production migration.
- **UI:** no browser verification was performed as part of this plan. Follow `docs/UI_RULES.md`; use theme tokens and verify both modes.

## 10. Files Expected to Change

| File                                                        | Symbols                              | Reason                                                            |
| ----------------------------------------------------------- | ------------------------------------ | ----------------------------------------------------------------- |
| `docs/plans/pace-group/EPIC.md`                             | shared decisions, task ownership     | Replace duty-scoped assignment policy and correct ownership       |
| `docs/plans/pace-group/00-contract.md`                      | assignment contract                  | Record group-level access and remove duty/book scope              |
| `docs/plans/pace-group/02-group-admin-configuration.md`     | allowed files, done criteria         | Align implementation scope and acceptance criteria                |
| `db/schema/pace-admin-assignments.ts`                       | enum, table, relations               | Remove duty/book columns and enforce one profile/group row        |
| `db/migrations/<generated>`                                 | assignment migration                 | Consolidate rows and remove obsolete DB fields                    |
| `lib/services/admin/pace-admin-assignment.ts`               | assign/list result types and queries | Implement group-level assignment lifecycle                        |
| `lib/services/admin/pace-admin-validation.ts`               | assignment schema                    | Remove duty/book inputs                                           |
| `actions/pace-admin.ts`                                     | assign action mapping                | Preserve authorization and map duplicate error to profile         |
| `lib/services/user-search.ts`                               | previously assigned admin comment    | Remove outdated “duty” wording                                    |
| `components/admin/pace-groups/pace-admin-assign-dialog.tsx` | assignment form                      | Remove duty and book-scope controls                               |
| `components/admin/pace-groups/duty-labels.ts`               | module                               | Delete unused duty labels                                         |
| `components/admin/pace-groups/types.ts`                     | `PaceGroupWithAdmins`                | Consume simplified assignment detail type                         |
| `components/admin/pace-groups/pace-group-card.tsx`          | admin list                           | Remove duty/book badges                                           |
| `components/admin/pace-groups/daily-task-panel.tsx`         | preview status                       | Remove daily-task duty gate/label                                 |
| `components/admin/pace-groups/volunteer-requests-panel.tsx` | mock request labels                  | Remove mock duty badges tied to deleted type                      |
| `components/admin/batch-workspace-page.tsx`                 | group status                         | Remove “daily-task lead” dependency                               |
| `lib/services/admin/batch-overview.ts`                      | group admin row mapping              | Keep group overview on simplified row type                        |
| `app/admin/b/[batchId]/groups/page.tsx`                     | group list data                      | Keep route compatible with simplified rows                        |
| `app/admin/b/[batchId]/members/page.tsx`                    | placement page data                  | Keep route compatible with simplified rows                        |
| `tests/unit/pace-admin-assignment.test.ts`                  | service coverage                     | Cover group uniqueness and returned row shape                     |
| `tests/unit/pace-admin-actions.test.ts`                     | action boundary                      | Cover auth, profile/group input, and error mapping                |
| `tests/unit/pace-workspace-domain.test.ts`                  | admin access behavior                | Remove duty-dependent assertion wording or cover duty-free access |

## 11. Reusable Implementation Context

```json
{
  "task_summary": "Replace pace-admin per-duty and optional book-scoped rows with one group-level access assignment per profile/group pair. Keep multiple distinct admins per group and preserve existing authorization boundaries.",
  "acceptance_criteria": [
    "A profile has at most one pace-admin assignment per group; different profiles may all be assigned to that group.",
    "Duty and assigned-book fields and controls are removed from the live schema, validation, actions, and UI.",
    "Existing group access is retained through deduplication before a profile/group unique constraint is applied.",
    "Role-before-parse and batch/group object-level authorization remain enforced.",
    "Member ownership and task completion history are unchanged."
  ],
  "evidence_provenance": {
    "schema_version": 2,
    "head_commit": "024b6601370a767763253309ae02d995d3aedb2c",
    "generated_plan_path": "docs/plans/2026-12-07-gitnexus-plan-pace-admin-group-membership.md",
    "global_dirty_digest": {
      "algorithm": "sha256",
      "canonicalization": "gitnexus-evidence-provenance-v2 NUL-framed UTF-8 records",
      "value": "e7cbab215276e85fdd149552ed731bb878ab1daa6aca30fcb8f5950cba731232"
    },
    "cited_path_manifest": [
      {
        "path": "AGENTS.md",
        "object_kind": {
          "head": "regular",
          "index": "regular",
          "worktree": "regular",
          "untracked": "absent"
        },
        "state": "unstaged",
        "rename_from": null,
        "rename_to": null,
        "head_digest": "sha256:7582f38c87bc98602a0d093b4f7689e0defee855b03fc07ab8bbab81f9734cf9",
        "index_digest": "sha256:7582f38c87bc98602a0d093b4f7689e0defee855b03fc07ab8bbab81f9734cf9",
        "worktree_digest": "sha256:56c4c52f82f5e31cb43df9e498eea52722a7f482bb90c48317b76a1940ff9bb6",
        "untracked_digest": "absent"
      },
      {
        "path": "actions/pace-admin.ts",
        "object_kind": {
          "head": "regular",
          "index": "regular",
          "worktree": "regular",
          "untracked": "absent"
        },
        "state": "unstaged",
        "rename_from": null,
        "rename_to": null,
        "head_digest": "sha256:beae583d8aeccb3b1131e388630124c9b12bdb8e3175aa5748f11963a210af74",
        "index_digest": "sha256:beae583d8aeccb3b1131e388630124c9b12bdb8e3175aa5748f11963a210af74",
        "worktree_digest": "sha256:14b27c0072ea6afdb1e0fdbfb101fbdeef17542cfbb54fd7ad42c8dc64e774b4",
        "untracked_digest": "absent"
      },
      {
        "path": "app/admin/b/[batchId]/groups/page.tsx",
        "object_kind": {
          "head": "regular",
          "index": "regular",
          "worktree": "regular",
          "untracked": "absent"
        },
        "state": "clean",
        "rename_from": null,
        "rename_to": null,
        "head_digest": "sha256:6b6670c697e30f3d9f74855c625a2d5b9540d9512ff3475b0fbd808164f48eaa",
        "index_digest": "sha256:6b6670c697e30f3d9f74855c625a2d5b9540d9512ff3475b0fbd808164f48eaa",
        "worktree_digest": "sha256:6b6670c697e30f3d9f74855c625a2d5b9540d9512ff3475b0fbd808164f48eaa",
        "untracked_digest": "absent"
      },
      {
        "path": "app/admin/b/[batchId]/members/page.tsx",
        "object_kind": {
          "head": "regular",
          "index": "regular",
          "worktree": "regular",
          "untracked": "absent"
        },
        "state": "clean",
        "rename_from": null,
        "rename_to": null,
        "head_digest": "sha256:5991e73cb13e10d5d2da37091cb5686f40c59bc473166a8c19a061b18d83cd7e",
        "index_digest": "sha256:5991e73cb13e10d5d2da37091cb5686f40c59bc473166a8c19a061b18d83cd7e",
        "worktree_digest": "sha256:5991e73cb13e10d5d2da37091cb5686f40c59bc473166a8c19a061b18d83cd7e",
        "untracked_digest": "absent"
      },
      {
        "path": "components/admin/batch-workspace-page.tsx",
        "object_kind": {
          "head": "regular",
          "index": "regular",
          "worktree": "regular",
          "untracked": "absent"
        },
        "state": "unstaged",
        "rename_from": null,
        "rename_to": null,
        "head_digest": "sha256:1490a965db540bc8018abb8c94cf35962c1338e69b99a7f3b7760bb38500732e",
        "index_digest": "sha256:1490a965db540bc8018abb8c94cf35962c1338e69b99a7f3b7760bb38500732e",
        "worktree_digest": "sha256:415cdf54b23447f7eee61dfa7385ce9b51ffe72aaa9b9dacafb4a94fed394e58",
        "untracked_digest": "absent"
      },
      {
        "path": "components/admin/pace-groups/daily-task-panel.tsx",
        "object_kind": {
          "head": "regular",
          "index": "regular",
          "worktree": "regular",
          "untracked": "absent"
        },
        "state": "clean",
        "rename_from": null,
        "rename_to": null,
        "head_digest": "sha256:a0546a2325fdb6108d798bc2dc267d7e95f37ae2a91e656065a4abc5df3324b0",
        "index_digest": "sha256:a0546a2325fdb6108d798bc2dc267d7e95f37ae2a91e656065a4abc5df3324b0",
        "worktree_digest": "sha256:a0546a2325fdb6108d798bc2dc267d7e95f37ae2a91e656065a4abc5df3324b0",
        "untracked_digest": "absent"
      },
      {
        "path": "components/admin/pace-groups/duty-labels.ts",
        "object_kind": {
          "head": "regular",
          "index": "regular",
          "worktree": "regular",
          "untracked": "absent"
        },
        "state": "clean",
        "rename_from": null,
        "rename_to": null,
        "head_digest": "sha256:d42bd90bb8886a37a0f08624d0ab33f44b8e71060eb50eb859938e0a0769cb15",
        "index_digest": "sha256:d42bd90bb8886a37a0f08624d0ab33f44b8e71060eb50eb859938e0a0769cb15",
        "worktree_digest": "sha256:d42bd90bb8886a37a0f08624d0ab33f44b8e71060eb50eb859938e0a0769cb15",
        "untracked_digest": "absent"
      },
      {
        "path": "components/admin/pace-groups/pace-admin-assign-dialog.tsx",
        "object_kind": {
          "head": "regular",
          "index": "regular",
          "worktree": "regular",
          "untracked": "absent"
        },
        "state": "clean",
        "rename_from": null,
        "rename_to": null,
        "head_digest": "sha256:54f92e4798255608d8fea35ff93b1134d5f21d4eb00344f836ba566b8e340cc9",
        "index_digest": "sha256:54f92e4798255608d8fea35ff93b1134d5f21d4eb00344f836ba566b8e340cc9",
        "worktree_digest": "sha256:54f92e4798255608d8fea35ff93b1134d5f21d4eb00344f836ba566b8e340cc9",
        "untracked_digest": "absent"
      },
      {
        "path": "components/admin/pace-groups/pace-group-card.tsx",
        "object_kind": {
          "head": "regular",
          "index": "regular",
          "worktree": "regular",
          "untracked": "absent"
        },
        "state": "clean",
        "rename_from": null,
        "rename_to": null,
        "head_digest": "sha256:7c61df0946886ea715165f5e16caa2a026e6e0c298d7c3c8458f63330488f5f8",
        "index_digest": "sha256:7c61df0946886ea715165f5e16caa2a026e6e0c298d7c3c8458f63330488f5f8",
        "worktree_digest": "sha256:7c61df0946886ea715165f5e16caa2a026e6e0c298d7c3c8458f63330488f5f8",
        "untracked_digest": "absent"
      },
      {
        "path": "components/admin/pace-groups/types.ts",
        "object_kind": {
          "head": "regular",
          "index": "regular",
          "worktree": "regular",
          "untracked": "absent"
        },
        "state": "clean",
        "rename_from": null,
        "rename_to": null,
        "head_digest": "sha256:da8723e607f23d76c9b139dca24390149349072d8170368ff15178a5678b37dc",
        "index_digest": "sha256:da8723e607f23d76c9b139dca24390149349072d8170368ff15178a5678b37dc",
        "worktree_digest": "sha256:da8723e607f23d76c9b139dca24390149349072d8170368ff15178a5678b37dc",
        "untracked_digest": "absent"
      },
      {
        "path": "components/admin/pace-groups/volunteer-requests-panel.tsx",
        "object_kind": {
          "head": "regular",
          "index": "regular",
          "worktree": "regular",
          "untracked": "absent"
        },
        "state": "clean",
        "rename_from": null,
        "rename_to": null,
        "head_digest": "sha256:04b8072561ff296c1517cf5ff7c98d488c8e7a9290b32f02d5bdbed2d3e2f042",
        "index_digest": "sha256:04b8072561ff296c1517cf5ff7c98d488c8e7a9290b32f02d5bdbed2d3e2f042",
        "worktree_digest": "sha256:04b8072561ff296c1517cf5ff7c98d488c8e7a9290b32f02d5bdbed2d3e2f042",
        "untracked_digest": "absent"
      },
      {
        "path": "db/migrations/0007_dry_tempest.sql",
        "object_kind": {
          "head": "regular",
          "index": "regular",
          "worktree": "regular",
          "untracked": "absent"
        },
        "state": "clean",
        "rename_from": null,
        "rename_to": null,
        "head_digest": "sha256:7f4d84a0881b048f626a98b007e9f2c2212801ff9b05a0b88511cb06ea614b20",
        "index_digest": "sha256:7f4d84a0881b048f626a98b007e9f2c2212801ff9b05a0b88511cb06ea614b20",
        "worktree_digest": "sha256:7f4d84a0881b048f626a98b007e9f2c2212801ff9b05a0b88511cb06ea614b20",
        "untracked_digest": "absent"
      },
      {
        "path": "db/schema/pace-admin-assignments.ts",
        "object_kind": {
          "head": "regular",
          "index": "regular",
          "worktree": "regular",
          "untracked": "absent"
        },
        "state": "clean",
        "rename_from": null,
        "rename_to": null,
        "head_digest": "sha256:9fae453131ebfd9505b79984929e510dc197be0fed6c8229bed17c2299d66254",
        "index_digest": "sha256:9fae453131ebfd9505b79984929e510dc197be0fed6c8229bed17c2299d66254",
        "worktree_digest": "sha256:9fae453131ebfd9505b79984929e510dc197be0fed6c8229bed17c2299d66254",
        "untracked_digest": "absent"
      },
      {
        "path": "docs/DEVELOPMENT_RULES.md",
        "object_kind": {
          "head": "regular",
          "index": "regular",
          "worktree": "regular",
          "untracked": "absent"
        },
        "state": "clean",
        "rename_from": null,
        "rename_to": null,
        "head_digest": "sha256:c784123d016608d1feb9c787324f042b3f06f75f0209c865538334dbd6340e8a",
        "index_digest": "sha256:c784123d016608d1feb9c787324f042b3f06f75f0209c865538334dbd6340e8a",
        "worktree_digest": "sha256:c784123d016608d1feb9c787324f042b3f06f75f0209c865538334dbd6340e8a",
        "untracked_digest": "absent"
      },
      {
        "path": "docs/UI_RULES.md",
        "object_kind": {
          "head": "absent",
          "index": "absent",
          "worktree": "absent",
          "untracked": "regular"
        },
        "state": "untracked",
        "rename_from": null,
        "rename_to": null,
        "head_digest": "absent",
        "index_digest": "absent",
        "worktree_digest": "absent",
        "untracked_digest": "sha256:65876ed987241a66fdfa8049d2119c2223f1ef5985bdb44682c52ee845acda4c"
      },
      {
        "path": "docs/plans/2026-12-05-gitnexus-plan-reflection-attendance-decay-member-assignment.md",
        "object_kind": {
          "head": "absent",
          "index": "absent",
          "worktree": "absent",
          "untracked": "regular"
        },
        "state": "untracked",
        "rename_from": null,
        "rename_to": null,
        "head_digest": "absent",
        "index_digest": "absent",
        "worktree_digest": "absent",
        "untracked_digest": "sha256:7080b458f60d9b0169c338e102a7e7b57b0c359ce3314c69562248f5d90844f8"
      },
      {
        "path": "docs/plans/pace-group/00-contract.md",
        "object_kind": {
          "head": "absent",
          "index": "absent",
          "worktree": "absent",
          "untracked": "regular"
        },
        "state": "untracked",
        "rename_from": null,
        "rename_to": null,
        "head_digest": "absent",
        "index_digest": "absent",
        "worktree_digest": "absent",
        "untracked_digest": "sha256:55f450362f640b1a02b6a00c6f7f951a5fd7ff2a9deaec1c2da6899fbe75ad26"
      },
      {
        "path": "docs/plans/pace-group/02-group-admin-configuration.md",
        "object_kind": {
          "head": "absent",
          "index": "absent",
          "worktree": "absent",
          "untracked": "regular"
        },
        "state": "untracked",
        "rename_from": null,
        "rename_to": null,
        "head_digest": "absent",
        "index_digest": "absent",
        "worktree_digest": "absent",
        "untracked_digest": "sha256:91282e7800f52796b8bd4667d8bcb879645aaac70e2411047c220b5f45f5d017"
      },
      {
        "path": "docs/plans/pace-group/EPIC.md",
        "object_kind": {
          "head": "absent",
          "index": "absent",
          "worktree": "absent",
          "untracked": "regular"
        },
        "state": "untracked",
        "rename_from": null,
        "rename_to": null,
        "head_digest": "absent",
        "index_digest": "absent",
        "worktree_digest": "absent",
        "untracked_digest": "sha256:df3866aea0c9b0484dd371b88ffc791e9a83e79f7d06a2a39d7e198ad2bcb6b3"
      },
      {
        "path": "lib/auth/authorize.ts",
        "object_kind": {
          "head": "regular",
          "index": "regular",
          "worktree": "regular",
          "untracked": "absent"
        },
        "state": "clean",
        "rename_from": null,
        "rename_to": null,
        "head_digest": "sha256:cca573e47dfbab8cba551538ec35a5452f4847ce16e264dffca75e2d3c43730f",
        "index_digest": "sha256:cca573e47dfbab8cba551538ec35a5452f4847ce16e264dffca75e2d3c43730f",
        "worktree_digest": "sha256:cca573e47dfbab8cba551538ec35a5452f4847ce16e264dffca75e2d3c43730f",
        "untracked_digest": "absent"
      },
      {
        "path": "lib/services/admin/batch-overview.ts",
        "object_kind": {
          "head": "regular",
          "index": "regular",
          "worktree": "regular",
          "untracked": "absent"
        },
        "state": "unstaged",
        "rename_from": null,
        "rename_to": null,
        "head_digest": "sha256:ff5e801ca7b8215b944daee608c7b9896b400abe7682bb6b1db11c189f3ca886",
        "index_digest": "sha256:ff5e801ca7b8215b944daee608c7b9896b400abe7682bb6b1db11c189f3ca886",
        "worktree_digest": "sha256:0fa2813db85d50538d63bd13421625bb4591f84b5e896f99b5adb6fa64e08dbd",
        "untracked_digest": "absent"
      },
      {
        "path": "lib/services/admin/pace-admin-assignment.ts",
        "object_kind": {
          "head": "regular",
          "index": "regular",
          "worktree": "regular",
          "untracked": "absent"
        },
        "state": "clean",
        "rename_from": null,
        "rename_to": null,
        "head_digest": "sha256:026849e1cf6d9f2b617f14a849ef4d4dd7326f612810a0a77221b2eab5d805ed",
        "index_digest": "sha256:026849e1cf6d9f2b617f14a849ef4d4dd7326f612810a0a77221b2eab5d805ed",
        "worktree_digest": "sha256:026849e1cf6d9f2b617f14a849ef4d4dd7326f612810a0a77221b2eab5d805ed",
        "untracked_digest": "absent"
      },
      {
        "path": "lib/services/admin/pace-admin-validation.ts",
        "object_kind": {
          "head": "regular",
          "index": "regular",
          "worktree": "regular",
          "untracked": "absent"
        },
        "state": "clean",
        "rename_from": null,
        "rename_to": null,
        "head_digest": "sha256:d87c5fcb0e59ce8a0b1c7c02d3bbf757e19164fb9ae5b7fb0603883e056f8495",
        "index_digest": "sha256:d87c5fcb0e59ce8a0b1c7c02d3bbf757e19164fb9ae5b7fb0603883e056f8495",
        "worktree_digest": "sha256:d87c5fcb0e59ce8a0b1c7c02d3bbf757e19164fb9ae5b7fb0603883e056f8495",
        "untracked_digest": "absent"
      },
      {
        "path": "lib/services/user-search.ts",
        "object_kind": {
          "head": "regular",
          "index": "regular",
          "worktree": "regular",
          "untracked": "absent"
        },
        "state": "clean",
        "rename_from": null,
        "rename_to": null,
        "head_digest": "sha256:3735bed6ebfbf96607bc4c24b44ae2df49086039dd00b21dd58b0a223d54ff32",
        "index_digest": "sha256:3735bed6ebfbf96607bc4c24b44ae2df49086039dd00b21dd58b0a223d54ff32",
        "worktree_digest": "sha256:3735bed6ebfbf96607bc4c24b44ae2df49086039dd00b21dd58b0a223d54ff32",
        "untracked_digest": "absent"
      },
      {
        "path": "package.json",
        "object_kind": {
          "head": "regular",
          "index": "regular",
          "worktree": "regular",
          "untracked": "absent"
        },
        "state": "unstaged",
        "rename_from": null,
        "rename_to": null,
        "head_digest": "sha256:205efa1b096cb45d59dcf42f8f0cfc705004aa6fedc382b74a5f12f6b61bcc47",
        "index_digest": "sha256:205efa1b096cb45d59dcf42f8f0cfc705004aa6fedc382b74a5f12f6b61bcc47",
        "worktree_digest": "sha256:bed02a5ecfbcdbf59b1c52ae924c83bc33a2425af66c88e23bb7a9dc120fac5b",
        "untracked_digest": "absent"
      },
      {
        "path": "tests/unit/pace-admin-actions.test.ts",
        "object_kind": {
          "head": "regular",
          "index": "regular",
          "worktree": "regular",
          "untracked": "absent"
        },
        "state": "unstaged",
        "rename_from": null,
        "rename_to": null,
        "head_digest": "sha256:e85f39e5438b07f4395ee01063c4d71fe08af708114990ca9eb84a4790042c63",
        "index_digest": "sha256:e85f39e5438b07f4395ee01063c4d71fe08af708114990ca9eb84a4790042c63",
        "worktree_digest": "sha256:30ed0eb2e06d6cf36e3013802d468883f7ac349d387dc688eddcdeb12a402039",
        "untracked_digest": "absent"
      },
      {
        "path": "tests/unit/pace-admin-assignment.test.ts",
        "object_kind": {
          "head": "regular",
          "index": "regular",
          "worktree": "regular",
          "untracked": "absent"
        },
        "state": "clean",
        "rename_from": null,
        "rename_to": null,
        "head_digest": "sha256:35bd8e2f00d7863267133cf60e8fbff113b369a937156c5f09f1e7420ee68605",
        "index_digest": "sha256:35bd8e2f00d7863267133cf60e8fbff113b369a937156c5f09f1e7420ee68605",
        "worktree_digest": "sha256:35bd8e2f00d7863267133cf60e8fbff113b369a937156c5f09f1e7420ee68605",
        "untracked_digest": "absent"
      },
      {
        "path": "tests/unit/pace-workspace-domain.test.ts",
        "object_kind": {
          "head": "absent",
          "index": "absent",
          "worktree": "absent",
          "untracked": "regular"
        },
        "state": "untracked",
        "rename_from": null,
        "rename_to": null,
        "head_digest": "absent",
        "index_digest": "absent",
        "worktree_digest": "absent",
        "untracked_digest": "sha256:c1643495f52cc176cc4a81ffb10d11f8ac0f801ec108c9ad0108b233d2fa6acd"
      }
    ]
  },
  "primary_symbols": [
    {
      "symbol": "assignPaceAdmin",
      "file": "lib/services/admin/pace-admin-assignment.ts",
      "lines": "76-136",
      "role": "Create group-level pace-admin access and reject duplicate profile/group rows"
    },
    {
      "symbol": "listPaceAdminAssignments",
      "file": "lib/services/admin/pace-admin-assignment.ts",
      "lines": "155-203",
      "role": "Return assignment details consumed by group and batch views"
    },
    {
      "symbol": "assignPaceAdminAction",
      "file": "actions/pace-admin.ts",
      "lines": "21-79",
      "role": "Validate input, enforce batch access, invoke service, map errors"
    },
    {
      "symbol": "PaceAdminAssignDialog",
      "file": "components/admin/pace-groups/pace-admin-assign-dialog.tsx",
      "lines": "59-368",
      "role": "Admin assignment form and current duty UI"
    }
  ],
  "related_symbols": [
    {
      "symbol": "getPaceAdminAssignmentsAction",
      "relationship": "calls listPaceAdminAssignments",
      "relevance": "Action list path must return the new detail-row shape"
    },
    {
      "symbol": "BatchGroupsPage",
      "relationship": "calls listPaceAdminAssignments",
      "relevance": "Group listing receives admin rows"
    },
    {
      "symbol": "BatchMembersPage",
      "relationship": "calls listPaceAdminAssignments",
      "relevance": "Placement page receives admin rows"
    },
    {
      "symbol": "getBatchOverviewData",
      "relationship": "calls listPaceAdminAssignments",
      "relevance": "Batch overview builds group admin summaries"
    },
    {
      "symbol": "requirePaceGroupAccess",
      "relationship": "reads pace-admin assignments",
      "relevance": "Preserve existing group-level authorization without duty checks"
    }
  ],
  "execution_path": [
    "Batch admin opens the group assignment dialog and selects a profile.",
    "Server action checks batch-admin/super-admin role before parsing, resolves the group, and checks access to its batch.",
    "Service verifies the group and profile, rejects an existing profile/group pair, and inserts one assignment.",
    "Group, member, and batch overview reads return the simplified admin list."
  ],
  "pdg_constraints": [],
  "architectural_patterns": [
    {
      "pattern": "Thin server action with Zod validation and object-level batch authorization; service owns database workflows.",
      "example_location": "actions/pace-admin.ts + lib/services/admin/pace-admin-assignment.ts",
      "usage_guidance": "Preserve role-before-parse and batch access checks; do not move SQL into actions."
    },
    {
      "pattern": "Group access is separate from member ownership.",
      "example_location": "lib/auth/authorize.ts:213; docs/plans/2026-12-05-gitnexus-plan-reflection-attendance-decay-member-assignment.md:32",
      "usage_guidance": "Keep member ownership records separate and leave requirePaceGroupAccess group-scoped."
    }
  ],
  "files_to_modify": [
    {
      "file": "db/schema/pace-admin-assignments.ts",
      "symbols": ["paceAdminAssignments", "paceAdminDutyEnum"],
      "intended_change": "Drop duty/book scope and use unique profile/group assignment."
    },
    {
      "file": "lib/services/admin/pace-admin-assignment.ts",
      "symbols": ["assignPaceAdmin", "listPaceAdminAssignments"],
      "intended_change": "Use profile/group uniqueness and remove duty/book fields from results."
    },
    {
      "file": "actions/pace-admin.ts",
      "symbols": ["assignPaceAdminAction"],
      "intended_change": "Keep authorization, accept group-level assignment, remap duplicate error."
    },
    {
      "file": "components/admin/pace-groups/pace-admin-assign-dialog.tsx",
      "symbols": ["PaceAdminAssignDialog"],
      "intended_change": "Remove duty and book-scope UI."
    },
    {
      "file": "components/admin/batch-workspace-page.tsx",
      "symbols": ["BatchWorkspacePage"],
      "intended_change": "Remove the daily-task-lead status dependency."
    },
    {
      "file": "components/admin/pace-groups/daily-task-panel.tsx",
      "symbols": ["DailyTaskPanel"],
      "intended_change": "Remove duty-based preview gating and status labels."
    },
    {
      "file": "components/admin/pace-groups/volunteer-requests-panel.tsx",
      "symbols": ["VolunteerRequestsPanel"],
      "intended_change": "Remove mock request duty labels coupled to the deleted duty type."
    },
    {
      "file": "docs/plans/pace-group/00-contract.md",
      "symbols": ["assignment contract"],
      "intended_change": "Replace current duty/book-scope contract with group-level assignment."
    }
  ],
  "tests": [
    {
      "file": "tests/unit/pace-admin-assignment.test.ts",
      "scenarios": [
        "Different profiles assigned to the same group both succeed.",
        "A repeated profile/group assignment fails independent of legacy duty.",
        "Assignment listing returns group-level details without duty/book fields.",
        "Missing profile/group and removal behavior remain correct."
      ]
    },
    {
      "file": "tests/unit/pace-admin-actions.test.ts",
      "scenarios": [
        "Role check occurs before parsing.",
        "Batch access denial prevents the assignment service call.",
        "Minimal profile/group input reaches service and duplicate errors map to profile."
      ]
    },
    {
      "file": "tests/unit/pace-workspace-domain.test.ts",
      "scenarios": [
        "Pace-admin workspace access remains role/group-based and independent of duties."
      ]
    }
  ],
  "verification_commands": [
    "pnpm db:generate",
    "pnpm test",
    "pnpm typecheck",
    "pnpm lint"
  ],
  "risks": [
    "Deduplicate existing rows before the profile/group unique constraint; otherwise migration fails.",
    "Dropping duty/book metadata is destructive and needs an agreed retention/backup policy.",
    "listPaceAdminAssignments has four direct callers; keep all returned row consumers type-safe.",
    "The current dirty tree has unrelated test, typecheck, and lint failures; compare new results with the recorded baseline."
  ],
  "assumptions": [
    "Interpret multiple pace admins per group as multiple distinct profile/group rows; a person is not assigned multiple times to the same group.",
    "Treat duties and per-book scope as obsolete metadata and preserve access for every old profile/group pair.",
    "For duplicate legacy rows, keep the earliest row and merge distinct notes; verify with the product owner before applying the migration."
  ],
  "open_questions": [
    "Confirm whether the old duty/book values may be permanently discarded or must be retained for rollback/audit.",
    "Before execution, update Task 02 ownership/allowlist or create a dedicated task for schema, migration, service, and UI changes."
  ],
  "avoid": [
    "Do not change pace-group cardinality or planned-count override behavior.",
    "Do not alter member-to-pace-admin ownership, pace-group membership, task completion history, attendance timing, or requirePaceGroupAccess semantics.",
    "Do not change ui-source/.",
    "Do not overwrite existing dirty hunks while updating task-owned files."
  ]
}
```

## 12. Assumptions and Open Questions

- [assumed] “One pace admin assignment” means one row per profile/group pair; a group can have any number of distinct assigned profiles, while one profile cannot be added twice to the same group.
- [assumed] Old duty and book-scope distinctions are obsolete. Consolidate rows by profile/group, keep the earliest ID/assignedBy/createdAt, the latest updatedAt, and merge distinct notes chronologically. Confirm before the production migration because the removed distinctions cannot be reconstructed from the active table.
- [assumed] Remove duty badges from the volunteer-request mock as well, because it shares the assignment-duty type. Do not make volunteer requests persistent or expand Task 04.
- [open] Current Task 02 forbids edits to the assignment schema, assignment service, and group-admin components/tests. Revise its allowed files or create a separate task before execution.
- [open] Group-count policy remains unresolved in `EPIC.md`; this plan intentionally does not alter group-count behavior.

## 13. Definition of Done

- The epic/contract/task scope reflects one group-level access assignment per profile/group, with no duty or book scope.
- Migration consolidates existing rows without losing any profile/group access, then removes live duty/book columns and enforces profile/group uniqueness.
- All service/action/UI consumers compile against the group-level detail type; no duty-based task-access gate or assignment UI remains.
- Focused assignment/action tests, `pnpm test`, `pnpm typecheck`, and `pnpm lint` are run and results are reported against the dirty-worktree baseline.
- Manual browser verification confirms multiple admins per group, no duty/book controls, successful single-admin removal, and light/dark mode rendering.
