import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { getModuleByKey } from "@/lib/modules-registry";
import { getColumnsForModule } from "@/lib/columns-registry";
import { createRow, validateRow } from "@/lib/crud";
import { can, denyReason } from "@/lib/permissions";

// GET /api/data/<moduleKey>?search=... — returns rows for a module as a flat
// array of objects keyed by the column registry's `key` names. We normalise
// the 5 seeded entities into the same shape so the <DynamicDataTable> can
// render them through one code path. For unseeded modules we synthesize
// placeholder rows from the module's metadata so the dynamic column feature
// is exercisable across all 110 modules. Real user-created rows from the
// DynamicRow store are merged in on top of the synthetic ones.
//
// POST /api/data/<moduleKey>  body: { row: { col: value, ... } }
//   -> Creates a new row. Returns the created row, or { error, errors }.

type Row = Record<string, unknown>;

const safeDate = (d: Date | string | null | undefined): string | null => {
  if (!d) return null;
  const dt = typeof d === "string" ? new Date(d) : d;
  return isNaN(dt.getTime()) ? null : dt.toISOString().slice(0, 10);
};

async function rowsFor(moduleKey: string, search: string): Promise<Row[]> {
  const q = search.trim().toLowerCase();
  const match = (s: string | null | undefined) =>
    !q || (s ?? "").toLowerCase().includes(q);

  switch (moduleKey) {
    case "employees": {
      const all = await db.employee.findMany({ where: { isDeleted: false }, orderBy: { employeeCode: "asc" } });
      return all
        .filter((e) => match(`${e.employeeCode} ${e.fullName} ${e.email} ${e.department} ${e.designation}`))
        .map((e) => ({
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
        }));
    }
    case "clients": {
      const all = await db.client.findMany({ where: { isDeleted: false }, orderBy: { clientCode: "asc" } });
      return all
        .filter((c) => match(`${c.clientCode} ${c.companyName} ${c.contactPerson} ${c.email} ${c.country}`))
        .map((c) => ({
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
        }));
    }
    case "projects": {
      const all = await db.project.findMany({ where: { isDeleted: false }, orderBy: { projectCode: "asc" }, include: { client: true } });
      return all
        .filter((p) => match(`${p.projectCode} ${p.projectName} ${p.client?.companyName} ${p.status}`))
        .map((p) => ({
          projectCode: p.projectCode,
          projectName: p.projectName,
          clientId: p.client?.companyName ?? p.clientId,
          billingModel: p.billingModel,
          status: p.status,
          budgetAmount: Number(p.budgetAmount),
          hoursBudget: Number(p.hoursBudget),
          startDate: safeDate(p.startDate),
          endDate: safeDate(p.endDate),
          _rowId: p.id,
          createdAt: safeDate(p.createdAt),
        }));
    }
    case "tasks": {
      const all = await db.task.findMany({ where: { isDeleted: false }, orderBy: { createdAt: "desc" }, include: { project: true } });
      return all
        .filter((t) => match(`${t.title} ${t.assigneeName} ${t.status} ${t.priority} ${t.project?.projectName}`))
        .map((t) => ({
          title: t.title,
          projectId: t.project?.projectName ?? t.projectId,
          status: t.status,
          priority: t.priority,
          assigneeName: t.assigneeName,
          estimateHours: Number(t.estimateHours),
          actualHours: Number(t.actualHours),
          dueDate: safeDate(t.dueDate),
          createdAt: safeDate(t.createdAt),
          _rowId: t.id,
        }));
    }
    case "timesheets": {
      const all = await db.timesheet.findMany({ where: { isDeleted: false }, orderBy: { entryDate: "desc" } });
      return all
        .filter((t) => match(`${t.employeeCode} ${t.projectName} ${t.taskTitle} ${t.status}`))
        .map((t) => ({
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
        }));
    }
    default: {
      // 1. Real user-created rows from the DynamicRow store.
      const stored = await db.dynamicRow.findMany({
        where: { moduleKey, isDeleted: false },
        orderBy: { updatedAt: "desc" },
      });
      const userRows: Row[] = stored.map((r) => {
        const data = JSON.parse(r.data) as Row;
        return {
          ...data,
          _rowId: r.id,
          _isUserRow: true,
          createdAt: r.createdAt.toISOString().slice(0, 10),
          updatedAt: r.updatedAt.toISOString().slice(0, 10),
        };
      });

      // 2. Synthetic placeholder rows so the dynamic column feature is
      // exercisable even before the user has created anything.
      const mod = getModuleByKey(moduleKey);
      if (!mod) return userRows;
      const statuses = ["New", "Open", "In Progress", "On Hold", "Closed"];
      const priorities = ["Low", "Medium", "High", "Critical"];
      const categories = ["General", "Operations", "Compliance", "Reporting", "Engineering"];
      const owners = ["Arnob Rahman", "Maya Khan", "Tahsin Alam", "Farhan Ahmed", "Sara Begum", "Nadia Islam"];
      const out: Row[] = [];
      const existingKeys = new Set(userRows.map((r) => r.recordId));
      let n = 1;
      for (let i = 1; i <= 25; i++) {
        const recordId = `${mod.key.toUpperCase().slice(0, 8)}-${String(i).padStart(4, "0")}`;
        if (existingKeys.has(recordId)) continue; // don't duplicate user rows
        const created = new Date(Date.now() - i * 36 * 3600 * 1000);
        out.push({
          recordId,
          title: `${mod.name} • Item ${n}`,
          status: statuses[i % statuses.length],
          owner: owners[i % owners.length],
          priority: priorities[i % priorities.length],
          category: categories[i % categories.length],
          amount: 1000 * i,
          count: i,
          createdAt: safeDate(created),
          updatedAt: safeDate(new Date(created.getTime() + 2 * 3600 * 1000)),
          active: i % 4 !== 0,
          notes: i % 3 === 0 ? "Auto-generated placeholder row for this module's list view." : null,
          _isSample: true,
        });
        n++;
      }
      const all = [...userRows, ...out];
      return q
        ? all.filter((r) => (String(r.title ?? "") + " " + String(r.recordId ?? "")).toLowerCase().includes(q))
        : all;
    }
  }
}

export async function GET(
  req: Request,
  { params }: { params: Promise<{ moduleKey: string }> },
) {
  const { moduleKey } = await params;
  if (!getModuleByKey(moduleKey)) {
    return NextResponse.json({ error: "unknown module" }, { status: 404 });
  }
  const user = await getCurrentUser(req);
  if (!user) return NextResponse.json({ error: "no session" }, { status: 401 });

  // RBAC — read access
  if (!can(user.role, "read", moduleKey)) {
    return NextResponse.json(
      { error: "access denied", reason: denyReason(user.role, "read", moduleKey) },
      { status: 403 },
    );
  }

  const url = new URL(req.url);
  const search = url.searchParams.get("search") ?? "";
  const rows = await rowsFor(moduleKey, search);
  return NextResponse.json({
    moduleKey,
    rows,
    total: rows.length,
    user: { id: user.id, name: user.name, role: user.role },
  });
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ moduleKey: string }> },
) {
  const { moduleKey } = await params;
  if (!getModuleByKey(moduleKey)) {
    return NextResponse.json({ error: "unknown module" }, { status: 404 });
  }
  const user = await getCurrentUser(req);
  if (!user) return NextResponse.json({ error: "no session" }, { status: 401 });

  // RBAC — create access
  if (!can(user.role, "create", moduleKey)) {
    return NextResponse.json(
      { error: "access denied", reason: denyReason(user.role, "create", moduleKey) },
      { status: 403 },
    );
  }

  const body = (await req.json().catch(() => null)) as { row?: Row } | null;
  if (!body?.row || typeof body.row !== "object") {
    return NextResponse.json({ error: "missing `row` body" }, { status: 400 });
  }

  const columns = getColumnsForModule(moduleKey);
  const errors = validateRow(moduleKey, body.row, columns, "create");
  if (errors) {
    return NextResponse.json({ error: "validation failed", errors }, { status: 422 });
  }

  try {
    const created = await createRow(moduleKey, body.row, user.id);
    return NextResponse.json({ ok: true, row: created });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Unknown error";
    // Common Prisma unique-constraint error → friendly message.
    if (msg.includes("Unique constraint")) {
      return NextResponse.json(
        { error: "A row with that code already exists. Please pick a unique code.", detail: msg },
        { status: 409 },
      );
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
