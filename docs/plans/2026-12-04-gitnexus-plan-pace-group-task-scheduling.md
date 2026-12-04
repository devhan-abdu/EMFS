# GitNexus Engineering Plan

> Task: Add a pace-group task roadmap for shared curriculum tasks, drafts, scheduled Telegram delivery, and member-specific Done tracking.
> Evidence verified at commit e8b591fd8da0eb93f8dceede5dedfd9649255cd2; GitNexus index is 1 commit behind (49a75e3), analyzer provenance stale/unknown; refresh skipped under compact/freshness:accept, source-weighted.
> Evidence provenance schema 2; global dirty digest bfab874ead493bd77b5447d321a90adefc0cc71966f4702526395b689a72ad84; cited-path manifest 31 sorted entries; exact generated plan path excluded.

## Objective (§1)

[verified] Reuse the existing batch daily curriculum task and per-member progress model to create/edit shared bank steps, save drafts, schedule posts to one pace group’s Telegram topic, and record each member’s Done action for later website reuse.

## Current Behaviour (§2–3)

[verified] `BatchTasksPage` already shows each pace group’s next resolved curriculum step at `app/admin/b/[batchId]/tasks/page.tsx:14-29,96-111`; the batch dashboard links to it at `components/admin/batch-workspace-page.tsx:240`, and `BatchSidebar` labels it Batch Progress (`components/admin/sidebars/BatchSidebar.tsx:48`).
[verified] `DailyTaskPanel` is explicitly preview-only (`components/admin/pace-groups/daily-task-panel.tsx:35`); pioneer/follower actions currently create and publish tasks directly (`actions/curriculum-task.ts:41,110`; services `lib/services/curriculum/publish-pioneer-task.ts:10` and `publish-follower-task.ts:10`).
[verified] `batch_daily_tasks` currently has only draft/published state and date/day uniqueness (`db/schema/daily-tasks.ts:18,40,51`); curriculum steps are already versioned and uniquely keyed by slot/pace/step/version (`db/schema/curriculum-steps.ts:15,40`).
[verified] `recordDailyProgressForProfile` validates active membership, matching pace group, published task and effective date, then atomically upserts per profile/task (`lib/services/daily-progress.ts:212-351,415-499`; `db/schema/daily-progress.ts:22-39`).
[verified] Telegram has a batch-to-topic mapping and thread-aware `sendMessage` port (`db/schema/telegram-chat-topics.ts:27`; `lib/services/telegram/api-port.ts:17`); callback updates are allowed, but `createBot` currently registers no task-completion handler (`lib/telegram/constants.ts:20-24`; `lib/telegram/bot.ts:12-31`).

## Findings (§4–5)

[graph] `context(recordDailyProgressForProfile)` locates the service and its action/test callers; `impact(recordDailyProgressForProfile, upstream, depth=2)` reports MEDIUM risk and five direct dependents: three progress test files, `toggleDailyProgressAction`, and `recordDailyProgress`. Account for all five; current-source verification confirms them.
[graph] `context(publishFollowerTask)` links it to `publishFollowerTaskAction` and `tests/curriculum-task-creation.test.ts`. `impact(batchDailyTasks)` returned `risk: UNKNOWN` and zero resolved callers; this is not an all-clear, so source references above were checked directly.
[graph] `impact(recordDailyProgressForProfile, mode=pdg, line=415)` found no distinct intra-procedural dependent block; its two reported dependents are callgraph bridges, not statement-level edges.
[inferred] Keep scheduled delivery separate from completion: a PostgreSQL-backed delivery/outbox record becomes due, the dispatcher posts to the mapped topic, and only then the existing task becomes published and eligible for the shared progress service.

## Proposed Changes (§6)

- `[verified]` Extend the existing batch dashboard and `/tasks` route into a task roadmap; provide group selection, ordered steps, status, draft editor, bank-step picker/version editor, and schedule controls. Keep the current route/sidebar entry; add dashboard counts and a “Manage task roadmap” action.
- `[inferred]` Persist schedule intent and delivery state in PostgreSQL (outbox with due instant, attempts, claim/sent/failure metadata). Saving draft does not enqueue; scheduling does. Use a protected cron-triggered dispatcher; no Redis/RabbitMQ.
- `[verified]` Edit shared curriculum by creating the next bank version; retain the selected curriculum-step ID on existing tasks. Add batch timezone configuration with default `Africa/Addis_Ababa`; default scheduled send is 00:00 local and is stored/resolved as an instant.
- `[verified]` Extend Telegram `sendMessage` adapter with inline keyboard markup and post to the mapped group/topic. Register a callback handler that resolves `profiles.telegramUserId` and calls `recordDailyProgressForProfile` with the batch-local date; keep completion per member and leave the shared button available to others.
- `[assumed]` Add the schedule/outbox schema, migration, protected cron entry point, callback handler, and focused tests. Reconcile the current user-owned migration/schema changes before choosing migration numbering.
- Follow `AGENTS.md`: authorize admin actions before parsing, use native forms with `useActionState`, semantic color tokens, even spacing, shadcn controls, and verify light/dark mode.

## Implementation Sequence (§7)

1. Reconcile the dirty curriculum/task files and migration journal; preserve all existing edits and confirm the current worktree’s bank/version behavior.
2. Add/adjust task scheduling and delivery schema, migration, validators, and transactional domain services for draft, schedule, reschedule, and cancel.
3. Implement protected cron dispatch with claims/retries, mapped Telegram topic posting, inline Done markup, and success/failure visibility; never publish before successful delivery.
4. Add the bot callback handler and verify Telegram identity, task/topic match, active membership, effective local date, idempotency, and per-member result via the shared progress service.
5. Add dashboard summary/action points and the group-filtered roadmap/editor on the existing task route; preserve existing member completion behavior.
6. Add focused regression/integration tests, update `docs/PRD.md`, generate/review/apply the migration, then run verification.

## Test Strategy (§8)

[verified] Update `tests/curriculum-task-creation.test.ts`, `tests/resolve-today-task.test.ts`, `tests/telegram-handlers.test.ts`, `tests/unit/daily-progress-mutation.test.ts`, and `tests/telegram-webhook-route.test.ts`; add a delivery-service test for due-time claims, successful thread post, future/draft suppression, Telegram failures, and retry safety.
Scenarios: old bank version remains pinned after edit; drafts never send; scheduled tasks stay unpublished until delivery; group mismatch is rejected; callback records only its Telegram-linked active member; duplicate callback is idempotent; another member’s state is unchanged; 00:00 Ethiopia local-date boundary is valid.
Run the existing package scripts: `pnpm test -- <focused test paths>`, `pnpm typecheck`, `pnpm lint`; after migration reconciliation, `pnpm db:generate` and `pnpm db:migrate` on a configured test database.

## Implementation Context (§11)

The machine-readable pack below pins the full source/worktree evidence manifest and lists the proposed implementation files, tests, constraints, and deferred host choice.

```json
{
  "implementation_context": {
    "task_summary": "Extend the shared daily curriculum-task flow with version-safe editing, drafts, scheduled delivery to a selected pace-group Telegram topic, and per-member Telegram completion reused by the website.",
    "acceptance_criteria": [
      "Batch dashboard links to a dedicated pace-group task roadmap and surfaces actionable draft/scheduled/delivery status.",
      "Admins select existing shared curriculum steps or create/edit by adding a new version; existing tasks remain pinned to their selected version.",
      "Drafts are not sent. Scheduling persists a durable delivery record and sends the task to the selected mapped Telegram topic at the configured batch-local time (default Africa/Addis_Ababa, 00:00).",
      "Each posted task carries a Done callback that resolves the Telegram member and records that member’s completion through the existing daily-progress service.",
      "Scheduled tasks are published only after successful Telegram delivery; completion eligibility continues to enforce active membership, matching pace group, publication, and effective date."
    ],
    "evidence_provenance": {
      "schema_version": 2,
      "head_commit": "e8b591fd8da0eb93f8dceede5dedfd9649255cd2",
      "generated_plan_path": "docs/plans/2026-12-04-gitnexus-plan-pace-group-task-scheduling.md",
      "global_dirty_digest": {
        "algorithm": "sha256",
        "canonicalization": "gitnexus-evidence-provenance-v2 NUL-framed UTF-8 records",
        "value": "bfab874ead493bd77b5447d321a90adefc0cc71966f4702526395b689a72ad84"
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
          "path": "actions/daily-progress.ts",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "unstaged",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:41e30639020ad4ed8049e737b8633a22a67d5ee4f1206efb55664808b83f1b7c",
          "index_digest": "sha256:41e30639020ad4ed8049e737b8633a22a67d5ee4f1206efb55664808b83f1b7c",
          "worktree_digest": "sha256:6126873c2a4e0f0ebce425952f831a80baf1512dbe0215a23562d91084f468fd",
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
          "worktree_digest": "sha256:5296f0220fa153eeabcd85042eff4a6e6f187a513c7101f311303cd846efa32a",
          "untracked_digest": "absent"
        },
        {
          "path": "app/api/telegram/webhook/route.ts",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:ad09f36e424bab0ae7e624105caa29b490c1efb4d1356434831f8168e019b052",
          "index_digest": "sha256:ad09f36e424bab0ae7e624105caa29b490c1efb4d1356434831f8168e019b052",
          "worktree_digest": "sha256:ad09f36e424bab0ae7e624105caa29b490c1efb4d1356434831f8168e019b052",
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
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:1490a965db540bc8018abb8c94cf35962c1338e69b99a7f3b7760bb38500732e",
          "index_digest": "sha256:1490a965db540bc8018abb8c94cf35962c1338e69b99a7f3b7760bb38500732e",
          "worktree_digest": "sha256:1490a965db540bc8018abb8c94cf35962c1338e69b99a7f3b7760bb38500732e",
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
          "worktree_digest": "sha256:41a3d84f04df0e3a2418bca9cd7daa62fddeb62db4ae9d1df71e845c61e366ae",
          "untracked_digest": "absent"
        },
        {
          "path": "components/member/today-task-complete-button.tsx",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:21d1719d7fecbb84984ffbe796ebadf4dcffa47eaf9019f9096cf850be61aa84",
          "index_digest": "sha256:21d1719d7fecbb84984ffbe796ebadf4dcffa47eaf9019f9096cf850be61aa84",
          "worktree_digest": "sha256:21d1719d7fecbb84984ffbe796ebadf4dcffa47eaf9019f9096cf850be61aa84",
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
          "worktree_digest": "sha256:158c04ef394736bfc260c63eb390ed9582fe7d4260ef3feb66a5cde3dba8ae24",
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
          "path": "db/schema/telegram-chat-topics.ts",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:b4f284a9eb76739cfc180f533bbc07bafc1c196b902b837b19cd4900f7a37bd1",
          "index_digest": "sha256:b4f284a9eb76739cfc180f533bbc07bafc1c196b902b837b19cd4900f7a37bd1",
          "worktree_digest": "sha256:b4f284a9eb76739cfc180f533bbc07bafc1c196b902b837b19cd4900f7a37bd1",
          "untracked_digest": "absent"
        },
        {
          "path": "db/schema/telegram-chats.ts",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:21ba51d90a67b50226a60ca4935bdef9e39fa65aab9b0a02ec2e12514ce0e9b6",
          "index_digest": "sha256:21ba51d90a67b50226a60ca4935bdef9e39fa65aab9b0a02ec2e12514ce0e9b6",
          "worktree_digest": "sha256:21ba51d90a67b50226a60ca4935bdef9e39fa65aab9b0a02ec2e12514ce0e9b6",
          "untracked_digest": "absent"
        },
        {
          "path": "db/schema/users.ts",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:4ee5d129e8880d729d39bac4c1c38a7847001c2cd39beb0698e12506abf59b06",
          "index_digest": "sha256:4ee5d129e8880d729d39bac4c1c38a7847001c2cd39beb0698e12506abf59b06",
          "worktree_digest": "sha256:4ee5d129e8880d729d39bac4c1c38a7847001c2cd39beb0698e12506abf59b06",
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
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:b0a25c8f871f726589234378d0477ec0d1afda6bc52125d122106894ef1dc7c2",
          "index_digest": "sha256:b0a25c8f871f726589234378d0477ec0d1afda6bc52125d122106894ef1dc7c2",
          "worktree_digest": "sha256:b0a25c8f871f726589234378d0477ec0d1afda6bc52125d122106894ef1dc7c2",
          "untracked_digest": "absent"
        },
        {
          "path": "lib/services/curriculum/publish-follower-task.ts",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "unstaged",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:7d48da140616d37cc8fbc9af4441308a19ef2c4470d8e0f2fd62faa39ee2cf5f",
          "index_digest": "sha256:7d48da140616d37cc8fbc9af4441308a19ef2c4470d8e0f2fd62faa39ee2cf5f",
          "worktree_digest": "sha256:65bf5644c08e392080e3ab62949f7e3054e07e649f32dbd4f3e08894d2ffbe2a",
          "untracked_digest": "absent"
        },
        {
          "path": "lib/services/curriculum/publish-pioneer-task.ts",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "unstaged",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:86b6327d186fb7f2634670e9f35798676e616ac6bca0b14f8fd32fd5b05aab10",
          "index_digest": "sha256:86b6327d186fb7f2634670e9f35798676e616ac6bca0b14f8fd32fd5b05aab10",
          "worktree_digest": "sha256:2993876c84452068bbe6814c5730c560cb0f236e31c0c0049dfc95d97fb8a168",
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
          "path": "lib/services/telegram/api-port.ts",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:28d552ac0bbc480dac321aef9f6e976562cbff5a9a82a83c1a6d6f84ca132331",
          "index_digest": "sha256:28d552ac0bbc480dac321aef9f6e976562cbff5a9a82a83c1a6d6f84ca132331",
          "worktree_digest": "sha256:28d552ac0bbc480dac321aef9f6e976562cbff5a9a82a83c1a6d6f84ca132331",
          "untracked_digest": "absent"
        },
        {
          "path": "lib/telegram/api-port-adapter.ts",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:f1eec2d8adcdf13d7be7d70fada07598ff55b8700dc9aa83fbb0a37f8455b132",
          "index_digest": "sha256:f1eec2d8adcdf13d7be7d70fada07598ff55b8700dc9aa83fbb0a37f8455b132",
          "worktree_digest": "sha256:f1eec2d8adcdf13d7be7d70fada07598ff55b8700dc9aa83fbb0a37f8455b132",
          "untracked_digest": "absent"
        },
        {
          "path": "lib/telegram/bot.ts",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:2c8084b9bf782ad17c92b4584a2b98b1b2d59510d3b083dbc05132c14c72e7a2",
          "index_digest": "sha256:2c8084b9bf782ad17c92b4584a2b98b1b2d59510d3b083dbc05132c14c72e7a2",
          "worktree_digest": "sha256:2c8084b9bf782ad17c92b4584a2b98b1b2d59510d3b083dbc05132c14c72e7a2",
          "untracked_digest": "absent"
        },
        {
          "path": "lib/telegram/constants.ts",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:06c078a4c60f955b44c4009e00735def6967199a13df98e44055ea916af7cf2e",
          "index_digest": "sha256:06c078a4c60f955b44c4009e00735def6967199a13df98e44055ea916af7cf2e",
          "worktree_digest": "sha256:06c078a4c60f955b44c4009e00735def6967199a13df98e44055ea916af7cf2e",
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
          "path": "tests/curriculum-task-creation.test.ts",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "unstaged",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:2263b66404f6e63ef6c2f7b0781f8cee0d36c3d125703be3a77a1fe8f6580954",
          "index_digest": "sha256:2263b66404f6e63ef6c2f7b0781f8cee0d36c3d125703be3a77a1fe8f6580954",
          "worktree_digest": "sha256:8053d18af6dd997dd1c6cd876d9e4c5f670393ef196dc9da3dfe690d3d305fcd",
          "untracked_digest": "absent"
        },
        {
          "path": "tests/daily-progress-qa-comprehensive.test.ts",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "unstaged",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:0f92c1412ac74a992f5c39f7ebf009579698af5d7eb71d0eec3f016294904d5c",
          "index_digest": "sha256:0f92c1412ac74a992f5c39f7ebf009579698af5d7eb71d0eec3f016294904d5c",
          "worktree_digest": "sha256:4585372d6ba8ea9369f734eef31fe7bc5d70db521e0edd761007a42d1746fff2",
          "untracked_digest": "absent"
        },
        {
          "path": "tests/resolve-today-task.test.ts",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "unstaged",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:6d0f12aacbebe6a000b1385eb898d3e7b4e2540b1eb8ab703e42ee37a35f8b53",
          "index_digest": "sha256:6d0f12aacbebe6a000b1385eb898d3e7b4e2540b1eb8ab703e42ee37a35f8b53",
          "worktree_digest": "sha256:785d33d65b922b29c15db0a8fab25092b0be9b9fe9cac2cbf037b79b65e8b25e",
          "untracked_digest": "absent"
        },
        {
          "path": "tests/telegram-handlers.test.ts",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:5a2ddc30b158ec06ab6c24852e1684c9176f871ac3e9a2e09f8955267a93d9d3",
          "index_digest": "sha256:5a2ddc30b158ec06ab6c24852e1684c9176f871ac3e9a2e09f8955267a93d9d3",
          "worktree_digest": "sha256:5a2ddc30b158ec06ab6c24852e1684c9176f871ac3e9a2e09f8955267a93d9d3",
          "untracked_digest": "absent"
        },
        {
          "path": "tests/telegram-webhook-route.test.ts",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "clean",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:50059ade145b76cc11edc76d1cadfd18085b5bda97c7c80c66ad0c709d23ab56",
          "index_digest": "sha256:50059ade145b76cc11edc76d1cadfd18085b5bda97c7c80c66ad0c709d23ab56",
          "worktree_digest": "sha256:50059ade145b76cc11edc76d1cadfd18085b5bda97c7c80c66ad0c709d23ab56",
          "untracked_digest": "absent"
        },
        {
          "path": "tests/unit/daily-progress-mutation.test.ts",
          "object_kind": {
            "head": "regular",
            "index": "regular",
            "worktree": "regular",
            "untracked": "absent"
          },
          "state": "unstaged",
          "rename_from": null,
          "rename_to": null,
          "head_digest": "sha256:185fd6b55edaff8c6e7f2a691099741b95d75cfbc1da3e805e47bf359c5dff1f",
          "index_digest": "sha256:185fd6b55edaff8c6e7f2a691099741b95d75cfbc1da3e805e47bf359c5dff1f",
          "worktree_digest": "sha256:7f5f1e4f729688dec58c9fece519415970badf73ef834dc106c38a016d698162",
          "untracked_digest": "absent"
        }
      ]
    },
    "primary_symbols": [
      {
        "symbol": "BatchTasksPage",
        "file": "app/admin/b/[batchId]/tasks/page.tsx",
        "lines": "14-29, 96-111",
        "role": "Existing batch task dashboard to expand into the roadmap."
      },
      {
        "symbol": "BatchWorkspacePage",
        "file": "components/admin/batch-workspace-page.tsx",
        "lines": "64-65, 240",
        "role": "Batch overview entry point for task status and roadmap navigation."
      },
      {
        "symbol": "publishFollowerTaskAction",
        "file": "actions/curriculum-task.ts",
        "lines": "110-164",
        "role": "Current admin task publication action to evolve into draft/schedule operations."
      },
      {
        "symbol": "recordDailyProgressForProfile",
        "file": "lib/services/daily-progress.ts",
        "lines": "212-351, 415-499",
        "role": "Reusable per-member completion mutation and eligibility boundary."
      },
      {
        "symbol": "createBot",
        "file": "lib/telegram/bot.ts",
        "lines": "12-31",
        "role": "Registers Telegram update handlers; extend with task completion callbacks."
      }
    ],
    "related_symbols": [
      {
        "symbol": "createAndPublishPioneerTask",
        "relationship": "called by publishPioneerTaskAction",
        "relevance": "Creates a curriculum version and currently publishes immediately."
      },
      {
        "symbol": "publishFollowerTask",
        "relationship": "called by publishFollowerTaskAction",
        "relevance": "Pins a group task to a matching curriculum step."
      },
      {
        "symbol": "resolveTodayTask",
        "relationship": "called by BatchTasksPage",
        "relevance": "Resolves the latest applicable bank step or suggests a new page range."
      },
      {
        "symbol": "toggleDailyProgressAction",
        "relationship": "calls recordDailyProgressForProfile",
        "relevance": "Existing website completion surface and direct dependent."
      },
      {
        "symbol": "telegramChatTopics",
        "relationship": "maps paceGroupId to messageThreadId",
        "relevance": "Selects the Telegram forum topic for delivery."
      }
    ],
    "execution_path": [
      "Batch dashboard opens the existing /admin/b/[batchId]/tasks roadmap route.",
      "Admin selects a pace group and a bank step, creates a new step, or edits by saving a new curriculum-step version.",
      "Admin saves a draft or schedules it; task content and a durable PostgreSQL delivery intent are persisted before sending.",
      "Protected cron-triggered dispatcher claims due deliveries, resolves the group topic, posts via the Telegram API, then records successful publication and delivery metadata.",
      "Member taps the task’s Done callback; the bot resolves profiles.telegramUserId and invokes recordDailyProgressForProfile with the group-local date.",
      "The same daily_progress record remains consumable by the future website Done button."
    ],
    "pdg_constraints": [
      {
        "description": "PDG impact anchored at lib/services/daily-progress.ts:415 found no distinct intra-procedural dependent block; the two reported dependents were explicitly labeled callgraph bridges.",
        "affected_statements": ["lib/services/daily-progress.ts:415"],
        "implementation_consequence": "Do not infer statement-level behavior from the graph; preserve and test the source-verified membership, group, publication, and date guards."
      }
    ],
    "architectural_patterns": [
      {
        "pattern": "Keep domain logic in lib/services, validation in Zod schemas, and thin server actions responsible for auth, validation, revalidation, and result shaping.",
        "example_location": "actions/curriculum-task.ts + lib/services/curriculum/publish-follower-task.ts",
        "usage_guidance": "Apply requireRole/requireBatchAccess before parsing or mutating; use transactional persistence for task plus delivery intent."
      },
      {
        "pattern": "Bot updates are registered in a pure createBot factory and production updates arrive through a secret-protected grammY webhook.",
        "example_location": "lib/telegram/bot.ts + app/api/telegram/webhook/route.ts",
        "usage_guidance": "Register a dedicated callback handler and keep it testable with Bot.handleUpdate."
      },
      {
        "pattern": "Member completion is an atomic per-profile/task upsert behind active membership and schedule checks.",
        "example_location": "lib/services/daily-progress.ts:212-351,415-499",
        "usage_guidance": "Reuse the service rather than writing daily_progress from the bot handler."
      }
    ],
    "files_to_modify": [
      {
        "file": "components/admin/batch-workspace-page.tsx",
        "symbols": ["BatchWorkspacePage"],
        "intended_change": "Show roadmap status and a clear management action on the batch dashboard."
      },
      {
        "file": "app/admin/b/[batchId]/tasks/page.tsx",
        "symbols": ["BatchTasksPage"],
        "intended_change": "Render the group-filtered, ordered task roadmap with draft/scheduled/published/failed states and actions."
      },
      {
        "file": "components/admin/sidebars/BatchSidebar.tsx",
        "symbols": ["BatchSidebar"],
        "intended_change": "Keep the existing route entry and rename its label to Task Roadmap if consistent with UX."
      },
      {
        "file": "actions/curriculum-task.ts",
        "symbols": ["publishPioneerTaskAction", "publishFollowerTaskAction"],
        "intended_change": "Add authorized save-draft, schedule, reschedule/cancel operations using parsed group scope."
      },
      {
        "file": "lib/services/curriculum/publish-pioneer-task.ts",
        "symbols": ["createAndPublishPioneerTask"],
        "intended_change": "Separate bank-step version creation from immediate publication."
      },
      {
        "file": "lib/services/curriculum/publish-follower-task.ts",
        "symbols": ["publishFollowerTask"],
        "intended_change": "Persist a selected version as draft and associate schedule intent without publishing early."
      },
      {
        "file": "db/schema/daily-tasks.ts",
        "symbols": ["batchDailyTasks"],
        "intended_change": "Add/adjust schedule lifecycle fields while preserving existing task uniqueness and publication invariants."
      },
      {
        "file": "db/schema/curriculum-steps.ts",
        "symbols": ["curriculumSteps"],
        "intended_change": "Use monotonically increasing versions for edits; keep old task references stable."
      },
      {
        "file": "db/schema/index.ts",
        "symbols": ["schema exports"],
        "intended_change": "Export the new PostgreSQL delivery/outbox schema."
      },
      {
        "file": "lib/telegram/bot.ts",
        "symbols": ["createBot"],
        "intended_change": "Register the task completion callback handler."
      },
      {
        "file": "lib/services/telegram/api-port.ts",
        "symbols": ["TelegramApiPort.sendMessage"],
        "intended_change": "Support Telegram inline keyboard markup for the per-task Done button."
      },
      {
        "file": "lib/telegram/api-port-adapter.ts",
        "symbols": ["toApiPort"],
        "intended_change": "Pass inline keyboard markup through to grammY."
      },
      {
        "file": "db/schema/telegram-task-deliveries.ts (new)",
        "symbols": [],
        "intended_change": "Persist due time, delivery state/attempts, and Telegram message identity for dispatcher recovery."
      },
      {
        "file": "app/api/cron/telegram-task-deliveries/route.ts (new; adapt to host)",
        "symbols": [],
        "intended_change": "Expose a protected cron-triggered dispatcher entry point."
      },
      {
        "file": "lib/telegram/handlers/task-completion.ts (new)",
        "symbols": [],
        "intended_change": "Resolve callback actor and update per-member completion through the shared service."
      },
      {
        "file": "db/migrations/<next-generated-migration>.sql",
        "symbols": [],
        "intended_change": "Add schema changes after reconciling existing uncommitted migrations and journal state."
      },
      {
        "file": "docs/PRD.md",
        "symbols": [],
        "intended_change": "Document roadmap, draft/scheduled publication, timezone default, and Telegram completion behavior."
      }
    ],
    "tests": [
      {
        "file": "tests/curriculum-task-creation.test.ts",
        "scenarios": [
          "Editing a bank step creates a higher version and preserves prior step rows.",
          "Saving a draft does not mark its task published or enqueue a Telegram send.",
          "A scheduled task must match the selected group’s active catalog slot and pace size."
        ]
      },
      {
        "file": "tests/resolve-today-task.test.ts",
        "scenarios": [
          "The resolver uses the intended latest shared-bank version for a new task while existing scheduled rows keep their referenced version."
        ]
      },
      {
        "file": "tests/telegram-handlers.test.ts",
        "scenarios": [
          "A linked active member taps Done in the matching pace topic and records their own task.",
          "Unknown Telegram identity, wrong topic/group, unpublished task, and inactive membership are rejected.",
          "A repeated callback is idempotent and does not change other members’ completion state."
        ]
      },
      {
        "file": "tests/unit/daily-progress-mutation.test.ts",
        "scenarios": [
          "Bot and website entry points use the same upsert and preserve idempotency; invalid local date/group/publication is rejected."
        ]
      },
      {
        "file": "tests/telegram-task-delivery.test.ts (new)",
        "scenarios": [
          "Due delivery posts to the mapped thread with inline keyboard and records success.",
          "Future items and drafts are not sent.",
          "Telegram failures remain retryable and visible; duplicate worker claims do not create concurrent duplicate sends."
        ]
      },
      {
        "file": "tests/telegram-webhook-route.test.ts",
        "scenarios": [
          "The existing secret-protected webhook dispatches callback updates through the registered handler."
        ]
      }
    ],
    "verification_commands": [
      "pnpm test -- tests/curriculum-task-creation.test.ts tests/resolve-today-task.test.ts tests/telegram-handlers.test.ts tests/unit/daily-progress-mutation.test.ts tests/telegram-task-delivery.test.ts tests/telegram-webhook-route.test.ts",
      "pnpm typecheck",
      "pnpm lint",
      "pnpm db:generate (after reconciling the current dirty migration journal; review generated SQL)",
      "pnpm db:migrate (against a configured test database)"
    ],
    "risks": [
      "Telegram send and PostgreSQL commit cannot be one atomic transaction; a crash after Telegram accepts a post but before its sent state commits can produce a duplicate on retry. Persist message metadata, use a unique delivery record/claim lease, and surface ambiguous retries.",
      "Task completion uses the batch timezone’s local date; derive it explicitly (default Africa/Addis_Ababa) rather than the server’s UTC date at midnight boundaries.",
      "The deployment provider is unknown; select and configure its cron mechanism and protect the dispatcher endpoint before enabling scheduled delivery.",
      "The worktree already contains unstaged curriculum/task/schema edits and untracked migrations 0019/0020; reconcile them and migration journal before editing, never overwrite or revert them."
    ],
    "assumptions": [
      "Task content is the existing daily curriculum step (book/page range and content), not a new unrelated task domain; verify current dirty-worktree implementation before extending it.",
      "Editing a shared bank step creates a new version and does not rewrite existing scheduled/published task references.",
      "Batch timezone is configurable with default Africa/Addis_Ababa; scheduled time defaults to 00:00 local, while task schedules may use another chosen time.",
      "Telegram Done is recorded per member, not as one group-wide completion flag; the bot callback resolves identity from the verified Telegram user ID.",
      "PostgreSQL-backed outbox plus host cron is sufficient for MVP volume; Redis/RabbitMQ are not required."
    ],
    "open_questions": [
      "Which deployment provider will run the protected cron trigger, and what cadence/authorization configuration does it support?"
    ],
    "avoid": [
      "Do not add Redis or RabbitMQ for the MVP scheduler.",
      "Do not mutate a curriculum version already referenced by a task.",
      "Do not mark a task published before Telegram delivery succeeds.",
      "Do not store a single shared completion state or change the shared Telegram button to imply all members are done.",
      "Do not duplicate daily-progress validation/upsert logic in the bot handler.",
      "Preserve all existing user changes; recheck current dirty files and migrations before execution."
    ]
  }
}
```

## Assumptions and Open Questions (§12)

- `[assumed]` This is the existing daily curriculum task (not a separate general task domain); re-verify against the uncommitted implementation before work.
- `[assumed]` Batch timezone is configurable, defaults to `Africa/Addis_Ababa`, and tasks default to 00:00 local; show the timezone clearly and convert local scheduling to a stored instant.
- `[assumed]` PostgreSQL delivery records plus host cron are sufficient for MVP volume; Telegram retries can be at-least-once, so ambiguous send/commit failures must be surfaced rather than silently treated as exactly-once.
- Open: identify the deployment provider and configure its cron cadence and secret for the protected dispatcher route.
- Deferred: add Redis/RabbitMQ only if measured delivery volume or host limits require a separate worker; broad curriculum catalog redesign is out of scope.

## Definition of Done (§13)

- Admin can view a batch task roadmap, select a pace group, reuse/create/edit a versioned shared step, save drafts, and schedule/reschedule/cancel delivery.
- Due tasks post once under normal operation to the selected mapped Telegram topic with a member-specific Done callback; errors and retries are visible and durable.
- Callback completion uses the same validated per-member `daily_progress` record as the website flow; published/date/group/membership guards and idempotency pass tests.
- Dashboard action points, migrations, docs, typecheck, lint, focused tests, light/dark UI checks, and dirty-worktree preservation are verified.
