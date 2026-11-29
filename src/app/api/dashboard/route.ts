import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";

// GET /api/dashboard  ->  aggregate KPIs across the 5 seeded entities +
// recent audit entries. Used by the home page <Dashboard>.

export async function GET(req: Request) {
  const user = await getCurrentUser(req);
  if (!user) return NextResponse.json({ error: "no session" }, { status: 401 });

  // Run queries in parallel — each is independent.
  const [employees, clients, projects, tasks, timesheets, recentAudit] = await Promise.all([
    can(user.role, "read", "employees")
      ? db.employee.findMany({ where: { isDeleted: false } })
      : Promise.resolve([]),
    can(user.role, "read", "clients")
      ? db.client.findMany({ where: { isDeleted: false } })
      : Promise.resolve([]),
    can(user.role, "read", "projects")
      ? db.project.findMany({ where: { isDeleted: false } })
      : Promise.resolve([]),
    can(user.role, "read", "tasks")
      ? db.task.findMany({ where: { isDeleted: false } })
      : Promise.resolve([]),
    can(user.role, "read", "timesheets")
      ? db.timesheet.findMany({ where: { isDeleted: false } })
      : Promise.resolve([]),
    db.auditLog.findMany({
      take: 8,
      orderBy: { createdAt: "desc" },
      include: { user: { select: { name: true, email: true, role: true } } },
    }),
  ]);

  // ----- KPIs -----
  const employeeCount = employees.length;
  const activeEmployees = employees.filter((e) => e.status === "ACTIVE").length;
  const onLeaveEmployees = employees.filter((e) => e.status === "ON_LEAVE").length;

  const clientCount = clients.length;
  const activeClients = clients.filter((c) => c.status === "ACTIVE").length;
  const totalCreditLimit = clients.reduce((s, c) => s + Number(c.creditLimit), 0);

  const projectCount = projects.length;
  const activeProjects = projects.filter((p) => p.status === "ACTIVE").length;
  const onHoldProjects = projects.filter((p) => p.status === "ON_HOLD").length;
  const completedProjects = projects.filter((p) => p.status === "COMPLETED").length;
  const totalBudget = projects.reduce((s, p) => s + Number(p.budgetAmount), 0);
  const totalHoursBudget = projects.reduce((s, p) => s + Number(p.hoursBudget), 0);

  const taskCount = tasks.length;
  const tasksByStatus = {
    TODO: tasks.filter((t) => t.status === "TODO").length,
    IN_PROGRESS: tasks.filter((t) => t.status === "IN_PROGRESS").length,
    REVIEW: tasks.filter((t) => t.status === "REVIEW").length,
    QA: tasks.filter((t) => t.status === "QA").length,
    DONE: tasks.filter((t) => t.status === "DONE").length,
  };
  const tasksByPriority = {
    Low: tasks.filter((t) => t.priority === "Low").length,
    Medium: tasks.filter((t) => t.priority === "Medium").length,
    High: tasks.filter((t) => t.priority === "High").length,
    Critical: tasks.filter((t) => t.priority === "Critical").length,
  };

  const timesheetCount = timesheets.length;
  const totalHoursLogged = timesheets.reduce((s, t) => s + Number(t.hours), 0);
  const billableHours = timesheets.filter((t) => t.billable).reduce((s, t) => s + Number(t.hours), 0);
  const nonBillableHours = totalHoursLogged - billableHours;
  const timesheetStatus = {
    DRAFT: timesheets.filter((t) => t.status === "DRAFT").length,
    SUBMITTED: timesheets.filter((t) => t.status === "SUBMITTED").length,
    APPROVED: timesheets.filter((t) => t.status === "APPROVED").length,
    REJECTED: timesheets.filter((t) => t.status === "REJECTED").length,
  };

  // Employees by department (for the chart)
  const byDept: Record<string, number> = {};
  for (const e of employees) {
    byDept[e.department] = (byDept[e.department] ?? 0) + 1;
  }
  const employeesByDepartment = Object.entries(byDept)
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);

  // Recent activity feed (top 8 audit entries, lightweight shape).
  const recentActivity = recentAudit.map((r) => ({
    id: r.id,
    userName: r.user?.name ?? "unknown",
    userRole: r.user?.role ?? null,
    action: r.action,
    entity: r.entity,
    entityId: r.entityId,
    createdAt: r.createdAt,
  }));

  // Hourly timesheet distribution — last 7 days (rounded to the day).
  const sevenAgo = new Date(Date.now() - 7 * 24 * 3600 * 1000);
  const recentTimesheets = timesheets.filter((t) => t.entryDate >= sevenAgo);
  const hoursByDay: Record<string, number> = {};
  for (let i = 6; i >= 0; i--) {
    const d = new Date(Date.now() - i * 24 * 3600 * 1000);
    const key = d.toISOString().slice(0, 10);
    hoursByDay[key] = 0;
  }
  for (const t of recentTimesheets) {
    const key = t.entryDate.toISOString().slice(0, 10);
    if (key in hoursByDay) hoursByDay[key] += Number(t.hours);
  }
  const hoursLast7Days = Object.entries(hoursByDay).map(([date, hours]) => ({ date, hours }));

  return NextResponse.json({
    user: { id: user.id, name: user.name, role: user.role },
    kpis: {
      employees: { total: employeeCount, active: activeEmployees, onLeave: onLeaveEmployees },
      clients: { total: clientCount, active: activeClients, totalCreditLimit },
      projects: {
        total: projectCount,
        active: activeProjects,
        onHold: onHoldProjects,
        completed: completedProjects,
        totalBudget,
        totalHoursBudget,
      },
      tasks: {
        total: taskCount,
        byStatus: tasksByStatus,
        byPriority: tasksByPriority,
      },
      timesheets: {
        total: timesheetCount,
        totalHours: totalHoursLogged,
        billableHours,
        nonBillableHours,
        byStatus: timesheetStatus,
      },
    },
    charts: {
      employeesByDepartment,
      hoursLast7Days,
    },
    recentActivity,
    accessibleModules: {
      employees: can(user.role, "read", "employees"),
      clients: can(user.role, "read", "clients"),
      projects: can(user.role, "read", "projects"),
      tasks: can(user.role, "read", "tasks"),
      timesheets: can(user.role, "read", "timesheets"),
    },
  });
}
