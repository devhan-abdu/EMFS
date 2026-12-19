# 99-review

role: reviewer  
status: todo  
epic: pace-group  
branch: task/pace-group-99-review

## Goal

Review the completed pace-group epic without editing implementation files.
Check the final diff against repository rules, task acceptance criteria, and detected graph changes.

## Inputs

- All `docs/plans/pace-group/` task files
- `AGENTS.md`, `docs/DEVELOPMENT_RULES.md`, `docs/FOLDER_STRUCTURE.md`, and `docs/UI_RULES.md`
- The final implementation diff and GitNexus `detect_changes` output

## Allowed files

- None. Read-only review.

## Do NOT touch

- Any code, schema, tests, migration, plan/task files, or `ui-source/`.
- Do not commit or make corrective edits; report findings for a writer task.

## Done when

- Every task's Done-when items, permission rules, and shared decisions are checked against the final diff.
- `pnpm typecheck` and `pnpm lint` results are confirmed from the implementation session; failures are reported, not waived.
- At least one manual browser workflow is confirmed, and every changed UI has a light/dark check per `docs/UI_RULES.md`.
- Run GitNexus `detect_changes({scope: "all"})` once; rerun if `partial` or `truncated`; report high/critical risk.
- Findings are prioritized with exact file/symbol links; no source is changed by the reviewer.

## Done so far

- This review task is defined as read-only; implementation has not yet been reviewed.

## Left

- Review only after all implementation tasks are complete.
- Report any missing validation, UI state, permission guard, or unfulfilled Done-when item.

## Next step

After all tasks are complete, inspect the final diff and task checklists, then run the required graph-change review.

## Decisions

- Review does not mark unverified work complete.
- Changes requested by review return to the owning writer task; reviewer remains read-only.
