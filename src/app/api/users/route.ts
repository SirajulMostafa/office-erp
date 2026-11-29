import { NextResponse } from "next/server";
import { db } from "@/lib/db";

// GET /api/users — returns the six seed users so the top-bar user switcher
// can offer one of each role.
export async function GET() {
  const users = await db.user.findMany({
    orderBy: { role: "asc" },
    select: { id: true, name: true, email: true, role: true },
  });
  return NextResponse.json({ users });
}
