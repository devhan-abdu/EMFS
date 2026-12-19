# 12-member-group-feed

role: writer  
status: todo  
epic: pace-group  
branch: task/pace-group-12-member-group-feed

## Goal

Implement the member-facing group feed required by the pace-group domain.
Reuse the reflection contract and active-membership rules instead of duplicating them.

## Inputs

- `docs/domain/reflections.md` and the member group-feed requirements
- `00-contract.md`, `03-member-placement.md`
- `docs/plans/2026-12-05-gitnexus-plan-reflection-attendance-decay-member-assignment.md`
- Existing reflection, membership, and authorization services

## Allowed files

- `db/schema/pace-group-feed.ts`
- `db/migrations/<generated migration only>`
- `actions/pace-group/feed.ts`
- `lib/services/pace-groups/feed.ts`
- `app/(member)/groups/`
- `components/features/pace-group/feed/`
- `tests/unit/pace-group-feed.test.ts`

## Do NOT touch

- `ui-source/`.
- Attendance timing policy (OD-009), member ownership, or daily-progress semantics.
- Existing reflection schema/service without first verifying the 2026-12-05 plan's implementation and reuse path.

## Done when

- Authorized members can read the group feed and only active group members can create permitted posts/reactions.
- Feed writes, validation, and ownership checks are persisted and transactional where needed; failed writes are reported explicitly.
- Empty/loading/error states and unauthorized/non-member behavior are covered without mock rows.
- Focused service/action/UI tests pass; `pnpm typecheck` and `pnpm lint` pass.
- Manually check member feed and post/reaction flow in a browser; check light and dark modes per `docs/UI_RULES.md`.

## Done so far

- `lib/services/pace-groups/placement.ts` supplies active membership checks and move history.
- The 2026-12-05 plan covers reflection and member-ownership boundaries.
- No production member group-feed page or persisted group-post/reaction flow was verified.
- `ui-source/pace group/` does not include a member group-feed screen; this capability comes from domain requirements, not the Lovable prototype.

## Left

- Verify the exact feed/post/reaction requirements and reflection-service overlap before schema design.
- Implement the smallest persistent feed capability required by the domain; do not copy extra prototype interactions.
- Add member authorization and cross-group isolation tests.

## Next step

Read the group-feed requirements and check whether the 2026-12-05 reflection schema/services have landed; only then define new persistence needs.

## Decisions

- An active pace-group membership is required for member write actions.
- Reuse existing reflection/member-ownership decisions; do not infer feed visibility or attendance timing.
