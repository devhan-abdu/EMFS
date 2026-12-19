# 05-daily-task-delivery

role: writer  
status: done  
epic: pace-group  
branch: task/pace-group-05-daily-task-delivery

## Goal

Preserve the Telegram completion pipeline and support explicit, one-task-at-a-time
publishing from the Pace Admin Tasks page. Automatic scheduled task delivery is
out of scope for the current sprint.

## Inputs

- `ui-source/pace group/pace-workspace.compose.tsx` and `pace-workspace.history.tsx`
- `00-contract.md`
- Existing task roadmap, delivery service, and Telegram completion handler

## Allowed files

- None for implementation; all code cited below already exists.

## Do NOT touch

- Telegram Done callback unless a separate verified defect is raised.
- Existing task authoring/access decisions from the 2026-12-04 plan.
- Any prototype files in `ui-source/`.

## Done when

- The admin's Publish action dispatches only the selected prepared task, with bounded retries, lease recovery, explicit failure reporting, and publish-after-send behavior.
- Telegram Done remains constrained to the delivered message in the active pace-group topic and records the member's progress.
- Existing focused tests pass; implementation tasks pass `pnpm typecheck` and `pnpm lint`.
- Manually check the real group task workflow in a browser; check light and dark modes per `docs/UI_RULES.md`.

## Done so far

- `lib/services/telegram/task-delivery.ts`: claims an explicitly requested task transactionally, limits attempts, sends to the active pace-group topic, and records publication only after Telegram accepts the send.
- `actions/task-roadmap.ts`: saves task edits to the database and invokes immediate delivery only from the explicit Publish action.
- `lib/services/telegram/task-completion.ts`: validates task, sent message/chat, pace-group topic, active Telegram chat, published status, and member identity before calling daily progress.
- `lib/telegram/handlers/task-completion.ts`: handles valid Done callbacks and reports domain/unexpected errors.
- `components/admin/curriculum-task-roadmap.tsx` and `lib/services/curriculum/task-roadmap.ts`: real task authoring/delivery management surface and data path.
- `tests/telegram-task-delivery-service.test.ts`, `tests/unit/task-action-authorization.test.ts`, and `tests/telegram-task-completion-handler.test.ts` cover delivery, action authorization, and callback behavior.

## Left

- No implementation is assigned here. Manual browser verification remains outstanding.
- Porting exact prototype preview/history UI is tracked separately; it must reuse this pipeline.

## Next step

Skip this task during implementation unless a focused regression is found; proceed to task 06 or another incomplete capability.

## Decisions

- Delivery errors remain explicit; do not mark a task published before Telegram accepts it.
- The member completion callback remains limited to the original active group topic/message and active member.
