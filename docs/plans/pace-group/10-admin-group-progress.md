# 10-admin-group-progress

role: writer  
status: partial  
epic: pace-group  
branch: task/pace-group-10-admin-group-progress

## Goal

Replace prototype-only pace-group progress metrics with authorized persisted data.
Keep reading completion, reflection, and attendance as distinct measures.

## Inputs

- `ui-source/pace group/pace-workspace.progress.tsx`
- `00-contract.md`, `05-daily-task-delivery.md`
- `docs/plans/2026-12-05-gitnexus-plan-reflection-attendance-decay-member-assignment.md`
- Existing daily progress and pace-group overview services

## Allowed files

- `app/admin/g/[groupId]/progress/page.tsx`
- `components/features/pace-group/progress/`
- `lib/services/pace-admin/group-progress.ts`
- `tests/unit/pace-admin-group-progress.test.ts`

## Do NOT touch

- Attendance schedule policy or attendance persistence assigned to task 07.
- Prototype book-check/question-bank behavior unless requirements confirm it.
- Member progress UI, task mutations, or unrelated member ownership logic.

## Done when

- All displayed totals/trends derive from persisted, authorized group data and handle no-data/error states.
- Reading completion, reflections, and attendance are separate metrics; absent data is shown as unavailable, not zero or mock success.
- Access is scoped to the group and only includes metrics the pace-admin is permitted to see.
- Focused service/UI tests pass; `pnpm typecheck` and `pnpm lint` pass.
- Manually check group progress in a browser; check light and dark modes per `docs/UI_RULES.md`.

## Done so far

- `components/features/pace-workspace/pace-overview.tsx` reads today's task and completion count from real data.
- `app/admin/g/[groupId]/[workspaceTab]/page.tsx` has a progress tab scaffold; no full group progress route was verified.
- `ui-source/pace group/progress.tsx` uses local seeded stats, reading logs, and a book-check preview dialog.
- Daily task completion exists; the 2026-12-05 plan covers reflection/attendance work and member ownership boundaries.

## Left

- Replace all hardcoded stats with service-derived values and add no-data/loading/error states.
- Confirm member visibility policy before exposing member-level values; group-duty assignment is not ownership.
- Exclude question-bank/book-check UI unless a requirement is confirmed.

## Next step

Verify the current 2026-12-05 reflection/attendance implementation, then specify the exact source records and authorization for each metric.

## Decisions

- The prototype's book-check questions are not treated as a pace-group requirement.
- Never infer attendance from a daily task marked done.
