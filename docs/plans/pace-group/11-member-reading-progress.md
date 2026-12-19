# 11-member-reading-progress

role: writer  
status: partial  
epic: pace-group  
branch: task/pace-group-11-member-reading-progress

## Goal

Replace placeholder statistics on the member progress page with real member-specific data.
Preserve the already data-backed member home and daily task completion flow.

## Inputs

- `ui-source/pace group/member-activity.ts` and `schedule.ts` (read-only context only)
- `00-contract.md`, `05-daily-task-delivery.md`
- Existing member home, daily progress, reflection, and attendance services

## Allowed files

- `app/(member)/me/progress/page.tsx`
- `lib/services/member/get-member-progress.ts`
- `tests/unit/member-progress.test.ts`

## Do NOT touch

- `app/(member)/me/page.tsx` unless a separately approved follow-up requires it.
- Member placement, the task completion endpoint, or group-feed posts.
- Hardcoded fallback statistics that make missing data look successful.

## Done when

- The progress page shows only the signed-in member's persisted page, reflection, streak, and attendance data.
- No-data/unavailable states are explicit; no prototype sample values remain.
- Existing `/me` reading task, schedule states, and completion behavior remain unchanged.
- Focused service/page tests pass; `pnpm typecheck` and `pnpm lint` pass.
- Manually check the progress page in a browser; check light and dark modes per `docs/UI_RULES.md`.

## Done so far

- `app/(member)/me/page.tsx` and `lib/services/member/get-member-home-state.ts` provide real today's task and schedule states.
- `components/member/today-task-complete-button.tsx` uses the real daily-progress action.
- `app/(member)/me/progress/page.tsx` uses local hardcoded member stats, today's reading, and recent-day log.
- Related reflection/attendance data work is tracked in the 2026-12-05 plan; verify its landed state before querying.

## Left

- Replace `memberStats`, `todayReading`, and `readingLog` placeholders with member-scoped services.
- Reuse existing reflection/attendance contracts and avoid treating missing data as zero.
- Test unauthorized member IDs and users without active placement.

## Next step

Inspect the current daily-progress/member-home and reflection service signatures, then define the member-only progress read model.

## Decisions

- Keep the working `/me` today-task flow untouched.
- Display attendance only from its approved persisted policy/data, not from task completion.
