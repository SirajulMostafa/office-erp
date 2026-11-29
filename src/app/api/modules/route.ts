import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { DOMAINS, MODULES } from "@/lib/modules-registry";

// GET /api/modules — returns the 110-module catalog grouped by domain,
// for the sidebar.
export async function GET() {
  const modules = await db.module.findMany({ orderBy: { sortOrder: "asc" } });
  // Use the typed catalog as the canonical source even if the DB has stale
  // data; merge DB ids in for foreign-key lookups.
  const byKey = new Map(modules.map((m) => [m.key, m]));
  const out = MODULES.map((m) => ({
    ...m,
    id: byKey.get(m.key)?.id ?? null,
  }));
  return NextResponse.json({ domains: DOMAINS, modules: out });
}
