// Permission matrix — single source of truth for what each role can do per
// module and per action. Driven by the ERP guideline (Table 17):
//
//   SUPER_ADMIN  — full access to all 10 domains
//   FINANCE      — Billing, Expenses, AP/AR, Payroll, Bank Ledger
//   HR           — Employees, Recruiting, Attendance, Leave, Payroll prep
//   PM           — Clients (assigned), Projects, Sprints, Timesheets, QA
//   DEVELOPER    — assigned projects/tasks/timers, own attendance/leave
//   GUEST        — read-only on their own client_id
//
// Actions: read | create | update | delete | customize_view
//
// `customize_view` is always allowed for any logged-in user — per-user view
// preferences are role-agnostic. The other four are enforced by the API.

import { getModuleByKey } from "@/lib/modules-registry";

export type Role = "SUPER_ADMIN" | "FINANCE" | "HR" | "PM" | "DEVELOPER" | "GUEST";
export type Action = "read" | "create" | "update" | "delete" | "customize_view";

// ---------------------------------------------------------------------------
// Domain → role baseline (read + write)
// ---------------------------------------------------------------------------

const DOMAIN_READ: Record<Role, Set<number>> = {
  // SUPER_ADMIN sees every domain.
  SUPER_ADMIN: new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]),
  // FINANCE: Invoicing & Finance (5), Time & Attendance (4) for payroll, plus
  // the HR module read-only for salary data (6), and Admin dashboards (10).
  FINANCE: new Set([4, 5, 6, 10]),
  // HR: Team Capacity (3), Time & Attendance (4), HR & Payroll (6), plus
  // Admin (10) for user accounts.
  HR: new Set([3, 4, 6, 10]),
  // PM: Clients (1), Projects (2), Team Capacity (3), Time (4), Engineering
  // & QA (7), Document Vault (9) for SOW/MSA, Admin dashboards (10).
  PM: new Set([1, 2, 3, 4, 7, 9, 10]),
  // DEVELOPER: Projects (2), Time (4) for own attendance, Engineering & QA
  // (7), Document Vault (9) for project docs.
  DEVELOPER: new Set([2, 4, 7, 9]),
  // GUEST: Clients (1) only, and read-only.
  GUEST: new Set([1]),
};

const DOMAIN_WRITE: Record<Role, Set<number>> = {
  SUPER_ADMIN: new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]),
  FINANCE:     new Set([5]),
  HR:          new Set([3, 4, 6]),
  PM:          new Set([1, 2, 3, 4, 7]),
  DEVELOPER:   new Set([2, 4, 7]),
  GUEST:       new Set(),
};

// ---------------------------------------------------------------------------
// Per-module overrides (e.g. a DEVELOPER can create timesheets but not
// projects; HR can read but not write Finance modules). These take
// precedence over the domain-level matrix.
// ---------------------------------------------------------------------------

const READ_OVERRIDES: Record<string, Partial<Record<Role, boolean>>> = {
  // Audit log is readable by everyone — it's the company's transparency record.
  audit_trail: { GUEST: true, DEVELOPER: true, FINANCE: true, HR: true, PM: true, SUPER_ADMIN: true },
  // Everyone can see the CEO dashboard.
  ceo_dashboard: { GUEST: false, DEVELOPER: true, FINANCE: true, HR: true, PM: true, SUPER_ADMIN: true },
};

const WRITE_OVERRIDES: Record<string, Partial<Record<Role, boolean>>> = {
  // Only SUPER_ADMIN and HR can manage employees.
  employees: { FINANCE: false, HR: true, PM: false, DEVELOPER: false, GUEST: false, SUPER_ADMIN: true },
  // Only SUPER_ADMIN and PM can manage clients.
  clients: { FINANCE: false, HR: false, PM: true, DEVELOPER: false, GUEST: false, SUPER_ADMIN: true },
  // Only SUPER_ADMIN and PM can manage projects.
  projects: { FINANCE: false, HR: false, PM: true, DEVELOPER: false, GUEST: false, SUPER_ADMIN: true },
  // Tasks: PM and SUPER_ADMIN fully manage; DEVELOPER can create and update
  // (they're assigned tasks and update their own status); not delete.
  tasks: { FINANCE: false, HR: false, PM: true, DEVELOPER: true, GUEST: false, SUPER_ADMIN: true },
  // Timesheets: everyone except GUEST can submit their own.
  timesheets: { FINANCE: true, HR: true, PM: true, DEVELOPER: true, GUEST: false, SUPER_ADMIN: true },
  // Audit trail is read-only for everyone (no create/update/delete via UI).
  audit_trail: { SUPER_ADMIN: false, FINANCE: false, HR: false, PM: false, DEVELOPER: false, GUEST: false },
  // CEO dashboard is read-only.
  ceo_dashboard: { SUPER_ADMIN: false, FINANCE: false, HR: false, PM: false, DEVELOPER: false, GUEST: false },
  // Attendance: everyone clocks in/out (own); managers / HR / Super can read
  // team summaries; leave-types + holidays are HR/Super only.
  attendance: { FINANCE: false, HR: true, PM: true, DEVELOPER: true, GUEST: false, SUPER_ADMIN: true },
  monthly_attendance: { FINANCE: true, HR: true, PM: true, DEVELOPER: false, GUEST: false, SUPER_ADMIN: true },
  leave_requests: { FINANCE: false, HR: true, PM: true, DEVELOPER: false, GUEST: false, SUPER_ADMIN: true },
  leave_policy: { FINANCE: false, HR: true, PM: true, DEVELOPER: false, GUEST: false, SUPER_ADMIN: true },
  leave_types: { FINANCE: false, HR: true, PM: false, DEVELOPER: false, GUEST: false, SUPER_ADMIN: true },
  holidays: { FINANCE: false, HR: true, PM: false, DEVELOPER: false, GUEST: false, SUPER_ADMIN: true },
};

// Delete overrides — separate from write so we can let a role update without
// granting delete. Falls back to WRITE_OVERRIDES if not present here.
const DELETE_OVERRIDES: Record<string, Partial<Record<Role, boolean>>> = {
  // Developers can create/update tasks but not delete them.
  tasks: { DEVELOPER: false },
  // Leave types + holidays are HR/SUPER_ADMIN only — already enforced by write,
  // but explicitly deny here too.
  leave_types: { FINANCE: false, PM: false, DEVELOPER: false, GUEST: false },
  holidays: { FINANCE: false, PM: false, DEVELOPER: false, GUEST: false },
};

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/** Returns true if `role` is allowed to perform `action` on `moduleKey`. */
export function can(role: string, action: Action, moduleKey: string): boolean {
  const r = role as Role;
  if (!r || !Object.values(["SUPER_ADMIN", "FINANCE", "HR", "PM", "DEVELOPER", "GUEST"]).includes(r)) {
    return false;
  }
  // Per-user view customization is always allowed for any logged-in user.
  if (action === "customize_view") return true;

  // Delete: check DELETE_OVERRIDES first, then fall back to WRITE_OVERRIDES.
  if (action === "delete") {
    const dO = DELETE_OVERRIDES[moduleKey]?.[r];
    if (dO !== undefined) return dO;
  }

  // Per-module overrides win next.
  if (action === "read") {
    const o = READ_OVERRIDES[moduleKey]?.[r];
    if (o !== undefined) return o;
  } else {
    // create / update / delete (after delete override check above)
    const o = WRITE_OVERRIDES[moduleKey]?.[r];
    if (o !== undefined) return o;
  }

  // Fall back to domain-level matrix.
  const mod = getModuleByKey(moduleKey);
  if (!mod) return false;

  if (action === "read") {
    return DOMAIN_READ[r].has(mod.domainIndex);
  }
  // For create/update/delete actions — require write access on the domain.
  return DOMAIN_WRITE[r].has(mod.domainIndex);
}

/**
 * Returns the full permission row for `role` × `moduleKey` — useful for the
 * UI to render the right buttons (hide New / disable Edit / etc).
 */
export function permissionRow(role: string, moduleKey: string): {
  read: boolean;
  create: boolean;
  update: boolean;
  delete: boolean;
  customize_view: boolean;
} {
  return {
    read: can(role, "read", moduleKey),
    create: can(role, "create", moduleKey),
    update: can(role, "update", moduleKey),
    delete: can(role, "delete", moduleKey),
    customize_view: can(role, "customize_view", moduleKey),
  };
}

/** Returns a friendly explanation of why an action was denied — for 403 responses. */
export function denyReason(role: string, action: Action, moduleKey: string): string {
  const roleLabel: Record<Role, string> = {
    SUPER_ADMIN: "Super Admin",
    FINANCE: "Finance",
    HR: "HR",
    PM: "Project Manager",
    DEVELOPER: "Developer",
    GUEST: "Guest",
  };
  return `Role "${roleLabel[role as Role] ?? role}" cannot ${action} rows in module "${moduleKey}". Contact your administrator if you need this permission.`;
}

/** Returns the list of modules a role can read — for the sidebar filtering. */
export function readableModules(role: string, moduleKeys: string[]): string[] {
  return moduleKeys.filter((k) => can(role, "read", k));
}
