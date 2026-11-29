// Column registry — single source of truth for what columns exist on each
// module's list view. The dynamic column feature reads this, merges with the
// user's saved view config (UserViewPreference.config — including any custom
// user-defined columns), and produces the final rendered columns for the
// <DynamicDataTable> component.
//
// Add a column = add an entry here. The UI + persistence layer handle the rest.
// Custom user-defined columns live ONLY in the user's saved config — they are
// merged at render time so they show up everywhere the registry columns do.

export type ColumnType =
  | "string"
  | "number"
  | "date"
  | "currency"
  | "enum"
  | "bool";

export type PinSide = "none" | "left" | "right";

export interface ColumnMeta {
  key: string;       // matches the property name in the row object
  label: string;     // visible column header
  type: ColumnType;  // controls cell rendering + filter input
  visibleByDefault: boolean;
  defaultOrder: number;
  defaultWidth: number; // px
  sortable: boolean;
  filterable: boolean;
  pinSide: PinSide;
  /** True for user-defined columns (set when merging custom columns in). */
  custom?: boolean;
}

import type { CustomColumnDef, UserViewConfig } from "@/lib/types";

const base = (
  key: string,
  label: string,
  opts: Partial<ColumnMeta> = {},
): ColumnMeta => ({
  key,
  label,
  type: opts.type ?? "string",
  visibleByDefault: opts.visibleByDefault ?? true,
  defaultOrder: opts.defaultOrder ?? 100,
  defaultWidth: opts.defaultWidth ?? 160,
  sortable: opts.sortable ?? true,
  filterable: opts.filterable ?? true,
  pinSide: opts.pinSide ?? "none",
});

// Default column set used by the 105 unseeded modules so every module in the
// catalog is exercisable through the dynamic column engine.
const DEFAULT_UNSEEDED: ColumnMeta[] = [
  base("recordId",   "Record ID",   { type: "string", defaultOrder: 10, defaultWidth: 140, visibleByDefault: true, pinSide: "left" }),
  base("title",      "Title",       { type: "string", defaultOrder: 20, defaultWidth: 260, visibleByDefault: true, pinSide: "left" }),
  base("status",     "Status",      { type: "enum",   defaultOrder: 30, defaultWidth: 140, visibleByDefault: true }),
  base("owner",      "Owner",       { type: "string", defaultOrder: 40, defaultWidth: 160, visibleByDefault: true }),
  base("priority",   "Priority",    { type: "enum",   defaultOrder: 50, defaultWidth: 120, visibleByDefault: false }),
  base("category",   "Category",    { type: "string", defaultOrder: 60, defaultWidth: 140, visibleByDefault: false }),
  base("amount",     "Amount",      { type: "currency", defaultOrder: 70, defaultWidth: 140, visibleByDefault: false }),
  base("count",      "Count",       { type: "number", defaultOrder: 80, defaultWidth: 100, visibleByDefault: false }),
  base("createdAt",  "Created At",  { type: "date",   defaultOrder: 90, defaultWidth: 180, visibleByDefault: true }),
  base("updatedAt",  "Updated At",  { type: "date",   defaultOrder: 100, defaultWidth: 180, visibleByDefault: false }),
  base("active",     "Active",      { type: "bool",   defaultOrder: 110, defaultWidth: 90,  visibleByDefault: false }),
  base("notes",      "Notes",       { type: "string", defaultOrder: 120, defaultWidth: 220, visibleByDefault: false }),
];

// Real, rich column sets for the five seeded entities.
const EMPLOYEES: ColumnMeta[] = [
  base("employeeCode", "Employee Code", { type: "string", defaultOrder: 10, defaultWidth: 140, pinSide: "left" }),
  base("fullName",     "Full Name",      { type: "string", defaultOrder: 20, defaultWidth: 200, pinSide: "left" }),
  base("email",        "Email",          { type: "string", defaultOrder: 30, defaultWidth: 240, visibleByDefault: true }),
  base("department",   "Department",     { type: "enum",   defaultOrder: 40, defaultWidth: 160, visibleByDefault: true }),
  base("designation",  "Designation",    { type: "string", defaultOrder: 50, defaultWidth: 180, visibleByDefault: true }),
  base("joinDate",     "Join Date",      { type: "date",   defaultOrder: 60, defaultWidth: 140, visibleByDefault: true }),
  base("baseSalary",   "Base Salary",    { type: "currency", defaultOrder: 70, defaultWidth: 150, visibleByDefault: true }),
  base("phone",        "Phone",          { type: "string", defaultOrder: 80, defaultWidth: 150, visibleByDefault: false }),
  base("country",      "Country",        { type: "string", defaultOrder: 90, defaultWidth: 130, visibleByDefault: false }),
  base("status",       "Status",         { type: "enum",   defaultOrder: 100, defaultWidth: 110, visibleByDefault: true }),
];

const CLIENTS: ColumnMeta[] = [
  base("clientCode",    "Client Code",   { type: "string", defaultOrder: 10, defaultWidth: 130, pinSide: "left" }),
  base("companyName",   "Company Name",  { type: "string", defaultOrder: 20, defaultWidth: 220, pinSide: "left" }),
  base("contactPerson", "Contact Person", { type: "string", defaultOrder: 30, defaultWidth: 180, visibleByDefault: true }),
  base("email",         "Email",          { type: "string", defaultOrder: 40, defaultWidth: 240, visibleByDefault: true }),
  base("phone",         "Phone",          { type: "string", defaultOrder: 50, defaultWidth: 150, visibleByDefault: false }),
  base("country",       "Country",        { type: "string", defaultOrder: 60, defaultWidth: 130, visibleByDefault: true }),
  base("status",        "Status",         { type: "enum",   defaultOrder: 70, defaultWidth: 110, visibleByDefault: true }),
  base("creditLimit",   "Credit Limit",   { type: "currency", defaultOrder: 80, defaultWidth: 150, visibleByDefault: false }),
  base("createdAt",     "Created At",     { type: "date",   defaultOrder: 90, defaultWidth: 180, visibleByDefault: false }),
];

const PROJECTS: ColumnMeta[] = [
  base("projectCode",  "Project Code",  { type: "string", defaultOrder: 10, defaultWidth: 140, pinSide: "left" }),
  base("projectName",  "Project Name",  { type: "string", defaultOrder: 20, defaultWidth: 240, pinSide: "left" }),
  base("clientId",     "Client",         { type: "string", defaultOrder: 30, defaultWidth: 180, visibleByDefault: true }),
  base("billingModel", "Billing Model", { type: "enum",   defaultOrder: 40, defaultWidth: 140, visibleByDefault: true }),
  base("status",       "Status",        { type: "enum",   defaultOrder: 50, defaultWidth: 130, visibleByDefault: true }),
  base("budgetAmount", "Budget Amount", { type: "currency", defaultOrder: 60, defaultWidth: 160, visibleByDefault: true }),
  base("hoursBudget",  "Hours Budget",   { type: "number", defaultOrder: 70, defaultWidth: 130, visibleByDefault: true }),
  base("startDate",    "Start Date",    { type: "date",   defaultOrder: 80, defaultWidth: 140, visibleByDefault: true }),
  base("endDate",      "End Date",      { type: "date",   defaultOrder: 90, defaultWidth: 140, visibleByDefault: false }),
];

const TASKS: ColumnMeta[] = [
  base("title",          "Title",          { type: "string", defaultOrder: 10, defaultWidth: 280, pinSide: "left" }),
  base("projectId",      "Project",        { type: "string", defaultOrder: 20, defaultWidth: 180, visibleByDefault: true }),
  base("status",         "Status",         { type: "enum",   defaultOrder: 30, defaultWidth: 130, visibleByDefault: true }),
  base("priority",       "Priority",       { type: "enum",   defaultOrder: 40, defaultWidth: 120, visibleByDefault: true }),
  base("assigneeName",   "Assignee",       { type: "string", defaultOrder: 50, defaultWidth: 160, visibleByDefault: true }),
  base("estimateHours",  "Estimate (h)",   { type: "number", defaultOrder: 60, defaultWidth: 130, visibleByDefault: true }),
  base("actualHours",    "Actual (h)",     { type: "number", defaultOrder: 70, defaultWidth: 120, visibleByDefault: true }),
  base("dueDate",        "Due Date",       { type: "date",   defaultOrder: 80, defaultWidth: 140, visibleByDefault: true }),
  base("createdAt",      "Created At",     { type: "date",   defaultOrder: 90, defaultWidth: 180, visibleByDefault: false }),
];

const TIMESHEETS: ColumnMeta[] = [
  base("employeeCode", "Employee Code",  { type: "string", defaultOrder: 10, defaultWidth: 140, pinSide: "left" }),
  base("projectName",  "Project",        { type: "string", defaultOrder: 20, defaultWidth: 200, visibleByDefault: true, pinSide: "left" }),
  base("taskTitle",    "Task",            { type: "string", defaultOrder: 30, defaultWidth: 220, visibleByDefault: true }),
  base("entryDate",    "Entry Date",      { type: "date",   defaultOrder: 40, defaultWidth: 140, visibleByDefault: true }),
  base("hours",        "Hours",           { type: "number", defaultOrder: 50, defaultWidth: 100, visibleByDefault: true }),
  base("billable",     "Billable",        { type: "bool",   defaultOrder: 60, defaultWidth: 100, visibleByDefault: true }),
  base("status",       "Status",          { type: "enum",   defaultOrder: 70, defaultWidth: 130, visibleByDefault: true }),
  base("notes",        "Notes",           { type: "string", defaultOrder: 80, defaultWidth: 220, visibleByDefault: false }),
  base("createdAt",   "Created At",      { type: "date",   defaultOrder: 90, defaultWidth: 180, visibleByDefault: false }),
];

const SEEDED: Record<string, ColumnMeta[]> = {
  employees: EMPLOYEES,
  clients: CLIENTS,
  projects: PROJECTS,
  tasks: TASKS,
  timesheets: TIMESHEETS,
};

export function getColumnsForModule(moduleKey: string): ColumnMeta[] {
  return SEEDED[moduleKey] ?? DEFAULT_UNSEEDED;
}

/**
 * Returns the registry columns for a module PLUS any user-defined custom
 * columns (passed in `customColumns`). Custom columns are appended after
 * the registry columns, in the order they were defined, with default order
 * 200+ so they appear at the right end by default.
 */
export function getColumnsForModuleWithCustom(
  moduleKey: string,
  customColumns: CustomColumnDef[] = [],
): ColumnMeta[] {
  const base = getColumnsForModule(moduleKey);
  const custom: ColumnMeta[] = customColumns.map((c, i) => ({
    key: c.key,
    label: c.label,
    type: c.type,
    visibleByDefault: c.visibleByDefault,
    defaultOrder: 200 + i,
    defaultWidth: c.defaultWidth,
    sortable: true,
    filterable: c.type !== "bool",
    pinSide: c.pinSide,
    custom: true,
  }));
  return [...base, ...custom];
}

export type UserViewConfig = {
  visible: string[];
  order: string[];
  widths: Record<string, number>;
  pinned: Record<string, PinSide>;
  sortBy: { id: string; desc: boolean } | null;
  filters: Record<string, string>;
  density: "comfortable" | "compact";
  /** User-defined custom columns for this module. */
  customColumns: CustomColumnDef[];
};

export function buildDefaultConfig(moduleKey: string): UserViewConfig {
  const cols = getColumnsForModule(moduleKey);
  const visible = cols.filter((c) => c.visibleByDefault).map((c) => c.key);
  const order = [...cols].sort((a, b) => a.defaultOrder - b.defaultOrder).map((c) => c.key);
  const widths: Record<string, number> = {};
  const pinned: Record<string, PinSide> = {};
  for (const c of cols) {
    widths[c.key] = c.defaultWidth;
    if (c.pinSide !== "none") pinned[c.key] = c.pinSide;
  }
  return {
    visible,
    order,
    widths,
    pinned,
    sortBy: null,
    filters: {},
    density: "comfortable",
    customColumns: [],
  };
}

// Merge a stored user config with the current column registry — handles
// columns that were added after the user's config was saved, plus any custom
// user-defined columns.
export function mergeWithDefaults(
  moduleKey: string,
  stored: Partial<UserViewConfig> | null,
): UserViewConfig {
  const def = buildDefaultConfig(moduleKey);
  if (!stored) return def;
  const customCols: CustomColumnDef[] = (stored.customColumns ?? []).filter(
    (c) => c && typeof c.key === "string" && typeof c.label === "string",
  );
  const cols = getColumnsForModuleWithCustom(moduleKey, customCols);
  const validKeys = new Set(cols.map((c) => c.key));

  // Append any new custom columns to the order/visible lists so they appear
  // by default (or hide if visibleByDefault is false).
  const baseOrder = (stored.order ?? def.order).filter((k) => validKeys.has(k));
  const baseVisible = new Set((stored.visible ?? def.visible).filter((k) => validKeys.has(k)));
  for (const c of customCols) {
    if (!baseOrder.includes(c.key)) {
      baseOrder.push(c.key);
      if (c.visibleByDefault) baseVisible.add(c.key);
    }
  }

  const widths: Record<string, number> = { ...def.widths };
  for (const c of customCols) widths[c.key] = c.defaultWidth;
  Object.assign(widths, stored.widths ?? {});

  const pinned: Record<string, PinSide> = { ...def.pinned };
  for (const c of customCols) if (c.pinSide !== "none") pinned[c.key] = c.pinSide;
  Object.assign(pinned, stored.pinned ?? {});

  return {
    visible: Array.from(baseVisible),
    order: baseOrder,
    widths,
    pinned,
    sortBy: stored.sortBy ?? null,
    filters: stored.filters ?? {},
    density: stored.density ?? "comfortable",
    customColumns: customCols,
  };
}

/** Generate a unique key for a new custom column. */
export function makeCustomColumnKey(existing: CustomColumnDef[]): string {
  const taken = new Set(existing.map((c) => c.key));
  let i = 1;
  while (true) {
    const k = `c_${Date.now().toString(36)}_${i}`;
    if (!taken.has(k)) return k;
    i++;
  }
}
