# 00 — Member workspace contract

## Status

Done — reference contract for the member epic.

## Existing routes

| Prototype route                        | Purpose                         | Production direction                              |
| -------------------------------------- | ------------------------------- | ------------------------------------------------- |
| `/member-workspace`                    | Shell and overview              | `app/(member)/layout.tsx` and existing `/me` home |
| `/member-workspace/today`              | Daily reading and read mark     | Existing member task-completion flow              |
| `/member-workspace/books`              | Personal library                | Member library route if confirmed                 |
| `/member-workspace/books/:bookId`      | Book details and journal        | Member book-detail route if confirmed             |
| `/member-workspace/books/:bookId/exam` | Sample book exam                | Do not add until task 05 is approved              |
| `/member-workspace/reflections`        | Personal reflections            | `app/(member)/me/reflections/`                    |
| `/member-workspace/progress`           | Reading progress                | `app/(member)/me/progress/`                       |
| `/member-workspace/group`              | Group summary and move requests | Member group/feed route                           |

## Data contract

Production screens must derive data from the signed-in member, active batch membership, active pace-group membership, assigned book/task progress, reflections, and approved attendance records. The prototype's `MemberProvider`, `memberBooks`, `memberQuestions`, fixed dates, and hard-coded totals must not become production sources of truth.

## Ownership boundaries

- Member UI belongs in `components/member/`.
- Routes belong in `app/(member)/`.
- Business rules and queries belong in feature-based services such as `lib/services/progress/` and `lib/services/pace-groups/`.
- Server actions stay thin and use shared validation and authorization.
- Group placement, pace-admin assignment, and task authoring remain admin workflows; this epic consumes their results.

## Non-negotiable behavior

- A member sees only their own private reflections and progress.
- Public reflection visibility does not imply automatic Telegram delivery.
- A read mark alone does not count as reflection attendance.
- A move request does not immediately change the member's group.
- Sample exam scores are not official marks.
