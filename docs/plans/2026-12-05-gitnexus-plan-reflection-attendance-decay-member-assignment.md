# GitNexus Engineering Plan

> Task: Add late-week reflection attendance marks and separate member ownership assignments, without changing Pace Admin task or staffing duties.
> Evidence verified at commit 024b6601370a767763253309ae02d995d3aedb2c; GitNexus index fresh and runner 1.6.12 current at planning time.
> Evidence provenance schema 2; global dirty digest 3c3cc519cb0507a01b15da592fb17955358b3104e98a6a0f996f0a917afeadf4; cited-path manifest 14 sorted entries; generated plan path excluded.

## Objective (§1)

Implement persisted weekly reflections that enforce one submission per member per week, apply the requested decay by lateness, and block submission skipping missed weeks. Add separate member-to-Pace-Admin ownership assignments with a database constraint for one admin per member in a group, while keeping existing authorization assignments for group access.

## Current Behaviour (§2–3)

[verified] Batch settings collect reading/attendance weekdays but the attendance choices are not persisted by `updateBatchCadenceAction` or `db/schema/batches.ts`. [verified] `ReflectionsClient` is sample-only and has no server mutation; `ReflectionsPage` only passes batch/group names. [verified] No reflection table exists in `db/schema/index.ts`; daily reading completion uses `dailyProgress` as a separate weekly-bonus source. [verified] Pace-admin group assignments remain in `pace_admin_assignments` and duty fields, while `paceGroupMemberships` identifies member placement. [verified] Batch cadence and pace-group placement use Drizzle transactions and thin Next.js handlers/services.

## Findings (§4–5)

- [graph] `recordDailyProgressForProfile` is HIGH-impact: direct dependants are `toggleDailyProgressAction`, `recordDailyProgress`, and `completeTelegramTask`; it reaches Telegram completion and `createBot` by depth 3. It is the established transaction pattern, not a reflection implementation target.
- [graph] `ReflectionsClient` has one direct dependent, `ReflectionsPage`.
- [graph] `requirePaceGroupAccess` has 8 direct dependants and medium impact. Preserve it for workspace access rather than converting it into member ownership checks.
- [verified] Existing placement transactions enforce active membership, target batch/group ownership, and one active pace group per member via `assignMemberToPaceGroup` and `pace_group_memberships`.
- [verified] PDG slice: no usable PDG result was returned for `recordDailyProgressForProfile` at the probed line (0 affected statements). No PDG claims are made.

## Proposed Changes (§6)

- Add `reflection_weeks`/batch cadence fields, or equivalent batch configuration, for configured attendance weekday and submission window. The admin settings path must persist reading days, reflection/attendance day, window, and optional max-late cutoff; the UI must stop using hardcoded defaults.
- Add a persisted reflections table containing member, batch, pace-group/week identifier, content, submitted timestamp, weeks-late, multiplier, awarded mark, and source. Add a unique `(member_id, week_id)` index; mark-penalty constants live in a domain/constants module under `lib/curriculum` or `lib/services/reflections`.
- Add reflection services under `lib/services/reflections/`: resolve configured week/cutoff, list missed weeks oldest first, submit atomically, detect duplicate conflicts, and return remaining missed weeks. DB access and transactions stay in the service layer.
- Convert `updateBatchCadenceAction` into persisted cadence mutation with existing batch authorization; keep `BatchSettingsForm` native `useActionState`/form behavior and extend it with reflection day/window/cutoff fields.
- Replace sample submission behavior in `ReflectionsClient` and add a thin server action/page query. Show target week, lateness, awarded mark, and next missed week; prevent skip-ahead in the service, not only the UI.
- Add a Telegram reflection handler through `createBot`/existing Telegram handler registration. It must call the same reflection service and show target-week and mark before acceptance.
- Add a `pace_member_assignments` table linking a member profile, pace group, assigned admin, and assignment history. Add unique `(pace_group_id, member_profile_id)` to prevent two admins owning one member. Reuse individual and bulk assignment through one service mutation path.
- Keep `paceAdminAssignments` solely for authorized admin-to-group access; remove duty-based sidebar filtering and duty UI from Pace Admin member ownership. Existing assignment UI may remain for batch workspace staffing only if authorization scope requires it, but it must not mean “assigned member.”

## Implementation Sequence (§7)

1. Migration + schema: add batch cadence/reflection week configuration, reflections, late policy configuration, and one-admin-per-member assignment constraints; export new schema from `db/schema/index.ts`. Tests from the generated migration cannot weaken existing constraints.
2. Pure week/mark logic: add and test cutoff, 0/1/2/3/4+ multipliers, oldest-missed-first resolution, and duplicate target resolution.
3. Reflection service: implement missed-week discovery and one-transaction submit with unique-conflict handling and mark calculation. Reuse `dailyProgress` transaction conventions but keep reflection attendance independent from reading-day completion.
4. Batch action/UI: persist reflection day/window/cutoff in `updateBatchCadenceAction` and `BatchSettingsForm`; preserve server authorization and native form patterns.
5. Member UI/Bot: replace sample reflection submission with the service action and Telegram handler, then show target week/progression. Add remaining missed-week prompt after success.
6. Member ownership service/UI: implement shared individual/bulk assignment functions, then integrate batch placement/member management and the Pace Admin roster view. Preserve existing batch membership move behavior.
7. Full focused verification and graph change analysis before commit. Commit only after staged `detect_changes` confirms intended schema/service/UI flows.

## Test Strategy (§8)

- Update/add `tests/unit/reflection-attendance.test.ts`: on-time 100%, 1-week 75%, 2-week 50%, 3-week 25%, 4+ 10%, cutoff week excluded and mark 0.
- Add sequential submission scenarios: 2 missed weeks then current week; each call fills oldest missed week and the third fills current week.
- Duplicate `(member_id, week_id)` returns a clear duplicate error and no second row.
- Member joined mid-batch: only ended configured weeks since membership are eligible.
- Member ownership tests: individual and bulk use the same service mutation, duplicate member assignment is rejected by database and service, reassignment is explicit and preserves history.
- Add/update `tests/unit/daily-progress-mutation.test.ts` only if reflection changes accidentally share the reading mutation path; normal behavior must remain independent.
- Verification: `pnpm exec vitest run tests/unit/reflection-attendance.test.ts tests/unit/daily-progress-mutation.test.ts tests/unit/placement-e2e-qa-suite.test.ts`, `pnpm run typecheck`, `pnpm run lint`, and `pnpm run db:generate`/migration review before database migration.

## Risk and Impact Analysis (§9)

- Existing daily reading records must not determine attendance. Reflections, not reads or manual roll call, are authoritative.
- Late submissions must be tied to a historical week, never silently reassigned to the current week.
- The cutoff must be a complete, ordered policy: beyond cutoff no late target is offered and mark is 0.
- Unique member/week and member/group uniqueness constraints are concurrency-critical; use `INSERT` and/or conflict handling inside transactions.
- Existing `paceAdminAssignments` duty fields must not be repurposed without migration impact. Separate member ownership avoids coupling mentor scope to authorization.
- The reflection UI and Telegram entrypoints must call identical service logic.

## 10. Files Expected to Change

| File                                                                               | Symbols                                         | Reason                                                    |
| ---------------------------------------------------------------------------------- | ----------------------------------------------- | --------------------------------------------------------- |
| `db/schema/batches.ts`, new reflection/member-assignment schema files              | batch cadence; new tables                       | Persist policy and reflection/ownership records           |
| `db/schema/index.ts`                                                               | exports                                         | Export new tables                                         |
| `actions/batch-settings.ts`, `components/admin/batch-settings-form.tsx`            | `updateBatchCadenceAction`, `BatchSettingsForm` | Persist/admin reflection schedule                         |
| `app/(member)/me/reflections/page.tsx`, `components/member/reflections-client.tsx` | `ReflectionsPage`, `ReflectionsClient`          | Target-week UI and submission                             |
| `lib/telegram/bot.ts` and Telegram handlers                                        | `createBot`, new reflection handler             | Bot submission surface                                    |
| `lib/services/reflections/*`, `lib/curriculum/*`                                   | new pure/service functions                      | Week resolution, penalty, transaction submit              |
| `lib/services/pace-groups/placement.ts`                                            | placement functions                             | Reuse shared member/group and ownership mutation patterns |
| `tests/unit/*reflection*`, existing reflection/placement/daily-progress tests      | test suites                                     | Mark and concurrency coverage                             |

## 11. Reusable Implementation Context

implementation_context:
task_summary: "Persist reflection attendance by configured batch week, with late-mark decay and oldest-first missed-week submission, plus separate unique Pace Admin member ownership assignments."
acceptance_criteria: - "Only accepted weekly reflections count for attendance." - "One member has at most one reflection row per week." - "Missed weeks are submitted oldest first; current week is blocked while missed weeks remain." - "Multipliers are 100/75/50/25/10 percent for 0/1/2/3/4+ late weeks." - "One Pace Admin owns one member in a group; bulk and individual assignment use the same service."
evidence_provenance: {"schema_version":2,"head_commit":"024b6601370a767763253309ae02d995d3aedb2c","generated_plan_path":"docs/plans/2026-12-05-gitnexus-plan-reflection-attendance-decay-member-assignment.md","global_dirty_digest":{"algorithm":"sha256","canonicalization":"gitnexus-evidence-provenance-v2 NUL-framed UTF-8 records","value":"bd89c5143a1adf42caa571231a69973eb9ed086d9b01603e430063ad31b29ea2"},"cited_path_manifest":[{"path":"actions/batch-settings.ts","object_kind":{"head":"regular","index":"regular","worktree":"regular","untracked":"absent"},"state":"clean","rename_from":null,"rename_to":null,"head_digest":"sha256:025fe48e7b6e8ba21c82e4c5595c34dea7ccc988845833d0cce51e408416d177","index_digest":"sha256:025fe48e7b6e8ba21c82e4c5595c34dea7ccc988845833d0cce51e408416d177","worktree_digest":"sha256:025fe48e7b6e8ba21c82e4c5595c34dea7ccc988845833d0cce51e408416d177","untracked_digest":"absent"},{"path":"app/(member)/me/reflections/page.tsx","object_kind":{"head":"regular","index":"regular","worktree":"regular","untracked":"absent"},"state":"clean","rename_from":null,"rename_to":null,"head_digest":"sha256:b93b445751b0c2b7118a16f87dec5e01c2a2106e63006e6cc9422332961bb7e7","index_digest":"sha256:b93b445751b0c2b7118a16f87dec5e01c2a2106e63006e6cc9422332961bb7e7","worktree_digest":"sha256:b93b445751b0c2b7118a16f87dec5e01c2a2106e63006e6cc9422332961bb7e7","untracked_digest":"absent"},{"path":"components/admin/batch-settings-form.tsx","object_kind":{"head":"regular","index":"regular","worktree":"regular","untracked":"absent"},"state":"clean","rename_from":null,"rename_to":null,"head_digest":"sha256:6f0d27af92f02a245a7c9c2b3da3dbccf830baff4b5a86b3feeb3a48f51a2d84","index_digest":"sha256:6f0d27af92f02a245a7c9c2b3da3dbccf830baff4b5a86b3feeb3a48f51a2d84","worktree_digest":"sha256:6f0d27af92f02a245a7c9c2b3da3dbccf830baff4b5a86b3feeb3a48f51a2d84","untracked_digest":"absent"},{"path":"components/member/reflections-client.tsx","object_kind":{"head":"regular","index":"regular","worktree":"regular","untracked":"absent"},"state":"clean","rename_from":null,"rename_to":null,"head_digest":"sha256:2e5c3409e520bfb0662f1cb7648bb35f90f41db23e9ba938f9b2d3decae22a15","index_digest":"sha256:2e5c3409e520bfb0662f1cb7648bb35f90f41db23e9ba938f9b2d3decae22a15","worktree_digest":"sha256:2e5c3409e520bfb0662f1cb7648bb35f90f41db23e9ba938f9b2d3decae22a15","untracked_digest":"absent"},{"path":"db/schema/batches.ts","object_kind":{"head":"regular","index":"regular","worktree":"regular","untracked":"absent"},"state":"clean","rename_from":null,"rename_to":null,"head_digest":"sha256:3620521d41a5fce9f294a8aa7d9eafb349cd9aef70340f297da5082fe4124aad","index_digest":"sha256:3620521d41a5fce9f294a8aa7d9eafb349cd9aef70340f297da5082fe4124aad","worktree_digest":"sha256:3620521d41a5fce9f294a8aa7d9eafb349cd9aef70340f297da5082fe4124aad","untracked_digest":"absent"},{"path":"db/schema/daily-progress.ts","object_kind":{"head":"regular","index":"regular","worktree":"regular","untracked":"absent"},"state":"clean","rename_from":null,"rename_to":null,"head_digest":"sha256:a9ea402c82577e85f2a38495d01ac9f21e6dbf6061d33ca4035acb548a6b036e","index_digest":"sha256:a9ea402c82577e85f2a38495d01ac9f21e6dbf6061d33ca4035acb548a6b036e","worktree_digest":"sha256:a9ea402c82577e85f2a38495d01ac9f21e6dbf6061d33ca4035acb548a6b036e","untracked_digest":"absent"},{"path":"db/schema/pace-admin-assignments.ts","object_kind":{"head":"regular","index":"regular","worktree":"regular","untracked":"absent"},"state":"clean","rename_from":null,"rename_to":null,"head_digest":"sha256:9fae453131ebfd9505b79984929e510dc197be0fed6c8229bed17c2299d66254","index_digest":"sha256:9fae453131ebfd9505b79984929e510dc197be0fed6c8229bed17c2299d66254","worktree_digest":"sha256:9fae453131ebfd9505b79984929e510dc197be0fed6c8229bed17c2299d66254","untracked_digest":"absent"},{"path":"db/schema/pace-group-memberships.ts","object_kind":{"head":"regular","index":"regular","worktree":"regular","untracked":"absent"},"state":"clean","rename_from":null,"rename_to":null,"head_digest":"sha256:036f94b3d5728c471c40f0ce68592715e71325dc07487ff3fbde726657c7dacc","index_digest":"sha256:036f94b3d5728c471c40f0ce68592715e71325dc07487ff3fbde726657c7dacc","worktree_digest":"sha256:036f94b3d5728c471c40f0ce68592715e71325dc07487ff3fbde726657c7dacc","untracked_digest":"absent"},{"path":"lib/auth/authorize.ts","object_kind":{"head":"regular","index":"regular","worktree":"regular","untracked":"absent"},"state":"clean","rename_from":null,"rename_to":null,"head_digest":"sha256:cca573e47dfbab8cba551538ec35a5452f4847ce16e264dffca75e2d3c43730f","index_digest":"sha256:cca573e47dfbab8cba551538ec35a5452f4847ce16e264dffca75e2d3c43730f","worktree_digest":"sha256:cca573e47dfbab8cba551538ec35a5452f4847ce16e264dffca75e2d3c43730f","untracked_digest":"absent"},{"path":"lib/services/daily-progress.ts","object_kind":{"head":"regular","index":"regular","worktree":"regular","untracked":"absent"},"state":"unstaged","rename_from":null,"rename_to":null,"head_digest":"sha256:34b6331a7eba6b719bee77121aaed639bddfac867ba9bf21b62816f8c5af4de2","index_digest":"sha256:34b6331a7eba6b719bee77121aaed639bddfac867ba9bf21b62816f8c5af4de2","worktree_digest":"sha256:7b4200b5c3a63b3ce1c80f4ada2e1ce9e52a99d0b3132a6e701bf4117b35ee64","untracked_digest":"absent"},{"path":"lib/services/pace-groups/placement.ts","object_kind":{"head":"regular","index":"regular","worktree":"regular","untracked":"absent"},"state":"clean","rename_from":null,"rename_to":null,"head_digest":"sha256:bb8ac12f92d0f1750481fc044b9099b26753e535bfee4791ffd7c4dd11cc7333","index_digest":"sha256:bb8ac12f92d0f1750481fc044b9099b26753e535bfee4791ffd7c4dd11cc7333","worktree_digest":"sha256:bb8ac12f92d0f1750481fc044b9099b26753e535bfee4791ffd7c4dd11cc7333","untracked_digest":"absent"},{"path":"lib/telegram/bot.ts","object_kind":{"head":"regular","index":"regular","worktree":"regular","untracked":"absent"},"state":"unstaged","rename_from":null,"rename_to":null,"head_digest":"sha256:2c8084b9bf782ad17c92b4584a2b98b1b2d59510d3b083dbc05132c14c72e7a2","index_digest":"sha256:2c8084b9bf782ad17c92b4584a2b98b1b2d59510d3b083dbc05132c14c72e7a2","worktree_digest":"sha256:1c6e8138ee76b81da3d443d838b8e463a66253cf54d2ad9f590a660182288223","untracked_digest":"absent"},{"path":"package.json","object_kind":{"head":"regular","index":"regular","worktree":"regular","untracked":"absent"},"state":"unstaged","rename_from":null,"rename_to":null,"head_digest":"sha256:205efa1b096cb45d59dcf42f8f0cfc705004aa6fedc382b74a5f12f6b61bcc47","index_digest":"sha256:205efa1b096cb45d59dcf42f8f0cfc705004aa6fedc382b74a5f12f6b61bcc47","worktree_digest":"sha256:bed02a5ecfbcdbf59b1c52ae924c83bc33a2425af66c88e23bb7a9dc120fac5b","untracked_digest":"absent"},{"path":"tests/unit/daily-progress-mutation.test.ts","object_kind":{"head":"regular","index":"regular","worktree":"regular","untracked":"absent"},"state":"unstaged","rename_from":null,"rename_to":null,"head_digest":"sha256:185fd6b55edaff8c6e7f2a691099741b95d75cfbc1da3e805e47bf359c5dff1f","index_digest":"sha256:185fd6b55edaff8c6e7f2a691099741b95d75cfbc1da3e805e47bf359c5dff1f","worktree_digest":"sha256:7f5f1e4f729688dec58c9fece519415970badf73ef834dc106c38a016d698162","untracked_digest":"absent"}]}
primary_symbols: - symbol: "recordDailyProgressForProfile"
file: "lib/services/daily-progress.ts"
lines: "406-477"
role: "Existing transaction/unique-conflict pattern to mirror" - symbol: "updateBatchCadenceAction"
file: "actions/batch-settings.ts"
lines: "39-96"
role: "Existing authorized batch settings action" - symbol: "ReflectionsClient"
file: "components/member/reflections-client.tsx"
lines: "43-160"
role: "Sample UI replacement surface" - symbol: "requirePaceGroupAccess"
file: "lib/auth/authorize.ts"
lines: "219-229"
role: "Preserved group authorization boundary" - symbol: "assignMemberToPaceGroup"
file: "lib/services/pace-groups/placement.ts"
lines: "430-520"
role: "Existing atomic placement/mutation pattern"
related_symbols: - symbol: "paceAdminAssignments"
relationship: "existing authorization assignment"
relevance: "Keep separate from member ownership" - symbol: "paceGroupMemberships"
relationship: "member placement"
relevance: "Member ownership must reference placed member and group"
execution_path: - "Admin saves batch attendance day, window, and max-late cutoff." - "Member page/Bot asks for target week via reflection service." - "Service finds oldest missed eligible week or current week and calculates mark." - "Atomic insert conflicts on member/week and returns remaining missed weeks."
pdg_constraints: - description: "No PDG slice was returned; the executor must re-check relation mutations before editing."
affected_statements: []
implementation_consequence: "Use source ordering and existing transactions rather than graph assumptions."
architectural_patterns: - pattern: "Thin server action calls authorized service mutation"
example_location: "actions/batch-settings.ts:39"
usage_guidance: "Keep parsing/UI state out of service logic." - pattern: "Drizzle transaction with validation and unique insert"
example_location: "lib/services/daily-progress.ts:406"
usage_guidance: "Mirror atomicity and conflict handling for reflections."
files_to_modify: - file: "db/schema/batches.ts"
symbols: ["batches"]
intended_change: "Persist attendance day/window/cutoff if not represented elsewhere." - file: "actions/batch-settings.ts"
symbols: ["updateBatchCadenceAction"]
intended_change: "Persist reflection schedule with existing batch authorization." - file: "components/member/reflections-client.tsx"
symbols: ["ReflectionsClient"]
intended_change: "Show target week and submit through a real action/service." - file: "lib/telegram/bot.ts"
symbols: ["createBot"]
intended_change: "Register the reflection handler." - file: "lib/services/pace-groups/placement.ts"
symbols: ["assignMemberToPaceGroup"]
intended_change: "Reuse shared batch/group validation and bulk/individual assignment seam."
tests: - file: "tests/unit/reflection-attendance.test.ts"
scenarios: - "on-time submission → 100% mark" - "late by 1/2/3/4+ weeks → 75/50/25/10 percent" - "two missed weeks → oldest week first, next, then current" - "duplicate member/week → clear duplicate error" - "past cutoff week → not offered and mark 0" - file: "tests/unit/pace-member-assignment.test.ts"
scenarios: - "individual and bulk assignment → same validation/mutation result" - "second admin for a member/group → unique constraint/service error"
verification_commands: - "pnpm exec vitest run tests/unit/reflection-attendance.test.ts tests/unit/daily-progress-mutation.test.ts tests/unit/placement-e2e-qa-suite.test.ts" - "pnpm run typecheck" - "pnpm run lint" - "pnpm run db:generate"
risks: - "Reflection schedule migration and existing UI defaults can drift." - "Unique conflict handling must remain transactional." - "A missed week past the cutoff must never become a payable target."
assumptions: - "Batch start date plus configured attendance weekday defines week boundaries; verify against batch schedule code before implementation." - "All lateness is measured in completed weeks, not reading-task days."
open_questions: - "What max-late cutoff default should apply beyond the 4+ 10% rule?" - "Should cutoff rules be batch-configurable or global constants?"
avoid: - "Do not count reading progress as attendance." - "Do not let a member skip missed weeks or submit twice for one week." - "Do not repurpose pace_admin_assignments duty fields for member ownership." - "Do not duplicate admin validation or mutation logic between individual and bulk flows."

## 12. Assumptions and Open Questions

**Assumptions:** Batch start date plus the configured attendance weekday defines week boundaries; late count is whole calendar weeks; 4+ weeks maps to 10%, and cutoff is configurable. **Open questions:** The requested max-late cutoff value and whether it is batch-wide or global; confirm before migration defaults are finalized.

## 13. Definition of Done

- Migration and schema persist batch cadence, reflections, late policy, and member ownership constraints.
- Member and Telegram entrypoints show and submit the oldest eligible week with its mark; duplicates and skip-ahead are rejected.
- Individual/bulk member ownership use one service path and enforce one admin per member.
- Focused tests and lint/typecheck pass or failures are explicitly reported.
- Staged graph change review confirms no batch/super-admin scope expansion.
