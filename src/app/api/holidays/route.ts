// GET /api/holidays?year=2026
//   - Returns the public + office holidays for a year (defaults to the
//     current year). Used by the leave-application UI to grey out holiday
//     days + the team-absence calendar widget.
// POST /api/holidays  body: { date, name, type, description }
//   - SUPER_ADMIN / HR only. Creates a new holiday.
// DELETE /api/holidays?id=<id>
//   - SUPER_ADMIN / HR only.
import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { db } from "@/lib/db";
import { can } from "@/lib/permissions";

export async function GET(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  const url = new URL(req.url);
  const year = parseInt(url.searchParams.get("year") ?? "", 10) || new Date().getFullYear();
  const start = new Date(Date.UTC(year, 0, 1));
  const end = new Date(Date.UTC(year + 1, 0, 1));
  const holidays = await db.holiday.findMany({
    where: { holidayDate: { gte: start, lt: end }, active: true },
    orderBy: { holidayDate: "asc" },
  });
  return NextResponse.json({
    holidays: holidays.map((h) => ({
      id: h.id,
      date: h.holidayDate.toISOString().slice(0, 10),
      name: h.name,
      type: h.type,
      description: h.description,
    })),
  });
}

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  if (!can(user.role, "create", "holidays")) {
    return NextResponse.json(
      { error: "access denied", reason: "Only HR / SUPER_ADMIN can manage holidays." },
      { status: 403 },
    );
  }
  const body = (await req.json()) as { date?: string; name?: string; type?: string; description?: string };
  if (!body.date || !body.name) {
    return NextResponse.json({ error: "missing `date` and `name`" }, { status: 400 });
  }
  const holiday = await db.holiday.upsert({
    where: { holidayDate: new Date(body.date) },
    update: { name: body.name, type: body.type ?? "PUBLIC", description: body.description ?? null, active: true },
    create: {
      holidayDate: new Date(body.date),
      name: body.name,
      type: body.type ?? "PUBLIC",
      description: body.description ?? null,
    },
  });
  await db.auditLog.create({
    data: {
      userId: user.id,
      action: "holiday_created",
      entity: `holiday:${holiday.id}`,
      after: JSON.stringify({ date: body.date, name: body.name, type: body.type }),
    },
  });
  return NextResponse.json({ ok: true, holiday });
}

export async function DELETE(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  if (!can(user.role, "delete", "holidays")) {
    return NextResponse.json(
      { error: "access denied", reason: "Only HR / SUPER_ADMIN can delete holidays." },
      { status: 403 },
    );
  }
  const url = new URL(req.url);
  const id = url.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "missing `id`" }, { status: 400 });
  await db.holiday.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
