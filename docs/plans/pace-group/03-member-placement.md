# 03-member-placement

role: writer  
status: partial  
epic: pace-group  
branch: task/pace-group-03-member-placement

## Goal

Expose the existing member move-request workflow to members and preserve admin placement invariants.
Keep each move transactional and retain membership, progress, and audit history.

## Inputs

- `ui-source/pace group/pace-workspace.members.tsx` (roster reference only)
- `00-contract.md`, `02-group-admin-configuration.md`
- Existing `placement.ts` services/actions and the batch placement UI

## Allowed files

- `actions/placement.ts`
- `app/(member)/me/page.tsx`
- `components/features/pace-group/membership/`
- `tests/unit/placement-actions.test.ts`
- `tests/unit/pace-group-member-request.test.tsx`

## Do NOT touch

- `lib/services/pace-groups/placement.ts` unless a specific requirement gap is proved; its transactional operations already exist.
- Schema or history/progress retention semantics.
- Pace-admin volunteer requests or group-feed posts.

## Done when

- Members can request a move for their own active batch membership and see a clear pending/result state.
- Admin placement/move/bulk/move-review actions enforce role before parsing and retain batch access checks.
- Move approval remains atomic, closes the old active membership, creates the new one, and records exactly one audit row.
- Focused placement tests pass; `pnpm typecheck` and `pnpm lint` pass.
- Manually check member request and admin review in a browser; check light and dark modes per `docs/UI_RULES.md`.

## Done so far

- `lib/services/pace-groups/placement.ts`: assignment, direct move, bulk assignment, move request, approve/reject, and history services exist with transaction and audit invariants.
- `actions/placement.ts`: corresponding server actions exist; admin actions currently parse before role enforcement.
- Batch-admin placement and move-review UI is already present.
- No member-facing move-request UI was found; `createMoveRequestAction` exists.

## Left

- Add a member entry point and request form using the existing action.
- Enforce admin role before parsing on admin mutation actions; retain the self-request path's session/ownership checks.
- Confirm pending, rejected, and already-placed states are explicit and accessible.

## Next step

Inspect the existing member-home state and placement action tests, then add a self-service move-request entry point without altering placement service transactions.

## Decisions

- One active pace group per member per batch; no direct reassignment by deleting history.
- Preserve daily progress, reflections, attendance, and historical membership records on moves.
