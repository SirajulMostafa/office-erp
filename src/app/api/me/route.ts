import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";

// GET /api/me — returns the current session user. Used by the SPA shell
// to populate the top-bar user switcher.
export async function GET(req: Request) {
  const user = await getCurrentUser(req);
  if (!user) return NextResponse.json({ user: null });
  return NextResponse.json({
    user: { id: user.id, email: user.email, name: user.name, role: user.role, status: user.status },
  });
}
