import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getColumnsForModule } from "@/lib/columns-registry";
import { getModuleByKey } from "@/lib/modules-registry";

// GET /api/columns?module=<key> — returns the column registry for a module.
// Pure registry response — no per-user data. User-defined custom columns
// are pulled from the caller's UserViewPreference (via /api/preferences) and
// merged client-side in <ModuleListPage>, so /api/columns stays stateless.
//
// We read from the typed registry as the single source of truth (the DB rows
// are a materialized copy for FK joins) so the engine keeps working even
// before re-seeding after schema changes.

export async function GET(req: Request) {
  const url = new URL(req.url);
  const moduleKey = url.searchParams.get("module");
  if (!moduleKey) {
    return NextResponse.json({ error: "missing `module` param" }, { status: 400 });
  }
  const mod = getModuleByKey(moduleKey);
  if (!mod) {
    return NextResponse.json({ error: "unknown module" }, { status: 404 });
  }
  const columns = getColumnsForModule(moduleKey);

  // For seeded modules we also surface the DB id so the client can resolve
  // view preferences by moduleId.
  const dbModule = await db.module.findUnique({ where: { key: moduleKey } });
  return NextResponse.json({
    module: { ...mod, id: dbModule?.id ?? null },
    columns,
  });
}
