# 01-fixed-starting-book

role: writer  
status: partial  
epic: pace-group  
branch: task/pace-group-01-fixed-starting-book

## Goal

Persist catalog slot 1 as each group's immutable starting book, separate from current progress.
Show the fixed start distinctly without changing current task resolution or existing progress.

## Inputs

- `ui-source/pace group/pace-workspace.books.index.tsx` and `pace-workspace.books.$bookId.tsx`
- `00-contract.md`
- Existing `createPaceGroupInTransaction` service; existing catalog slot/book joins
- Existing fixed-start decisions in the 2026-12-04 plan

## Allowed files

- `db/schema/pace-groups.ts`
- `db/migrations/<generated migration only>`
- `lib/services/pace-groups/pace-group.ts`
- `components/admin/pace-groups/pace-group-card.tsx`
- `components/admin/pace-groups/pace-group-form-dialog.tsx`
- `components/admin/pace-groups/types.ts`
- `tests/unit/pace-group.test.ts`
- `tests/unit/pace-group-validation.test.ts`

## Do NOT touch

- `activeCatalogSlotId` semantics, task rows, daily progress, imports, or seed scripts.
- Any prototype files in `ui-source/`.
- Existing dirty test hunks except to integrate the expected starting-slot behavior.

## Done when

- Existing groups, including archived groups, are backfilled to catalog slot 1 via a generated migration; fail explicitly if slot 1/book is unavailable.
- New groups persist slot 1 in `startingCatalogSlotId` and initialize `activeCatalogSlotId` independently; ordinary updates cannot change the start.
- Group cards show starting and current books separately, with the start read-only.
- Focused pace-group tests pass; `pnpm typecheck` and `pnpm lint` pass.
- Manually check group creation and group cards in a browser; check light and dark modes per `docs/UI_RULES.md`.

## Done so far

- `lib/services/pace-groups/pace-group.ts` initializes only `activeCatalogSlotId` from slot 1.
- `db/schema/pace-groups.ts` currently has no `startingCatalogSlotId`.
- `components/admin/pace-groups/pace-group-form-dialog.tsx` has fixed-slot copy in the dirty worktree.
- `tests/unit/pace-group.test.ts` in the dirty worktree asserts a start-slot property that current schema/service do not supply.
- The 2026-12-04 plan records the required backfill, failure conditions, and invariants; do not re-decide them.

## Left

- Add the immutable FK and generated migration; persist it at creation.
- Keep the current pointer and all task/progress rows unchanged during backfill.
- Render the starting book as a read-only value distinct from the current book.
- Reconcile the existing dirty test against the actual schema/service.

## Next step

Inspect `git status` and the existing schema/test hunks, then generate the migration using the repository's Drizzle workflow.

## Decisions

- Slot 1 is the fixed start for existing and new groups; no user-selectable start-book control.
- `activeCatalogSlotId` remains the current book pointer and may advance independently.
- Perform this task before task 02, which also touches `lib/services/pace-groups/pace-group.ts`.
