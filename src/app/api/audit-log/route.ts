import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

// GET /api/audit-log?limit=100&module=...&action=...
//   -> { entries: [{ id, userId, userName, action, entity, entityId, before, after, createdAt }] }
//
// Every CRUD + view-pref operation writes to the audit log. This endpoint
// surfaces the most recent entries for the audit-log module in the sidebar.
// Filters:
//   - module=<key>  — restrict to a single module (matches `entity` prefix "module:<key>")
//   - action=<...>  — restrict to a single action (row_created, view_pref_saved, ...)
//   - limit=<n>     — cap (default 100, max 500)

export async function GET(req: Request) {
  const user = await getCurrentUser(req);
  if (!user) return NextResponse.json({ error: "no session" }, { status: 401 });

  const url = new URL(req.url);
  const limit = Math.min(parseInt(url.searchParams.get("limit") ?? "100", 10) || 100, 500);
  const moduleFilter = url.searchParams.get("module");
  const actionFilter = url.searchParams.get("action");

  const where: { entity?: string; action?: string } = {};
  if (moduleFilter) where.entity = `module:${moduleFilter}`;
  if (actionFilter) where.action = actionFilter;

  const rows = await db.auditLog.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: limit,
    include: { user: { select: { id: true, name: true, email: true, role: true } } },
  });

  const entries = rows.map((r) => {
    let before: any = null, after: any = null;
    try { if (r.before) before = JSON.parse(r.before); } catch { /* keep raw */ }
    try { if (r.after)  after  = JSON.parse(r.after);  } catch { /* keep raw */ }
    return {
      id: r.id,
      userId: r.userId,
      userName: r.user?.name ?? "unknown",
      userEmail: r.user?.email ?? null,
      userRole: r.user?.role ?? null,
      action: r.action,
      entity: r.entity,
      entityId: r.entityId,
      before,
      after,
      createdAt: r.createdAt,
    };
  });

  return NextResponse.json({ entries, total: entries.length });
}
