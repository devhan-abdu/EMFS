# 08-group-reading-map

role: writer  
status: partial  
epic: pace-group  
branch: task/pace-group-08-group-reading-map

## Goal

Show the group’s real current book and published reading progression.
Reuse the fixed-start/current-book distinction and existing task data.

## Inputs

- `ui-source/pace group/pace-workspace.books.index.tsx`
- `ui-source/pace group/pace-workspace.books.$bookId.tsx`
- `00-contract.md`, `01-fixed-starting-book.md`, `05-daily-task-delivery.md`
- Existing book, catalog-slot, and group-task read services

## Allowed files

- `app/admin/g/[groupId]/books/page.tsx`
- `app/admin/g/[groupId]/books/[bookId]/page.tsx`
- `components/features/pace-group/books/`
- `lib/services/pace-admin/group-reading-map.ts`
- `tests/unit/group-reading-map.test.ts`

## Do NOT touch

- Global catalog create/edit/delete workflows.
- Task authoring, current-book advancement, or fixed-start schema.
- Prototype-only catalog/question-bank behavior.

## Done when

- The group book view reads starting and current books distinctly and shows only actual published progress.
- Book detail, missing-book, empty progression, and query failure states are explicit.
- Access is scoped to the requested group; a URL book id cannot expose another group's data.
- Focused service/UI tests pass; `pnpm typecheck` and `pnpm lint` pass.
- Manually check group book and reading map in a browser; check light and dark modes per `docs/UI_RULES.md`.

## Done so far

- `db/schema/pace-groups.ts` has a current `activeCatalogSlotId`; fixed starting slot is tracked by task 01.
- `components/admin/curriculum-task-roadmap.tsx` and task services already handle real group task ranges.
- `ui-source/pace group/library.tsx` and `pace-workspace.books.$bookId.tsx` are catalog-backed only by prototype local state; global real catalog screens are not a group-scoped reading map.
- No production group book-detail/reading-map route was verified.

## Left

- Add a read-only group-scoped book/progression route and real query.
- Keep catalog management and the prototype book-check question bank out of this task.

## Next step

Verify task 01 has landed, then trace the existing catalog/task query helpers and implement one group-scoped read model.

## Decisions

- Starting book is immutable; current book/progression can advance.
- Display published progress, not draft tasks as completed reading.
