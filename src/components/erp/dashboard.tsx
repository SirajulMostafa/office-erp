"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Building2, Users, FolderKanban, ListTodo, Clock, Wallet, TrendingUp,
  Activity, ArrowRight, RefreshCw, Crown, History,
} from "lucide-react";
import {
  Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
  Area, AreaChart,
} from "recharts";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";

// ---------------------------------------------------------------------------
// Dashboard data shape — mirror of /api/dashboard route
// ---------------------------------------------------------------------------

interface DashboardData {
  user: { id: string; name: string; role: string };
  kpis: {
    employees: { total: number; active: number; onLeave: number };
    clients: { total: number; active: number; totalCreditLimit: number };
    projects: { total: number; active: number; onHold: number; completed: number; totalBudget: number; totalHoursBudget: number };
    tasks: { total: number; byStatus: Record<string, number>; byPriority: Record<string, number> };
    timesheets: { total: number; totalHours: number; billableHours: number; nonBillableHours: number; byStatus: Record<string, number> };
  };
  charts: {
    employeesByDepartment: { name: string; count: number }[];
    hoursLast7Days: { date: string; hours: number }[];
  };
  recentActivity: {
    id: string; userName: string; userRole: string | null;
    action: string; entity: string; entityId: string | null;
    createdAt: string;
  }[];
  accessibleModules: {
    employees: boolean; clients: boolean; projects: boolean; tasks: boolean; timesheets: boolean;
  };
}

interface Props {
  onOpenModule: (key: string) => void;
  userId: string | null;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const currencyFmt = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const numFmt = new Intl.NumberFormat("en-US");

function relativeTime(d: Date | string): string {
  const dt = typeof d === "string" ? new Date(d) : d;
  const diff = (Date.now() - dt.getTime()) / 1000;
  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  if (diff < 86400 * 7) return `${Math.floor(diff / 86400)}d ago`;
  return dt.toLocaleDateString("en-CA");
}

const ACTION_LABEL: Record<string, string> = {
  row_created: "Created",
  row_updated: "Updated",
  row_deleted: "Deleted",
  view_pref_saved: "Saved view",
  view_pref_reset: "Reset view",
  view_preset_created: "Created preset",
  view_preset_updated: "Updated preset",
  view_preset_deleted: "Deleted preset",
};

const ACTION_TONE: Record<string, string> = {
  row_created: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300",
  row_updated: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300",
  row_deleted: "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300",
  view_pref_saved: "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300",
  view_pref_reset: "bg-muted text-muted-foreground",
  view_preset_created: "bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300",
  view_preset_updated: "bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300",
  view_preset_deleted: "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300",
};

const TASK_STATUS_COLORS: Record<string, string> = {
  TODO: "#94a3b8",
  IN_PROGRESS: "#f59e0b",
  REVIEW: "#3b82f6",
  QA: "#8b5cf6",
  DONE: "#10b981",
};

const DEPT_COLORS = ["#6366f1", "#10b981", "#f59e0b", "#ec4899", "#8b5cf6", "#06b6d4", "#ef4444", "#84cc16"];

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function KpiCard({
  label, value, sub, icon: Icon, tone, footer, onClick,
}: {
  label: string;
  value: string;
  sub?: string;
  icon: React.ComponentType<{ className?: string }>;
  tone: string;
  footer?: React.ReactNode;
  onClick?: () => void;
}) {
  return (
    <Card
      className={cn(
        "transition hover:shadow-md",
        onClick && "cursor-pointer",
      )}
      onClick={onClick}
    >
      <CardContent className="p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs uppercase tracking-wider text-muted-foreground font-medium">{label}</span>
          <span className={cn("inline-flex items-center justify-center rounded-md p-1.5", tone)}>
            <Icon className="h-3.5 w-3.5" />
          </span>
        </div>
        <div className="mt-2 text-2xl font-bold tabular-nums">{value}</div>
        {sub && <div className="text-xs text-muted-foreground mt-0.5">{sub}</div>}
        {footer && <div className="mt-2">{footer}</div>}
      </CardContent>
    </Card>
  );
}

function MiniBar({ label, value, total, color }: { label: string; value: number; total: number; color: string }) {
  const pct = total > 0 ? Math.round((value / total) * 100) : 0;
  return (
    <div className="flex items-center gap-2 text-xs">
      <span className="w-24 truncate text-muted-foreground">{label}</span>
      <div className="flex-1 h-2 rounded-full bg-muted overflow-hidden">
        <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: color }} />
      </div>
      <span className="w-12 text-right tabular-nums">{value}</span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main <Dashboard>
// ---------------------------------------------------------------------------

export function Dashboard({ onOpenModule, userId }: Props) {
  const q = useQuery({
    queryKey: ["dashboard", userId],
    queryFn: async () => {
      const r = await fetch("/api/dashboard", {
        headers: userId ? { "x-erp-user-id": userId } : {},
      });
      return (await r.json()) as DashboardData;
    },
    staleTime: 30_000,
    enabled: !!userId,
  });

  if (q.isLoading || !q.data) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-9 w-64" />
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
          {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-28" />)}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          <Skeleton className="h-64 lg:col-span-2" />
          <Skeleton className="h-64" />
        </div>
      </div>
    );
  }

  const d = q.data;
  const roleLabel: Record<string, string> = {
    SUPER_ADMIN: "Super Admin", FINANCE: "Finance", HR: "HR",
    PM: "Project Manager", DEVELOPER: "Developer", GUEST: "Guest",
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-2xl font-semibold flex items-center gap-2">
              <Crown className="h-5 w-5 text-amber-500" />
              CEO Dashboard
            </h1>
            <Badge variant="outline" className="text-xs">
              Welcome, {d.user.name} ({roleLabel[d.user.role] ?? d.user.role})
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            Real-time KPIs across the company. Click any card to drill into the underlying module.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => q.refetch()} disabled={q.isFetching}>
          <RefreshCw className={cn("h-3.5 w-3.5 mr-1.5", q.isFetching && "animate-spin")} />
          Refresh
        </Button>
      </div>

      {/* KPI row */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
        {d.accessibleModules.employees && (
          <KpiCard
            label="Employees"
            value={numFmt.format(d.kpis.employees.total)}
            sub={`${d.kpis.employees.active} active · ${d.kpis.employees.onLeave} on leave`}
            icon={Users}
            tone="bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300"
            onClick={() => onOpenModule("employees")}
          />
        )}
        {d.accessibleModules.clients && (
          <KpiCard
            label="Clients"
            value={numFmt.format(d.kpis.clients.total)}
            sub={`${d.kpis.clients.active} active · credit ${currencyFmt.format(d.kpis.clients.totalCreditLimit)}`}
            icon={Building2}
            tone="bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300"
            onClick={() => onOpenModule("clients")}
          />
        )}
        {d.accessibleModules.projects && (
          <KpiCard
            label="Projects"
            value={numFmt.format(d.kpis.projects.total)}
            sub={`${d.kpis.projects.active} active · ${d.kpis.projects.onHold} on hold · ${d.kpis.projects.completed} done`}
            icon={FolderKanban}
            tone="bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
            onClick={() => onOpenModule("projects")}
          />
        )}
        {d.accessibleModules.tasks && (
          <KpiCard
            label="Tasks"
            value={numFmt.format(d.kpis.tasks.total)}
            sub={`${d.kpis.tasks.byStatus.TODO} to-do · ${d.kpis.tasks.byStatus.IN_PROGRESS} in progress · ${d.kpis.tasks.byStatus.DONE} done`}
            icon={ListTodo}
            tone="bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300"
            onClick={() => onOpenModule("tasks")}
          />
        )}
        {d.accessibleModules.timesheets && (
          <KpiCard
            label="Hours Logged"
            value={`${numFmt.format(d.kpis.timesheets.totalHours)}h`}
            sub={`${d.kpis.timesheets.billableHours}h billable · ${d.kpis.timesheets.nonBillableHours}h non-bill`}
            icon={Clock}
            tone="bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300"
            onClick={() => onOpenModule("timesheets")}
          />
        )}
      </div>

      {/* Budget callout */}
      {d.accessibleModules.projects && (
        <Card>
          <CardContent className="p-4 flex items-center gap-4 flex-wrap">
            <span className="inline-flex items-center justify-center rounded-md p-2 bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
              <Wallet className="h-4 w-4" />
            </span>
            <div className="flex-1 min-w-0">
              <div className="text-xs uppercase tracking-wider text-muted-foreground font-medium">
                Total Project Budget
              </div>
              <div className="text-xl font-bold tabular-nums">{currencyFmt.format(d.kpis.projects.totalBudget)}</div>
              <div className="text-xs text-muted-foreground mt-0.5">
                {numFmt.format(d.kpis.projects.totalHoursBudget)}h budgeted across {d.kpis.projects.total} projects
              </div>
            </div>
            <Button variant="outline" size="sm" onClick={() => onOpenModule("projects")}>
              View projects <ArrowRight className="h-3.5 w-3.5 ml-1" />
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Charts row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        {/* Employees by department */}
        {d.accessibleModules.employees && d.charts.employeesByDepartment.length > 0 && (
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Users className="h-4 w-4 text-muted-foreground" />
                Employees by Department
              </CardTitle>
              <CardDescription>{d.charts.employeesByDepartment.length} departments</CardDescription>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={d.charts.employeesByDepartment} margin={{ top: 4, right: 12, bottom: 4, left: -16 }}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-muted/30" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} interval={0} angle={-12} textAnchor="end" height={50} />
                  <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{ fontSize: 12, borderRadius: 8, border: "1px solid hsl(var(--border))" }}
                    cursor={{ fill: "hsl(var(--muted))", opacity: 0.4 }}
                  />
                  <Bar dataKey="count" name="Employees" radius={[4, 4, 0, 0]}>
                    {d.charts.employeesByDepartment.map((_, i) => (
                      <Cell key={i} fill={DEPT_COLORS[i % DEPT_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        )}

        {/* Tasks by status (donut) */}
        {d.accessibleModules.tasks && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <ListTodo className="h-4 w-4 text-muted-foreground" />
                Tasks by Status
              </CardTitle>
              <CardDescription>{d.kpis.tasks.total} total tasks</CardDescription>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={200}>
                <PieChart>
                  <Pie
                    data={Object.entries(d.kpis.tasks.byStatus).map(([name, value]) => ({ name: name.replace(/_/g, " "), value }))}
                    dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={45} outerRadius={75} paddingAngle={2}
                  >
                    {Object.entries(d.kpis.tasks.byStatus).map(([k]) => (
                      <Cell key={k} fill={TASK_STATUS_COLORS[k] ?? "#94a3b8"} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8 }} />
                </PieChart>
              </ResponsiveContainer>
              <div className="flex flex-wrap items-center gap-2 mt-2">
                {Object.entries(d.kpis.tasks.byStatus).map(([k, v]) => (
                  <span key={k} className="inline-flex items-center gap-1.5 text-xs">
                    <span className="inline-block w-2.5 h-2.5 rounded-full" style={{ background: TASK_STATUS_COLORS[k] ?? "#94a3b8" }} />
                    {k.replace(/_/g, " ")}: <strong className="tabular-nums">{v}</strong>
                  </span>
                ))}
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Second chart row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        {/* Hours logged last 7 days (area chart) */}
        {d.accessibleModules.timesheets && (
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-muted-foreground" />
                Hours Logged — Last 7 Days
              </CardTitle>
              <CardDescription>{d.kpis.timesheets.totalHours}h total · {d.kpis.timesheets.billableHours}h billable</CardDescription>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={200}>
                <AreaChart data={d.charts.hoursLast7Days} margin={{ top: 4, right: 12, bottom: 4, left: -16 }}>
                  <defs>
                    <linearGradient id="hoursGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#8b5cf6" stopOpacity={0.4} />
                      <stop offset="100%" stopColor="#8b5cf6" stopOpacity={0.05} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-muted/30" />
                  <XAxis dataKey="date" tick={{ fontSize: 10 }} tickFormatter={(d: string) => d.slice(5)} />
                  <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{ fontSize: 12, borderRadius: 8 }}
                    formatter={(v: number) => [`${v}h`, "Hours"]}
                  />
                  <Area
                    type="monotone"
                    dataKey="hours"
                    stroke="#8b5cf6"
                    strokeWidth={2}
                    fill="url(#hoursGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        )}

        {/* Tasks by priority */}
        {d.accessibleModules.tasks && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Activity className="h-4 w-4 text-muted-foreground" />
                Tasks by Priority
              </CardTitle>
              <CardDescription>Prioritisation overview</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-2 pt-2">
              {Object.entries(d.kpis.tasks.byPriority).map(([k, v], i) => (
                <MiniBar
                  key={k}
                  label={k}
                  value={v}
                  total={d.kpis.tasks.total}
                  color={["#94a3b8", "#3b82f6", "#f59e0b", "#ef4444"][i]}
                />
              ))}
            </CardContent>
          </Card>
        )}
      </div>

      {/* Recent activity feed */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <History className="h-4 w-4 text-muted-foreground" />
            Recent Activity
          </CardTitle>
          <CardDescription>Latest changes across the company</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-1.5">
          {d.recentActivity.length === 0 ? (
            <div className="text-sm text-muted-foreground p-4 text-center">No recent activity.</div>
          ) : (
            d.recentActivity.map((a) => {
              const moduleKey = a.entity.startsWith("module:") ? a.entity.slice("module:".length) : a.entity;
              return (
                <div key={a.id} className="flex items-center gap-2 py-1.5 px-2 rounded-md hover:bg-muted/40 transition text-sm">
                  <Badge
                    variant="outline"
                    className={cn("text-[10px] uppercase tracking-wider font-medium", ACTION_TONE[a.action] ?? "bg-muted text-muted-foreground")}
                  >
                    {ACTION_LABEL[a.action] ?? a.action}
                  </Badge>
                  <span className="text-muted-foreground font-mono text-xs">{moduleKey}</span>
                  {a.entityId && <span className="text-xs text-muted-foreground/70 truncate max-w-[160px]">#{a.entityId}</span>}
                  <span className="ml-auto text-xs text-muted-foreground">
                    by <strong className="text-foreground">{a.userName}</strong> · {relativeTime(a.createdAt)}
                  </span>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>
    </div>
  );
}
