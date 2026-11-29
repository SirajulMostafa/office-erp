# Architecture — Office ERP with User-Based Dynamic Columns

## Tech Stack

- **Framework**: Next.js 16 (App Router) + TypeScript 5
- **Styling**: Tailwind CSS 4 + shadcn/ui (New York) + Lucide icons
- **Database**: Prisma ORM + SQLite (dev) — `DATABASE_URL=file:/home/z/my-project/db/custom.db`
- **State**: TanStack Query for server state, Zustand for client state
- **Tables**: TanStack React Table v8 (headless) — the engine for the dynamic list views
- **Drag & Drop**: `@dnd-kit/core` + `@dnd-kit/sortable` for column reordering
- **Auth**: NextAuth.js v4 (already wired in scaffold; single-company internal RBAC)

## Folder Structure

```
src/
  app/
    api/
      modules/route.ts                # GET all 110 modules (catalog)
      columns/route.ts                # GET column definitions for a module
      preferences/route.ts            # GET/PUT per-user-per-module view config
      data/[moduleKey]/route.ts       # GET rows for a module
    page.tsx                           # ONLY user-visible route (SPA shell)
    layout.tsx
  components/
    erp/
      app-shell.tsx                   # Sidebar (10 domains/110 modules) + content
      dynamic-data-table.tsx          # Headless React Table wired to user prefs
      column-customizer.tsx           # Drag-reorder, toggle, width, pin, reset
      column-header.tsx               # Header with sort + dnd handle
      module-list-page.tsx            # Wires a module's columns + rows + customizer
    ui/                               # shadcn/ui primitives
  lib/
    db.ts                             # Prisma singleton
    modules-registry.ts               # The 110-module catalog (typed)
    columns-registry.ts               # Per-module column definitions (typed)
    auth.ts                           # NextAuth config + role helper
    types.ts                          # Shared types
  hooks/
    use-user-preferences.ts           # TanStack Query hook for view config
    use-module-data.ts                # TanStack Query hook for rows
```

## Authentication & RBAC (single-company)

Six internal roles (per the uploaded ERP guideline, Table 17):

- `SUPER_ADMIN` — full access to all 10 domains
- `FINANCE` — Billing, Expenses, AP/AR, Payroll, Bank Ledger
- `HR` — Employees, Recruiting, Attendance, Leave, Payroll prep
- `PM` — Clients (assigned), Projects, Sprints, Timesheets, QA
- `DEVELOPER` — assigned projects/tasks/timers, own attendance/leave
- `GUEST` — read-only on their own client_id

Every API route checks the caller's role against the module's `permissions`
matrix. The dynamic column feature is role-agnostic — every logged-in user
can save their own view preferences for any module they're allowed to read.

## Coding Standards

- Every list view = `<DynamicDataTable moduleKey="..." />`. No bespoke table code.
- Column definitions live ONLY in `lib/columns-registry.ts` — single source of truth.
- Per-user view state is JSON in `UserViewPreference.config`.
- Never hard-code columns inside a view. Always read from registry + user pref.
- All money/hours/rates stored as `Decimal`; render via Intl.NumberFormat.
- Audit columns on every domain table: `id, createdAt, createdBy, updatedAt, updatedBy, isDeleted, activeStatus`.

## Error Handling

- API routes return `{ error: string, code: string }` with proper HTTP status.
- Client uses TanStack Query `onError` to surface a toast via `sonner`.
- The dynamic table falls back to default columns if the user has no saved pref.
