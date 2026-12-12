---
status: done
---

# 01 · Components Folder Cleanup & Docs Alignment

## Goal

Reorganize `components/` to remove duplicate generic folders (`common/`, `brand/`, `theme/`), eliminate `components/features/` and `components/tasks/`, group `components/admin/` into `shell/` + feature subfolders using kebab-case filenames, and align `docs/UI_RULES.md` and `docs/FOLDER_STRUCTURE.md`.

## Allowed files

- `app/**` (import updates only)
- `components/**`
- `docs/UI_RULES.md`
- `docs/FOLDER_STRUCTURE.md`
- `docs/plans/architecture/01-components-folder-cleanup.md`

## Done when

- [x] `components/common/`, `components/brand/`, `components/theme/`, `components/features/`, and `components/tasks/` are removed.
- [x] `components/shared/` holds cross-feature UI (`page-layout.tsx`, `rich-text-editor.tsx`, `rich-text/spoiler.ts`, `lotus.tsx`, `theme-provider.tsx`).
- [x] `components/admin/` is organized into `shell/` (with `sidebars/`), `batches/`, `catalog/`, `curriculum/`, `intake/`, `pace-groups/`, `telegram/` (with `telegram-card/`), and `users/`.
- [x] Moved files use kebab-case filenames.
- [x] Exhaustive stale-import `grep` returns 0 matches.
- [x] `pnpm typecheck`, `pnpm lint -- app/ components/`, `pnpm test`, and `pnpm build` are run and results recorded.
- [x] `docs/UI_RULES.md` and `docs/FOLDER_STRUCTURE.md` are updated to match the final tree.

## Verification

- Exhaustive stale-import `grep` — 0 matches.
- `pnpm typecheck` — passed (0 errors).
- `pnpm lint -- app/ components/` — passed (0 errors, 4 pre-existing unused-var warnings).
- `pnpm test` — 67 passed / 11 failed (713/748 tests passed, identical to baseline; 0 regressions).
- `pnpm build` — Next.js compiled and finished TypeScript in 2.3min; failed only at `/batches` prerender due to `ECONNREFUSED 127.0.0.1:5432` (PostgreSQL not running in this environment).

## Notes

- GitNexus CLI (`node .gitnexus/run.cjs`) attempts to fetch `gitnexus@latest` from npm, which is unavailable offline in this sandbox; callers were verified via exhaustive `grep` across `app/`, `components/`, `lib/`, `actions/`, and `tests/`.

## Progress

- **Done:** All component moves, import updates, verification runs, and documentation updates (`docs/UI_RULES.md`, `docs/FOLDER_STRUCTURE.md`) complete.
- **Left:** None.
- **Next step:** Ready for review/commit.
