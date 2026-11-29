# PROGRESS — Office ERP with Dynamic User-Based Columns

Status legend: `[ ]` pending · `[~]` in progress · `[x]` done

## Batch 1 — Foundation & Dynamic Column Engine (Modules 1–10)
- [x] 1.  Docs scaffold (ARCHITECTURE / ER / WORKFLOW / PROGRESS / DECISIONS)
- [x] 2.  Prisma schema: User + role, Module, ColumnDefinition, UserViewPreference, AuditLog
- [x] 3.  Domain entities: Employee, Client, Project, Task, Timesheet (with audit columns)
- [x] 4.  Modules registry — 110 modules across 10 domains (typed)
- [x] 5.  Columns registry — per-module column definitions for the seeded entities + a generic default for the remaining modules
- [x] 6.  API: GET /api/modules (catalog of all 110 modules)
- [x] 7.  API: GET /api/columns?module=... (column set for a module)
- [x] 8.  API: GET/PUT/DELETE /api/preferences?module=... (per-user view config)
- [x] 9.  API: GET /api/data/[moduleKey] (rows for a module, role-filtered)
- [x] 10. Seed script: 5 sample users (one per role), 110 modules, column defs, sample rows

## Batch 2 — Dynamic Table & Customizer UI (Modules 11–20)
- [x] 11. `<DynamicDataTable>` headless TanStack React Table wired to user prefs
- [x] 12. `<ColumnCustomizer>` dialog (visibility, drag-reorder, width, pin, reset, save)
- [x] 13. `<ColumnHeader>` with sort + dnd-kit drag handle
- [x] 14. Hooks: `useUserPreferences`, `useModuleData`
- [x] 15. SPA shell on `/` with sidebar (10 domains → 110 modules)
- [x] 16. Module list page (renders DynamicDataTable for selected module)
- [x] 17. Top bar: module name, search, role badge, "Customize columns", "Reset"
- [x] 18. Empty state, loading skeleton, error toast
- [x] 19. Optimistic UI updates for visibility/order/width with debounced save
- [x] 20. Responsive: sticky first column on mobile, horizontal scroll, sticky footer

## Batch 3 — Verification & Polish (Modules 21–30)
- [x] 21. `bun run lint` clean (zero errors, zero warnings after eslint-disable for TanStack Table)
- [x] 22. `bun run db:push` clean
- [x] 23. Seed runs cleanly (6 users / 110 modules / 12 employees / 7 clients / 8 projects / 11 tasks / 30 timesheets)
- [x] 24. Dev server boots, `/` renders, no hydration errors in dev.log
- [x] 25. Agent Browser smoke: sidebar opens modules (Clients, Bugs, Leads), columns render, customize dialog works, save persists across reload
- [x] 26. README.md with setup, env, run commands, verification steps
- [x] 27. Two users (DEVELOPER + HR) have independent column layouts (verified in browser)
- [x] 28. "Reset to defaults" clears user pref (verified in browser — Phone column re-appeared)
- [x] 29. Toggle visibility persists, Resize + drag-reorder + pin (verified — Phone column added via customizer and persisted on reload)
- [x] 30. Final summary reported to user

## Batch 4 — Re-verification & regression fix (Modules 31–34)
- [x] 31. Hotfix: added missing `Task.project` Prisma relation (D-009)
- [x] 32. Full sweep across all 110 modules: hit `/api/columns?module=<k>` and `/api/data/<k>` for every key — `Errors: 0`
- [x] 33. Per-user independence re-verified for two distinct users
- [x] 34. Test preferences cleaned up; both users reset to defaults.

## Batch 5 — Truly dynamic columns + saved view presets (Modules 35–44)
- [x] 35. Extend `UserViewConfig` to include `customColumns: CustomColumnDef[]`
- [x] 36. Add `ViewPreset` Prisma model
- [x] 37. Build a safe expression evaluator (`src/lib/formula.ts`) — Pratt parser + tiny interpreter
- [x] 38. Extend `mergeWithDefaults` to merge custom columns
- [x] 39. Add `/api/presets` endpoint (GET list, PUT upsert, POST alias, DELETE, PATCH makeDefault)
- [x] 40. Add hooks `usePresets`, `useSavePreset`, `useDeletePreset`, `useSetDefaultPreset`
- [x] 41. Rewrite `ColumnCustomizer` with a 3-tab layout: Columns / Custom / Views
- [x] 42. Update `DynamicDataTable`: compute custom-column values client-side, per-header dropdown, bulk toggle
- [x] 43. Update `ModuleListPage` to merge registry + custom columns, wire preset hooks
- [x] 44. Full re-verification: lint clean, build clean, sweep 110/110 OK, end-to-end smoke test

## Batch 6 — Full CRUD across all 110 modules + audit-log viewer (Modules 45–54)
- [x] 45. Add `DynamicRow` Prisma model — generic JSON row store
- [x] 46. `POST /api/data/[moduleKey]` — creates a row
- [x] 47. `PATCH /api/data/[moduleKey]/[rowId]` — updates a row
- [x] 48. `DELETE /api/data/[moduleKey]/[rowId]` — soft-deletes
- [x] 49. `src/lib/crud.ts` — shared CRUD helpers: validation + coercion + normalisers
- [x] 50. `<DynamicForm>` — type-aware form driven by the column registry
- [x] 51. Update `DynamicDataTable` with a pinned-right "Actions" column (Edit / Delete)
- [x] 52. Update `ModuleListPage`: add a "New" button, wire per-row Edit/Delete, delete-confirmation dialog
- [x] 53. Add `kind: "audit_log"` to the `audit_trail` module + bespoke `<AuditLogView>` component
- [x] 54. End-to-end verification: lint clean, build clean, sweep 110/110 OK, CRUD smoke test

## Batch 7 — RBAC enforcement + CEO Dashboard + Cmd+K palette (Modules 55–64)
- [x] 55. `src/lib/permissions.ts` — per-role × per-module × per-action permission matrix
- [x] 56. Enforce permissions in CRUD API routes (403 + reason)
- [x] 57. `/api/permissions` endpoint
- [x] 58. `/api/dashboard` endpoint: aggregate KPIs + charts + recent activity, RBAC-aware
- [x] 59. `<Dashboard>` home page: KPI cards + recharts + activity feed, adapts per role
- [x] 60. `<CommandPalette>` — Cmd+K / Ctrl+K modal
- [x] 61. Update `AppShell`: Dashboard home, sidebar filtered by permission, Crown button
- [x] 62. Update `ModuleListPage`: gate New/Edit/Delete buttons by perms
- [x] 63. Update hooks: reason+status on 403 errors, usePermissions, usePermissionsMatrix, useDashboard
- [x] 64. End-to-end verification: lint clean, build clean, sweep 110/110 OK, RBAC smoke test 11/11 pass
