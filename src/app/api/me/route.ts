import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";

// GET /api/me — returns the authenticated user's full profile (with 2FA
// status) using the session cookie. The /profile page polls this to
// render its 2FA setup/disable UI.
export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ user: null }, { status: 401 });
  return NextResponse.json({
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      status: user.status,
      avatarUrl: user.avatarUrl,
      twoFactorEnabled: user.twoFactorEnabled,
    },
  });
}
