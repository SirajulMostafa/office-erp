import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/session";

// GET /api/users — returns the list of users. Used by the admin Users
// module + the role-promotion form. SUPER_ADMIN only — exposes personal
// email + role assignments which shouldn't be world-readable.
export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  if (user.role !== "SUPER_ADMIN") {
    return NextResponse.json(
      { error: "access denied", reason: "Only SUPER_ADMIN can list all users." },
      { status: 403 },
    );
  }
  const users = await db.user.findMany({
    orderBy: { role: "asc" },
    select: {
      id: true, name: true, email: true, role: true, status: true,
      avatarUrl: true, lastLoginAt: true, twoFactorEnabled: true,
    },
  });
  return NextResponse.json({
    users: users.map((u) => ({
      ...u,
      lastLoginAt: u.lastLoginAt?.toISOString() ?? null,
    })),
  });
}
