# GitNexus Engineering Plan

> Task: Reframe the pace-group milestone around a fixed slot-1 starting book, separate current progress, and remove task authoring from the batch-admin workspace.
> Evidence verified at commit 024b6601370a767763253309ae02d995d3aedb2c; GitNexus runner 1.6.12 reports current index content at HEAD. The context resource was unavailable, so source claims are weighted higher; the targeted PDG call returned no statement blocks for the group-creation transaction.
> Evidence provenance schema 2; global dirty digest 1e4506a5021301156cc743231f5dc2763d5bd53089918330f850ad5fa2d917fd; cited-path manifest 44 sorted entries; exact generated plan path excluded.

## 1. Objective

[verified] All pace groups start from catalog slot 1. Persist that starting book separately from the moving current book, show both in the existing batch dashboard and Pace Groups page, remove task authoring from the batch-admin workspace, and preserve existing task/member completion history.

## 2. Current Behaviour

[verified] pace_groups stores activeCatalogSlotId as the current slot; createPaceGroupInTransaction initializes it from sequence slot 1 (lib/services/pace-groups/pace-group.ts:68-160; db/schema/pace-groups.ts). Task resolution reads activeCatalogSlotId (lib/services/curriculum/resolve-today-task.ts:21-60), and Telegram import advances it to the last imported slot (lib/services/telegram-import/apply.ts:379,533). It cannot safely represent immutable starting history.
[verified] The existing groups page loads group rows and pace-admin assignments, and cards/forms manage group name and pace range (app/admin/b/[batchId]/groups/page.tsx:11-35; components/admin/pace-groups/pace-group-card.tsx:9; components/admin/pace-groups/pace-group-form-dialog.tsx:35-87).
[verified] The batch dashboard currently reads getTaskRoadmapSummary and links to /tasks; BatchSidebar also links to the batch task route (components/admin/batch-workspace-page.tsx:15,65-83,250; components/admin/sidebars/BatchSidebar.tsx:49). The route renders CurriculumTaskRoadmap (app/admin/b/[batchId]/tasks/page.tsx:12-45).
[verified] Task roadmap actions currently authorize batch_admin/super_admin; legacy direct publication actions use batch-scoped access without a pace-admin role gate (actions/task-roadmap.ts:73-153; actions/curriculum-task.ts:41-163).
[verified] Existing task rows reference a curriculum step/version; daily progress is per profile and task. The planned migration changes neither table nor member completion records (db/schema/daily-tasks.ts; db/schema/daily-progress.ts:26,45-53).

## 3. Relevant Architecture

[verified] Catalog slots have sequence order and are joined to books; the repository seed path already requires a book at sequence slot 1 before creating a pace group (lib/services/catalog/get-catalog.ts; scripts/seed.ts:330-355).
[verified] Ordinary and Telegram-topic group creation route through createPaceGroupInTransaction; seed and Telegram-import apply also contain direct pace_groups inserts and must set the new field explicitly (actions/telegram.ts; lib/services/telegram/topic-discovery.ts; scripts/setup-telegram-import.ts; scripts/seed.ts; lib/services/telegram-import/apply.ts:379-385).
[inferred] Keep two meanings in the data model: startingCatalogSlotId is the fixed initial book, while activeCatalogSlotId remains the current book that task resolution/import may advance.
[verified] listPaceGroupsForBatch is shared by the batch catalog, groups, members, dashboard, and actions; add a separate book-status read model rather than expanding that high-impact return shape (lib/services/pace-groups/pace-group.ts:266 onward; lib/services/admin/batch-overview.ts:5-15).

## 4. GitNexus Findings

[graph] impact(createPaceGroupInTransaction, upstream, depth=3) reports HIGH risk and direct dependents createPaceGroupAction and tests/unit/pace-group.test.ts. context(createPaceGroupForDiscoveredTopicAction) confirms Telegram topic creation uses the shared transaction. The common service change must cover both UI paths.
[graph] impact(updatePaceGroup, upstream, depth=3) reports HIGH risk; direct dependents are updatePaceGroupAction and tests/unit/pace-group.test.ts, with PaceGroupForm and MemberPlacementSection in affected processes. Do not let ordinary edits mutate the start field.
[graph] impact(listPaceGroupsForBatch, upstream, depth=3) reports HIGH risk and five direct dependents: getPaceGroupsAction, BatchCatalogPage, BatchGroupsPage, BatchMembersPage, and getBatchOverviewData. Keep its output contract unchanged.
[graph] impact(PaceGroupList, upstream, depth=3) reports LOW risk with BatchGroupsPage as its direct dependent.
[graph] impact(BatchWorkspacePage, upstream, depth=3) reports risk UNKNOWN/no resolved callers; source verification shows app/admin/b/[batchId]/page.tsx re-exports it. UNKNOWN is not treated as unused.
[graph] impact(applyImportPlan, upstream, depth=3) reports risk UNKNOWN/no resolved callers; source search finds scripts/import-telegram-tasks.ts and lib/scripts/import-telegram-tasks.ts. Preserve and test both invocation paths.

## 5. Statement-Level PDG Findings

[graph] impact(createPaceGroupInTransaction, mode=pdg, upstream, lines=153 and 154) returned zero blocks and no affected statements. The tool note did not identify a statement block at either anchor, so no statement-level dependency edges are asserted.
[verified] Source establishes the relevant state mutations: group creation writes activeCatalogSlotId from slot 1; Telegram import writes the imported current slot on creation and updates it to lastSlotId after import. Keep those current-slot mutations separate from the new start field (lib/services/pace-groups/pace-group.ts:154-160; lib/services/telegram-import/apply.ts:379-385,533).

## 6. Proposed Changes

- [verified] db/schema/pace-groups.ts: add a non-null startingCatalogSlotId foreign key to catalog_slots, separate from activeCatalogSlotId.
- [inferred] Add a generated migration that sets startingCatalogSlotId to sequence slot 1 for every existing group, including archived groups, then enforces the FK/not-null constraint. Do not update activeCatalogSlotId, daily tasks, or daily progress. Fail migration preflight if slot 1 or its book is missing.
- [verified] lib/services/pace-groups/pace-group.ts: createPaceGroupInTransaction stores slot 1 in both start and initial active fields. updatePaceGroup never accepts or overwrites startingCatalogSlotId. The setting is system-managed/read-only; there is no selector.
- [verified] lib/services/telegram-import/apply.ts: newly imported groups get starting slot 1 while activeCatalogSlotId remains the imported book and later lastSlotId. scripts/seed.ts populates the new start field with slot 1. Shared transaction covers normal and Telegram-topic setup creation.
- [inferred] lib/services/admin/batch-overview.ts: add a focused read model joining each group’s start/current slots to books; use it in getBatchOverviewData and BatchGroupsPage. Do not change listPaceGroupsForBatch.
- [verified] Existing Pace Groups page/cards/forms: display “Starting book: slot 1” separately from “Current book”; explain the fixed start as read-only in the form. A book remains eligible even if it has no curriculum steps; pace admins can add missing steps in their later task workflow.
- [verified] Batch dashboard: replace draft/scheduled/failure counts and Manage Tasks link with group start/current-book status and a link to Pace Groups.
- [verified] Remove the batch-admin /tasks route, BatchSidebar task entry, and CurriculumTaskRoadmap component. Keep task delivery, curriculum/task services, and Telegram Done completion data.
- [verified] actions/task-roadmap.ts and actions/curriculum-task.ts: require pace_admin or super_admin before parsing task inputs, then enforce pace-group access. This includes creating missing curriculum steps, saving/scheduling tasks, managing delivery, and direct pioneer/follower publication. Batch-admin-only users must be denied.
- [verified] actions/pace-group.ts: require batch_admin/super_admin before parsing group form input, keep the start field out of client schemas, and retain explicit authorization/error behavior.
- [verified] docs/PRD.md: replace FR-1a’s batch-admin task-roadmap ownership with fixed slot-1 batch/group setup and pace-admin task ownership; state that existing current progress and Done history are preserved.

## 7. Implementation Sequence

1. Recheck the dirty worktree and current 0019-0021 migration journal; preserve all user-owned changes and generate only the next migration through the repository script.
2. Add startingCatalogSlotId to the pace-group schema and implement the existing-group backfill to slot 1. Verify the migration leaves active slots, task rows, and member progress unchanged.
3. Update createPaceGroupInTransaction, the direct seed insert, and applyImportPlan; preserve imported active slots. Confirm the shared topic-discovery/setup paths inherit the same initialization.
4. Add the focused group-book summary read model without changing listPaceGroupsForBatch; update the Pace Groups page/cards/form and batch dashboard to show fixed start versus current book.
5. Remove the batch-admin task route/component/nav/dashboard summary and restrict task mutation actions to pace_admin/super_admin, scoped to the target group.
6. Update PRD and add focused service/import/authorization tests. Run tests, typecheck, lint, migration verification, and the required UI light/dark checks.

## 8. Test Strategy

- Update tests/unit/pace-group.test.ts: creation stores slot 1 as start/current; update preserves start; missing slot 1 fails explicitly without a partial group.
- Update tests/unit/pace-group-validation.test.ts: client-supplied startingCatalogSlotId cannot change the system-managed field.
- Add tests/unit/task-action-authorization.test.ts: batch-admin-only denied before mutation; assigned pace admin allowed only for its group; super admin allowed; role check precedes parsing.
- Add tests/telegram-import-apply.test.ts: newly created imported group has start slot 1 while its active slot is the imported book; existing-group import advances current only.
- On a disposable configured database, migrate a fixture group whose active slot is later and which has task/progress rows; assert only startingCatalogSlotId changes to slot 1 and all task/progress rows remain unchanged.
- Verify exact commands from package.json: pnpm test -- <focused paths>, pnpm typecheck, pnpm lint, pnpm db:generate, and pnpm db:migrate on a disposable database.
- For changed UI, check light and dark modes, semantic tokens, even-numbered spacing, and existing shadcn controls. Read the relevant Next.js 16 guide under node_modules/next/dist/docs before implementation.

## 9. Risk and Impact Analysis

- HIGH: createPaceGroupInTransaction and updatePaceGroup. Account for direct create/update actions and tests; retain both form flows and the Telegram-topic transaction path.
- HIGH: listPaceGroupsForBatch has five direct consumers. Avoid its return-shape change; use a separate query/read model.
- UNKNOWN: BatchWorkspacePage and applyImportPlan have unresolved graph callers. Source confirms the dashboard route re-export and two importer script callers; do not infer safety from empty caller sets.
- Data integrity: activeCatalogSlotId is the current state consumed by task resolution and import. Migration must not reset it to slot 1.
- Migration: all old groups are policy-seeded to slot 1 per user instruction. Validate slot 1 and its book exist before adding a non-null FK; preserve all task versions and member-specific progress.
- Worktree: numerous user-owned schema, migration, catalog, import, and task files are already dirty/untracked. Reconcile only directly relevant hunks; never overwrite unrelated work.
- Authorization: removing the page alone is insufficient; enforce pace-admin/super-admin permissions on every task mutation action before parsing and retain per-group scope.

## 10. Files Expected to Change

| File                                                    | Symbols                                       | Reason                                                                   |
| ------------------------------------------------------- | --------------------------------------------- | ------------------------------------------------------------------------ |
| db/schema/pace-groups.ts                                | paceGroups                                    | Persist immutable starting slot separately from current slot.            |
| db/migrations/<generated-next-migration>.sql            | —                                             | Backfill existing groups to slot 1; preserve current/task/progress rows. |
| lib/services/pace-groups/pace-group.ts                  | createPaceGroupInTransaction, updatePaceGroup | Initialize and preserve fixed start state.                               |
| lib/services/telegram-import/apply.ts                   | applyImportPlan                               | Keep import current slot while recording slot-1 start.                   |
| scripts/seed.ts                                         | direct pace_groups insert                     | Initialize new start field.                                              |
| lib/services/admin/batch-overview.ts                    | getBatchOverviewData                          | Focused start/current book summaries.                                    |
| app/admin/b/[batchId]/groups/page.tsx                   | BatchGroupsPage                               | Load group book summaries.                                               |
| components/admin/pace-groups/pace-group-list.tsx        | PaceGroupList                                 | Pass summaries through existing page.                                    |
| components/admin/pace-groups/pace-group-card.tsx        | PaceGroupCard                                 | Show start/current books.                                                |
| components/admin/pace-groups/pace-group-form-dialog.tsx | PaceGroupFormDialog, PaceGroupForm            | Explain the fixed start read-only.                                       |
| components/admin/pace-groups/types.ts                   | PaceGroupWithAdmins                           | Type book summary data.                                                  |
| components/admin/batch-workspace-page.tsx               | BatchWorkspacePage                            | Replace task dashboard content.                                          |
| components/admin/sidebars/BatchSidebar.tsx              | —                                             | Remove Tasks navigation.                                                 |
| app/admin/b/[batchId]/tasks/page.tsx                    | BatchTasksPage                                | Remove batch-admin route.                                                |
| components/admin/curriculum-task-roadmap.tsx            | CurriculumTaskRoadmap                         | Remove orphaned batch-admin editor.                                      |
| actions/pace-group.ts                                   | createPaceGroupAction, updatePaceGroupAction  | Enforce role-before-parse and keep start system-managed.                 |
| actions/task-roadmap.ts                                 | task mutation actions                         | Pace-admin/super-admin authorization.                                    |
| actions/curriculum-task.ts                              | publish actions                               | Pace-admin/super-admin authorization before parsing.                     |
| docs/PRD.md                                             | FR-1a, admin responsibilities                 | Match the revised ownership model.                                       |
| tests/unit/pace-group.test.ts                           | —                                             | Group initialization and immutability coverage.                          |
| tests/unit/task-action-authorization.test.ts            | —                                             | New role and group-scope regression coverage.                            |
| tests/telegram-import-apply.test.ts                     | —                                             | New importer start/current separation coverage.                          |

## 11. Reusable Implementation Context

```json
{
  "implementation_context": {
    "task_summary": "Configure every pace group to start at catalog slot 1, keep its moving current book separate, show both in the batch dashboard and Pace Groups page, remove task authoring from the batch-admin workspace, and keep group task mutations within pace-admin/super-admin scope.",
    "acceptance_criteria": [
      "Every new pace group stores catalog slot 1 as its starting book and initializes its current book to slot 1; Telegram-imported groups store slot 1 as start while retaining the imported current book.",
      "Existing pace groups are backfilled to slot 1 as their recorded starting book; active current-book pointers, published/draft tasks, and member-specific daily progress remain unchanged.",
      "The dashboard and existing Pace Groups page show starting book separately from current book; the start value is system-managed and not a user-selectable curriculum-step requirement.",
      "The batch-admin /tasks route, navigation entry, dashboard task counts/link, and task-editor component are removed; the Pace Groups page remains the setup action point.",
      "Task-step creation/editing and task publication/delivery actions require pace_admin or super_admin before parsing input, with pace-group scoping; batch-admin-only users cannot author or post tasks.",
      "Telegram Done callbacks and per-member completion records remain untouched."
    ],
    "evidence_provenance": {
      "schema_version": 2,
      "head_commit": "024b6601370a767763253309ae02d995d3aedb2c",
      "generated_plan_path": "docs/plans/2026-12-04-gitnexus-plan-pace-group-task-scheduling.md",
      "global_dirty_digest": {
        "algorithm": "sha256",
        "canonicalization": "gitnexus-evidence-provenance-v2 NUL-framed UTF-8 records",
        "value": "1e4506a5021301156cc743231f5dc2763d5bd53089918330f850ad5fa2d917fd"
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
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:7582f38c87bc98602a0d093b4f7689e0defee855b03fc07ab8bbab81f9734cf9",
          "index_digest": "sha256:7582f38c87bc98602a0d093b4f7689e0defee855b03fc07ab8bbab81f9734cf9",
          "worktree_digest": "sha256:7582f38c87bc98602a0d093b4f7689e0defee855b03fc07ab8bbab81f9734cf9",
          "untracked_digest": "absent"
        },
        {
          "path": "actions/curriculum-task.ts",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "unstaged",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:a42103aa1ea0077d9bc535d4b1ea01517a18bd2f2ded7f5fc01f44cb9a57f0b9",
          "index_digest": "sha256:a42103aa1ea0077d9bc535d4b1ea01517a18bd2f2ded7f5fc01f44cb9a57f0b9",
          "worktree_digest": "sha256:0ba1368fe18ec9988b69ef488edf79cc9b8784b05810ffa27c4317367c155bbb",
          "untracked_digest": "absent"
        },
        {
          "path": "actions/pace-group.ts",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:45d5cc0d772c4999c4afb9b8476e505e5a1554bad1acecb4549cea3f1b1dbc3a",
          "index_digest": "sha256:45d5cc0d772c4999c4afb9b8476e505e5a1554bad1acecb4549cea3f1b1dbc3a",
          "worktree_digest": "sha256:45d5cc0d772c4999c4afb9b8476e505e5a1554bad1acecb4549cea3f1b1dbc3a",
          "untracked_digest": "absent"
        },
        {
          "path": "actions/task-roadmap.ts",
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
          "untracked_digest": "sha256:2522c5845fc4ba71b5fed27af9bf4a6864c2111853fa2b64a185fc8b3bd02983"
        },
        {
          "path": "actions/telegram.ts",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:d1277d04a2e02112112d0b96cc045d272e2c66c41168dd4d9e3f475a587eb91e",
          "index_digest": "sha256:d1277d04a2e02112112d0b96cc045d272e2c66c41168dd4d9e3f475a587eb91e",
          "worktree_digest": "sha256:d1277d04a2e02112112d0b96cc045d272e2c66c41168dd4d9e3f475a587eb91e",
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
          "path": "app/admin/b/[batchId]/page.tsx",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:0a80a956c8858511a82f584f7f0819be14b4b36f4e99bddeb41b4dc53a302056",
          "index_digest": "sha256:0a80a956c8858511a82f584f7f0819be14b4b36f4e99bddeb41b4dc53a302056",
          "worktree_digest": "sha256:0a80a956c8858511a82f584f7f0819be14b4b36f4e99bddeb41b4dc53a302056",
          "untracked_digest": "absent"
        },
        {
          "path": "app/admin/b/[batchId]/tasks/page.tsx",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "unstaged",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:88f4f9a730a451e0d7299d198ee909f20dc04894479494dfe199984df1f6336b",
          "index_digest": "sha256:88f4f9a730a451e0d7299d198ee909f20dc04894479494dfe199984df1f6336b",
          "worktree_digest": "sha256:437ed06292f7215aaaa92c97d321f5d0aca8a35fec8642fc7bc8f75bdd254b23",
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
          "worktree_digest": "sha256:e22a0e55fc9db25d89a369799ef7ab6cddda2f406a0da125d51a1b464b148929",
          "untracked_digest": "absent"
        },
        {
          "path": "components/admin/curriculum-task-roadmap.tsx",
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
          "untracked_digest": "sha256:b2e35509708628a1105f8952171e2133d781c5b13b9f23f12cc840a913d48863"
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
          "path": "components/admin/pace-groups/pace-group-form-dialog.tsx",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:7e697b00ab225e81ad1a3935b6b71c84d814a59bbd6bd9cbad7fe00267f22e96",
          "index_digest": "sha256:7e697b00ab225e81ad1a3935b6b71c84d814a59bbd6bd9cbad7fe00267f22e96",
          "worktree_digest": "sha256:7e697b00ab225e81ad1a3935b6b71c84d814a59bbd6bd9cbad7fe00267f22e96",
          "untracked_digest": "absent"
        },
        {
          "path": "components/admin/pace-groups/pace-group-list.tsx",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:8c36d42477041fa0d5e03dbb38fd78b9e0977e8b4e5b9dc803ba90fb066f9a8c",
          "index_digest": "sha256:8c36d42477041fa0d5e03dbb38fd78b9e0977e8b4e5b9dc803ba90fb066f9a8c",
          "worktree_digest": "sha256:8c36d42477041fa0d5e03dbb38fd78b9e0977e8b4e5b9dc803ba90fb066f9a8c",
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
          "path": "components/admin/sidebars/BatchSidebar.tsx",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "unstaged",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:43869d8913cbb21be8cf1a93fbcef6b3d1c49cf07638b3b0a709e57df3eaaff0",
          "index_digest": "sha256:43869d8913cbb21be8cf1a93fbcef6b3d1c49cf07638b3b0a709e57df3eaaff0",
          "worktree_digest": "sha256:6b24a2b20bd4cb397eedff9120d6ae87e6605666147d4de45757c002dfc2d2b0",
          "untracked_digest": "absent"
        },
        {
          "path": "db/migrations/0021_odd_wild_child.sql",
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
          "untracked_digest": "sha256:8582d9b3a542ffe70f685ecd8098b88aef2122cf8af282971fc9c269b05c60da"
        },
        {
          "path": "db/migrations/meta/_journal.json",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "unstaged",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:09296761c45485439a22e6ce324b8439330c7951da6ed4d0159c51ef0bbabbc3",
          "index_digest": "sha256:09296761c45485439a22e6ce324b8439330c7951da6ed4d0159c51ef0bbabbc3",
          "worktree_digest": "sha256:415a0ab4cdb64fe626ba5ef375168353742f4b290f08ec05c8a0caf3193e16f0",
          "untracked_digest": "absent"
        },
        {
          "path": "db/schema/batches.ts",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:3620521d41a5fce9f294a8aa7d9eafb349cd9aef70340f297da5082fe4124aad",
          "index_digest": "sha256:3620521d41a5fce9f294a8aa7d9eafb349cd9aef70340f297da5082fe4124aad",
          "worktree_digest": "sha256:3620521d41a5fce9f294a8aa7d9eafb349cd9aef70340f297da5082fe4124aad",
          "untracked_digest": "absent"
        },
        {
          "path": "db/schema/books.ts",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "unstaged",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:74bdcffe1c45dccceb20b7d0466a78d87280141ed50ec366e2ea5719c44fc778",
          "index_digest": "sha256:74bdcffe1c45dccceb20b7d0466a78d87280141ed50ec366e2ea5719c44fc778",
          "worktree_digest": "sha256:4819146692c9c43964bf062afd1d85f15902b4f866923625db4002f4ac3869bd",
          "untracked_digest": "absent"
        },
        {
          "path": "db/schema/catalog-slots.ts",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:82cd6d23b08c15dc19c411c4614f29905c06e2ed6e25ec09b6f48a8b58ed85f6",
          "index_digest": "sha256:82cd6d23b08c15dc19c411c4614f29905c06e2ed6e25ec09b6f48a8b58ed85f6",
          "worktree_digest": "sha256:82cd6d23b08c15dc19c411c4614f29905c06e2ed6e25ec09b6f48a8b58ed85f6",
          "untracked_digest": "absent"
        },
        {
          "path": "db/schema/curriculum-steps.ts",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "unstaged",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:67f707dda28a8791c4ae7255bd96c031fcf73f8d75e2f16aa304fa6e247c0971",
          "index_digest": "sha256:67f707dda28a8791c4ae7255bd96c031fcf73f8d75e2f16aa304fa6e247c0971",
          "worktree_digest": "sha256:d0de694d0308a2aa345d990f36c314197aab418a6d024bbd5abc31d18f146d79",
          "untracked_digest": "absent"
        },
        {
          "path": "db/schema/daily-progress.ts",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:a9ea402c82577e85f2a38495d01ac9f21e6dbf6061d33ca4035acb548a6b036e",
          "index_digest": "sha256:a9ea402c82577e85f2a38495d01ac9f21e6dbf6061d33ca4035acb548a6b036e",
          "worktree_digest": "sha256:a9ea402c82577e85f2a38495d01ac9f21e6dbf6061d33ca4035acb548a6b036e",
          "untracked_digest": "absent"
        },
        {
          "path": "db/schema/daily-tasks.ts",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:c8d7be001710136c1acc010853c16433b197e50c1714052cac8aa7a0e99581dd",
          "index_digest": "sha256:c8d7be001710136c1acc010853c16433b197e50c1714052cac8aa7a0e99581dd",
          "worktree_digest": "sha256:c8d7be001710136c1acc010853c16433b197e50c1714052cac8aa7a0e99581dd",
          "untracked_digest": "absent"
        },
        {
          "path": "db/schema/pace-groups.ts",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:7c0bf2e60dfd370d3e25f282371ed265477f8508520e2130afb44da13a926029",
          "index_digest": "sha256:7c0bf2e60dfd370d3e25f282371ed265477f8508520e2130afb44da13a926029",
          "worktree_digest": "sha256:7c0bf2e60dfd370d3e25f282371ed265477f8508520e2130afb44da13a926029",
          "untracked_digest": "absent"
        },
        {
          "path": "docs/PRD.md",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "unstaged",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:b0a25c8f871f726589234378d0477ec0d1afda6bc52125d122106894ef1dc7c2",
          "index_digest": "sha256:b0a25c8f871f726589234378d0477ec0d1afda6bc52125d122106894ef1dc7c2",
          "worktree_digest": "sha256:7f234cfb4186a6b5b02167d35ab7082d4503ef9a27fdcfd5fe8a8a6f8d66990e",
          "untracked_digest": "absent"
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
          "path": "lib/scripts/import-telegram-tasks.ts",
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
          "untracked_digest": "sha256:779597707dbd7766ff7f304546d160a418469f3a919113d2f39cd51243eda1d7"
        },
        {
          "path": "lib/services/admin/batch-overview.ts",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:ff5e801ca7b8215b944daee608c7b9896b400abe7682bb6b1db11c189f3ca886",
          "index_digest": "sha256:ff5e801ca7b8215b944daee608c7b9896b400abe7682bb6b1db11c189f3ca886",
          "worktree_digest": "sha256:ff5e801ca7b8215b944daee608c7b9896b400abe7682bb6b1db11c189f3ca886",
          "untracked_digest": "absent"
        },
        {
          "path": "lib/services/catalog/get-catalog.ts",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "unstaged",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:96e61e9b3507ccdc0de64025f407b44954fac0b93656840f4a218814fb8b236c",
          "index_digest": "sha256:96e61e9b3507ccdc0de64025f407b44954fac0b93656840f4a218814fb8b236c",
          "worktree_digest": "sha256:12e384641c7111c2c33665dcd894beb205ca30c7ea86e1b3cd63f2c901c5f03b",
          "untracked_digest": "absent"
        },
        {
          "path": "lib/services/curriculum/resolve-today-task.ts",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "unstaged",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:97b5170956c453af408c7363d9c0f541178aa236e632021e3e6e0bf995e1b4d9",
          "index_digest": "sha256:97b5170956c453af408c7363d9c0f541178aa236e632021e3e6e0bf995e1b4d9",
          "worktree_digest": "sha256:1682d9597c182bba14d2a8f59550d58c61aca21852b58c6af44f6be45aaa888e",
          "untracked_digest": "absent"
        },
        {
          "path": "lib/services/curriculum/task-roadmap.ts",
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
          "untracked_digest": "sha256:9f2ebbf232c161da1454400c8cc9abff5aa988d4302d1c255723270fb08f50bd"
        },
        {
          "path": "lib/services/daily-progress.ts",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "unstaged",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:34b6331a7eba6b719bee77121aaed639bddfac867ba9bf21b62816f8c5af4de2",
          "index_digest": "sha256:34b6331a7eba6b719bee77121aaed639bddfac867ba9bf21b62816f8c5af4de2",
          "worktree_digest": "sha256:7b4200b5c3a63b3ce1c80f4ada2e1ce9e52a99d0b3132a6e701bf4117b35ee64",
          "untracked_digest": "absent"
        },
        {
          "path": "lib/services/pace-groups/pace-group.ts",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "unstaged",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:82670840e5116012cfa442f52da1770cb2289ed701ae0a0cc10617885a2c84ee",
          "index_digest": "sha256:82670840e5116012cfa442f52da1770cb2289ed701ae0a0cc10617885a2c84ee",
          "worktree_digest": "sha256:c8bdbc36a4335157a0e50ad9df1a3f8262b7172dc590c297216491724820b9f9",
          "untracked_digest": "absent"
        },
        {
          "path": "lib/services/telegram-import/apply.ts",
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
          "untracked_digest": "sha256:1e2192fa420ab43ec10c18924fde943f4663c99d29b5a691fae0bdc338674d72"
        },
        {
          "path": "lib/services/telegram/topic-discovery.ts",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:cb0f31c5a87ba883f20961da4c9cf6573f35c0ecdc22e79291bf6b6c0f2cf654",
          "index_digest": "sha256:cb0f31c5a87ba883f20961da4c9cf6573f35c0ecdc22e79291bf6b6c0f2cf654",
          "worktree_digest": "sha256:cb0f31c5a87ba883f20961da4c9cf6573f35c0ecdc22e79291bf6b6c0f2cf654",
          "untracked_digest": "absent"
        },
        {
          "path": "lib/validations/pace-group.ts",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:77f911f961e2e8bc7e07a9140f3e2d96cdc623acc9cabd51bfe5e71817a306d7",
          "index_digest": "sha256:77f911f961e2e8bc7e07a9140f3e2d96cdc623acc9cabd51bfe5e71817a306d7",
          "worktree_digest": "sha256:77f911f961e2e8bc7e07a9140f3e2d96cdc623acc9cabd51bfe5e71817a306d7",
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
          "path": "scripts/import-telegram-tasks.ts",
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
          "untracked_digest": "sha256:b6befb2b9ab7c6d69808b5520236d3762e556066c06e2395f32eb50103c6de55"
        },
        {
          "path": "scripts/seed.ts",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "unstaged",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:0371835a2c2ed74befc96313f2d9edbe68769766633976be68cd2339b2bd30ad",
          "index_digest": "sha256:0371835a2c2ed74befc96313f2d9edbe68769766633976be68cd2339b2bd30ad",
          "worktree_digest": "sha256:3a9334e7c1a7578f21917a8072f4571395c1df12f2d8b68842db6ff985872dfb",
          "untracked_digest": "absent"
        },
        {
          "path": "scripts/setup-telegram-import.ts",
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
          "untracked_digest": "sha256:2a5dacdacc2c7f0cf7f765389bd2aed03f87872964315a894f65c1dbe7e2635e"
        },
        {
          "path": "tests/telegram-import-apply.test.ts",
          "object_kind": {
            "head": "absent",
            "index": "absent",
            "worktree": "absent",
            "untracked": "absent"
          },
          "state": "absent",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "absent",
          "index_digest": "absent",
          "worktree_digest": "absent",
          "untracked_digest": "absent"
        },
        {
          "path": "tests/unit/pace-group-validation.test.ts",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:4b23ac5e201fb87c83c766d4d1c0a6258ba81a1ddc9eee9c3082449259121eb0",
          "index_digest": "sha256:4b23ac5e201fb87c83c766d4d1c0a6258ba81a1ddc9eee9c3082449259121eb0",
          "worktree_digest": "sha256:4b23ac5e201fb87c83c766d4d1c0a6258ba81a1ddc9eee9c3082449259121eb0",
          "untracked_digest": "absent"
        },
        {
          "path": "tests/unit/pace-group.test.ts",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:296a1cfeed5f215b1d3f556ed5abb9823ce28999e5e36e431be75c9fe7bac891",
          "index_digest": "sha256:296a1cfeed5f215b1d3f556ed5abb9823ce28999e5e36e431be75c9fe7bac891",
          "worktree_digest": "sha256:296a1cfeed5f215b1d3f556ed5abb9823ce28999e5e36e431be75c9fe7bac891",
          "untracked_digest": "absent"
        },
        {
          "path": "tests/unit/task-action-authorization.test.ts",
          "object_kind": {
            "head": "absent",
            "index": "absent",
            "worktree": "absent",
            "untracked": "absent"
          },
          "state": "absent",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "absent",
          "index_digest": "absent",
          "worktree_digest": "absent",
          "untracked_digest": "absent"
        }
      ]
    },
    "primary_symbols": [
      {
        "symbol": "createPaceGroupInTransaction",
        "file": "lib/services/pace-groups/pace-group.ts",
        "lines": "68-165",
        "role": "Initialize the fixed start slot and the initial current slot for ordinary and shared group-creation flows."
      },
      {
        "symbol": "updatePaceGroup",
        "file": "lib/services/pace-groups/pace-group.ts",
        "lines": "176-265",
        "role": "Preserve the immutable starting-slot field through ordinary group edits."
      },
      {
        "symbol": "listPaceGroupsForBatch",
        "file": "lib/services/pace-groups/pace-group.ts",
        "lines": "266 onward",
        "role": "Existing shared read contract; leave unchanged because it has high impact."
      },
      {
        "symbol": "BatchWorkspacePage",
        "file": "components/admin/batch-workspace-page.tsx",
        "lines": "65-323",
        "role": "Replace task dashboard status with start/current-book overview and link to Pace Groups."
      },
      {
        "symbol": "applyImportPlan",
        "file": "lib/services/telegram-import/apply.ts",
        "lines": "102-544",
        "role": "Initialize start slot 1 for imported groups without changing the imported current slot."
      }
    ],
    "related_symbols": [
      {
        "symbol": "createPaceGroupAction",
        "relationship": "CALLS",
        "relevance": "Batch-admin group creation; the shared transaction sets start/current slots."
      },
      {
        "symbol": "updatePaceGroupAction",
        "relationship": "CALLS",
        "relevance": "Group edits must not expose or mutate the fixed start slot."
      },
      {
        "symbol": "createPaceGroupForDiscoveredTopicAction",
        "relationship": "CALLS",
        "relevance": "Telegram topic group creation uses the shared transaction."
      },
      {
        "symbol": "getBatchOverviewData",
        "relationship": "CALLS",
        "relevance": "Dashboard read model for group book status."
      },
      {
        "symbol": "PaceGroupList",
        "relationship": "CALLS",
        "relevance": "Existing groups page list passes start/current summaries to cards."
      },
      {
        "symbol": "PaceGroupFormDialog",
        "relationship": "USES",
        "relevance": "Show the fixed start-book rule as read-only; do not add a selector."
      },
      {
        "symbol": "saveCurriculumStepVersionAction",
        "relationship": "AUTHORIZES",
        "relevance": "Pace admins may create missing curriculum steps; batch admins may not."
      },
      {
        "symbol": "saveCurriculumTaskAction",
        "relationship": "AUTHORIZES",
        "relevance": "Task draft/schedule mutation must be pace-admin-scoped."
      },
      {
        "symbol": "manageTaskDeliveryAction",
        "relationship": "AUTHORIZES",
        "relevance": "Delivery retry/cancel mutation must be pace-admin-scoped."
      },
      {
        "symbol": "publishPioneerTaskAction",
        "relationship": "AUTHORIZES",
        "relevance": "Legacy/direct task publication must not remain batch-admin-authorized."
      },
      {
        "symbol": "publishFollowerTaskAction",
        "relationship": "AUTHORIZES",
        "relevance": "Legacy/direct task publication must not remain batch-admin-authorized."
      }
    ],
    "execution_path": [
      "Group form or Telegram-topic setup calls createPaceGroupInTransaction; the service loads catalog slot 1 and stores it in both startingCatalogSlotId and activeCatalogSlotId.",
      "Telegram import creates a missing group with startingCatalogSlotId=slot 1 and activeCatalogSlotId equal to the imported book; the import’s later current-slot update remains unchanged.",
      "A migration backfills all existing groups’ startingCatalogSlotId to slot 1 without updating activeCatalogSlotId, batch_daily_tasks, or daily_progress.",
      "A focused read model joins each group’s start/current slots to their books; the Pace Groups cards and batch dashboard display both values.",
      "Batch-admin task UI is removed; task mutation server actions require pace_admin/super_admin and group-scoped access before mutation."
    ],
    "pdg_constraints": [],
    "architectural_patterns": [
      {
        "pattern": "Keep the historical start slot distinct from the moving active slot.",
        "example_location": "lib/services/curriculum/resolve-today-task.ts",
        "usage_guidance": "Never reuse or reset activeCatalogSlotId to represent the start; task resolution and import progression depend on it."
      },
      {
        "pattern": "Keep the shared listPaceGroupsForBatch contract unchanged and add a focused read model.",
        "example_location": "lib/services/admin/batch-overview.ts",
        "usage_guidance": "Avoid widening a high-impact return type used by catalog, groups, members, actions, and the dashboard."
      },
      {
        "pattern": "Use server actions with role authorization before input parsing and retain useActionState/native form behavior.",
        "example_location": "actions/pace-group.ts",
        "usage_guidance": "Apply requireRole first; use existing group-scoped guards after validated IDs are available."
      },
      {
        "pattern": "Use existing shadcn primitives and semantic design tokens.",
        "example_location": "components/admin/pace-groups/pace-group-card.tsx",
        "usage_guidance": "Keep spacing even, avoid hard-coded colors, and verify light/dark mode."
      }
    ],
    "files_to_modify": [
      {
        "file": "db/schema/pace-groups.ts",
        "symbols": ["paceGroups"],
        "intended_change": "Add a non-null startingCatalogSlotId foreign key distinct from activeCatalogSlotId."
      },
      {
        "file": "db/migrations/<generated-next-migration>.sql",
        "symbols": [],
        "intended_change": "Backfill all existing groups to catalog sequence slot 1, then enforce the new foreign key/not-null constraint; preserve active state and histories."
      },
      {
        "file": "lib/services/pace-groups/pace-group.ts",
        "symbols": ["createPaceGroupInTransaction", "updatePaceGroup"],
        "intended_change": "Initialize both fields for new groups and prevent updates from changing the system-managed start slot."
      },
      {
        "file": "lib/services/telegram-import/apply.ts",
        "symbols": ["applyImportPlan"],
        "intended_change": "Set start slot to 1 for newly imported groups while preserving their imported active slot."
      },
      {
        "file": "scripts/seed.ts",
        "symbols": [],
        "intended_change": "Populate the new start field for directly seeded groups."
      },
      {
        "file": "lib/services/admin/batch-overview.ts",
        "symbols": ["getBatchOverviewData"],
        "intended_change": "Add a focused per-group start/current book read model without changing listPaceGroupsForBatch."
      },
      {
        "file": "app/admin/b/[batchId]/groups/page.tsx",
        "symbols": ["BatchGroupsPage"],
        "intended_change": "Load start/current book summaries for the Pace Groups page."
      },
      {
        "file": "components/admin/pace-groups/pace-group-list.tsx",
        "symbols": ["PaceGroupList"],
        "intended_change": "Thread start/current summaries into existing group cards."
      },
      {
        "file": "components/admin/pace-groups/pace-group-card.tsx",
        "symbols": ["PaceGroupCard"],
        "intended_change": "Display the fixed start book and the separate current book."
      },
      {
        "file": "components/admin/pace-groups/pace-group-form-dialog.tsx",
        "symbols": ["PaceGroupFormDialog", "PaceGroupForm"],
        "intended_change": "Explain the system-fixed slot-1 start as read-only; no catalog selector."
      },
      {
        "file": "components/admin/pace-groups/types.ts",
        "symbols": ["PaceGroupWithAdmins"],
        "intended_change": "Type the added start/current summary passed to the existing list and cards."
      },
      {
        "file": "components/admin/batch-workspace-page.tsx",
        "symbols": ["BatchWorkspacePage"],
        "intended_change": "Replace task counts/link with the group start/current summary and Pace Groups action."
      },
      {
        "file": "components/admin/sidebars/BatchSidebar.tsx",
        "symbols": [],
        "intended_change": "Remove the batch-admin Tasks navigation entry."
      },
      {
        "file": "app/admin/b/[batchId]/tasks/page.tsx",
        "symbols": ["BatchTasksPage"],
        "intended_change": "Remove the batch-admin task-roadmap route."
      },
      {
        "file": "components/admin/curriculum-task-roadmap.tsx",
        "symbols": ["CurriculumTaskRoadmap"],
        "intended_change": "Remove the batch-admin task editor component, which is only imported by the removed route."
      },
      {
        "file": "actions/pace-group.ts",
        "symbols": ["createPaceGroupAction", "updatePaceGroupAction"],
        "intended_change": "Keep start state server-controlled and make requireRole the first action before parsing."
      },
      {
        "file": "actions/task-roadmap.ts",
        "symbols": [
          "saveCurriculumStepVersionAction",
          "saveCurriculumTaskAction",
          "manageTaskDeliveryAction"
        ],
        "intended_change": "Require pace_admin/super_admin and pace-group access for task-step, scheduling, and delivery mutations."
      },
      {
        "file": "actions/curriculum-task.ts",
        "symbols": ["publishPioneerTaskAction", "publishFollowerTaskAction"],
        "intended_change": "Require pace_admin/super_admin before parsing and enforce pace-group-scoped access."
      },
      {
        "file": "docs/PRD.md",
        "symbols": [],
        "intended_change": "Document fixed slot-1 starts, the batch-admin boundary, and pace-admin task ownership."
      },
      {
        "file": "tests/unit/pace-group.test.ts",
        "symbols": [],
        "intended_change": "Cover slot-1 initialization, current-slot preservation, and immutable start behavior."
      },
      {
        "file": "tests/unit/task-action-authorization.test.ts",
        "symbols": [],
        "intended_change": "Add focused role/scope tests for task mutation actions."
      },
      {
        "file": "tests/telegram-import-apply.test.ts",
        "symbols": [],
        "intended_change": "Verify a new imported group starts at slot 1 while its current slot remains the imported book."
      }
    ],
    "tests": [
      {
        "file": "tests/unit/pace-group.test.ts",
        "scenarios": [
          "create group with slot 1 and a later active slot available -> both startingCatalogSlotId and initial activeCatalogSlotId equal slot 1",
          "update group after creation -> start field remains unchanged",
          "no slot-1 book exists -> group creation returns an explicit error and creates no partial group"
        ]
      },
      {
        "file": "tests/unit/pace-group-validation.test.ts",
        "scenarios": [
          "update payload includes startingCatalogSlotId -> validation does not permit the client to change the system-managed field"
        ]
      },
      {
        "file": "tests/unit/task-action-authorization.test.ts",
        "scenarios": [
          "batch-admin-only user invokes task mutation -> denied before input parsing/mutation",
          "assigned pace admin invokes mutation for assigned group -> permitted",
          "pace admin invokes mutation for another group -> denied",
          "super admin invokes mutation -> permitted"
        ]
      },
      {
        "file": "tests/telegram-import-apply.test.ts",
        "scenarios": [
          "apply import that creates a group for a later book -> starting slot is 1 and active slot is the imported book",
          "import into an existing group -> current-slot update remains unchanged and starting slot is not rewritten"
        ]
      },
      {
        "file": "database migration verification",
        "scenarios": [
          "fixture group active at a later slot with published tasks and member progress -> migration sets only starting slot to 1; active slot and task/progress rows remain byte-for-byte unchanged"
        ]
      }
    ],
    "verification_commands": [
      "pnpm test -- tests/unit/pace-group.test.ts tests/unit/pace-group-validation.test.ts tests/unit/task-action-authorization.test.ts tests/telegram-import-apply.test.ts",
      "pnpm typecheck",
      "pnpm lint",
      "pnpm db:generate",
      "pnpm db:migrate (only against a disposable/configured test database for migration verification)"
    ],
    "risks": [
      "HIGH impact on createPaceGroupInTransaction and updatePaceGroup; account for create/update server actions, pace-group tests, and form workflows.",
      "HIGH impact on listPaceGroupsForBatch; avoid changing its return contract because five direct consumers span actions, catalog, groups, members, and dashboard.",
      "activeCatalogSlotId is live progress used by task resolution and import; never overwrite it during start-slot backfill.",
      "Telegram import has UNKNOWN graph callers; source search found two script callers, so test both the apply path and existing-group behavior.",
      "Current worktree contains unrelated/uncommitted catalog, migration, task, and UI changes; preserve them and reconcile the existing 0019-0021 journal before generating a migration.",
      "Slot 1 and its book must exist; fail explicitly if not, rather than silently falling back to an imported/current slot."
    ],
    "assumptions": [
      "User decision: every new and existing pace group records catalog sequence slot 1 as its start; existing current progress is not reset.",
      "User decision: catalog curriculum steps are optional for choosing the fixed start book; pace admins may create missing steps in their task workflow.",
      "The start field is system-managed/read-only; current active book remains separately mutable through the existing import/task flow.",
      "Daily task creation/posting UI for pace admins is deferred; this milestone removes the batch-admin UI and enforces the role boundary."
    ],
    "open_questions": [],
    "avoid": [
      "Do not add a starting-book selector; slot 1 is fixed by the user decision.",
      "Do not repurpose or reset activeCatalogSlotId.",
      "Do not alter, merge, or synthesize batch_daily_tasks or per-member daily_progress history.",
      "Do not delete Telegram delivery/completion services or the member Done callback flow.",
      "Do not change listPaceGroupsForBatch output; add a focused read model instead.",
      "Do not discard or overwrite user-owned dirty changes; inspect current Next.js 16 docs under node_modules/next/dist/docs before implementation."
    ]
  }
}
```

## 12. Assumptions and Open Questions

- [verified] User decision: every new and existing pace group records catalog sequence slot 1 as its starting book; do not create a selector.
- [verified] User decision: existing groups’ start value is set to slot 1 because they were seeded from slot 1; this must not rewind the current book or change tasks/member Done history.
- [verified] User decision: a catalog book is valid even when it has no curriculum steps yet; pace admins can create missing steps in their task workflow.
- [inferred] The start-book field is system-managed and never changed after group creation; this is stricter than the requested lock-after-batch-start rule but consistent with the fixed slot-1 policy. If the policy later permits another start, treat it as a new explicit migration/UI decision.
- Deferred: a dedicated pace-admin task creation/posting screen and scheduling UX are a later milestone; this plan only removes the batch-admin interface and secures the existing actions.
- Deferred: auto-posting cadence and other task-delivery behavior remain unchanged.
- No unresolved implementation questions. If catalog slot 1 or its book is absent in a deployment, stop with an explicit data/setup error rather than choosing a different slot.

## 13. Definition of Done

- Every newly created and imported group stores slot 1 as its start; imported/current progress remains accurate.
- Migration sets all existing starting slots to slot 1 without changing active slots, batch_daily_tasks, or per-member daily_progress.
- Dashboard and Pace Groups page visibly distinguish start book from current book; no batch-admin task page, link, or task-status card remains.
- Batch-admin-only task mutations are denied before parsing; assigned pace admins and super admins retain correctly scoped task actions.
- Focused tests, migration verification, typecheck, lint, and both light/dark UI checks pass; user-owned dirty changes remain intact.
