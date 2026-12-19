# 06-admin-member-activity

role: writer  
status: partial  
epic: pace-group  
branch: task/pace-group-06-admin-member-activity

## Goal

Port the pace-admin member activity screen using real, authorized member data.
Keep member ownership separate from group duties and group-wide access.

## Inputs

- `ui-source/pace group/pace-workspace.members.tsx`
- `00-contract.md`
- Member-ownership decisions in `docs/plans/2026-12-05-gitnexus-plan-reflection-attendance-decay-member-assignment.md`
- `13-pace-admin-member-assignment.md`
- Existing pace-group overview and member progress/reflection services

## Allowed files

- `app/admin/g/[groupId]/members/page.tsx`
- `components/features/pace-group/members/`
- `lib/services/pace-admin/member-activity.ts`
- `tests/unit/pace-admin-member-activity.test.ts`

## Do NOT touch

- `components/admin/pace-groups/` or the mock volunteer panel.
- Attendance policy or attendance screen.
- Any action that changes member ownership without implementing the existing ownership contract.

## Done when

- The member list and detail dialog use authorized server data, with explicit empty, loading, and error states.
- Visibility follows the member-ownership contract; do not equate group duties with assignment of members.
- Search/filter, member details, and contact actions do not expose data outside the pace-admin's authorized scope.
- Focused service/UI tests pass; `pnpm typecheck` and `pnpm lint` pass.
- Manually check the roster and detail dialog in a browser; check light and dark modes per `docs/UI_RULES.md`.

## Done so far

- `components/features/pace-workspace/pace-overview.tsx` uses real group/member counts but does not provide the reference roster or member details.
- `ui-source/pace group/members.tsx` uses seeded members and local filtering/contact state; its member-detail dialog is prototype-only.
- Existing member progress/reflection paths exist, but no production pace-admin activity screen was verified.
- The 2026-12-05 plan explicitly separates member ownership from pace-admin duties.

## Left

- Implement the roster/detail screen against the approved ownership and access rules.
- Add service tests for inaccessible/unassigned members, empty rosters, and data failures.
- Do not show all group members to an individual pace-admin unless the existing ownership policy grants that visibility.

## Next step

Read the member-ownership section and current data model from the 2026-12-05 plan, then define the authorized read query before building the UI.

## Decisions

- `pace_admin_assignments` duty rows do not imply ownership of every member in the group.
- Contact and follow-up actions must not claim success unless a real supported action occurs.
