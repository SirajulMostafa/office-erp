// GET /api/leave-balance?year=2026&employeeCode=EMP-001
//   - Returns the per-leave-type balance for the given employee + year.
//   - Default: the caller's own balance for the current year.
//
// Each balance row:
//   { leaveTypeKey, leaveTypeName, color, accruedDays, usedDays,
//     pendingDays, carriedForwardDays, encashedDays, availableDays }
//
// `availableDays = accruedDays + carriedForwardDays - usedDays - pendingDays - encashedDays`
import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { db } from "@/lib/db";
import { can } from "@/lib/permissions";

export async function GET(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  const url = new URL(req.url);
  const year = parseInt(url.searchParams.get("year") ?? "", 10) || new Date().getFullYear();
  const employeeCode = url.searchParams.get("employeeCode");

  let targetEmployeeCode = employeeCode ?? "";
  if (!targetEmployeeCode) {
    const me = await db.employee.findFirst({ where: { email: user.email, isDeleted: false } });
    targetEmployeeCode = me?.employeeCode ?? "";
  } else if (employeeCode !== "" && employeeCode !== targetEmployeeCode) {
    if (!can(user.role, "read", "leave_policy")) {
      return NextResponse.json(
        { error: "access denied", reason: "Your role cannot view other employees' leave balances." },
        { status: 403 },
      );
    }
  }
  if (!targetEmployeeCode) {
    return NextResponse.json({ balances: [] });
  }

  // Auto-accrue: if no balance row exists yet, seed one per leave type for
  // the current year so the UI has something to show.
  const leaveTypes = await db.leaveType.findMany({ where: { active: true } });
  const balances = await db.leaveBalance.findMany({
    where: { employeeCode: targetEmployeeCode, year },
    include: { leaveType: true },
  });
  if (balances.length === 0 && year === new Date().getFullYear()) {
    for (const lt of leaveTypes) {
      const fullYear = lt.defaultAnnualAllowance;
      // Pro-rata based on month-of-year (accrue 1/12 per month elapsed).
      const monthElapsed = new Date().getMonth();  // 0..11
      const proRata = Math.round((fullYear * monthElapsed) / 11 * 10) / 10;
      await db.leaveBalance.create({
        data: {
          employeeCode: targetEmployeeCode,
          leaveTypeId: lt.id,
          leaveTypeKey: lt.key,
          year,
          accruedDays: proRata,
        },
      }).catch(() => {/* race-safe: another request already created it */});
    }
    const refreshed = await db.leaveBalance.findMany({
      where: { employeeCode: targetEmployeeCode, year },
      include: { leaveType: true },
    });
    return NextResponse.json({ balances: enrichBalances(refreshed) });
  }

  return NextResponse.json({ balances: enrichBalances(balances) });
}

function enrichBalances(rows: Array<{ id: string; leaveTypeKey: string; leaveType: { name: string; color: string }; accruedDays: any; usedDays: any; pendingDays: any; carriedForwardDays: any; encashedDays: any }>) {
  return rows.map((r) => ({
    leaveTypeKey: r.leaveTypeKey,
    leaveTypeName: r.leaveType.name,
    color: r.leaveType.color,
    accruedDays: Number(r.accruedDays),
    usedDays: Number(r.usedDays),
    pendingDays: Number(r.pendingDays),
    carriedForwardDays: Number(r.carriedForwardDays),
    encashedDays: Number(r.encashedDays),
    availableDays: Math.max(
      0,
      Number(r.accruedDays) + Number(r.carriedForwardDays) - Number(r.usedDays) - Number(r.pendingDays) - Number(r.encashedDays),
    ),
  }));
}
