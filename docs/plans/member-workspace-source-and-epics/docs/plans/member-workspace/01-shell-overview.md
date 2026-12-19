# 01 — Member shell and overview parity

## Status

Partial.

## Goal

Provide a clean member shell and overview while preserving the production member home that already exists.

## Reference files

- `src/routes/member-workspace.tsx`
- `src/routes/member-workspace.index.tsx`
- `src/components/member/shell.tsx`
- `src/components/member/overview.tsx`
- `src/components/member/shared.tsx`

## Scope

- Map desktop sidebar and mobile bottom navigation to the production member layout.
- Show current book, current task, reading progress, weekly reflection state, and book shortcuts from production data.
- Preserve useful empty states and avoid hard-coded batch names, dates, streaks, totals, review sessions, and member identity.
- Keep navigation labels and destinations consistent with the production route map.

## Out of scope

Rebuilding the already data-backed member home or introducing another parallel member state store.

## Acceptance criteria

- The signed-in member sees only their actual batch/group and reading data.
- Desktop, iPad, and phone navigation have no clipping or duplicate headers.
- Loading, empty, and fetch-error states are explicit.
- No sample totals or fixed dates appear in production.
