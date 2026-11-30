"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { UserViewConfig, UserMeta, ViewPresetMeta } from "@/lib/types";

// ---- API helpers ----------------------------------------------------------
// Session cookies are sent automatically — no `x-erp-user-id` header needed.
const json = (r: Response) => r.json();
const noHeaders = {} as Record<string, string>;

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

export function useUserPreferences(moduleKey: string | null) {
  return useQuery({
    queryKey: ["preferences", moduleKey],
    queryFn: async () => {
      const r = await fetch(`/api/preferences?module=${moduleKey}`, { headers: noHeaders });
      return json(r) as Promise<{
        config: UserViewConfig;
        isDefault: boolean;
        userId: string;
        userName: string;
        userRole: string;
      }>;
    },
    enabled: !!moduleKey,
    staleTime: 0,
  });
}

export function useModuleData(moduleKey: string | null, search: string) {
  return useQuery({
    queryKey: ["module-data", moduleKey, search],
    queryFn: async () => {
      const url = new URL("/api/data/" + moduleKey, window.location.origin);
      if (search) url.searchParams.set("search", search);
      const r = await fetch(url.toString(), { headers: noHeaders });
      return json(r) as Promise<{ rows: any[]; total: number; user: UserMeta }>;
    },
    enabled: !!moduleKey,
  });
}

export function useSavePreferences(moduleKey: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (config: Partial<UserViewConfig>) => {
      const r = await fetch(`/api/preferences?module=${moduleKey}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(config),
      });
      return json(r);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["preferences", moduleKey] });
    },
  });
}

export function useResetPreferences(moduleKey: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const r = await fetch(`/api/preferences?module=${moduleKey}`, {
        method: "DELETE",
      });
      return json(r);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["preferences", moduleKey] });
    },
  });
}

// ---- View Presets ---------------------------------------------------------

export function usePresets(moduleKey: string | null) {
  return useQuery({
    queryKey: ["presets", moduleKey],
    queryFn: async () => {
      const r = await fetch(`/api/presets?module=${moduleKey}`);
      return json(r) as Promise<{ presets: ViewPresetMeta[] }>;
    },
    enabled: !!moduleKey,
    staleTime: 0,
  });
}

export function useSavePreset(moduleKey: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (args: { name: string; config: UserViewConfig; makeDefault?: boolean }) => {
      const r = await fetch(`/api/presets?module=${moduleKey}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(args),
      });
      return json(r);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["presets", moduleKey] });
    },
  });
}

export function useDeletePreset(moduleKey: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (presetId: string) => {
      const r = await fetch(`/api/presets?id=${presetId}`, { method: "DELETE" });
      return json(r);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["presets", moduleKey] });
    },
  });
}

export function useSetDefaultPreset(moduleKey: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (args: { presetId: string; makeDefault: boolean }) => {
      const r = await fetch(`/api/presets?id=${args.presetId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ makeDefault: args.makeDefault }),
      });
      return json(r);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["presets", moduleKey] });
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

export function useMe() {
  return useQuery({
    queryKey: ["me"],
    queryFn: async () => {
      const r = await fetch("/api/me");
      return json(r) as Promise<{
        user: (UserMeta & { twoFactorEnabled?: boolean; lastLoginAt?: string | null }) | null;
      }>;
    },
    staleTime: 60_000,
  });
}

// ---- Row CRUD -------------------------------------------------------------

export function useCreateRow(moduleKey: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (row: Record<string, unknown>) => {
      const r = await fetch(`/api/data/${moduleKey}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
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

export function useUpdateRow(moduleKey: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (args: { rowId: string; row: Record<string, unknown> }) => {
      const r = await fetch(`/api/data/${moduleKey}/${encodeURIComponent(args.rowId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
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

export function useDeleteRow(moduleKey: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (rowId: string) => {
      const r = await fetch(`/api/data/${moduleKey}/${encodeURIComponent(rowId)}`, {
        method: "DELETE",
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

export function usePermissions(moduleKey: string | null) {
  return useQuery({
    queryKey: ["permissions", moduleKey],
    queryFn: async () => {
      const r = await fetch(`/api/permissions?module=${moduleKey}`);
      return json(r) as Promise<{ module: string; role: string; perms: PermissionRow }>;
    },
    enabled: !!moduleKey,
    staleTime: 30_000,
  });
}

export function usePermissionsMatrix() {
  return useQuery({
    queryKey: ["permissions-matrix"],
    queryFn: async () => {
      const r = await fetch(`/api/permissions`);
      return json(r) as Promise<{ role: string; matrix: Record<string, PermissionRow> }>;
    },
    staleTime: 30_000,
  });
}

/// Returns the full role × module permission matrix for all 6 roles.
/// Only SUPER_ADMIN can access this — the API returns 403 for other roles.
export function useFullPermissionsMatrix() {
  return useQuery({
    queryKey: ["permissions-full-matrix"],
    queryFn: async () => {
      const r = await fetch(`/api/permissions?full=1`);
      return json(r) as Promise<{
        role: string;
        matrix: Record<string, PermissionRow>;
        fullMatrix: Record<string, Record<string, PermissionRow>>;
      }>;
    },
    staleTime: 60_000,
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

// ---- Auth ----------------------------------------------------------------

/// Calls /api/auth/login and returns the user on success. The session
/// cookie is set by the server, so subsequent requests are authenticated.
export function useLogin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (args: { email: string; password: string; twoFactorCode?: string }) => {
      const r = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(args),
      });
      const data = await r.json();
      if (!r.ok) {
        const err = new Error(data.error ?? "Login failed") as Error & { code?: string; status?: number };
        err.code = data.code;
        err.status = r.status;
        throw err;
      }
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["me"] });
    },
  });
}

export function useLogout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const r = await fetch("/api/auth/logout", { method: "POST" });
      return r.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["me"] });
      qc.clear();
    },
  });
}
