# Member workspace epic

## Role / feature

Member reading workspace: overview, daily reading, library, reflections, progress, exams, group information, and move requests.

## Goal

Port the useful member experience to the Next.js application and replace prototype-only state with production data where a requirement is confirmed. Preserve working member home and daily task-completion flows rather than rebuilding them.

## Source package

This archive contains 26 existing source files with their original paths and names unchanged. It also contains this new plan set. The source screens currently use seeded React state and sample dates; they are reference UI, not production persistence.

## Tasks

| id                         | title                                 | status  | depends on                                  | primary reference files                                                           |
| -------------------------- | ------------------------------------- | ------- | ------------------------------------------- | --------------------------------------------------------------------------------- |
| 00-contract                | Member workspace contract             | done    | —                                           | `00-contract.md`                                                                  |
| 01-shell-overview          | Member shell and overview parity      | partial | 00-contract                                 | `member-workspace.tsx`, `member-workspace.index.tsx`, `shell.tsx`, `overview.tsx` |
| 02-daily-reading           | Daily reading and completion parity   | partial | 00-contract                                 | `member-workspace.today.tsx`, `today.tsx`                                         |
| 03-library-book-journal    | Member library and book journal       | partial | 00-contract, 02-daily-reading               | `library.tsx`, `book-detail.tsx`, book routes                                     |
| 04-reflections-attendance  | Persistent reflections and attendance | partial | 00-contract; reflection/attendance policy   | `reflection-editor.tsx`, `reflections.tsx`, `rules.ts`                            |
| 05-book-exams              | Confirm and implement book exams      | blocked | Requirement confirmation                    | `exam.tsx`, `questions.ts`, exam route                                            |
| 06-member-reading-progress | Database-backed member progress       | partial | 02-daily-reading, 04-reflections-attendance | `progress.tsx`, `member-activity.ts`                                              |
| 07-member-group-feed       | Member group feed                     | todo    | Pace-group placement; reflection contract   | `group.tsx`, `shared.tsx`                                                         |
| 08-member-move-requests    | Persistent member move requests       | partial | Pace-group placement and configuration      | `group.tsx`, `store.tsx`                                                          |
| 99-review                  | Final member workspace review         | todo    | All confirmed implementation tasks          | Read-only                                                                         |

## Shared decisions

- Keep the member shell, daily task page, and reflection editor as separate concerns.
- Private reflections must remain private; public sharing and scheduling must not be presented as delivered until Telegram is connected.
- Reading recognition and reflection attendance are separate concepts.
- A member's group move must preserve prior membership and progress history.
- Do not infer attendance timing; the exact attendance day, time, and timezone remain subject to the unresolved OD-009 policy.
- Book-check/question-bank behavior is not confirmed as required. Task 05 must not start until that requirement is approved.
- The production member home and task-completion path are already data-backed according to the pace-group epic; extend them rather than replacing them with this prototype store.

## Target structure

Use the uploaded Next.js folder contract: member routes under `app/(member)/`, member UI under `components/member/`, thin server actions under `actions/`, and business logic in feature-based `lib/services/` folders. Do not create role-based folders inside `actions/` or `lib/services/`.

## Verification

Each implementation task requires its focused tests, responsive checks on phone/iPad/desktop, loading/empty/error states where production data is used, and confirmation that no sample state is presented as saved production data.
