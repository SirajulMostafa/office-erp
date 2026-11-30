// POST /api/attendance/checkin  body: { mode?, lat?, lng? }
//   -> Records a check-in for today. If a row already exists for today it
//      updates the checkInAt timestamp + mode (e.g. user switched from
//      OFFICE to WFH before clocking in).
//
// GET /api/attendance/today
//   -> Returns the today record + whether the user has checked in/out yet.

import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { db } from "@/lib/db";

// Office hours used for "late" determination. Per ERP guideline.
const OFFICE_START_HOUR = 9;  // 09:00 local
const OFFICE_START_MINUTE = 30;
const OFFICE_END_HOUR = 18;   // 18:00 local
const GRACE_MINUTES = 15;     // 15-min grace before marking "late"

function todayMidnight(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

function computeLateMinutes(checkInAt: Date): number {
  // Compare the local time-of-day to the office start (09:30 + 15 min grace).
  const hours = checkInAt.getHours();
  const minutes = checkInAt.getMinutes();
  const checkInMin = hours * 60 + minutes;
  const startMin = OFFICE_START_HOUR * 60 + OFFICE_START_MINUTE + GRACE_MINUTES;
  return Math.max(0, checkInMin - startMin);
}

function computeEarlyMinutes(checkOutAt: Date, workHours: number): number {
  // Expected work day is 8 hours. If user checks out before 8h+office_start,
  // the difference is "early departure" minutes.
  const min = checkOutAt.getHours() * 60 + checkOutAt.getMinutes();
  const expectedEnd = OFFICE_START_HOUR * 60 + OFFICE_START_MINUTE + 8 * 60;
  return Math.max(0, expectedEnd - min);
}

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });

  const body = (await req.json().catch(() => ({}))) as { mode?: string; lat?: string; lng?: string };
  const mode = (body.mode ?? "OFFICE").toUpperCase() as "OFFICE" | "WFH" | "WEEKEND";
  const today = todayMidnight();

  // Look up the employee record so we can stamp employeeCode on the
  // attendance row (used by monthly summary + payroll).
  const employee = await db.employee.findFirst({ where: { email: user.email, isDeleted: false } });
  if (!employee) {
    return NextResponse.json(
      { error: "no employee record found for your account — ask HR to add you to the Employee Directory." },
      { status: 400 },
    );
  }

  const now = new Date();
  const existing = await db.attendance.findUnique({
    where: { userId_entryDate: { userId: user.id, entryDate: today } },
  });

  if (existing && existing.checkInAt) {
    // Already checked in today. Don't re-stamp — just update mode + location.
    const updated = await db.attendance.update({
      where: { id: existing.id },
      data: { mode, latitude: body.lat ?? existing.latitude, longitude: body.lng ?? existing.longitude },
    });
    return NextResponse.json({ ok: true, attendance: updated, message: "Updated check-in mode" });
  }

  const lateMinutes = computeLateMinutes(now);
  const status = lateMinutes > 0 ? "LATE" : "OPEN";

  const attendance = await db.attendance.upsert({
    where: { userId_entryDate: { userId: user.id, entryDate: today } },
    create: {
      userId: user.id,
      employeeCode: employee.employeeCode,
      entryDate: today,
      checkInAt: now,
      mode,
      status,
      lateMinutes,
      latitude: body.lat,
      longitude: body.lng,
    },
    update: {
      employeeCode: employee.employeeCode,
      checkInAt: now,
      mode,
      status,
      lateMinutes,
      latitude: body.lat,
      longitude: body.lng,
    },
  });

  await db.auditLog.create({
    data: {
      userId: user.id,
      action: "attendance_checkin",
      entity: `attendance:${attendance.id}`,
      after: JSON.stringify({ checkInAt: now.toISOString(), mode, lateMinutes }),
    },
  });

  return NextResponse.json({
    ok: true,
    attendance,
    lateMinutes,
    isLate: lateMinutes > 0,
    message: lateMinutes > 0
      ? `Checked in at ${now.toLocaleTimeString()} — ${lateMinutes} min late.`
      : `Checked in at ${now.toLocaleTimeString()}.`,
  });
}

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  const today = todayMidnight();
  const attendance = await db.attendance.findUnique({
    where: { userId_entryDate: { userId: user.id, entryDate: today } },
  });
  return NextResponse.json({
    attendance,
    hasCheckedIn: !!attendance?.checkInAt,
    hasCheckedOut: !!attendance?.checkOutAt,
  });
}
