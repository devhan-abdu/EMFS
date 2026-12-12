# Folder Structure

Next.js App Router layout for EMFS Book Shelf. These are the expected homes for
code in the current repo — adjust only with a docs update in the same change.

## Top level

```txt
emfs-book-shelf/
  app/                 Routes, layouts, loading/error UI, API + auth route handlers
  actions/             Thin Server Actions (Zod parse → authz → lib/services/*)
  components/
    ui/                shadcn primitives (generated / owned copies)
    shared/            Cross-feature UI (page-layout, rich-text-editor, lotus, theme-provider)
    <feature>/         Cross-role feature UI (auth/, batches/, catalog/, telegram/)
    member/            Member workspace UI (member-shell, application-form, reflections, today)
    admin/             Admin workspace UI (shell/ + feature folders)
  db/
    schema/            Drizzle table definitions
    migrations/        Generated SQL migrations
    index.ts           db client export
  lib/
    auth/              Better Auth server/client helpers, session & authz helpers
    config/            App/Telegram environment configuration
    services/          Business logic & DB queries grouped by feature domain
    telegram/          Bot instance, client, readiness & messaging helpers
    validations/       Zod schemas shared by forms + actions
    utils/             cn(), formatting, pure helpers
  hooks/               Client hooks only when needed
  scripts/             App-level operational scripts (seed, bot, catalog-transfer)
  tools/               Self-contained offline data tools (each with own scripts/ & tests/)
    telegram-import/   Telegram export parser, planner, curriculum importer, scripts & tests
  telegram-import/     Gitignored local Telegram export data & JSON dumps
  tests/               Unit + integration tests (vitest)
  public/
  docs/                Product + engineering documentation (this tree)
```

## `app/` route groups

```txt
app/
  (auth)/
    signin/
    signup/
  (member)/
    layout.tsx           Member shell; requires session
    batches/             Open batch browsing & detail
    me/                  Member home, progress, reflections
    telegram/            Telegram Mini App entry & batch apply
  admin/
    layout.tsx           Admin shell
    page.tsx             Workspace landing redirect
    platform/            Super-admin workspace (overview, applications, batches, catalog, roles)
    b/[batchId]/         Batch-admin workspace (overview, applications, catalog, groups, members, move, settings, telegram, volunteers)
    g/[groupId]/         Pace-admin workspace (overview, attendance, members, progress, task)
  api/
    auth/[...all]/route.ts   Better Auth handler
    cron/                    Scheduled delivery routes
    telegram/                Webhook & Mini App auth
  layout.tsx
  page.tsx               Landing / redirect into app
```

## `components/` layout

```txt
components/
  ui/                    shadcn primitives (never add business logic)
  shared/                Cross-feature & cross-role UI (page-layout, rich-text-editor, lotus, theme-provider)
  auth/                  Sign-in / sign-up forms
  batches/               Public / member batch cards
  catalog/               Shared catalog thumbnails & pagination
  telegram/              Telegram Mini App bootstrap & join button
  member/                Member workspace shell & interactive views
  admin/
    shell/               Admin shell, workspace layout, workspace switcher, status badge, sidebars/
    batches/             Batch creation, settings, registration toggle, catalog sequence
    catalog/             Catalog CRUD, sortable list, Google Books search, cover upload
    curriculum/          Curriculum task roadmap, step editor, task step triggers/lists
    intake/              Application management & row actions
    pace-groups/         Pace groups, placement, allocation, overview, roster & move panels
    telegram/            Bot connection card, topic mapping, telegram-card/
    users/               Super-admin role toggle
```

## `actions/` — thin Server Actions

```txt
actions/
  application-review.ts
  application.ts
  auth.ts
  batch-settings.ts
  batch-toggle.ts
  batch.ts
  catalog.ts
  curriculum-task.ts
  daily-progress.ts
  membership.ts
  pace-admin.ts
  pace-group.ts
  pace-member-assignment.ts
  placement.ts
  task-roadmap.ts
  telegram-invite.ts
  telegram.ts
  user-search.ts
  users.ts
  waitlist.ts
```

Pattern:

1. `"use server"`
2. Parse input with Zod from `lib/validations/`
3. Require session + role/membership (`lib/auth/authorize.ts`)
4. Call `lib/services/<feature>/`
5. Revalidate paths and return structured result

Do **not** put `@/db` queries, `drizzle-orm` operators, or inline Zod schemas directly in action files, and do **not** create role-based folders (`admin/`, `member/`) inside `actions/` or `lib/services/`.

## `lib/services/` — feature-based domains

```txt
lib/services/
  application/         Applications, review, handoff, waitlist, membership lookup
  batches/             Batch CRUD, overview, status, settings, public queries
  catalog/             Book catalog CRUD, cover image processing, Google Books, Cloudinary
  curriculum/          Books, pace overview, pioneer/follower task publishing, roadmap
  pace-groups/         Pace groups, pace-admin assignment, member allocation & placement
  progress/            Member home schedule & daily progress
  telegram/            Bot connection, link codes, topic sync/discovery, invites, task delivery
  users/               Auth profile lookup, role constants, super-admin access
  workspace/           Admin shell workspace switcher, landing, platform overview
  daily-progress.ts    Daily reading completion helpers
  database-errors.ts   Shared DB error helpers
  membership.ts        Core batch membership lifecycle transitions
  registration.ts      Member sign-up service
  user-search.ts       Profile search for admin assignment
```

## `db/` — schema and migrations

```txt
db/
  schema/              Drizzle table definitions + index.ts re-exports
  migrations/          Generated SQL migrations
  index.ts             Drizzle client
```

- Schema changes go through **Drizzle migrations** (`drizzle-kit generate` → review SQL → `migrate`).
- Seeds live in `scripts/seed.ts` (separate from migrations).

## Ownership rules

| Kind                        | Home                                                        |
| --------------------------- | ----------------------------------------------------------- |
| Routes / layouts            | `app/` (grouped by role/workspace)                          |
| Server Actions              | `actions/` (thin, feature-named, no `@/db` or inline Zod)   |
| Business logic & DB queries | `lib/services/<feature>/` (feature-based, never role-based) |
| Zod schemas                 | `lib/validations/<feature>.ts`                              |
| Tables / relations          | `db/schema/`                                                |
| shadcn primitives           | `components/ui/`                                            |
| Cross-feature UI            | `components/shared/`                                        |
| Cross-role feature UI       | `components/<feature>/`                                     |
| Member workspace UI         | `components/member/`                                        |
| Admin workspace UI          | `components/admin/shell/` & `components/admin/<feature>/`   |
| Offline export/import tools | `tools/<tool-name>/` (with gitignored raw data at root)     |

Full hard gates: [Development Rules](./DEVELOPMENT_RULES.md).
