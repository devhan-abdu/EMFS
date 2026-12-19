# 03 — Member library and book journal

## Status

Partial; prototype UI only.

## Goal

Show the member's actual reading library, per-book progress, reflections, and confirmed achievements.

## Reference files

- `src/routes/member-workspace.books.index.tsx`
- `src/routes/member-workspace.books.$bookId.tsx`
- `src/components/member/library.tsx`
- `src/components/member/book-detail.tsx`
- `src/components/member/shared.tsx`

## Scope

- Search and filter the member's own books.
- Derive pages read, completion, reflection counts, and exam state from production records.
- Show a missing-book/not-in-library state without exposing another member's records.
- Reuse the production catalog cover component rather than importing the prototype admin workspace.

## Acceptance criteria

- All totals come from production data.
- Filters have useful no-result states.
- Book detail links and reflection links work on phone, iPad, and desktop.
- Exam UI remains hidden unless task 05 is approved.
