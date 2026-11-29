# Office ERP — User-Based Dynamic Columns, CRUD, RBAC & Dashboard

A production-grade single-company internal ERP built with **Next.js 16**,
**TypeScript 5**, **Tailwind CSS 4**, **shadcn/ui**, **Prisma ORM** (SQLite),
**TanStack React Table v8**, **TanStack Query**, **recharts**, and **cmdk**.

The headline feature — built end-to-end across all **110 modules** — is a
**per-user, per-module dynamic list-view engine**: every signed-in user can
customize which columns they see, in what order, at what width, pinned to
which side, sorted by which key, filtered by what value, and at what density
…plus define their own custom formula columns, save multiple named view
presets, and switch between them with one click. All of this is enforced
server-side by a real RBAC matrix and surfaced in a CEO dashboard.

Built on top of the "Personal Software Office ERP — Complete Guideline"
blueprint (110 modules across 10 domains, 6 internal roles).

---

## Highlights

### 1. Per-user, per-module dynamic columns (Batches 1, 2, 5)

- **110-module catalog** — all 10 domains from the guideline, registered in
  `src/lib/modules-registry.ts`. The 5 seeded entities (Employees, Clients,
  Projects, Tasks, Timesheets) have rich typed column sets; the other 105
  modules use a default 12-column shape that's fully exercisable.
- **Single source of truth** — `src/lib/columns-registry.ts` defines what
  columns exist on each module. The UI + persistence layer reads from this
  and merges with the user's saved preferences.
- **Per-user, per-module persistence** — `UserViewPreference(userId,
  moduleKey, config)` stores a JSON blob per user, per module.
- **`<DynamicDataTable>`** — headless TanStack React Table v8 with column
  visibility, drag-reorder (dnd-kit), resize (drag edge, double-click to
  reset), pin left/right (sticky columns), sort, per-column filters, and a
  per-header `⋯` dropdown for quick pin/hide/reset.
- **`<ColumnCustomizer>`** with three tabs:
  - **Columns** — drag-reorder, pin, toggle, width, density, search, bulk
    actions (Show all / Hide all / Defaults only / Reset widths / Reset order).
  - **Custom** — create/edit/delete user-defined columns with a safe formula
    editor + live preview + `{{col}}` reference chips. The formula language
    (Pratt parser, no `eval`) supports `+ - * / %`, comparisons, `&& || !`,
    ternary, parentheses, string/number/bool/null literals, and a fixed
    function table (`toNumber toStr upper lower now year month day abs round
    floor ceil contains startsWith endsWith concat join`).
  - **Views** — save/apply/delete named view presets per module, mark one as
    default. Presets persist in a `ViewPreset` Prisma table.
- **6 seed users** — one per role (`SUPER_ADMIN`, `FINANCE`, `HR`, `PM`,
  `DEVELOPER`, `GUEST`) — switchable from the top bar to verify each user
  has their own saved layout.

### 2. Full CRUD across all 110 modules (Batch 6)

- **`POST /api/data/[moduleKey]`**, **`PATCH /api/data/[moduleKey]/[rowId]`**,
  **`DELETE /api/data/[moduleKey]/[rowId]`** — create / update / soft-delete.
  The 5 seeded entities persist against their real Prisma tables; the other
  105 modules persist against a generic `DynamicRow` JSON store keyed by
  `(moduleKey, rowKey)`.
- **`<DynamicForm>`** — type-aware form driven by the column registry + the
  user's custom columns. Renders string/number/currency/date/bool/enum
  inputs, hides formula-driven custom columns (they're computed), validates
  per-type, and supports create + edit modes with values pre-filled from the
  row being edited.
- **Per-row Actions column** — every table has a pinned-right `⋯` dropdown
  per row (Edit / Delete). Sample rows are protected from deletion with a
  "Sample row — create your own first" hint.
- **Audit trail** — every CRUD operation, view-preference change, and
  view-preset edit writes a row to the `AuditLog` table with `before`/`after`
  payloads. Surfaced via a bespoke `<AuditLogView>` (filterable by action +
  module + free-text, expandable entries).

### 3. RBAC enforcement + CEO Dashboard + Cmd+K palette (Batch 7)

- **Permission matrix** (`src/lib/permissions.ts`) — per-role, per-module,
  per-action. Domain-level read + write baselines, per-module read/write
  overrides, separate `DELETE_OVERRIDES`. Driven by the ERP guideline
  (Table 17): SUPER_ADMIN sees everything; FINANCE has Billing+Finance;
  HR has Employees+Time+Payroll+Admin; PM has Clients+Projects+Team+QA+Docs;
  DEVELOPER has Projects+Time+QA+Docs; GUEST sees Clients only.
- **Enforced server-side** — every CRUD endpoint checks permissions before
  proceeding. A 403 response includes a `reason` field with a friendly
  explanation.
- **UI gating** — the New button is disabled when `perms.create` is false;
  the per-row Actions dropdown is hidden entirely if both `perms.update`
  and `perms.delete` are false; the sidebar filters out domains the role
  can't read and shows an `X/110` accessible count badge.
- **`<Dashboard>` home page** — replaces the old empty state. Real KPIs
  computed from the 5 seeded entities, plus an employees-by-department bar
  chart, a tasks-by-status pie chart, an hours-logged-last-7-days area
  chart, a tasks-by-priority mini-bar set, and a recent-activity timeline
  from the audit log. KPI cards are clickable to drill into the underlying
  module. The dashboard adapts per role.
- **`<CommandPalette>`** — Cmd+K / Ctrl+K modal built on `cmdk` + Radix
  Dialog. Searchable list of every module the current user can read,
  grouped by domain, with `seed`/`audit` badges per module.

---

## Tech Stack

| Layer | Tech |
| --- | --- |
| Framework | Next.js 16 (App Router, Turbopack) + TypeScript 5 |
| Styling | Tailwind CSS 4 + shadcn/ui (New York) + Lucide icons |
| Database | Prisma ORM + SQLite (dev) |
| Server state | TanStack Query v5 |
| Tables | TanStack React Table v8 (headless) |
| Drag & Drop | `@dnd-kit/core` + `@dnd-kit/sortable` |
| Charts | recharts |
| Command palette | cmdk + Radix Dialog |
| Toasts | sonner |
| Auth | Lightweight session via `x-erp-user-id` header (production-grade 2FA / NextAuth intentionally out of scope; the demo swaps the "current user" via a top-bar dropdown) |

---

## Folder Structure

```
src/
  app/
    api/
      modules/route.ts                # GET all 110 modules (catalog)
      columns/route.ts                # GET column definitions for a module
      preferences/route.ts            # GET/PUT/DELETE per-user-per-module view config
      presets/route.ts                # GET/PUT/POST/DELETE/PATCH named view presets
      data/[moduleKey]/route.ts       # GET rows + POST create
      data/[moduleKey]/[rowId]/route.ts   # PATCH update + DELETE soft-delete
      permissions/route.ts            # GET role × module × action matrix
      dashboard/route.ts              # GET aggregate KPIs
      audit-log/route.ts              # GET audit entries
      users/route.ts                  # GET the 6 seed users (for the top-bar switcher)
      me/route.ts                     # GET the current user
    page.tsx                          # SPA shell (selected module + current user)
    layout.tsx
  components/
    erp/
      app-shell.tsx                   # Sidebar + top bar + dashboard + palette + RBAC filtering
      dashboard.tsx                   # KPI cards + recharts + activity feed
      command-palette.tsx             # Cmd+K modal
      dynamic-data-table.tsx          # Headless React Table + custom columns + row actions
      dynamic-form.tsx                # Type-aware create/edit form
      column-customizer.tsx           # 3-tab dialog: Columns / Custom / Views
      audit-log-view.tsx              # Filterable audit timeline
      module-list-page.tsx            # Wires a module's columns + rows + customizer + form
    ui/                               # shadcn/ui primitives
  lib/
    db.ts                             # Prisma singleton
    modules-registry.ts               # 110-module catalog (typed)
    columns-registry.ts               # Per-module column definitions + mergeWithDefaults
    formula.ts                        # Safe expression evaluator for custom columns
    crud.ts                           # Shared CRUD helpers + validation + coercion
    permissions.ts                    # Per-role × per-module × per-action matrix
    auth.ts                           # getCurrentUser() helper
    types.ts                          # Shared types
  hooks/
    use-erp.ts                        # TanStack Query hooks for every API
docs/
  ARCHITECTURE.md  ER_DIAGRAM.md  WORKFLOW.md  PROGRESS.md  DECISIONS.md
prisma/
  schema.prisma                       # User, Module, ColumnDefinition, UserViewPreference, ViewPreset, DynamicRow, AuditLog, + 5 seeded entities
scripts/
  seed.ts                             # Seeds 6 users, 110 modules, column defs, sample rows
  test-formula.ts                     # 19/19 unit tests for the formula evaluator
  smoke-crud.sh                       # End-to-end CRUD + audit-log smoke test
  smoke-rbac.sh                       # RBAC + dashboard smoke test
  sweep.sh                            # Sweep across all 110 modules
```

---

## Setup

### Prerequisites

- [Bun](https://bun.sh/) ≥ 1.3 (or npm/pnpm/yarn — adjust commands accordingly)
- Node.js ≥ 20

### Install + seed

```bash
bun install

# 1. Create the SQLite database + apply the schema
bun run db:push

# 2. Seed 6 users, 110 modules, column definitions, and sample rows
bun run seed

# 3. Start the dev server
bun run dev
```

Open http://localhost:3000. You'll land on the CEO dashboard.

### Environment

The only env var is `DATABASE_URL`. A `.env` file is auto-created on first
`bun install` with:

```
DATABASE_URL=file:/home/z/my-project/db/custom.db
```

For your own clone, copy `.env.example` to `.env` and adjust the path to
an absolute path inside your project:

```bash
cp .env.example .env
# Edit .env to point to a writable absolute path
```

### Useful scripts

| Script | What it does |
| --- | --- |
| `bun run dev` | Start the dev server (port 3000) |
| `bun run build` | Production build + standalone output |
| `bun run start` | Run the production server |
| `bun run lint` | ESLint |
| `bun run db:push` | Apply the Prisma schema to SQLite (non-destructive) |
| `bun run db:generate` | Regenerate the Prisma Client |
| `bun run seed` | Seed the 6 users, 110 modules, column defs, sample rows |
| `bun run scripts/test-formula.ts` | Run the formula evaluator unit tests (19/19) |
| `bash scripts/sweep.sh` | Sweep across all 110 modules via the API |
| `bash scripts/smoke-crud.sh` | End-to-end CRUD + audit-log smoke test |
| `bash scripts/smoke-rbac.sh` | RBAC + dashboard smoke test |

---

## Verification

This project ships with three smoke-test scripts that exercise the full
end-to-end surface:

```bash
# 1. Sweep — every module in the catalog responds with columns + rows
bash scripts/sweep.sh
# → "Sweep: 110 modules OK, 0 errors out of 110"

# 2. CRUD + audit-log — create/update/delete on a seeded Prisma table
#    (Employees) and on an unseeded DynamicRow module (Bugs), plus
#    validation rejection and audit-log verification
bash scripts/smoke-crud.sh

# 3. RBAC + dashboard — every unauthorized CRUD operation returns HTTP 403
#    with a friendly reason; dashboard adapts per role; permission matrix
#    totals are correct (46/110 for DEVELOPER, 44/110 for HR, 11/110 for
#    GUEST, 110/110 for SUPER_ADMIN)
bash scripts/smoke-rbac.sh
```

---

## Roles & Permissions (Table 17 from the ERP guideline)

| Role | Reads | Writes |
| --- | --- | --- |
| `SUPER_ADMIN` | All 10 domains (110 modules) | All 10 domains |
| `FINANCE` | Time, Invoicing & Finance, HR (read), Admin | Invoicing & Finance |
| `HR` | Team Capacity, Time, HR & Payroll, Admin | Team Capacity, Time, HR & Payroll |
| `PM` | Clients, Projects, Team, Time, Engineering, Docs, Admin | Clients, Projects, Team, Time, Engineering |
| `DEVELOPER` | Projects, Time, Engineering, Docs | Projects, Time, Engineering |
| `GUEST` | Clients + audit_trail + ceo_dashboard (overrides) | (none) |

Per-module overrides:
- **employees** — only HR + SUPER_ADMIN can manage
- **clients**, **projects** — only PM + SUPER_ADMIN can manage
- **tasks** — PM + SUPER_ADMIN fully manage; DEVELOPER can create/update
  but not delete (granular `DELETE_OVERRIDES`)
- **timesheets** — everyone except GUEST can submit
- **audit_trail**, **ceo_dashboard** — read-only for everyone

---

## Audit Trail

Every CRUD operation, view-preference save, view-preference reset, and
view-preset create/update/delete writes an entry to the `AuditLog` table:

```ts
{
  id, userId, action,        // "row_created" | "row_updated" | "row_deleted" | "view_pref_saved" | ...
  entity,                    // "module:<key>"
  entityId,                  // the row's code or id
  before, after,             // JSON payloads (null for creates/deletes)
  createdAt,
}
```

Surfaced in the **Admin, RBAC & Dashboards → Immutable System Audit Trail**
module, rendered via `<AuditLogView>` — filterable by action, module, and
free-text; each entry expands to show the full before/after JSON.

---

## License

Private. Built for a single-company internal ERP.
