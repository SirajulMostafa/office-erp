import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getModuleByKey } from "@/lib/modules-registry";
import { permissionRow } from "@/lib/permissions";

// GET /api/permissions?module=<key>   -> { module, perms }
// GET /api/permissions                 -> { role, matrix: { [moduleKey]: perms } }
//
// Returns the caller's effective permission row (read/create/update/delete)
// for either a single module or every module in the catalog. Used by the UI
// to render/hide the New / Edit / Delete buttons.

export async function GET(req: Request) {
  const user = await getCurrentUser(req);
  if (!user) return NextResponse.json({ error: "no session" }, { status: 401 });

  const url = new URL(req.url);
  const moduleKey = url.searchParams.get("module");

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

  // Build the full matrix for the sidebar to filter on.
  const matrix: Record<string, ReturnType<typeof permissionRow>> = {};
  // We can't iterate the registry from the server without importing it — but
  // importing the registry is fine here (it's static data).
  const { MODULES } = await import("@/lib/modules-registry");
  for (const m of MODULES) {
    matrix[m.key] = permissionRow(user.role, m.key);
  }
  return NextResponse.json({ role: user.role, matrix });
}
