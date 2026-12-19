# Pace group epic

## Role / feature

Pace group and pace-admin workflows.

## Goal

Complete the member, batch-admin, and pace-admin capabilities required to form and support pace groups.
Finish the remaining database-backed screens and replace prototype-only data without redoing working group, placement, or task-delivery flows.

## Out of scope

- Reworking curriculum authoring or Telegram delivery beyond the pace-group gaps listed below.
- Porting prototype-only book-check/question-bank behavior unless a requirement is confirmed.
- Resolving unrelated dirty-worktree changes or changing `ui-source/`.
- Choosing an attendance day/time policy; OD-009 remains unresolved.

## Tasks

| id                              | title                                                       | status      | depends on                                                                       | owns (folders / files)                                                                                                                           |
| ------------------------------- | ----------------------------------------------------------- | ----------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| 00-contract                     | Pace-group contract                                         | done        | —                                                                                | `00-contract.md`                                                                                                                                 |
| 01-fixed-starting-book          | Persist fixed starting book                                 | partial     | 00-contract                                                                      | `db/schema/pace-groups.ts`; generated migration; `lib/services/pace-groups/pace-group.ts`; group cards/forms; focused tests                      |
| 02-group-admin-configuration    | Complete group configuration and assignment controls        | partial     | 00-contract, 01-fixed-starting-book                                              | `actions/pace-group.ts`; `actions/pace-admin.ts`; shared `pace-group.ts` service; batch settings route/form                                      |
| 03-member-placement             | Finish member placement and move requests                   | partial     | 00-contract, 02-group-admin-configuration                                        | `actions/placement.ts`; member group-entry UI; focused tests                                                                                     |
| 04-volunteer-requests           | Persist pace-admin volunteer requests                       | partial     | 00-contract, 02-group-admin-configuration                                        | New volunteer schema/service/action; volunteer route/feature; focused tests                                                                      |
| 05-daily-task-delivery          | Pace-admin task publishing and completion                   | done        | 00-contract                                                                      | Existing task-roadmap, Telegram delivery and completion paths; no automatic scheduled publishing                                                 |
| 06-admin-member-activity        | Database-backed pace-admin member activity                  | partial     | 00-contract; 13-pace-admin-member-assignment; 2026-12-05 member-ownership plan   | `app/admin/g/[groupId]/members/`; `components/features/pace-group/members/`                                                                      |
| 07-admin-attendance             | Implement attendance view using approved policy             | partial     | 00-contract; 2026-12-05 reflection/attendance plan; OD-009 decision              | `app/admin/g/[groupId]/attendance/`; `components/features/pace-group/attendance/`                                                                |
| 08-group-reading-map            | Show group book details and reading map                     | partial     | 01-fixed-starting-book, 05-daily-task-delivery                                   | `app/admin/g/[groupId]/books/`; `components/features/pace-group/books/`                                                                          |
| 09-admin-roadmap-history        | Group roadmap and task history                              | partial     | 01-fixed-starting-book, 05-daily-task-delivery                                   | `app/admin/g/[groupId]/roadmap/`; `app/admin/g/[groupId]/history/`                                                                               |
| 10-admin-group-progress         | Database-backed group progress                              | partial     | 05-daily-task-delivery; 2026-12-05 reflection/attendance plan                    | `app/admin/g/[groupId]/progress/`; `components/features/pace-group/progress/`                                                                    |
| 11-member-reading-progress      | Replace member progress mock data                           | partial     | 05-daily-task-delivery                                                           | `app/(member)/me/progress/`                                                                                                                      |
| 12-member-group-feed            | Implement the member group feed                             | todo        | 00-contract, 03-member-placement; reuse reflection contract from 2026-12-05 plan | `db/schema/` feed schema; `actions/pace-group/`; `lib/services/pace-groups/feed.ts`; `components/features/pace-group/feed/`                      |
| 13-pace-admin-member-assignment | Fair batch-admin assignment of group members to Pace Admins | in_progress | 02-group-admin-configuration, 03-member-placement                                | `db/schema/pace-member-assignments.ts`; `lib/services/admin/pace-member-assignment.ts`; `actions/pace-member-assignment.ts`; batch member roster |
| 99-review                       | Final pace-group review                                     | todo        | All implementation tasks                                                         | Read-only                                                                                                                                        |

Tasks own distinct files/features; where existing source co-locates independent features, ownership is file-scoped. Task 02 follows task 01 before editing the shared `lib/services/pace-groups/pace-group.ts`.

## Shared decisions

- New groups start at catalog slot 1; `activeCatalogSlotId` remains the moving current-book pointer.
- A member has at most one active pace-group membership per batch; moves retain prior membership and progress history.
- Pace-admin assignment grants group-level access: multiple profiles may be assigned to one group, and each profile may have only one assignment per group. Assignments have no duty or book scope.
- Pace-admin member ownership is distinct from pace-admin group access/duties; preserve the separation in the 2026-12-05 plan.
- Task authoring/delivery is pace-admin/super-admin work; Telegram task completion must remain tied to the active group topic and an active member.
- Preserve the fixed-start, task-authoring, and task-completion decisions in [2026-12-04-gitnexus-plan-pace-group-task-scheduling.md](../2026-12-04-gitnexus-plan-pace-group-task-scheduling.md).
- Do not infer attendance timing: the exact day/time/timezone remains OD-009 in the domain docs.

## UI parity

The reference directory is `ui-source/pace group/` (space, not the requested `ui-source/pace-group/`). Its route files use a seeded local workspace store; its interactive state is not production data.

| Lovable screen                                                                       | Reference states and dialogs                                                                   | Real-app parity                                                                                                                                                                                   |
| ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Workspace shell and pace overview (`pace-workspace.tsx`, `pace-workspace.index.tsx`) | Role/batch/group switcher; seeded group overview; no explicit loading or fetch-error state     | **ported** — `app/admin/g/[groupId]/[workspaceTab]/page.tsx` and `components/features/pace-workspace/pace-overview.tsx` use real group/task/member data; attendance/follow-up remain placeholders |
| Daily task composer (`pace-workspace.compose.tsx`)                                   | Draft/published/local feedback and errors; Telegram preview dialog                             | **ported** — real group task editing/scheduling/delivery exists; exact Telegram-preview parity is unverified                                                                                      |
| Task history (`pace-workspace.history.tsx`)                                          | Seeded task table; empty view supplied by shared table                                         | **mock data** — no equivalent group-scoped history screen verified                                                                                                                                |
| Books library (`pace-workspace.books.index.tsx`)                                     | Search/filter/grid-list/pagination; add/edit and delete confirmation dialogs; no-results state | **mock data** — global catalog exists, but not a group-scoped library                                                                                                                             |
| Book details / reading map (`pace-workspace.books.$bookId.tsx`)                      | Edition details and seeded page progression; missing-book state                                | **mock data** — no group-scoped counterpart verified                                                                                                                                              |
| Member activity (`pace-workspace.members.tsx`)                                       | Search/filter/no-results; selected-member details dialog; copy/contact feedback                | **mock data** — no member activity screen backed by production data                                                                                                                               |
| Weekly attendance (`pace-workspace.attendance.tsx`)                                  | Week navigation; export loading and export error; seeded attendance rows                       | **mock data** — only overview placeholders in the real app; schedule depends on OD-009                                                                                                            |
| Group progress (`pace-workspace.progress.tsx`)                                       | Seeded progress/questions; answer/submitted state; book-check preview dialog                   | **mock data** — no equivalent group progress screen; book-check questions are not confirmed as required                                                                                           |
| Group roadmap (`pace-workspace.roadmap.tsx`)                                         | Seeded book sequence and move-to-next-book state                                               | **mock data** — no production group roadmap screen verified                                                                                                                                       |

Prototype-wide state inventory: no route-level data-loading state is implemented; the screens use local seeded state instead. Empty/no-result states exist only where the local filters or seed data produce them. Composer and attendance expose local error/feedback states. Dialogs are the Telegram preview, member details, catalog create/edit/delete, and book-check preview. The task-retry/error status is real in the production task-delivery workflow, not evidence that the prototype is data-backed.

## Requirement/code conflicts and verification notes

- PRD batch setup text says a batch has one pace group; `docs/requirements/module-map.md` and the domain docs allow zero, one, or many. Current services enforce a planned count and support an override. The authoritative rule needs a decision before changing that behavior.
- `db/schema/pace-groups.ts` has only `activeCatalogSlotId`; normal creation initializes it to slot 1. The existing fixed-start plan and dirty `tests/unit/pace-group.test.ts` expect a separate `startingCatalogSlotId`, but the current schema/service do not persist it. The dirty test is user-owned; reconcile it rather than replacing it.
- The batch-admin volunteer action and panel are mock/success-shaped, not persistent. Do not treat approval as a real `pace_admin_assignments` write.
- The real member `/me/progress` screen uses local placeholder data. The member home (`/me`) and task completion path are already data-backed.
- `components/features/pace-workspace/pace-overview.tsx` references `demo?.currentStep` without a local declaration/import in the inspected source; verify/fix this as part of the relevant UI work and require typecheck.
- The reference's library, book-check questions, task-history route, and member-contact actions are prototype behavior; port only what requirements call for.
- Planning used a dirty worktree. No source, schema, tests, or reference files were changed; no test/build was run.
