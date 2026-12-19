# XX-complete-daily-task-flow

role: engineer
status: in-progress
branch: task/pace-group-XX-complete-daily-task-flow

epic: pace-group

---

## Goal

Implement the daily task flow for the Pace Admin Workspace through one service that detects whether a step exists. Missing steps create a global bank task automatically; existing steps prefill for reuse and support pace-group overrides or explicit global versioning. Saving/editing is database-only; Pace Admins explicitly publish one prepared task at a time to Telegram.

## Inputs

- This task description
- Reference files:
  - `components/admin/curriculum-task-roadmap.tsx`
  - `app/admin/g/[groupId]/task/page.tsx`
  - `app/admin/g/[groupId]/page.tsx`
  - `app/admin/g/[groupId]/layout.tsx`
  - `components/admin/sidebars/GroupSidebar.tsx`
  - `components/features/pace-workspace/pace-overview.tsx`
  - `lib/curriculum/task-engine.ts`
  - `lib/auth/authorize.ts`
  - `lib/services/curriculum/task-roadmap.ts`
  - `actions/task-roadmap.ts`
  - `actions/curriculum-task.ts`
  - `lib/services/curriculum/task-roadmap.ts`

## Allowed files

- All reference files listed above
- `components/tasks/CreateTaskTrigger.tsx`
- `components/tasks/TaskStepList.tsx`
- `components/tasks/TaskStepEditor.tsx`
- New route pages under `app/admin/g/[groupId]/task/`,
  `app/admin/g/[groupId]/members/`, `app/admin/g/[groupId]/attendance/`, and
  `app/admin/g/[groupId]/progress/`
- `app/admin/g/[groupId]/[workspaceTab]/page.tsx`, to remove after extracting
  its content to the static route pages
- `lib/curriculum/workspace-rules.ts`, only if it remains after the sidebar
  navigation becomes explicit
- `tests/unit/task-action-authorization.test.ts`
- `tests/unit/pace-workspace-domain.test.ts`
- `tests/unit/admin-authorization-and-isolation.test.ts`
- `tests/task-roadmap-service.test.ts`
- This task file, to maintain its Done / Left / Next step status
- Any new task-flow components under `components/admin/` or
  `components/features/pace-workspace/`, curriculum helpers under
  `lib/curriculum/`, and focused tests under `tests/`
- `components/admin/pace-task-step-action-form.tsx`

## Blocked

- Keep Telegram delivery and completion constrained to the existing validated pathway in `05-daily-task-delivery.md`; this sprint does not use scheduled delivery.
- Do not edit prototype files in `ui-source/`
- Do not hardcode colors (use theme tokens from `app/globals.css`)

## Step-by-Step Implementation

### 1. Book Task List View

- Add a Book Task Schedule tab/view to the daily task interface.
- Show book context (title, total pages, pace tier, total steps).
- Render all steps with: step number, page range, bank status, group task status, and edit/override actions.
- Badge pioneer/follower status.

### 2. Prepare and Publish

- Saving a task creates or updates the database record only.
- Today’s prepared task shows Edit and Publish actions.
- Publish sends only that prepared task to its mapped Telegram topic; no task is automatically scheduled or published.

### 3. Editor Flow (Pioneer vs Follower Override)

- In `composer.tsx`, show pioneer banner and authoring flow if no bank entry exists.
- If bank entry exists, pre-fill and show bank banner, with customize/reset options.
- Real-time Telegram preview as admin types or toggles versions.
- Step switcher inside composer.

### 4. Quick Accessibility & Navigation

- In `pace-overview.tsx`, surface today's task status and provide 1-click CTA for review/publish or pioneer authoring.
- Ensure direct navigation to today's task works on mobile/desktop.

## Done when

- Both pioneer and follower flows work as described.
- Editing and overrides save only to the database; publishing sends one prepared task at a time.
- Accessibility from overview is frictionless.
- All acceptance criteria in the task description are met.
- `detect_changes` passes; status set to done; committed with task ID.

## Done

- [x] Reconcile task file paths and allowed files with the current repository
- [x] Keep group navigation in the shared flat sidebar and make the Tasks
      destination surface today's task
- [x] Use resource-scoped group authorization for the task page, and central
      admin-role gating in `lib/auth/authorize.ts` for task actions while
      retaining group-scoped authorization for each mutation
- [x] Replace the dynamic group tab route with separate Tasks, Members,
      Attendance, and Progress pages; move task workspace reads into the
      curriculum service and list explicit sidebar routes
- [x] Center the group Tasks page on today’s task, with a rich-editor entry
      point for a missing task, direct editing for an editable prepared task,
      and a collapsed all-book-tasks list
- [x] Allow the rich editor to prefill a bank step and upload or replace its
      image when creating or editing a pace-group task
- [x] Keep the task workspace UI focused on rendering, submit task edits and
      preparation through Server Actions, and keep task derivation and database
      workflows in the curriculum service
- [x] Pass one optional roadmap group to the Pace Group Tasks UI and remove
      redundant multi-group filtering and fallback behavior
- [x] Keep editor mutations database-only and publish one task through the
      existing Telegram delivery pathway
- [x] Add retry for failed Telegram publishing and reset-to-bank controls
- [x] Add book, page-count, pace-tier, and step context to the Tasks view
- [x] Remove task scheduling controls and automatic scheduled publishing
- [x] Add Publish to the prepared today-task actions

## Left

- Manually verify edit/save followed by publishing today's prepared task to its
  mapped Telegram topic; confirm saving alone never publishes.
- Validate the overview CTA and direct task navigation on mobile and desktop.
- Re-run typecheck/build after the unrelated `batch-members-workspace.tsx` TypeScript
  error is addressed.
- Consolidate legacy immediate-publish actions/tests into the unified task service
- Preserve the Telegram completion handler's message/topic/member checks

## Next step

- Run targeted tests and typecheck
- Add/verify recurrence and publish-now coverage
- Run lint/build and GitNexus detect_changes
