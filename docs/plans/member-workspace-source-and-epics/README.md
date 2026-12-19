# Member workspace source and epic package

This package contains every member-workspace-specific file found in the Lovable prototype, plus new planning documents for the Next.js member epic.

## Contents

- 11 member UI components under `src/components/member/`.
- 9 member routes under `src/routes/`.
- 4 member rules/store/question files under `src/lib/member/`.
- 2 related member activity files under `src/lib/curriculum/`.
- 11 new documents under `docs/plans/member-workspace/`: one epic, one contract, eight feature tasks, and one final review.

The 26 source files are copied unchanged and keep their original names and paths. No application source in the current project was modified.

## Important integration notes

This is a source bundle, not a runnable standalone app. Shared dependencies such as `components/ui/*`, `components/workspace/library`, `lib/curriculum/admin-store`, `lib/curriculum/workspace-rules`, and `lib/curriculum/workspace-store` remain in the host project and are not duplicated here. The routes use TanStack Router; follow the epic documents when porting them to the Next.js App Router structure.

The prototype uses seeded local data. Do not treat its sample member, books, reflections, exam questions, dates, move requests, or Telegram previews as production data.

## Source file manifest

- `src/components/member/book-detail.tsx`
- `src/components/member/exam.tsx`
- `src/components/member/group.tsx`
- `src/components/member/library.tsx`
- `src/components/member/overview.tsx`
- `src/components/member/progress.tsx`
- `src/components/member/reflection-editor.tsx`
- `src/components/member/reflections.tsx`
- `src/components/member/shared.tsx`
- `src/components/member/shell.tsx`
- `src/components/member/today.tsx`
- `src/lib/curriculum/member-activity.test.ts`
- `src/lib/curriculum/member-activity.ts`
- `src/lib/member/questions.ts`
- `src/lib/member/rules.test.ts`
- `src/lib/member/rules.ts`
- `src/lib/member/store.tsx`
- `src/routes/member-workspace.books.$bookId.tsx`
- `src/routes/member-workspace.books.$bookId_.exam.tsx`
- `src/routes/member-workspace.books.index.tsx`
- `src/routes/member-workspace.group.tsx`
- `src/routes/member-workspace.index.tsx`
- `src/routes/member-workspace.progress.tsx`
- `src/routes/member-workspace.reflections.tsx`
- `src/routes/member-workspace.today.tsx`
- `src/routes/member-workspace.tsx`
