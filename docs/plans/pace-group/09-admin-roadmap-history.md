# 09-admin-roadmap-history

role: writer  
status: partial  
epic: pace-group  
branch: task/pace-group-09-admin-roadmap-history

## Goal

Port the group roadmap and task-history views with real group-scoped data.
Keep task authoring and delivery in the already implemented task workspace.

## Inputs

- `ui-source/pace group/pace-workspace.roadmap.tsx`
- `ui-source/pace group/pace-workspace.history.tsx`
- `00-contract.md`, `01-fixed-starting-book.md`, `05-daily-task-delivery.md`
- Existing task roadmap and current-book services

## Allowed files

- `app/admin/g/[groupId]/roadmap/page.tsx`
- `app/admin/g/[groupId]/history/page.tsx`
- `components/features/pace-group/roadmap/`
- `components/features/pace-group/history/`
- `lib/services/pace-admin/task-history.ts`
- `tests/unit/pace-admin-task-history.test.ts`

## Do NOT touch

- Task authoring, scheduling, publishing, Telegram delivery, or the `/task` workspace.
- Starting/current book persistence or the read-only book page in task 08.
- Prototype-only catalog move controls not required by the domain.

## Done when

- Roadmap and history use real group-scoped book/task records, with draft/published/error states represented accurately.
- Empty, loading, and query-error states are explicit and cannot disclose another group's data.
- Existing task rows and published status are not mutated by either read screen.
- Focused service/UI tests pass; `pnpm typecheck` and `pnpm lint` pass.
- Manually check roadmap and history in a browser; check light and dark modes per `docs/UI_RULES.md`.

## Done so far

- `components/admin/curriculum-task-roadmap.tsx` provides real task authoring and delivery management.
- `lib/services/curriculum/task-roadmap.ts` and `lib/services/telegram/task-delivery.ts` provide real task records/status.
- `ui-source/pace group/roadmap.tsx` and `pace-workspace.history.tsx` use seeded local data.
- No production group roadmap or task-history route was verified.

## Left

- Add read-only screens and a group-scoped read model.
- Show current versus starting book correctly; do not make this a second authoring surface.
- Preserve the task's real retry/failure status rather than synthesizing status from mock arrays.

## Next step

Check task 01 and task 05 implementation state, then trace the existing group task query before creating a read-only history service.

## Decisions

- Keep editing/scheduling/publishing in the current group task workspace.
- Do not port catalog-book move controls unless a requirement explicitly requires them.
