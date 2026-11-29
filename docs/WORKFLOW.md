# Workflow — User-Based Dynamic Columns for All Modules

## Goal

Every list view in the ERP (across all 110 modules) must let each signed-in user
**persist their own column layout**: which columns are visible, their order,
their widths, whether each is pinned left/right, and the current sort/filter.
The same module renders differently for two users based on their saved
preferences — without the developer writing per-module table code.

## End-to-End Flow

```mermaid
sequenceDiagram
    participant U as User (browser)
    participant P as Page (/)
    participant API as Next.js API
    participant DB as Prisma (SQLite)
    participant R as Column Registry

    U->>P: Opens module "employees"
    P->>API: GET /api/modules
    API-->>P: 110 modules (catalog)
    P->>API: GET /api/columns?module=employees
    API-->>R: read ColumnDefinition rows
    R-->>API: column set (key,label,type,defaultOrder,width,visible)
    API-->>P: full column set
    P->>API: GET /api/preferences?module=employees
    API->>DB: UserViewPreference.findOne({userId,moduleKey})
    DB-->>API: saved JSON or null
    API-->>P: { config: {...} | null }
    P->>API: GET /api/data/employees
    API-->>P: rows[]
    P->>P: merge default columns ∩ user config → final columns
    P-->>U: DynamicDataTable renders with user's layout
    U->>P: hides a column, reorders, resizes, sorts
    P->>P: optimistic UI update
    P->>API: PUT /api/preferences {module, config}
    API->>DB: upsert UserViewPreference
    DB-->>API: ok
    API-->>P: saved
    U->>P: clicks "Reset to defaults"
    P->>API: DELETE /api/preferences?module=employees
    API->>DB: delete UserViewPreference
    API-->>P: ok
    P->>API: GET /api/columns (again) → fall back to defaults
```

## State Transitions for a User's View Preference

```mermaid
flowchart LR
    A[No saved pref] -->|open module| B[Defaults from ColumnDefinition]
    B -->|user edits| C[Local dirty config]
    C -->|PUT /api/preferences| D[Persisted config]
    D -->|open module again| D
    D -->|Reset to defaults| B
    D -->|user edits again| C
```

## Per-Module Column Lifecycle

1. **Declare**: a developer adds an entry to `lib/columns-registry.ts` for the new module (or seeds a `ColumnDefinition` row in DB). Each column has a stable `key`.
2. **Read defaults**: when a user opens a module with no saved pref, the table uses `defaultOrder`, `defaultWidth`, `visibleByDefault`.
3. **Customize**: the Column Customizer panel exposes toggle visibility, drag-reorder, numeric width, pin left/right, default sort/filter.
4. **Save**: every change is debounced and PUT to `/api/preferences`. The backend upserts `UserViewPreference(userId, moduleKey, config)`.
5. **Restore**: on next visit, the saved config is merged with defaults (handles new columns added after the user's pref was saved).
6. **Reset**: a single button clears the user's pref for that module.

## Permissions

- RBAC decides whether the user can SEE a module at all. The dynamic-column feature only kicks in for modules they can read.
- Every user (any role) can save their own preferences. There is no shared/global layout in this iteration.

## Audit

- `UserViewPreference` mutations write an `AuditLog` row (action=`view_pref_saved|view_pref_reset`, entity=`module:<key>`).
