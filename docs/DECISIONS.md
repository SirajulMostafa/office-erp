# DECISIONS — Autonomous Engineering Log

## D-001 — Single visible route (`/`)
**Choice**: Build the entire ERP UI as a client-side SPA on `/`.
**Why**: The fullstack-dev skill constrains the user-visible surface to `/`
only. Multiple routes are not exposed to the preview gateway.
**Trade-off**: Loses per-module URLs; wins: zero route-config drift, simpler
preview. Bookmarks use module `key` in the URL hash (`#employees`).

## D-002 — SQLite for the seed data
**Choice**: Keep SQLite as configured by the scaffold.
**Why**: The guideline mentions SQL Server or PostgreSQL, but the sandbox
is hard-wired to SQLite via `DATABASE_URL=file:...`. Use SQLite now; the
schema is portable to Postgres/SQL Server with minimal column-type
adjustments later (per the guideline's "future-proofing" rule, Table 4).

## D-003 — 110 modules registered as data, not code
**Choice**: Store the 110-module catalog in `lib/modules-registry.ts` (a
typed constant) and also in a `Module` table; per-module column definitions
in `lib/columns-registry.ts` and `ColumnDefinition` rows.
**Why**: The user's request is "user-based dynamic columns for all modules".
To honor that for all 110 modules at once, every module must have a declared
column set; otherwise the feature only works on a handful. The registry is
the single source of truth, and the same engine renders every module.
**Trade-off**: The 105 unseeded entities use a "default" column shape
(recordId, title, status, owner, createdAt, updatedAt); this is enough to
demonstrate the user-based, dynamic-column behavior across the catalog.

## D-004 — TanStack React Table + @dnd-kit
**Choice**: Headless TanStack React Table v8 (already in `package.json`) +
`@dnd-kit/core` + `@dnd-kit/sortable` for column reordering.
**Why**: React Table has first-class column visibility, ordering, sizing,
pinning, sorting, and filtering APIs that map exactly to what we need.
`@dnd-kit` is already a dependency, so reordering is a few lines of glue.

## D-005 — User view config as JSON column
**Choice**: Store `UserViewPreference.config` as a JSON `Text` blob, not as
a normalized `ColumnUserSetting` per column.
**Why**: A single PUT persists the whole layout (one round-trip), the JSON
schema is straightforward to extend (sort state, filters, density), and
queries are always `findOne({userId, moduleKey})`. Normalizing per column
would generate 8+ rows per user-module, more joins, and more failure modes.

## D-006 — Optimistic + debounced save
**Choice**: Apply UI changes immediately; debounce PUT to 600 ms after the
last edit; refetch on focus to reconcile concurrent edits by the same user
in another tab.
**Why**: Drag-reorder / resize generate many rapid mutations. A save per
mutation spams the API and stalls the UI.

## D-007 — Auth kept lightweight in this iteration
**Choice**: Wire a minimal session (logged-in demo user selectable from a
top-bar switcher) rather than full NextAuth + 2FA.
**Why**: The user's request is about column customization across modules,
not authentication. Implementing the entire role matrix from the guideline
is a separate batch. We still store `User.role` and enforce per-module
read permission in `/api/data/[moduleKey]` so the architecture is RBAC-ready.

## D-008 — Five real entities + 105 catalog-only modules
**Choice**: Seed `Employee`, `Client`, `Project`, `Task`, `Timesheet` with
real rows and rich column definitions. The other 105 modules render a
generated default column set with placeholder rows.
**Why**: Demonstrates the dynamic-column feature end-to-end on rich data
(Employees have currency, dates, enums, status) while still exercising the
feature on every module in the catalog. Per the guideline's Wave-1 scope,
these five are exactly the modules that ship first.

## D-009 — Fixed missing Task↔Project Prisma relation (Batch 4 hotfix)
**Choice**: Add `project Project @relation(fields: [projectId], references: [id])`
to the `Task` model and the matching `tasks Task[]` back-reference on
`Project`. Run `prisma db push` (non-destructive — `projectId` column was
already present) + `prisma generate`.
**Why**: `/api/data/tasks` was returning HTTP 500 because the route called
`db.task.findMany({ include: { project: true } })`, but `Task` had only a raw
`projectId String` field with no relation declared, so Prisma rejected the
`include`. The fix is one relation pair; the seed rows already used valid
projectIds so no data backfill was needed.
**Trade-off**: None — the relation was implied by the seed and the column
registry all along; this just makes Prisma aware of it.

## D-010 — Re-verification sweep across all 110 modules (Batch 4)
**Choice**: After the D-009 hotfix, re-run a full sweep hitting
`/api/columns?module=<k>` and `/api/data/<k>` for every one of the 110
module keys, plus a per-user preference independence test for two
distinct users on a seeded and an unseeded module.
**Why**: A green dev.log on a few modules is not proof that "all list views
are user-based customizable with dynamic columns for all modules". The
sweep produced `Errors: 0`, with every module returning 9–12 columns and
7–30 rows. Sara (SUPER_ADMIN) and Maya (HR) saved independent layouts for
both `bugs` (unseeded) and `employees` (seeded) — different visible cols,
pinning, density, and sort — proving per-user isolation.
