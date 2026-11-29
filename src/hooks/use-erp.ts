"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { UserViewConfig, UserMeta, ViewPresetMeta } from "@/lib/types";

// ---- API helpers ----------------------------------------------------------
const json = (r: Response) => r.json();
const authHdr = (uid: string | null) => (uid ? { "x-erp-user-id": uid } : {});

// ---- Queries --------------------------------------------------------------

export function useModules() {
  return useQuery({
    queryKey: ["modules"],
    queryFn: async () => {
      const r = await fetch("/api/modules");
      return json(r) as Promise<{ domains: any[]; modules: any[] }>;
    },
    staleTime: 60_000,
  });
}

export function useColumns(moduleKey: string | null) {
  return useQuery({
    queryKey: ["columns", moduleKey],
    queryFn: async () => {
      const r = await fetch(`/api/columns?module=${moduleKey}`);
      return json(r) as Promise<{ module: any; columns: any[] }>;
    },
    enabled: !!moduleKey,
    staleTime: 60_000,
  });
}

export function useUserPreferences(
  moduleKey: string | null,
  userId: string | null,
) {
  return useQuery({
    queryKey: ["preferences", moduleKey, userId],
    queryFn: async () => {
      const r = await fetch(`/api/preferences?module=${moduleKey}`, {
        headers: authHdr(userId),
      });
      return json(r) as Promise<{
        config: UserViewConfig;
        isDefault: boolean;
        userId: string;
        userName: string;
        userRole: string;
      }>;
    },
    enabled: !!moduleKey && !!userId,
    staleTime: 0,
  });
}

export function useModuleData(
  moduleKey: string | null,
  search: string,
  userId: string | null,
) {
  return useQuery({
    queryKey: ["module-data", moduleKey, search, userId],
    queryFn: async () => {
      const url = new URL("/api/data/" + moduleKey, window.location.origin);
      if (search) url.searchParams.set("search", search);
      const r = await fetch(url.toString(), { headers: authHdr(userId) });
      return json(r) as Promise<{ rows: any[]; total: number; user: UserMeta }>;
    },
    enabled: !!moduleKey && !!userId,
  });
}

export function useSavePreferences(moduleKey: string | null, userId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (config: Partial<UserViewConfig>) => {
      const r = await fetch(`/api/preferences?module=${moduleKey}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", ...authHdr(userId) },
        body: JSON.stringify(config),
      });
      return json(r);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["preferences", moduleKey, userId] });
    },
  });
}

export function useResetPreferences(moduleKey: string | null, userId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const r = await fetch(`/api/preferences?module=${moduleKey}`, {
        method: "DELETE",
        headers: authHdr(userId),
      });
      return json(r);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["preferences", moduleKey, userId] });
    },
  });
}

// ---- View Presets ---------------------------------------------------------

export function usePresets(moduleKey: string | null, userId: string | null) {
  return useQuery({
    queryKey: ["presets", moduleKey, userId],
    queryFn: async () => {
      const r = await fetch(`/api/presets?module=${moduleKey}`, {
        headers: authHdr(userId),
      });
      return json(r) as Promise<{ presets: ViewPresetMeta[] }>;
    },
    enabled: !!moduleKey && !!userId,
    staleTime: 0,
  });
}

export function useSavePreset(moduleKey: string | null, userId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (args: { name: string; config: UserViewConfig; makeDefault?: boolean }) => {
      const r = await fetch(`/api/presets?module=${moduleKey}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", ...authHdr(userId) },
        body: JSON.stringify(args),
      });
      return json(r);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["presets", moduleKey, userId] });
    },
  });
}

export function useDeletePreset(moduleKey: string | null, userId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (presetId: string) => {
      const r = await fetch(`/api/presets?id=${presetId}`, {
        method: "DELETE",
        headers: authHdr(userId),
      });
      return json(r);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["presets", moduleKey, userId] });
    },
  });
}

export function useSetDefaultPreset(moduleKey: string | null, userId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (args: { presetId: string; makeDefault: boolean }) => {
      const r = await fetch(`/api/presets?id=${args.presetId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...authHdr(userId) },
        body: JSON.stringify({ makeDefault: args.makeDefault }),
      });
      return json(r);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["presets", moduleKey, userId] });
    },
  });
}

export function useUsers() {
  return useQuery({
    queryKey: ["users"],
    queryFn: async () => {
      const r = await fetch("/api/users");
      return json(r) as Promise<{ users: UserMeta[] }>;
    },
    staleTime: 60_000,
  });
}

export function useMe(userId: string | null) {
  return useQuery({
    queryKey: ["me", userId],
    queryFn: async () => {
      const r = await fetch("/api/me", { headers: authHdr(userId) });
      return json(r) as Promise<{ user: UserMeta | null }>;
    },
    staleTime: 60_000,
  });
}

// ---- Row CRUD -------------------------------------------------------------

export function useCreateRow(moduleKey: string | null, userId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (row: Record<string, unknown>) => {
      const r = await fetch(`/api/data/${moduleKey}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHdr(userId) },
        body: JSON.stringify({ row }),
      });
      const data = await r.json();
      if (!r.ok) {
        const err = new Error(data.error ?? "Failed to create row") as Error & { reason?: string; status?: number };
        err.reason = data.reason;
        err.status = r.status;
        throw err;
      }
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["module-data", moduleKey] });
    },
  });
}

export function useUpdateRow(moduleKey: string | null, userId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (args: { rowId: string; row: Record<string, unknown> }) => {
      const r = await fetch(`/api/data/${moduleKey}/${encodeURIComponent(args.rowId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...authHdr(userId) },
        body: JSON.stringify({ row: args.row }),
      });
      const data = await r.json();
      if (!r.ok) {
        const err = new Error(data.error ?? "Failed to update row") as Error & { reason?: string; status?: number };
        err.reason = data.reason;
        err.status = r.status;
        throw err;
      }
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["module-data", moduleKey] });
    },
  });
}

export function useDeleteRow(moduleKey: string | null, userId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (rowId: string) => {
      const r = await fetch(`/api/data/${moduleKey}/${encodeURIComponent(rowId)}`, {
        method: "DELETE",
        headers: authHdr(userId),
      });
      const data = await r.json();
      if (!r.ok) {
        const err = new Error(data.error ?? "Failed to delete row") as Error & { reason?: string; status?: number };
        err.reason = data.reason;
        err.status = r.status;
        throw err;
      }
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["module-data", moduleKey] });
    },
  });
}

// ---- Audit log ------------------------------------------------------------

export interface AuditEntry {
  id: string;
  userId: string;
  userName: string;
  userEmail: string | null;
  userRole: string | null;
  action: string;
  entity: string;
  entityId: string | null;
  before: unknown;
  after: unknown;
  createdAt: string;
}

export function useAuditLog(actionFilter?: string, moduleFilter?: string) {
  return useQuery({
    queryKey: ["audit-log", actionFilter, moduleFilter],
    queryFn: async () => {
      const p = new URLSearchParams({ limit: "200" });
      if (actionFilter) p.set("action", actionFilter);
      if (moduleFilter) p.set("module", moduleFilter);
      const r = await fetch(`/api/audit-log?${p.toString()}`);
      return json(r) as Promise<{ entries: AuditEntry[]; total: number }>;
    },
    staleTime: 5_000,
  });
}

// ---- Permissions -----------------------------------------------------------

export interface PermissionRow {
  read: boolean;
  create: boolean;
  update: boolean;
  delete: boolean;
  customize_view: boolean;
}

export function usePermissions(moduleKey: string | null, userId: string | null) {
  return useQuery({
    queryKey: ["permissions", moduleKey, userId],
    queryFn: async () => {
      const r = await fetch(`/api/permissions?module=${moduleKey}`, {
        headers: authHdr(userId),
      });
      return json(r) as Promise<{ module: string; role: string; perms: PermissionRow }>;
    },
    enabled: !!moduleKey && !!userId,
    staleTime: 30_000,
  });
}

export function usePermissionsMatrix(userId: string | null) {
  return useQuery({
    queryKey: ["permissions-matrix", userId],
    queryFn: async () => {
      const r = await fetch(`/api/permissions`, {
        headers: authHdr(userId),
      });
      return json(r) as Promise<{ role: string; matrix: Record<string, PermissionRow> }>;
    },
    enabled: !!userId,
    staleTime: 30_000,
  });
}

// ---- Dashboard ------------------------------------------------------------

export interface DashboardData {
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

export function useDashboard() {
  return useQuery({
    queryKey: ["dashboard"],
    queryFn: async () => {
      const r = await fetch("/api/dashboard");
      return json(r) as Promise<DashboardData>;
    },
    staleTime: 30_000,
  });
}
