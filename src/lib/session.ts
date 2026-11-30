// Server-side helpers used by every API route. Replaces NextAuth's
// getServerSession pattern with a custom JWT cookie reader.
//
// Every API call authenticates via the `office-erp-session` cookie
// (HttpOnly + Secure + SameSite=Lax), and the user's role is loaded
// fresh from the DB on each request (so privilege changes take effect
// immediately without re-login).

import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth";

export type SessionUser = {
  id: string;
  email: string;
  name: string;
  role: string;
  status: string;
  avatarUrl: string | null;
  twoFactorEnabled: boolean;
};

/// Read the session cookie, verify the JWT, and return the matching user
/// record (with role re-fetched from the DB so privilege changes apply
/// immediately). Returns null if no valid session.
export async function getSessionUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const session = verifySessionToken(token);
  if (!session) return null;
  const user = await db.user.findUnique({ where: { id: session.id } });
  if (!user) return null;
  if (user.status !== "ACTIVE") return null;
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    status: user.status,
    avatarUrl: user.avatarUrl,
    twoFactorEnabled: user.twoFactorEnabled,
  };
}
