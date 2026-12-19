# 06 — Database-backed member reading progress

## Status

Partial; corresponds to pace-group task `11-member-reading-progress`.

## Goal

Replace prototype progress totals and chart points with real member and group data.

## Reference files

- `src/routes/member-workspace.progress.tsx`
- `src/components/member/progress.tsx`
- `src/components/member/overview.tsx`
- `src/lib/curriculum/member-activity.ts`
- `src/lib/curriculum/member-activity.test.ts`

## Scope

- Derive current-book percent, pages read, readings remaining, completed books, and streaks from production task completion.
- Derive group averages from eligible active members without exposing private reflections.
- Show weekly reflection attendance using the approved policy.
- Preserve the distinction between reading recognition and attendance.
- Handle members with no completions, no group, or no current book.

## Acceptance criteria

- No hard-coded chart series, percentages, week rows, or streak totals remain.
- Group comparison uses an explicit, tested aggregation rule.
- Future reading days are excluded where required by the approved attendance policy.
- Progress remains responsive and readable on small screens.
