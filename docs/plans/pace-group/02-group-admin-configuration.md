# 02-group-admin-configuration

role: writer  
status: partial  
epic: pace-group  
branch: task/pace-group-02-group-admin-configuration

## Goal

Finish batch-admin group configuration and secure the group/pace-admin mutation boundaries.
Make any planned group-count change deliberate and authorized rather than a hidden override.

## Inputs

- `ui-source/pace group/pace-workspace.tsx` and `pace-workspace.index.tsx`
- `00-contract.md`, `01-fixed-starting-book.md`
- Existing group and pace-admin services/actions

## Allowed files

- `actions/pace-group.ts`
- `actions/pace-admin.ts`
- `lib/services/pace-groups/pace-group.ts` (only after task 01)
- `app/admin/b/[batchId]/settings/page.tsx`
- `components/admin/batch-settings-form.tsx`
- `tests/unit/pace-group-actions.test.ts`
- `tests/unit/pace-admin-actions.test.ts`
- `db/schema/pace-admin-assignments.ts`
- `db/migrations/<generated pace-admin assignment migration>`
- `lib/services/admin/pace-admin-assignment.ts`
- `lib/services/admin/pace-admin-validation.ts`
- `lib/services/user-search.ts`
- `components/admin/pace-groups/pace-admin-assign-dialog.tsx`
- `components/admin/pace-groups/duty-labels.ts`
- `components/admin/pace-groups/pace-group-list.tsx`
- `components/admin/pace-groups/types.ts`
- `components/admin/pace-groups/pace-group-card.tsx`
- `components/admin/pace-groups/daily-task-panel.tsx`
- `components/admin/pace-groups/volunteer-requests-panel.tsx`
- `components/admin/batch-workspace-page.tsx`
- `lib/services/admin/batch-overview.ts`
- `app/admin/b/[batchId]/groups/page.tsx`
- `app/admin/b/[batchId]/members/page.tsx`
- `tests/unit/pace-admin-assignment.test.ts`
- `tests/unit/pace-workspace-domain.test.ts`
- `scripts/seed.ts` (pace-admin seeding only; preserve unrelated existing changes)

## Do NOT touch

- Other `components/admin/pace-groups/` files not listed above (owned by task 01).
- Member placement, volunteer request persistence, or task authoring.
- Group-count policy and planned-count override behavior.
- `ui-source/`.
- Any files outside this task's Allowed files.

## Done when

- Archive and pace-admin assignment/removal actions call `requireRole(...)` before parsing input and still enforce batch/group access.
- The planned-count rule and override are expressed as a deliberate authorized batch-plan update; do not silently bypass the planned count.
- Pace-admin assignments are group-level, unique per profile/group, and allow multiple distinct admins per group; no duty or book scope remains in the live schema, actions, validation, or UI.
- The migration merges existing assignments by profile/group before applying the new unique constraint and retains every previously assigned profile/group pair.
- Existing group CRUD, role/batch authorization, and error behavior remain intact.
- Focused action/service tests pass; `pnpm typecheck` and `pnpm lint` pass.
- Manually check group setup/settings in a browser; check light and dark modes per `docs/UI_RULES.md`.

## Done so far

- Updated the epic and contract to the approved group-level assignment policy and expanded this task's file ownership for its migration and consumers.
- Updated the assignment schema, generated a migration with deterministic group-level consolidation, and removed duty-based assignment handling from the service, actions, seed, and UI consumers.
- `actions/pace-group.ts`: create and update enforce batch/super-admin role before parsing; archive currently parses before access enforcement.
- `actions/pace-admin.ts`: assignment/removal currently parse before access enforcement.
- `lib/services/pace-groups/pace-group.ts`: CRUD, page-range validation, duplicate names, batch planned-count checks, and override input exist.
- Group CRUD and duty-scoped assignment UI are already present; the fixed-start card/form change belongs to task 01.
- Archived pace groups can be viewed but not reactivated; reactivation controls and a role/batch-authorized server path are part of this task.
- The approved assignment contract is group-level with multiple admins per group and no duty/book scope; remove legacy assignment metadata and update all live consumers.
- PRD and domain/module-map disagree on whether a batch may have exactly one group or zero/one/many; see `EPIC.md`.

## Left

- Make all admin mutation checks comply with `AGENTS.md` role-before-parse rule.
- Run focused and full tests, typecheck, lint, and manually verify the assignment UI in light and dark modes.
- Ensure an authorized override actually updates/confirms the batch plan instead of acting as an undocumented bypass.
- Resolve the group-cardinality conflict before changing the current planned-count behavior.

## Next step

Review the migration and tests, then run the requested validation and manual browser checks without changing unresolved group-count behavior.

## Decisions

- Do not infer whether the PRD or domain/module map is authoritative for group cardinality.
- Keep pace-admin duties group-scoped and preserve the optional book scope.
