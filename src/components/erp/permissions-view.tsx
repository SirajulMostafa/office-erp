"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ShieldCheck, ShieldAlert, Eye, Plus, Pencil, Trash2, Lock, Unlock,
  CheckCircle2, XCircle, type LucideIcon,
} from "lucide-react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useMe, usePermissionsMatrix, useFullPermissionsMatrix, useModules,
} from "@/hooks/use-erp";
import type { PermissionRow } from "@/hooks/use-erp";
import type { ModuleMeta, DomainMeta } from "@/lib/types";
import { cn } from "@/lib/utils";

const ROLE_LABELS: Record<string, { label: string; tone: string }> = {
  SUPER_ADMIN: { label: "Super Admin", tone: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300" },
  FINANCE:     { label: "Finance / Accounts", tone: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300" },
  HR:          { label: "HR Manager", tone: "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300" },
  PM:          { label: "Project Manager", tone: "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300" },
  DEVELOPER:   { label: "Developer / Designer / QA", tone: "bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300" },
  GUEST:       { label: "Client Guest", tone: "bg-muted text-muted-foreground" },
};

const ROLE_DESCRIPTIONS: Record<string, string> = {
  SUPER_ADMIN: "Full access to all 10 domains. System settings, financial P&L, payroll approval, audit logs, user roles.",
  FINANCE: "Billing, Expenses, AP/AR, Payroll, Bank Ledger. Cannot modify code repos or HR performance reviews.",
  HR: "Employees, Recruiting, Attendance, Leave, Payroll Prep. Cannot view client source code or company bank balances.",
  PM: "Clients (assigned), Projects, Sprints, Timesheets, QA. Approves team timesheets & leave; no access to payroll/accounting.",
  DEVELOPER: "Assigned Projects, Tasks, Timers, Own Attendance/Leave. Can view own payslips & submit expenses; zero access to financial reports.",
  GUEST: "Assigned Project Status, UAT Sign-Off, Own Invoices. Strictly scoped to their own client_id; read-only on internal notes.",
};

export function PermissionsView({ showFullMatrix = false }: { showFullMatrix?: boolean }) {
  const { data: meData } = useMe();
  const { data: modData } = useModules();
  const permsQ = usePermissionsMatrix();
  const fullPermsQ = useFullPermissionsMatrix();

  const domains: DomainMeta[] = modData?.domains ?? [];
  const modules: ModuleMeta[] = modData?.modules ?? [];
  const myRole = meData?.user?.role ?? "DEVELOPER";
  const myMatrix = permsQ.data?.matrix ?? {};
  const fullMatrix = fullPermsQ.data?.fullMatrix ?? {};

  const roles = showFullMatrix
    ? (["SUPER_ADMIN", "FINANCE", "HR", "PM", "DEVELOPER", "GUEST"] as const)
    : [myRole];

  if (permsQ.isLoading || !modData || (showFullMatrix && fullPermsQ.isLoading)) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-32" />
        <Skeleton className="h-64" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold mb-1 flex items-center gap-2">
          <ShieldCheck className="size-6" />
          {showFullMatrix ? "Role & Permission Matrix" : "My Permissions"}
        </h1>
        <p className="text-sm text-muted-foreground">
          {showFullMatrix
            ? "Full breakdown of what each role can do across all 110 modules. Use this to audit access before granting a new role."
            : "Your current role and what you can do across the ERP. Greyed-out modules are not accessible to your role."}
        </p>
      </div>

      {/* Role cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {roles.map((role) => {
          const info = ROLE_LABELS[role] ?? { label: role, tone: "" };
          const desc = ROLE_DESCRIPTIONS[role] ?? "";
          const roleMatrix = showFullMatrix ? (fullMatrix[role] ?? {}) : (role === myRole ? myMatrix : {});
          const accessibleCount = modules.filter((m) => (roleMatrix[m.key] as any)?.read === true).length;
          const writableCount = modules.filter((m) => (roleMatrix[m.key] as any)?.create === true).length;
          return (
            <Card key={role} className={cn(role === myRole && !showFullMatrix && "border-primary")}>
              <CardHeader className="pb-2">
                <div className="flex items-center gap-2">
                  <span className={cn("inline-flex rounded-full px-2 py-0.5 text-xs font-medium", info.tone)}>
                    {info.label}
                  </span>
                  {role === myRole && <Badge variant="secondary" className="text-[10px]">YOUR ROLE</Badge>}
                </div>
                <CardDescription className="mt-1">{desc}</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="flex gap-4 text-sm">
                  <div>
                    <span className="text-2xl font-semibold tabular-nums">{accessibleCount}</span>
                    <span className="text-xs text-muted-foreground ml-1">modules visible</span>
                  </div>
                  <div>
                    <span className="text-2xl font-semibold tabular-nums">{writableCount}</span>
                    <span className="text-xs text-muted-foreground ml-1">modules writable</span>
                  </div>
                  <div>
                    <span className="text-2xl font-semibold tabular-nums">{modules.length - accessibleCount}</span>
                    <span className="text-xs text-muted-foreground ml-1">hidden</span>
                  </div>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Per-domain permission breakdown */}
      <div className="space-y-4">
        {domains.map((d) => {
          const domainModules = modules.filter((m) => m.domainIndex === d.index);
          if (domainModules.length === 0) return null;

          return (
            <Card key={d.index}>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm flex items-center gap-2">
                  <span className="text-muted-foreground">Domain {d.index}:</span> {d.name}
                  <Badge variant="outline" className="text-[10px]">{domainModules.length} modules</Badge>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  {showFullMatrix ? (
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b">
                          <th className="text-left p-2 sticky left-0 bg-background">Module</th>
                          {(["SUPER_ADMIN", "FINANCE", "HR", "PM", "DEVELOPER", "GUEST"] as const).map((r) => (
                            <th key={r} className="text-center p-2 min-w-[80px]">
                              <div className="flex flex-col items-center gap-0.5">
                                <span className={cn("inline-flex rounded-full px-1.5 py-0.5 text-[9px] font-medium", ROLE_LABELS[r].tone)}>
                                  {ROLE_LABELS[r].label.split(" ")[0]}
                                </span>
                              </div>
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {domainModules.map((m) => (
                          <tr key={m.key} className="border-b hover:bg-muted/30">
                            <td className="p-2 sticky left-0 bg-background">
                              <div className="flex flex-col">
                                <span className="font-medium truncate">{m.name}</span>
                                <span className="text-[10px] text-muted-foreground">{m.key}</span>
                              </div>
                            </td>
                            {(["SUPER_ADMIN", "FINANCE", "HR", "PM", "DEVELOPER", "GUEST"] as const).map((r) => (
                              <td key={r} className="p-2 text-center">
                                <PermCell role={r} moduleKey={m.key} matrix={myMatrix} fullMatrix={fullMatrix} />
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {domainModules.map((m) => {
                        const perms = myMatrix[m.key];
                        const canRead = perms?.read === true;
                        return (
                          <div key={m.key} className={cn("rounded-md border p-2.5 flex flex-col gap-1.5", canRead ? "bg-background" : "bg-muted/30 opacity-50")}>
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xs font-medium truncate flex-1">{m.name}</span>
                              {canRead ? <Badge variant="outline" className="text-[9px] uppercase shrink-0">{m.key}</Badge> : <Lock className="size-3 text-muted-foreground shrink-0" />}
                            </div>
                            {canRead ? (
                              <div className="flex items-center gap-1.5">
                                <PermIcon icon={Eye} on={perms?.read ?? false} label="Read" />
                                <PermIcon icon={Plus} on={perms?.create ?? false} label="Create" />
                                <PermIcon icon={Pencil} on={perms?.update ?? false} label="Edit" />
                                <PermIcon icon={Trash2} on={perms?.delete ?? false} label="Delete" />
                              </div>
                            ) : (
                              <span className="text-[10px] text-muted-foreground">Not accessible to your role</span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Legend */}
      <Card>
        <CardHeader><CardTitle className="text-sm">Legend</CardTitle></CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-4 text-xs">
            <div className="flex items-center gap-1.5"><CheckCircle2 className="size-4 text-emerald-600" /> Allowed</div>
            <div className="flex items-center gap-1.5"><XCircle className="size-4 text-rose-500" /> Denied</div>
            <div className="flex items-center gap-1.5"><Lock className="size-4 text-muted-foreground" /> Module hidden from sidebar</div>
            <div className="flex items-center gap-1.5"><Eye className="size-3.5" /> Read</div>
            <div className="flex items-center gap-1.5"><Plus className="size-3.5" /> Create</div>
            <div className="flex items-center gap-1.5"><Pencil className="size-3.5" /> Edit</div>
            <div className="flex items-center gap-1.5"><Trash2 className="size-3.5" /> Delete</div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function PermIcon({ icon: Icon, on, label }: { icon: LucideIcon; on: boolean; label: string }) {
  return (
    <span className={cn("inline-flex items-center gap-0.5 text-[10px]", on ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground/40")} title={on ? `${label}: Allowed` : `${label}: Denied`}>
      <Icon className="size-3" />
    </span>
  );
}

function PermCell({ role, moduleKey, matrix, fullMatrix }: { role: string; moduleKey: string; matrix: Record<string, PermissionRow>; fullMatrix: Record<string, Record<string, PermissionRow>> }) {
  const row = fullMatrix[role]?.[moduleKey] ?? matrix[moduleKey];
  if (!row) return <span className="text-[10px] text-muted-foreground">—</span>;
  return (
    <div className="flex justify-center gap-0.5">
      <MiniPerm on={row.read} icon={Eye} />
      <MiniPerm on={row.create} icon={Plus} />
      <MiniPerm on={row.update} icon={Pencil} />
      <MiniPerm on={row.delete} icon={Trash2} />
    </div>
  );
}

function MiniPerm({ on, icon: Icon }: { on: boolean; icon: LucideIcon }) {
  return <span className={cn("inline-flex", on ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground/30")}><Icon className="size-3" /></span>;
}
