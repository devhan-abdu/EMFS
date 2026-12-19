# 07 — Member group feed

## Status

Todo; corresponds to pace-group task `12-member-group-feed`.

## Goal

Implement the confirmed member group feed and reuse the reflection visibility contract.

## Reference files

- `src/routes/member-workspace.group.tsx`
- `src/components/member/group.tsx`
- `src/components/member/shared.tsx`

## Current reference contents

The prototype shows group totals, live review sessions, and move requests, but it does not contain a real post feed. These are sample panels and must not be described as an implemented feed.

## Scope

- Define feed post types, audience, ordering, pagination, empty states, and moderation/authorization.
- Show only content the signed-in member may access.
- Reuse public reflection data only where the reflection contract permits it.
- Keep private reflections and internal admin assignment data out of the feed.

## Dependencies

Member placement and the reflection contract must be available first. Telegram delivery is not implied by a public feed post.

## Acceptance criteria

- Feed access is restricted to the correct active group membership.
- Pagination and empty/error states are tested.
- Private reflection text never appears.
- No sample review session is presented as a real scheduled event without production data.
