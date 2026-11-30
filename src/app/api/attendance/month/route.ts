// GET /api/attendance/month?y=2026&m=11&employeeCode=EMP-001
//   - Returns the daily attendance for a given month. Default: current
//     month + the caller's own employee code. HR / SUPER_ADMIN can pull
//     any employee.
//
// Response shape:
//   { rows: [{ entryDate, checkInAt, checkOutAt, mode, status, workHours,
//              lateMinutes, earlyMinutes, overtimeMinutes, notes }],
//     summary: { present, late, absent, wfh, weekend, holiday, leave,
//               totalWorkHours, totalOvertimeMinutes, totalLateMinutes,
//               totalEarlyMinutes } }
//
// The summary feeds Module #44 (Monthly Attendance Summary → Payroll).

import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { db } from "@/lib/db";
import { can } from "@/lib/permissions";

function todayMidnight(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

export async function GET(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });

  const url = new URL(req.url);
  const now = new Date();
  const year = parseInt(url.searchParams.get("y") ?? "", 10) || now.getFullYear();
  const month = parseInt(url.searchParams.get("m") ?? "", 10) || (now.getMonth() + 1);
  const employeeCode = url.searchParams.get("employeeCode");

  // Resolve the target employee: caller's own code by default; HR/Super
  // can query anyone.
  let targetEmployeeCode = employeeCode ?? "";
  if (!targetEmployeeCode) {
    const me = await db.employee.findFirst({ where: { email: user.email, isDeleted: false } });
    targetEmployeeCode = me?.employeeCode ?? "";
  } else if (employeeCode !== "" && employeeCode !== targetEmployeeCode) {
    // Cross-employee lookup — require manager role.
    if (!can(user.role, "read", "monthly_attendance")) {
      return NextResponse.json(
        { error: "access denied", reason: "Your role cannot view other employees' attendance." },
        { status: 403 },
      );
    }
  }
  if (!targetEmployeeCode) {
    return NextResponse.json({ rows: [], summary: {} });
  }

  const start = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0));
  const end = new Date(Date.UTC(year, month, 1, 0, 0, 0));

  const rows = await db.attendance.findMany({
    where: {
      employeeCode: targetEmployeeCode,
      entryDate: { gte: start, lt: end },
      isDeleted: false,
    },
    orderBy: { entryDate: "asc" },
  });

  // Pull holidays in the month so we can mark them in the summary.
  const holidays = await db.holiday.findMany({
    where: { holidayDate: { gte: start, lt: end }, active: true },
  });
  const holidaySet = new Set(holidays.map((h) => h.holidayDate.toISOString().slice(0, 10)));

  // Build the per-day summary.
  const present = rows.filter((r) => r.checkInAt).length;
  const late = rows.filter((r) => r.lateMinutes > 0).length;
  const wfh = rows.filter((r) => r.mode === "WFH").length;
  const weekend = rows.filter((r) => r.mode === "WEEKEND").length;
  const holiday = rows.filter((r) => r.mode === "HOLIDAY").length;
  const leave = rows.filter((r) => r.mode === "LEAVE").length;
  const early = rows.filter((r) => r.earlyMinutes > 0).length;
  const totalWorkHours = rows.reduce((s, r) => s + Number(r.workHours), 0);
  const totalOvertimeMinutes = rows.reduce((s, r) => s + r.overtimeMinutes, 0);
  const totalLateMinutes = rows.reduce((s, r) => s + r.lateMinutes, 0);
  const totalEarlyMinutes = rows.reduce((s, r) => s + r.earlyMinutes, 0);
  // Absent: any weekday in the month with no attendance row AND not a
  // holiday AND not yet today (i.e. has already passed).
  const today = todayMidnight();
  const todayKey = today.toISOString().slice(0, 10);
  let absent = 0;
  const rowDates = new Set(rows.map((r) => r.entryDate.toISOString().slice(0, 10)));
  const monthEnd = end.getTime() > Date.now() ? today : new Date(year, month, 0);
  for (let d = new Date(start.getTime()); d.getTime() < monthEnd.getTime(); d.setDate(d.getDate() + 1)) {
    const key = d.toISOString().slice(0, 10);
    if (rowDates.has(key)) continue;
    if (holidaySet.has(key)) continue;
    const dow = d.getDay();
    if (dow === 5 || dow === 6) continue; // Friday + Saturday weekends (BD office calendar)
    if (key === todayKey) continue;        // don't count today if not yet checked in
    absent++;
  }

  return NextResponse.json({
    rows: rows.map((r) => ({
      id: r.id,
      entryDate: r.entryDate.toISOString().slice(0, 10),
      checkInAt: r.checkInAt?.toISOString() ?? null,
      checkOutAt: r.checkOutAt?.toISOString() ?? null,
      mode: r.mode,
      status: r.status,
      workHours: Number(r.workHours),
      lateMinutes: r.lateMinutes,
      earlyMinutes: r.earlyMinutes,
      overtimeMinutes: r.overtimeMinutes,
      breakMinutes: r.breakMinutes,
      notes: r.notes,
    })),
    summary: {
      present, late, absent, wfh, weekend, holiday, leave, early,
      totalWorkHours: Number(totalWorkHours.toFixed(2)),
      totalOvertimeMinutes,
      totalLateMinutes,
      totalEarlyMinutes,
    },
  });
}
