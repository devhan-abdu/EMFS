# 05 — Confirm and implement book exams

## Status

Blocked pending requirement confirmation.

## Goal

Decide whether end-of-book exams are required before porting the sample exam experience.

## Reference files

- `src/routes/member-workspace.books.$bookId_.exam.tsx`
- `src/components/member/exam.tsx`
- `src/lib/member/questions.ts`
- `src/lib/member/rules.ts`
- `src/lib/curriculum/member-activity.ts`

## Why this is blocked

The pace-group epic explicitly leaves prototype-only book-check/question-bank behavior out of scope unless a requirement is confirmed. The included questions and scores are samples, not a confirmed assessment system.

## If approved

Define question ownership, attempt rules, pass mark, retakes, result visibility, mark weighting, and authorization before schema or UI work. Add focused scoring tests and persistence tests.

## Until approved

Do not add a production exam route, sample questions, official scores, or exam-based marks.
