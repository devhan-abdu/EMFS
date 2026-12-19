# 07-admin-attendance

role: writer  
status: partial  
epic: pace-group  
branch: task/pace-group-07-admin-attendance

## Goal

Port the pace-admin attendance screen only after the attendance schedule/window policy is decided.
Use persisted attendance/reflection data; do not turn reading completion into attendance.

## Inputs

- `ui-source/pace group/pace-workspace.attendance.tsx`
- `00-contract.md`
- `docs/domain/open-decisions.md` (OD-009)
- Attendance/reflection work in `docs/plans/2026-12-05-gitnexus-plan-reflection-attendance-decay-member-assignment.md`

## Allowed files

- `app/admin/g/[groupId]/attendance/page.tsx`
- `components/features/pace-group/attendance/`
- `lib/services/pace-admin/attendance.ts`
- `tests/unit/pace-admin-attendance.test.ts`

## Do NOT touch

- Attendance scheduling policy before OD-009 is resolved.
- `daily_progress` as a substitute for attendance.
- Member-ownership rules or unrelated reflection flows.

## Done when

- The approved attendance window and timezone policy is used consistently in the service and UI.
- Attendance rows, empty/loading/error states, week navigation, and export behavior use real authorized data.
- The screen distinguishes attendance from daily reading completion and reflection submission.
- Focused service/UI tests pass; `pnpm typecheck` and `pnpm lint` pass.
- Manually check the attendance screen and export in a browser; check light and dark modes per `docs/UI_RULES.md`.

## Done so far

- `components/features/pace-workspace/pace-overview.tsx` still renders attendance/follow-up placeholders.
- `ui-source/pace group/attendance.tsx` uses seeded data and local week navigation; export loading/error feedback is prototype state.
- The domain docs leave attendance day/time/timezone as OD-009; the 2026-12-05 plan covers related persistence work.

## Left

- Block implementation on an explicit OD-009 decision.
- Reuse the attendance persistence contract from the 2026-12-05 plan; verify whether its implementation has landed before adding schema or services.
- Implement authorized read/export behavior and test policy boundaries after the decision.

## Next step

Ask for/record the OD-009 decision before writing attendance-window logic; then verify the 2026-12-05 plan's current implementation status.

## Decisions

- This plan does not choose an attendance day, time, timezone, or export format beyond what the requirements already decide.
- Reading completion alone is not proof of attendance.
