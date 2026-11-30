// GET /api/leave-types
//   - Returns the catalog of leave types (Casual / Sick / Annual / Unpaid /
//     Maternity / Paternity). Used to populate dropdowns + the leave
//     application form.
//
// POST /api/leave-types  body: { key, name, color, defaultAnnualAllowance, ... }
//   - SUPER_ADMIN / HR only. Creates or updates a leave type.

import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { db } from "@/lib/db";
import { can } from "@/lib/permissions";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  const leaveTypes = await db.leaveType.findMany({
    where: { active: true },
    orderBy: { defaultAnnualAllowance: "desc" },
  });
  return NextResponse.json({ leaveTypes });
}

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  if (!can(user.role, "create", "leave_types")) {
    return NextResponse.json(
      { error: "access denied", reason: "Only HR / SUPER_ADMIN can configure leave types." },
      { status: 403 },
    );
  }
  const body = (await req.json()) as {
    key?: string; name?: string; color?: string;
    defaultAnnualAllowance?: number; carryForward?: boolean;
    encashable?: boolean; requiresDoc?: boolean;
  };
  if (!body.key || !body.name) {
    return NextResponse.json({ error: "missing `key` and `name`" }, { status: 400 });
  }
  const leaveType = await db.leaveType.upsert({
    where: { key: body.key },
    update: {
      name: body.name,
      color: body.color ?? "slate",
      defaultAnnualAllowance: body.defaultAnnualAllowance ?? 0,
      carryForward: body.carryForward ?? true,
      encashable: body.encashable ?? false,
      requiresDoc: body.requiresDoc ?? false,
    },
    create: {
      key: body.key,
      name: body.name,
      color: body.color ?? "slate",
      defaultAnnualAllowance: body.defaultAnnualAllowance ?? 0,
      carryForward: body.carryForward ?? true,
      encashable: body.encashable ?? false,
      requiresDoc: body.requiresDoc ?? false,
    },
  });
  return NextResponse.json({ ok: true, leaveType });
}
