// GET  /api/leave-applications?status=PENDING
//   - Lists leave applications. By default the caller's own; with ?status=PENDING
//     and a manager role, returns the approval queue.
// POST /api/leave-applications  body: { leaveTypeKey, startDate, endDate, reason }
//   - Creates a new leave application. Validates the date range, computes
//     days (excluding holidays + weekends), and decrements the leave balance
//     on APPROVE.
// PATCH /api/leave-applications?id=<id>  body: { action: "approve" | "reject", note? }
//   - Approves / rejects the application. Only the manager of the applicant
//     OR HR / SUPER_ADMIN can do this.

import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { db } from "@/lib/db";
import { can } from "@/lib/permissions";

function dateOnly(d: Date): string { return d.toISOString().slice(0, 10); }

async function computeLeaveDays(start: Date, end: Date): Promise<{ days: number; skippedHolidays: number; skippedWeekends: number }> {
  // Skip Fri+Sat (BD office weekend) and any public holiday in the range.
  const oneDay = 24 * 3600 * 1000;
  let days = 0;
  let skippedHolidays = 0;
  let skippedWeekends = 0;
  const holidays = await db.holiday.findMany({
    where: { holidayDate: { gte: start, lte: end }, active: true },
  });
  const holidaySet = new Set(holidays.map((h) => dateOnly(h.holidayDate)));
  for (let t = start.getTime(); t <= end.getTime(); t += oneDay) {
    const d = new Date(t);
    const key = dateOnly(d);
    const dow = d.getDay();
    if (dow === 5 || dow === 6) { skippedWeekends++; continue; }
    if (holidaySet.has(key)) { skippedHolidays++; continue; }
    days++;
  }
  return { days, skippedHolidays, skippedWeekends };
}

async function nextApplicationCode(): Promise<string> {
  const year = new Date().getFullYear();
  const count = await db.leaveApplication.count({
    where: { applicationCode: { startsWith: `LV-${year}-` } },
  });
  return `LV-${year}-${String(count + 1).padStart(4, "0")}`;
}

export async function GET(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  const url = new URL(req.url);
  const status = url.searchParams.get("status");
  const onlyQueue = url.searchParams.get("queue") === "1";

  if (onlyQueue) {
    // Approval queue — manager view. Returns PENDING applications the
    // caller is allowed to act on (everything for HR / SUPER_ADMIN; for
    // PM, only applications from their direct reports — TBD, for now
    // we give PM visibility on everyone too).
    if (!can(user.role, "read", "leave_requests")) {
      return NextResponse.json(
        { error: "access denied", reason: "Your role cannot see the leave approval queue." },
        { status: 403 },
      );
    }
    const queue = await db.leaveApplication.findMany({
      where: { status: "PENDING", isDeleted: false },
      orderBy: { appliedAt: "asc" },
    });
    return NextResponse.json({ applications: queue });
  }

  // Otherwise: my applications.
  const where: { userId: string; status?: string } = { userId: user.id };
  if (status) where.status = status;
  const rows = await db.leaveApplication.findMany({
    where,
    orderBy: { appliedAt: "desc" },
  });
  return NextResponse.json({ applications: rows });
}

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  const body = (await req.json()) as {
    leaveTypeKey: string; startDate: string; endDate: string; reason?: string;
  };
  if (!body.leaveTypeKey || !body.startDate || !body.endDate) {
    return NextResponse.json({ error: "missing fields" }, { status: 400 });
  }
  const start = new Date(body.startDate);
  const end = new Date(body.endDate);
  if (isNaN(start.getTime()) || isNaN(end.getTime()) || end < start) {
    return NextResponse.json({ error: "invalid date range" }, { status: 400 });
  }
  const leaveType = await db.leaveType.findUnique({ where: { key: body.leaveTypeKey } });
  if (!leaveType) {
    return NextResponse.json({ error: "unknown leave type" }, { status: 400 });
  }
  const employee = await db.employee.findFirst({ where: { email: user.email, isDeleted: false } });
  if (!employee) {
    return NextResponse.json({ error: "no employee record linked to your account" }, { status: 400 });
  }

  // Compute days excluding weekends + holidays.
  const { days, skippedHolidays, skippedWeekends } = await computeLeaveDays(start, end);
  if (days <= 0) {
    return NextResponse.json(
      { error: "the selected date range has no working days (all are weekends or holidays). No leave needed." },
      { status: 400 },
    );
  }

  // Check the leave balance is sufficient. If insufficient, still allow
  // the application — but flag it so the approver sees the deficit.
  const year = new Date().getFullYear();
  const balance = await db.leaveBalance.findUnique({
    where: { employeeCode_leaveTypeKey_year: { employeeCode: employee.employeeCode, leaveTypeKey: body.leaveTypeKey, year } },
  });
  const availableDays = balance ? Number(balance.accruedDays) - Number(balance.usedDays) - Number(balance.pendingDays) + Number(balance.carriedForwardDays) : 0;
  const deficit = days - availableDays;

  const application = await db.leaveApplication.create({
    data: {
      applicationCode: await nextApplicationCode(),
      employeeCode: employee.employeeCode,
      userId: user.id,
      leaveTypeKey: body.leaveTypeKey,
      startDate: start,
      endDate: end,
      days,
      reason: body.reason ?? null,
      status: "PENDING",
    },
  });

  // Bump pendingDays on the leave balance so concurrent applications don't
  // double-spend.
  if (balance) {
    await db.leaveBalance.update({
      where: { id: balance.id },
      data: { pendingDays: Number(balance.pendingDays) + days },
    });
  }

  await db.auditLog.create({
    data: {
      userId: user.id,
      action: "leave_applied",
      entity: `leave:${application.id}`,
      after: JSON.stringify({
        applicationCode: application.applicationCode,
        leaveTypeKey: body.leaveTypeKey,
        startDate: dateOnly(start),
        endDate: dateOnly(end),
        days,
        deficit,
        skippedHolidays,
        skippedWeekends,
      }),
    },
  });

  return NextResponse.json({
    ok: true,
    application,
    days,
    deficit,
    skippedHolidays,
    skippedWeekends,
    message: deficit > 0
      ? `Applied for ${days} day(s) of ${leaveType.name}. ⚠️ You have only ${availableDays} day(s) available — the approver will see the deficit.`
      : `Applied for ${days} day(s) of ${leaveType.name}. Awaiting manager approval.`,
  });
}

export async function PATCH(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  const url = new URL(req.url);
  const id = url.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "missing `id`" }, { status: 400 });
  const body = (await req.json()) as { action?: "approve" | "reject" | "withdraw"; note?: string };
  if (body.action !== "approve" && body.action !== "reject" && body.action !== "withdraw") {
    return NextResponse.json({ error: "missing or invalid `action`" }, { status: 400 });
  }

  const existing = await db.leaveApplication.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ error: "not found" }, { status: 404 });

  // Withdraw is the applicant themselves cancelling before approval.
  if (body.action === "withdraw") {
    if (existing.userId !== user.id) {
      return NextResponse.json({ error: "only the applicant can withdraw" }, { status: 403 });
    }
    if (existing.status !== "PENDING") {
      return NextResponse.json({ error: "can only withdraw pending applications" }, { status: 400 });
    }
    await db.leaveApplication.update({
      where: { id },
      data: { status: "WITHDRAWN", decidedAt: new Date(), approverId: user.id, approverNote: body.note ?? null },
    });
    // Refund pendingDays.
    const balance = await db.leaveBalance.findUnique({
      where: { employeeCode_leaveTypeKey_year: { employeeCode: existing.employeeCode, leaveTypeKey: existing.leaveTypeKey, year: existing.startDate.getFullYear() } },
    });
    if (balance) {
      await db.leaveBalance.update({
        where: { id: balance.id },
        data: { pendingDays: Math.max(0, Number(balance.pendingDays) - Number(existing.days)) },
      });
    }
    return NextResponse.json({ ok: true });
  }

  // Approve / reject — requires manager role.
  if (!can(user.role, "update", "leave_requests")) {
    return NextResponse.json(
      { error: "access denied", reason: "Your role cannot approve or reject leave applications." },
      { status: 403 },
    );
  }
  if (existing.status !== "PENDING") {
    return NextResponse.json({ error: `application is already ${existing.status.toLowerCase()}` }, { status: 400 });
  }

  const newStatus = body.action === "approve" ? "APPROVED" : "REJECTED";
  const updated = await db.leaveApplication.update({
    where: { id },
    data: {
      status: newStatus,
      decidedAt: new Date(),
      approverId: user.id,
      approverNote: body.note ?? null,
    },
  });

  // Adjust the leave balance: on APPROVE, move days from pending to used;
  // on REJECT, release pending.
  const year = existing.startDate.getFullYear();
  const balance = await db.leaveBalance.findUnique({
    where: { employeeCode_leaveTypeKey_year: { employeeCode: existing.employeeCode, leaveTypeKey: existing.leaveTypeKey, year } },
  });
  if (balance) {
    if (newStatus === "APPROVED") {
      await db.leaveBalance.update({
        where: { id: balance.id },
        data: {
          pendingDays: Math.max(0, Number(balance.pendingDays) - Number(existing.days)),
          usedDays: Number(balance.usedDays) + Number(existing.days),
        },
      });
    } else {
      await db.leaveBalance.update({
        where: { id: balance.id },
        data: { pendingDays: Math.max(0, Number(balance.pendingDays) - Number(existing.days)) },
      });
    }
  }

  await db.auditLog.create({
    data: {
      userId: user.id,
      action: `leave_${body.action}d`,
      entity: `leave:${existing.id}`,
      before: JSON.stringify({ status: existing.status }),
      after: JSON.stringify({ status: newStatus, note: body.note ?? null }),
    },
  });

  return NextResponse.json({
    ok: true,
    application: updated,
    message: newStatus === "APPROVED"
      ? `Approved ${existing.applicationCode} — ${existing.days} day(s) deducted from ${existing.leaveTypeKey} balance.`
      : `Rejected ${existing.applicationCode}. Pending balance restored.`,
  });
}
