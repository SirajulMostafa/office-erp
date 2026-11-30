import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { getModuleByKey } from "@/lib/modules-registry";
import { permissionRow, can, type Role } from "@/lib/permissions";

// GET /api/permissions?module=<key>   -> { module, perms }
// GET /api/permissions                 -> { role, matrix: { [moduleKey]: perms } }
// GET /api/permissions?full=1         -> { role, matrix, fullMatrix: { [role]: { [moduleKey]: perms } } }
//
// Returns the caller's effective permission row (read/create/update/delete)
// for either a single module or every module in the catalog. Used by the UI
// to render/hide the New / Edit / Delete buttons.
//
// The ?full=1 variant returns the complete role x module matrix for all 6
// roles, used by the Admin > Permission Matrix view. Only SUPER_ADMIN can
// access the full matrix.

const ALL_ROLES: Role[] = ["SUPER_ADMIN", "FINANCE", "HR", "PM", "DEVELOPER", "GUEST"];

export async function GET(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });

  const url = new URL(req.url);
  const moduleKey = url.searchParams.get("module");
  const wantFull = url.searchParams.get("full") === "1";

  if (moduleKey) {
    if (!getModuleByKey(moduleKey)) {
      return NextResponse.json({ error: "unknown module" }, { status: 404 });
    }
    return NextResponse.json({
      module: moduleKey,
      role: user.role,
      perms: permissionRow(user.role, moduleKey),
    });
  }

  // Build the caller's own matrix for the sidebar filtering.
  const { MODULES } = await import("@/lib/modules-registry");
  const matrix: Record<string, ReturnType<typeof permissionRow>> = {};
  for (const m of MODULES) {
    matrix[m.key] = permissionRow(user.role, m.key);
  }

  // If the caller wants the full matrix (all roles x all modules), build it.
  // Only SUPER_ADMIN can see other roles' permissions.
  if (wantFull) {
    if (user.role !== "SUPER_ADMIN") {
      return NextResponse.json(
        { error: "access denied", reason: "Only SUPER_ADMIN can view the full role matrix." },
        { status: 403 },
      );
    }
    const fullMatrix: Record<string, Record<string, ReturnType<typeof permissionRow>>> = {};
    for (const role of ALL_ROLES) {
      fullMatrix[role] = {};
      for (const m of MODULES) {
        fullMatrix[role][m.key] = permissionRow(role, m.key);
      }
    }
    return NextResponse.json({ role: user.role, matrix, fullMatrix });
  }

  return NextResponse.json({ role: user.role, matrix });
}
