// GET /api/attendance/today     — current user's attendance row for today
// GET /api/attendance/today?all — for HR/managers, today's attendance for
//                                every employee (used by the team view).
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
  const includeAll = url.searchParams.get("all") === "1";

  const today = todayMidnight();
  const mine = await db.attendance.findUnique({
    where: { userId_entryDate: { userId: user.id, entryDate: today } },
  });

  if (!includeAll) {
    return NextResponse.json({
      attendance: mine,
      hasCheckedIn: !!mine?.checkInAt,
      hasCheckedOut: !!mine?.checkOutAt,
    });
  }

  // HR / Super Admin can see everyone's today row.
  if (!can(user.role, "read", "monthly_attendance")) {
    return NextResponse.json(
      { error: "access denied", reason: "Your role cannot view team attendance." },
      { status: 403 },
    );
  }
  const allToday = await db.attendance.findMany({
    where: { entryDate: today, isDeleted: false },
    orderBy: { checkInAt: "asc" },
  });
  return NextResponse.json({ today: allToday, mine });
}
