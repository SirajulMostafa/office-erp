"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { Users, Briefcase, FolderKanban, CheckSquare, Clock, TrendingUp, ArrowRight, type LucideIcon } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import type { DashboardData } from "@/hooks/use-erp";

interface Props {
  onOpenModule: (key: string) => void;
}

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
  row_created: "Created", row_updated: "Updated", row_deleted: "Deleted",
  view_pref_saved: "Saved view", view_pref_reset: "Reset view",
  view_preset_created: "Created preset", view_preset_updated: "Updated preset", view_preset_deleted: "Deleted preset",
  attendance_checkin: "Checked in", attendance_checkout: "Checked out",
  leave_applied: "Applied for leave", leave_approved: "Approved leave", leave_rejected: "Rejected leave",
  csv_import: "CSV import", csv_export: "CSV export",
};

export function Dashboard({ onOpenModule }: Props) {
  const q = useQuery({
    queryKey: ["dashboard"],
    queryFn: async () => {
      const r = await fetch("/api/dashboard");
      return (await r.json()) as DashboardData;
    },
    staleTime: 30_000,
  });

  if (q.isLoading || !q.data) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-8 w-64" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-28" />)}
        </div>
        <Skeleton className="h-64" />
      </div>
    );
  }

  const d = q.data;
  const k = d.kpis;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold mb-1">Welcome, {d.user.name}</h1>
        <p className="text-sm text-muted-foreground">Your role: <Badge variant="secondary" className="text-xs">{d.user.role}</Badge> — {d.accessibleModules.employees ? `${k.employees.total} employees` : ""} {d.accessibleModules.clients ? `· ${k.clients.total} clients` : ""} {d.accessibleModules.projects ? `· ${k.projects.active} active projects` : ""}</p>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {d.accessibleModules.employees && (
          <KpiCard icon={Users} label="Employees" value={k.employees.total} sub={`${k.employees.active} active · ${k.employees.onLeave} on leave`} tone="violet" onClick={() => onOpenModule("employees")} />
        )}
        {d.accessibleModules.clients && (
          <KpiCard icon={Briefcase} label="Clients" value={k.clients.total} sub={`${k.clients.active} active`} tone="blue" onClick={() => onOpenModule("clients")} />
        )}
        {d.accessibleModules.projects && (
          <KpiCard icon={FolderKanban} label="Projects" value={k.projects.total} sub={`${k.projects.active} active · ${k.projects.onHold} on hold`} tone="emerald" onClick={() => onOpenModule("projects")} />
        )}
        {d.accessibleModules.tasks && (
          <KpiCard icon={CheckSquare} label="Tasks" value={k.tasks.total} sub={`${k.tasks.byStatus.DONE ?? 0} done · ${k.tasks.byStatus.IN_PROGRESS ?? 0} in progress`} tone="amber" onClick={() => onOpenModule("tasks")} />
        )}
        {d.accessibleModules.timesheets && (
          <KpiCard icon={Clock} label="Hours logged" value={`${k.timesheets.totalHours.toFixed(0)}h`} sub={`${k.timesheets.billableHours.toFixed(0)}h billable`} tone="rose" onClick={() => onOpenModule("timesheets")} />
        )}
      </div>

      {/* Charts + recent activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {d.accessibleModules.employees && d.charts.employeesByDepartment.length > 0 && (
          <Card>
            <CardHeader><CardTitle className="text-sm">Employees by department</CardTitle></CardHeader>
            <CardContent>
              <div className="flex flex-col gap-2">
                {d.charts.employeesByDepartment.map((dept) => (
                  <div key={dept.name} className="flex items-center gap-2">
                    <span className="text-xs w-24 truncate">{dept.name}</span>
                    <div className="flex-1 h-4 bg-muted rounded overflow-hidden">
                      <div className="h-full bg-primary rounded" style={{ width: `${(dept.count / k.employees.total) * 100}%` }} />
                    </div>
                    <span className="text-xs tabular-nums w-6 text-right">{dept.count}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {d.recentActivity.length > 0 && (
          <Card>
            <CardHeader><CardTitle className="text-sm">Recent activity</CardTitle></CardHeader>
            <CardContent>
              <div className="flex flex-col gap-2">
                {d.recentActivity.slice(0, 8).map((a) => (
                  <div key={a.id} className="flex items-center gap-2 text-xs">
                    <span className="text-muted-foreground tabular-nums">{relativeTime(a.createdAt)}</span>
                    <span className="font-medium">{a.userName}</span>
                    <span className="text-muted-foreground">{ACTION_LABEL[a.action] ?? a.action}</span>
                    <span className="text-muted-foreground truncate">{a.entity}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      {d.accessibleModules.timesheets && d.charts.hoursLast7Days.length > 0 && (
        <Card>
          <CardHeader><CardTitle className="text-sm">Hours logged — last 7 days</CardTitle></CardHeader>
          <CardContent>
            <div className="flex items-end gap-2 h-32">
              {d.charts.hoursLast7Days.map((h) => (
                <div key={h.date} className="flex-1 flex flex-col items-center gap-1">
                  <div className="w-full bg-primary rounded-t" style={{ height: `${(h.hours / Math.max(...d.charts.hoursLast7Days.map((x) => x.hours), 1)) * 100}%` }} title={`${h.hours}h`} />
                  <span className="text-[10px] text-muted-foreground">{h.date.slice(5)}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

const TONE: Record<string, string> = {
  violet: "bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300",
  blue: "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300",
  emerald: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300",
  amber: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300",
  rose: "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300",
};

function KpiCard({ icon: Icon, label, value, sub, tone, onClick }: { icon: LucideIcon; label: string; value: React.ReactNode; sub: string; tone: string; onClick?: () => void }) {
  return (
    <Card className={cn("cursor-pointer hover:shadow-md transition", onClick)} onClick={onClick}>
      <CardHeader className="pb-2">
        <div className="flex items-center gap-2">
          <div className={cn("size-8 rounded-lg flex items-center justify-center", TONE[tone])}><Icon className="size-4" /></div>
          <span className="text-xs font-medium text-muted-foreground">{label}</span>
        </div>
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-semibold tabular-nums">{value}</div>
        <div className="text-xs text-muted-foreground mt-1">{sub}</div>
      </CardContent>
    </Card>
  );
}
