// Shared CRUD helpers for the dynamic data API.
//
// The 5 seeded entities (employees, clients, projects, tasks, timesheets)
// persist against dedicated Prisma tables. The other ~105 modules persist
// against the generic `DynamicRow` JSON store. This file is the single
// switchboard that converts between the wire shape (column-registry keyed
// rows) and each backend.

import { db } from "@/lib/db";
import { getModuleByKey } from "@/lib/modules-registry";
import { getColumnsForModule, type ColumnMeta } from "@/lib/columns-registry";
import type { ColumnType } from "@/lib/types";

export type Row = Record<string, unknown>;

// ---------------------------------------------------------------------------
// Validation — uses the column registry for type + required-field checks.
// Returns null on success or an array of human-readable error strings.
// ---------------------------------------------------------------------------

export function validateRow(
  moduleKey: string,
  payload: Row,
  columns: ColumnMeta[],
  mode: "create" | "update",
): string[] | null {
  const errors: string[] = [];
  const knownKeys = new Set(columns.map((c) => c.key));

  // Type-check every provided value against its column type.
  for (const [key, value] of Object.entries(payload)) {
    if (!knownKeys.has(key)) {
      // Custom columns or unknown keys — we accept them but don't enforce types.
      continue;
    }
    const col = columns.find((c) => c.key === key)!;
    if (value === null || value === undefined || value === "") {
      // Skip empties — required-check runs separately below.
      continue;
    }
    switch (col.type) {
      case "number":
      case "currency":
        if (typeof value !== "number" && isNaN(Number(value))) {
          errors.push(`"${col.label}" must be a number.`);
        }
        break;
      case "bool":
        if (typeof value !== "boolean" && !["true", "false", "yes", "no", "1", "0"].includes(String(value).toLowerCase())) {
          errors.push(`"${col.label}" must be a boolean (true/false).`);
        }
        break;
      case "date":
        if (isNaN(new Date(String(value)).getTime())) {
          errors.push(`"${col.label}" must be a valid date (YYYY-MM-DD).`);
        }
        break;
      case "enum":
      case "string":
        // Any string is fine; non-strings get coerced on save.
        break;
    }
  }

  // Required-field checks for create mode (the 5 seeded entities have a few
  // hard-required fields that Prisma would reject otherwise).
  if (mode === "create") {
    const requiredByModule: Record<string, string[]> = {
      employees: ["employeeCode", "fullName", "email", "department", "designation", "joinDate", "baseSalary"],
      clients: ["clientCode", "companyName", "contactPerson", "email", "country"],
      projects: ["projectCode", "projectName", "clientId", "billingModel", "startDate"],
      tasks: ["title", "assigneeName"],
      timesheets: ["employeeCode", "projectName", "taskTitle", "entryDate", "hours"],
    };
    const required = requiredByModule[moduleKey] ?? [];
    for (const key of required) {
      const v = payload[key];
      if (v === undefined || v === null || v === "") {
        const col = columns.find((c) => c.key === key);
        errors.push(`"${col?.label ?? key}" is required.`);
      }
    }
  }

  // Code uniqueness check on create for the seeded entities with unique codes.
  return errors.length === 0 ? null : errors;
}

// ---------------------------------------------------------------------------
// Coercion — convert wire values to the right JS type for Prisma / JSON.
// ---------------------------------------------------------------------------

function coerce(value: unknown, type: ColumnType): unknown {
  if (value === undefined || value === null || value === "") return null;
  switch (type) {
    case "number":
      return Number(value);
    case "currency":
      return Number(value);
    case "bool":
      if (typeof value === "boolean") return value;
      const s = String(value).toLowerCase();
      return ["true", "yes", "1"].includes(s);
    case "date":
      const d = new Date(String(value));
      return isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
    case "enum":
    case "string":
      return String(value);
  }
}

function coerceRow(payload: Row, columns: ColumnMeta[]): Row {
  const out: Row = {};
  for (const col of columns) {
    if (payload[col.key] === undefined) continue;
    out[col.key] = coerce(payload[col.key], col.type);
  }
  // Pass through any custom-column values that aren't in the registry.
  const knownKeys = new Set(columns.map((c) => c.key));
  for (const [k, v] of Object.entries(payload)) {
    if (!knownKeys.has(k)) out[k] = v;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Create
// ---------------------------------------------------------------------------

export async function createRow(moduleKey: string, payload: Row, userId: string): Promise<Row> {
  const columns = getColumnsForModule(moduleKey);
  const coerced = coerceRow(payload, columns);

  let created: Row;
  switch (moduleKey) {
    case "employees": {
      const e = await db.employee.create({
        data: {
          employeeCode: String(coerced.employeeCode),
          fullName: String(coerced.fullName),
          email: String(coerced.email),
          department: String(coerced.department ?? "General"),
          designation: String(coerced.designation ?? "Staff"),
          joinDate: new Date(String(coerced.joinDate)),
          baseSalary: Number(coerced.baseSalary ?? 0),
          phone: coerced.phone as string | null,
          country: coerced.country as string | null,
          status: String(coerced.status ?? "ACTIVE"),
        },
      });
      created = employeeToRow(e);
      break;
    }
    case "clients": {
      const c = await db.client.create({
        data: {
          clientCode: String(coerced.clientCode),
          companyName: String(coerced.companyName),
          contactPerson: String(coerced.contactPerson),
          email: String(coerced.email),
          phone: coerced.phone as string | null,
          country: String(coerced.country ?? "Unknown"),
          status: String(coerced.status ?? "ACTIVE"),
          creditLimit: Number(coerced.creditLimit ?? 0),
        },
      });
      created = clientToRow(c);
      break;
    }
    case "projects": {
      // clientId in the form is the client's company NAME (what the column
      // registry shows). Look up the matching client.
      let clientId: string | undefined = undefined;
      if (coerced.clientId) {
        const byName = await db.client.findFirst({
          where: { companyName: String(coerced.clientId), isDeleted: false },
        });
        if (byName) clientId = byName.id;
        else {
          const byId = await db.client.findFirst({
            where: { id: String(coerced.clientId), isDeleted: false },
          });
          if (byId) clientId = byId.id;
        }
      }
      if (!clientId) {
        throw new Error("Client not found. Pick an existing client from the dropdown or set a valid clientId.");
      }
      const p = await db.project.create({
        data: {
          projectCode: String(coerced.projectCode),
          projectName: String(coerced.projectName),
          clientId,
          billingModel: String(coerced.billingModel ?? "T&M"),
          budgetAmount: Number(coerced.budgetAmount ?? 0),
          hoursBudget: Number(coerced.hoursBudget ?? 0),
          status: String(coerced.status ?? "ACTIVE"),
          startDate: new Date(String(coerced.startDate)),
          endDate: coerced.endDate ? new Date(String(coerced.endDate)) : null,
        },
      });
      created = projectToRow(p, await db.client.findUnique({ where: { id: clientId } }));
      break;
    }
    case "tasks": {
      // The form sends the project NAME (what the column registry shows), not
      // the Prisma id. Look up the matching project by name first; fall back
      // to a direct id lookup.
      let projectId: string | undefined = undefined;
      if (coerced.projectId) {
        const byName = await db.project.findFirst({
          where: { projectName: String(coerced.projectId), isDeleted: false },
        });
        if (byName) projectId = byName.id;
        else {
          const byId = await db.project.findFirst({
            where: { id: String(coerced.projectId), isDeleted: false },
          });
          if (byId) projectId = byId.id;
        }
      }
      if (!projectId) {
        throw new Error("Project not found. Pick an existing project from the dropdown or set a valid projectId.");
      }
      const t = await db.task.create({
        data: {
          projectId,
          title: String(coerced.title),
          status: String(coerced.status ?? "TODO"),
          priority: String(coerced.priority ?? "Medium"),
          assigneeName: String(coerced.assigneeName),
          estimateHours: Number(coerced.estimateHours ?? 0),
          actualHours: Number(coerced.actualHours ?? 0),
          dueDate: coerced.dueDate ? new Date(String(coerced.dueDate)) : null,
        },
      });
      created = taskToRow(t, await db.project.findUnique({ where: { id: projectId } }));
      break;
    }
    case "timesheets": {
      const t = await db.timesheet.create({
        data: {
          employeeCode: String(coerced.employeeCode),
          projectName: String(coerced.projectName),
          taskTitle: String(coerced.taskTitle),
          entryDate: new Date(String(coerced.entryDate)),
          hours: Number(coerced.hours ?? 0),
          billable: coerced.billable as boolean | null ?? true,
          notes: coerced.notes as string | null,
          status: String(coerced.status ?? "DRAFT"),
        },
      });
      created = timesheetToRow(t);
      break;
    }
    default: {
      // Generic DynamicRow store.
      const mod = getModuleByKey(moduleKey);
      if (!mod) throw new Error("unknown module");
      // Generate a recordId like the synthesized rows do (UPPER-XXXX).
      const prefix = moduleKey.toUpperCase().slice(0, 8);
      const existing = await db.dynamicRow.count({ where: { moduleKey, isDeleted: false } });
      const rowKey = `${prefix}-${String(existing + 1).padStart(4, "0")}`;
      const data: Row = {
        recordId: rowKey,
        title: String(coerced.title ?? `${mod.name} • Item`),
        status: String(coerced.status ?? "New"),
        owner: String(coerced.owner ?? "Unassigned"),
        priority: String(coerced.priority ?? "Medium"),
        category: String(coerced.category ?? "General"),
        amount: Number(coerced.amount ?? 0),
        count: Number(coerced.count ?? 0),
        active: coerced.active as boolean | null ?? true,
        notes: coerced.notes as string | null,
        // Pass through any custom-column values from the user's payload.
        ...Object.fromEntries(
          Object.entries(coerced).filter(([k]) =>
            !["recordId", "title", "status", "owner", "priority", "category", "amount", "count", "active", "notes"].includes(k)
          )
        ),
      };
      const row = await db.dynamicRow.create({
        data: {
          moduleKey,
          rowKey,
          data: JSON.stringify(data),
          createdBy: userId,
          updatedBy: userId,
        },
      });
      created = { ...data, _rowId: row.id, createdAt: row.createdAt.toISOString().slice(0, 10), updatedAt: row.updatedAt.toISOString().slice(0, 10) };
      break;
    }
  }

  await db.auditLog.create({
    data: {
      userId,
      action: "row_created",
      entity: `module:${moduleKey}`,
      entityId: String(created.recordId ?? created.employeeCode ?? created.clientCode ?? created.projectCode ?? created.title ?? ""),
      before: null,
      after: JSON.stringify(created),
    },
  });
  return created;
}

// ---------------------------------------------------------------------------
// Update — for the generic store we patch the JSON payload. For seeded
// entities we update by their unique code/id.
// ---------------------------------------------------------------------------

export async function updateRow(moduleKey: string, rowId: string, payload: Row, userId: string): Promise<Row> {
  const columns = getColumnsForModule(moduleKey);
  // Don't coerce `recordId`/codes — they're the lookup key.
  const patch = coerceRow(payload, columns);
  delete patch.recordId;
  delete patch.employeeCode;
  delete patch.clientCode;
  delete patch.projectCode;

  let updated: Row;
  switch (moduleKey) {
    case "employees": {
      const before = await db.employee.findUnique({ where: { employeeCode: rowId } });
      if (!before) throw new Error("not found");
      const e = await db.employee.update({
        where: { employeeCode: rowId },
        data: {
          ...(patch.fullName !== undefined && { fullName: String(patch.fullName) }),
          ...(patch.email !== undefined && { email: String(patch.email) }),
          ...(patch.department !== undefined && { department: String(patch.department) }),
          ...(patch.designation !== undefined && { designation: String(patch.designation) }),
          ...(patch.joinDate !== undefined && { joinDate: new Date(String(patch.joinDate)) }),
          ...(patch.baseSalary !== undefined && { baseSalary: Number(patch.baseSalary) }),
          ...(patch.phone !== undefined && { phone: patch.phone as string | null }),
          ...(patch.country !== undefined && { country: patch.country as string | null }),
          ...(patch.status !== undefined && { status: String(patch.status) }),
        },
      });
      updated = employeeToRow(e);
      break;
    }
    case "clients": {
      const before = await db.client.findUnique({ where: { clientCode: rowId } });
      if (!before) throw new Error("not found");
      const c = await db.client.update({
        where: { clientCode: rowId },
        data: {
          ...(patch.companyName !== undefined && { companyName: String(patch.companyName) }),
          ...(patch.contactPerson !== undefined && { contactPerson: String(patch.contactPerson) }),
          ...(patch.email !== undefined && { email: String(patch.email) }),
          ...(patch.phone !== undefined && { phone: patch.phone as string | null }),
          ...(patch.country !== undefined && { country: String(patch.country) }),
          ...(patch.status !== undefined && { status: String(patch.status) }),
          ...(patch.creditLimit !== undefined && { creditLimit: Number(patch.creditLimit) }),
        },
      });
      updated = clientToRow(c);
      break;
    }
    case "projects": {
      const before = await db.project.findUnique({ where: { projectCode: rowId }, include: { client: true } });
      if (!before) throw new Error("not found");
      const p = await db.project.update({
        where: { projectCode: rowId },
        data: {
          ...(patch.projectName !== undefined && { projectName: String(patch.projectName) }),
          ...(patch.billingModel !== undefined && { billingModel: String(patch.billingModel) }),
          ...(patch.status !== undefined && { status: String(patch.status) }),
          ...(patch.budgetAmount !== undefined && { budgetAmount: Number(patch.budgetAmount) }),
          ...(patch.hoursBudget !== undefined && { hoursBudget: Number(patch.hoursBudget) }),
          ...(patch.startDate !== undefined && { startDate: new Date(String(patch.startDate)) }),
          ...(patch.endDate !== undefined && { endDate: patch.endDate ? new Date(String(patch.endDate)) : null }),
        },
        include: { client: true },
      });
      updated = projectToRow(p, p.client);
      break;
    }
    case "tasks": {
      const before = await db.task.findUnique({ where: { id: rowId }, include: { project: true } });
      if (!before) throw new Error("not found");
      const t = await db.task.update({
        where: { id: rowId },
        data: {
          ...(patch.title !== undefined && { title: String(patch.title) }),
          ...(patch.status !== undefined && { status: String(patch.status) }),
          ...(patch.priority !== undefined && { priority: String(patch.priority) }),
          ...(patch.assigneeName !== undefined && { assigneeName: String(patch.assigneeName) }),
          ...(patch.estimateHours !== undefined && { estimateHours: Number(patch.estimateHours) }),
          ...(patch.actualHours !== undefined && { actualHours: Number(patch.actualHours) }),
          ...(patch.dueDate !== undefined && { dueDate: patch.dueDate ? new Date(String(patch.dueDate)) : null }),
        },
        include: { project: true },
      });
      updated = taskToRow(t, t.project);
      break;
    }
    case "timesheets": {
      const before = await db.timesheet.findUnique({ where: { id: rowId } });
      if (!before) throw new Error("not found");
      const t = await db.timesheet.update({
        where: { id: rowId },
        data: {
          ...(patch.employeeCode !== undefined && { employeeCode: String(patch.employeeCode) }),
          ...(patch.projectName !== undefined && { projectName: String(patch.projectName) }),
          ...(patch.taskTitle !== undefined && { taskTitle: String(patch.taskTitle) }),
          ...(patch.entryDate !== undefined && { entryDate: new Date(String(patch.entryDate)) }),
          ...(patch.hours !== undefined && { hours: Number(patch.hours) }),
          ...(patch.billable !== undefined && { billable: Boolean(patch.billable) }),
          ...(patch.notes !== undefined && { notes: patch.notes as string | null }),
          ...(patch.status !== undefined && { status: String(patch.status) }),
        },
      });
      updated = timesheetToRow(t);
      break;
    }
    default: {
      const before = await db.dynamicRow.findUnique({ where: { moduleKey_rowKey: { moduleKey, rowKey: rowId } } });
      if (!before) throw new Error("not found");
      const oldData: Row = JSON.parse(before.data);
      const newData: Row = { ...oldData, ...patch };
      const row = await db.dynamicRow.update({
        where: { moduleKey_rowKey: { moduleKey, rowKey: rowId } },
        data: { data: JSON.stringify(newData), updatedBy: userId },
      });
      updated = { ...newData, _rowId: row.id, createdAt: row.createdAt.toISOString().slice(0, 10), updatedAt: row.updatedAt.toISOString().slice(0, 10) };
      break;
    }
  }

  await db.auditLog.create({
    data: {
      userId,
      action: "row_updated",
      entity: `module:${moduleKey}`,
      entityId: rowId,
      before: JSON.stringify(payload),
      after: JSON.stringify(updated),
    },
  });
  return updated;
}

// ---------------------------------------------------------------------------
// Delete — soft delete (isDeleted=true) for everything. We keep the row so
// audit history can still resolve it.
// ---------------------------------------------------------------------------

export async function deleteRow(moduleKey: string, rowId: string, userId: string): Promise<{ ok: true }> {
  switch (moduleKey) {
    case "employees":
      await db.employee.update({ where: { employeeCode: rowId }, data: { isDeleted: true, activeStatus: false } });
      break;
    case "clients":
      await db.client.update({ where: { clientCode: rowId }, data: { isDeleted: true, activeStatus: false } });
      break;
    case "projects":
      await db.project.update({ where: { projectCode: rowId }, data: { isDeleted: true, activeStatus: false } });
      break;
    case "tasks":
      await db.task.update({ where: { id: rowId }, data: { isDeleted: true, activeStatus: false } });
      break;
    case "timesheets":
      await db.timesheet.update({ where: { id: rowId }, data: { isDeleted: true, activeStatus: false } });
      break;
    default: {
      const existing = await db.dynamicRow.findUnique({ where: { moduleKey_rowKey: { moduleKey, rowKey: rowId } } });
      if (!existing) throw new Error("not found");
      await db.dynamicRow.update({
        where: { moduleKey_rowKey: { moduleKey, rowKey: rowId } },
        data: { isDeleted: true, updatedBy: userId },
      });
      break;
    }
  }
  await db.auditLog.create({
    data: {
      userId,
      action: "row_deleted",
      entity: `module:${moduleKey}`,
      entityId: rowId,
      before: null,
      after: null,
    },
  });
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Row normalisers — convert each Prisma entity to the wire shape used by the
// column registry. Kept in sync with /api/data/[moduleKey]/route.ts.
// ---------------------------------------------------------------------------

function safeDate(d: Date | string | null | undefined): string | null {
  if (!d) return null;
  const dt = typeof d === "string" ? new Date(d) : d;
  return isNaN(dt.getTime()) ? null : dt.toISOString().slice(0, 10);
}

function employeeToRow(e: any): Row {
  return {
    employeeCode: e.employeeCode,
    fullName: e.fullName,
    email: e.email,
    department: e.department,
    designation: e.designation,
    joinDate: safeDate(e.joinDate),
    baseSalary: Number(e.baseSalary),
    phone: e.phone,
    country: e.country,
    status: e.status,
    _rowId: e.id,
    createdAt: safeDate(e.createdAt),
    updatedAt: safeDate(e.updatedAt),
  };
}
function clientToRow(c: any): Row {
  return {
    clientCode: c.clientCode,
    companyName: c.companyName,
    contactPerson: c.contactPerson,
    email: c.email,
    phone: c.phone,
    country: c.country,
    status: c.status,
    creditLimit: Number(c.creditLimit),
    createdAt: safeDate(c.createdAt),
    _rowId: c.id,
  };
}
function projectToRow(p: any, client: any): Row {
  return {
    projectCode: p.projectCode,
    projectName: p.projectName,
    clientId: client?.companyName ?? p.clientId,
    billingModel: p.billingModel,
    status: p.status,
    budgetAmount: Number(p.budgetAmount),
    hoursBudget: Number(p.hoursBudget),
    startDate: safeDate(p.startDate),
    endDate: safeDate(p.endDate),
    _rowId: p.id,
    createdAt: safeDate(p.createdAt),
  };
}
function taskToRow(t: any, project: any): Row {
  return {
    title: t.title,
    projectId: project?.projectName ?? t.projectId,
    status: t.status,
    priority: t.priority,
    assigneeName: t.assigneeName,
    estimateHours: Number(t.estimateHours),
    actualHours: Number(t.actualHours),
    dueDate: safeDate(t.dueDate),
    createdAt: safeDate(t.createdAt),
    _rowId: t.id,
  };
}
function timesheetToRow(t: any): Row {
  return {
    employeeCode: t.employeeCode,
    projectName: t.projectName,
    taskTitle: t.taskTitle,
    entryDate: safeDate(t.entryDate),
    hours: Number(t.hours),
    billable: t.billable,
    status: t.status,
    notes: t.notes,
    createdAt: safeDate(t.createdAt),
    _rowId: t.id,
  };
}

// The row identifier used in URL paths / payloads. For seeded entities this
// is the unique code; for the generic store it's the `rowKey`.
export function getRowId(row: Row, moduleKey: string): string | null {
  switch (moduleKey) {
    case "employees": return (row.employeeCode as string) ?? null;
    case "clients":   return (row.clientCode as string) ?? null;
    case "projects":  return (row.projectCode as string) ?? null;
    case "tasks":     return (row._rowId as string) ?? null;
    case "timesheets":return (row._rowId as string) ?? null;
    default:          return (row.recordId as string) ?? null;
  }
}
