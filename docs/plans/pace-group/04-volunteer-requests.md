# 04-volunteer-requests

role: writer  
status: partial  
epic: pace-group  
branch: task/pace-group-04-volunteer-requests

## Goal

Replace the batch volunteer approval stub with a persisted request and assignment flow.
Keep approval scoped to a batch/group and create real pace-admin assignments only after validation.

## Inputs

- Requirements for pace-admin volunteers and assignment duties
- `00-contract.md`, `02-group-admin-configuration.md`
- Existing volunteer route and pace-admin assignment service

## Allowed files

- `db/schema/pace-admin-volunteer-requests.ts`
- `db/migrations/<generated migration only>`
- `lib/services/pace-admin/volunteer-requests.ts`
- `actions/pace-admin/volunteer-requests.ts`
- `app/admin/b/[batchId]/volunteers/page.tsx`
- `components/features/pace-group/volunteers/`
- `tests/unit/pace-admin-volunteer-requests.test.ts`

## Do NOT touch

- `components/admin/pace-groups/` (task 01 ownership); build the replacement in the feature folder.
- Group CRUD, placement, or daily-task delivery.
- Existing user-owned work outside the listed files.

## Done when

- Volunteer requests have explicit persisted lifecycle states and batch/group scope; approval/rejection is transactional and cannot produce success without persistence.
- Approval creates the selected duty assignment through the existing assignment service; duplicate or invalid requests return explicit errors.
- Empty, pending, approved, rejected, and failure states use real data and do not imply that mock rows are approvals.
- Focused service/action tests pass; `pnpm typecheck` and `pnpm lint` pass.
- Manually check request review in a browser; check light and dark modes per `docs/UI_RULES.md`.

## Done so far

- `components/admin/pace-groups/volunteer-requests-panel.tsx` displays mock volunteers.
- `actions/batch-settings.ts` exposes `updateVolunteerRequestStatusAction`; current behavior is not backed by persistent volunteer-request records.
- `app/admin/b/[batchId]/volunteers/page.tsx` renders the panel.
- `db/schema/pace-admin-assignments.ts` and `lib/services/pace-groups/pace-admin-assignment.ts` provide the real destination assignment model/service.

## Left

- Decide/persist the request lifecycle and connect approval to the existing assignment service.
- Replace the live route with the feature-folder component; the old mock panel becomes unused and must not remain the live path.
- Add authorization-before-parse and tests for invalid/duplicate decisions.

## Next step

Read the current volunteer action and assignment-service input types, then define the smallest request record that supports the documented approval flow.

## Decisions

- Do not treat the current success-shaped action response as proof of approval.
- Reuse `pace_admin_assignments` for approved duties; do not create a second assignment model.
