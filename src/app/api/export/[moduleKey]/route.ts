// GET /api/export/[moduleKey]?format=csv|xlsx
//   -> Streams the module's rows as a CSV file (xlsx fallback is plain CSV
//      too for the demo — full xlsx generation requires the xlsx package
//      which we haven't added). Headers are the module's column labels.
//
// We reuse the existing /api/data/[moduleKey] GET logic by calling the
// rowsFor() function indirectly. To avoid duplicating the per-module
// row-builder, we just hit the same /api/data endpoint internally and
// stream the result as CSV. (Production should refactor rowsFor into a
// shared lib.)

import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { getModuleByKey } from "@/lib/modules-registry";
import { getColumnsForModule } from "@/lib/columns-registry";
import { can, denyReason } from "@/lib/permissions";
import { db } from "@/lib/db";

// CSV escaping per RFC 4180.
function csvEscape(v: unknown): string {
  if (v === null || v === undefined) return "";
  const s = String(v);
  if (/[\n\r",]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

// Date helper — ISO yyyy-mm-dd.
function safeDate(d: Date | string | null | undefined): string | null {
  if (!d) return null;
  const dt = typeof d === "string" ? new Date(d) : d;
  return isNaN(dt.getTime()) ? null : dt.toISOString().slice(0, 10);
}

// Re-implement a minimal version of rowsFor() from the data/[moduleKey]
// route. We don't import it because it lives inside the route handler.
// (TODO: refactor to a shared lib.)
async function rowsFor(moduleKey: string): Promise<Record<string, unknown>[]> {
  switch (moduleKey) {
    case "employees": {
      const all = await db.employee.findMany({ where: { isDeleted: false }, orderBy: { employeeCode: "asc" } });
      return all.map((e) => ({
        employeeCode: e.employeeCode, fullName: e.fullName, email: e.email,
        department: e.department, designation: e.designation, joinDate: safeDate(e.joinDate),
        baseSalary: Number(e.baseSalary), phone: e.phone, country: e.country, status: e.status,
      }));
    }
    case "clients": {
      const all = await db.client.findMany({ where: { isDeleted: false }, orderBy: { clientCode: "asc" } });
      return all.map((c) => ({
        clientCode: c.clientCode, companyName: c.companyName, contactPerson: c.contactPerson,
        email: c.email, phone: c.phone, country: c.country, status: c.status,
        creditLimit: Number(c.creditLimit),
      }));
    }
    case "projects": {
      const all = await db.project.findMany({ where: { isDeleted: false }, orderBy: { projectCode: "asc" }, include: { client: true } });
      return all.map((p) => ({
        projectCode: p.projectCode, projectName: p.projectName,
        client: p.client?.companyName ?? p.clientId,
        billingModel: p.billingModel, status: p.status,
        budgetAmount: Number(p.budgetAmount), hoursBudget: Number(p.hoursBudget),
        startDate: safeDate(p.startDate), endDate: safeDate(p.endDate),
      }));
    }
    case "tasks": {
      const all = await db.task.findMany({ where: { isDeleted: false }, orderBy: { createdAt: "desc" }, include: { project: true } });
      return all.map((t) => ({
        title: t.title, project: t.project?.projectName ?? t.projectId,
        status: t.status, priority: t.priority, assigneeName: t.assigneeName,
        estimateHours: Number(t.estimateHours), actualHours: Number(t.actualHours),
        dueDate: safeDate(t.dueDate),
      }));
    }
    case "timesheets": {
      const all = await db.timesheet.findMany({ where: { isDeleted: false }, orderBy: { entryDate: "desc" } });
      return all.map((t) => ({
        employeeCode: t.employeeCode, projectName: t.projectName, taskTitle: t.taskTitle,
        entryDate: safeDate(t.entryDate), hours: Number(t.hours), billable: t.billable,
        status: t.status, notes: t.notes,
      }));
    }
    case "holidays": {
      const all = await db.holiday.findMany({ where: { active: true }, orderBy: { holidayDate: "asc" } });
      return all.map((h) => ({
        date: safeDate(h.holidayDate), name: h.name, type: h.type, description: h.description,
      }));
    }
    case "leave_requests": {
      const all = await db.leaveApplication.findMany({ orderBy: { appliedAt: "desc" } });
      return all.map((a) => ({
        applicationCode: a.applicationCode, employeeCode: a.employeeCode,
        leaveTypeKey: a.leaveTypeKey, startDate: safeDate(a.startDate), endDate: safeDate(a.endDate),
        days: Number(a.days), status: a.status, reason: a.reason, appliedAt: a.appliedAt.toISOString(),
      }));
    }
    default: {
      // DynamicRow store.
      const stored = await db.dynamicRow.findMany({
        where: { moduleKey, isDeleted: false },
        orderBy: { updatedAt: "desc" },
      });
      return stored.map((r) => {
        const data = JSON.parse(r.data) as Record<string, unknown>;
        return { ...data, _rowId: r.id, createdAt: safeDate(r.createdAt), updatedAt: safeDate(r.updatedAt) };
      });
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
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  if (!can(user.role, "read", moduleKey)) {
    return NextResponse.json(
      { error: "access denied", reason: denyReason(user.role, "read", moduleKey) },
      { status: 403 },
    );
  }

  const url = new URL(req.url);
  const format = url.searchParams.get("format") === "xlsx" ? "xlsx" : "csv";

  const rows = await rowsFor(moduleKey);
  const columns = getColumnsForModule(moduleKey);

  // Header: column labels (not keys — friendlier for re-import round-trip).
  const headerRow = columns.map((c) => csvEscape(c.label)).join(",");
  const lines: string[] = [headerRow];
  for (const r of rows) {
    lines.push(columns.map((c) => csvEscape(r[c.key])).join(","));
  }
  const csv = lines.join("\n");

  // Stamp audit log.
  await db.auditLog.create({
    data: {
      userId: user.id,
      action: "csv_export",
      entity: `module:${moduleKey}`,
      after: JSON.stringify({ rows: rows.length, format }),
    },
  });

  // We serve as CSV even if format=xlsx (Excel opens CSV transparently
  // when the MIME is right). Real xlsx would require the `xlsx` package
  // and a base64-encoded binary stream — out of scope here.
  const filename = `${moduleKey}_${new Date().toISOString().slice(0, 10)}.csv`;
  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": format === "xlsx" ? "application/vnd.ms-excel" : "text/csv",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
