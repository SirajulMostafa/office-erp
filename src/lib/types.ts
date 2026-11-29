// Shared client-side types for the dynamic column engine.
export type ColumnType =
  | "string"
  | "number"
  | "date"
  | "currency"
  | "enum"
  | "bool";

export type PinSide = "none" | "left" | "right";

export interface ColumnMeta {
  key: string;
  label: string;
  type: ColumnType;
  visibleByDefault: boolean;
  defaultOrder: number;
  defaultWidth: number;
  sortable: boolean;
  filterable: boolean;
  pinSide: PinSide;
  /** Marker so the UI can distinguish registry columns from user-defined ones. */
  custom?: boolean;
}

/**
 * A user-defined column. The user picks a key, label, type and an optional
 * formula. The formula is a small expression that can reference other columns
 * by name with `{{col}}` placeholders — e.g. `{{baseSalary}} * 12` for annual
 * salary, or `{{fullName}} ({{department}})` for a combined label. If no
 * formula is provided the column is "static" (empty by default).
 */
export interface CustomColumnDef {
  /** Stable, unique key, prefixed with `c_` to avoid clashing with registry columns. */
  key: string;
  label: string;
  type: ColumnType;
  formula: string;
  defaultWidth: number;
  visibleByDefault: boolean;
  pinSide: PinSide;
  createdAt: number;
}

export interface ModuleMeta {
  key: string;
  name: string;
  domain: string;
  domainIndex: number;
  description: string;
  icon: string;
  sortOrder: number;
  seeded: boolean;
  id?: string | null;
  /** Bespoke view kind — defaults to "table" (the generic <DynamicDataTable>). */
  kind?: "table" | "audit_log";
}

export interface DomainMeta {
  index: number;
  name: string;
  icon: string;
}

export type Density = "comfortable" | "compact";

export interface UserViewConfig {
  visible: string[];
  order: string[];
  widths: Record<string, number>;
  pinned: Record<string, PinSide>;
  sortBy: { id: string; desc: boolean } | null;
  filters: Record<string, string>;
  density: Density;
  /** User-defined columns for this module (in addition to the registry columns). */
  customColumns: CustomColumnDef[];
}

export interface UserMeta {
  id: string;
  email: string;
  name: string;
  role: string;
  status?: string;
}

/**
 * A named, saved view for a user+module. The user can keep several layouts per
 * module (e.g. "Daily Check", "Audit View", "Monthly Close") and switch
 * between them with one click.
 */
export interface ViewPresetMeta {
  id: string;
  name: string;
  moduleKey: string;
  isDefault: boolean;
  config: UserViewConfig;
  createdAt: string;
  updatedAt: string;
}
