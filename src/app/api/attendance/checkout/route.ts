// POST /api/attendance/checkout
//   -> Records a check-out for today. Computes work hours + overtime +
//      early departure, and flips the status from OPEN/LATE to CLOSED.
//
// Returns the final attendance row with the computed totals.

import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { db } from "@/lib/db";

function todayMidnight(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

const STANDARD_WORK_MINUTES = 8 * 60;     // 8h work day
const OVERTIME_THRESHOLD_MINUTES = 8 * 60 + 30; // overtime starts after 8h30

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });

  const body = (await req.json().catch(() => ({}))) as { breakMinutes?: number };
  const breakMinutes = Math.max(0, Math.min(180, body.breakMinutes ?? 60));

  const today = todayMidnight();
  const existing = await db.attendance.findUnique({
    where: { userId_entryDate: { userId: user.id, entryDate: today } },
  });

  if (!existing || !existing.checkInAt) {
    return NextResponse.json({ error: "you haven't checked in yet today" }, { status: 400 });
  }
  if (existing.checkOutAt) {
    return NextResponse.json(
      { error: "you have already checked out today", attendance: existing },
      { status: 400 },
    );
  }

  const now = new Date();
  const totalMinutes = Math.floor((now.getTime() - existing.checkInAt.getTime()) / 60000);
  const workMinutes = Math.max(0, totalMinutes - breakMinutes);
  const workHours = Number((workMinutes / 60).toFixed(2));
  const overtimeMinutes = Math.max(0, workMinutes - OVERTIME_THRESHOLD_MINUTES);

  // Early departure: leaving before the 8h shift ends. We treat any
  // check-out earlier than (checkIn + 8h + break) as early-departure.
  const expectedMinutes = STANDARD_WORK_MINUTES + breakMinutes;
  const earlyMinutes = Math.max(0, expectedMinutes - totalMinutes);

  let status: string = "CLOSED";
  if (earlyMinutes > 5) status = "EARLY_DEPARTURE";
  else if (overtimeMinutes > 0) status = "CLOSED"; // overtime is normal close

  const attendance = await db.attendance.update({
    where: { id: existing.id },
    data: {
      checkOutAt: now,
      workHours,
      breakMinutes,
      overtimeMinutes,
      earlyMinutes,
      status,
    },
  });

  await db.auditLog.create({
    data: {
      userId: user.id,
      action: "attendance_checkout",
      entity: `attendance:${attendance.id}`,
      before: JSON.stringify({ checkInAt: existing.checkInAt.toISOString() }),
      after: JSON.stringify({ checkOutAt: now.toISOString(), workHours, overtimeMinutes, earlyMinutes }),
    },
  });

  return NextResponse.json({
    ok: true,
    attendance,
    workHours,
    overtimeMinutes,
    earlyMinutes,
    message: earlyMinutes > 0
      ? `Checked out. Worked ${workHours}h — ${earlyMinutes} min early departure.`
      : overtimeMinutes > 0
      ? `Checked out. Worked ${workHours}h — ${overtimeMinutes} min overtime.`
      : `Checked out. Worked ${workHours}h.`,
  });
}
