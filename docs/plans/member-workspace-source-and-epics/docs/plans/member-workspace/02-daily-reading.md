# 02 — Daily reading and completion parity

## Status

Partial — the production member home and task-completion path are already data-backed.

## Goal

Preserve the working daily completion flow and port only confirmed presentation or state gaps from the prototype.

## Reference files

- `src/routes/member-workspace.today.tsx`
- `src/components/member/today.tsx`
- `src/components/member/reflection-editor.tsx`

## Scope

- Display the actual assigned book, step, English/Amharic page ranges, task content, and pace-admin attribution.
- Keep read completion tied to the active member and active group task.
- Show completed, empty, not-yet-assigned, and error states.
- Offer reflection writing as a separate action after or alongside reading.

## Out of scope

Task authoring, scheduling, Telegram publishing, and replacing the production completion service with `markRead()` from the sample store.

## Acceptance criteria

- Completion persists through the existing production path.
- Reopening the page shows the real completion state.
- A member cannot complete a task for another member or group.
- No fixed prototype date or page range is used.
