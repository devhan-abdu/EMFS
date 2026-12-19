# 08 — Persistent member move requests

## Status

Partial; the prototype saves requests only in local React state.

## Goal

Allow a member to request a pace-group move without changing membership immediately.

## Reference files

- `src/components/member/group.tsx`
- `src/lib/member/store.tsx`

## Scope

- Submit preferred group, optional pace preference, and reason through the production placement flow.
- Show pending request status and prevent misleading duplicate requests.
- Preserve current membership until an admin approves and performs the move.
- Preserve prior membership and progress history after a move.
- Support custom pace preferences, including values not shown in the existing group list.

## Dependencies

Pace-group configuration and member placement tasks own the admin review and move execution.

## Acceptance criteria

- Requests persist and are visible to the authorized member and batch admin.
- Submitting a request does not change the active group.
- Moves retain historical membership and progress.
- Validation, authorization, pending, success, and error states are tested.
