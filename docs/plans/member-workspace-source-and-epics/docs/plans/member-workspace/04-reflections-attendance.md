# 04 — Persistent reflections and attendance

## Status

Partial; local sample state in the reference files.

## Goal

Persist personal and weekly reflections with clear privacy and attendance behavior.

## Reference files

- `src/routes/member-workspace.reflections.tsx`
- `src/components/member/reflection-editor.tsx`
- `src/components/member/reflections.tsx`
- `src/components/member/shared.tsx`
- `src/lib/member/rules.ts`
- `src/lib/member/rules.test.ts`

## Scope

- Save and list the signed-in member's reflections through authorized production services.
- Support private/public visibility without leaking private text to the group feed or admins.
- Record weekly reflection attendance using the approved reflection/attendance contract.
- Keep read-mark recognition separate from reflection attendance.
- Keep Telegram report copying explicit; do not imply automatic posting or scheduling.

## Dependencies

The exact attendance day/time/timezone policy remains OD-009 and must not be inferred.

## Acceptance criteria

- Reflection CRUD is authorized and persistent.
- Private reflections remain private in every query and view.
- Weekly attendance is derived from the approved rule and tested.
- Public sharing state is truthful when Telegram is unavailable.
