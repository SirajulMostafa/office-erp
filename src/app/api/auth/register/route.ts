// POST /api/auth/register  body: { email, name, password }
//   -> Creates a new user, auto-logs them in (sets the session cookie),
//      and returns the user profile. First registration becomes
//      SUPER_ADMIN; subsequent ones become DEVELOPER (must be promoted
//      by an admin from the Users module).
import { NextResponse } from "next/server";
import { hashPassword, signSessionToken, SESSION_COOKIE_NAME, TWO_FACTOR_REQUIRED_ROLES } from "@/lib/auth";
import { db } from "@/lib/db";

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as {
    email?: string; name?: string; password?: string;
  } | null;
  if (!body?.email || !body?.name || !body?.password) {
    return NextResponse.json({ error: "missing email/name/password" }, { status: 400 });
  }
  if (body.password.length < 8) {
    return NextResponse.json({ error: "password must be at least 8 characters" }, { status: 400 });
  }
  const email = body.email.trim().toLowerCase();
  const existing = await db.user.findUnique({ where: { email } });
  if (existing) {
    return NextResponse.json({ error: "email is already registered" }, { status: 409 });
  }

  // First user → SUPER_ADMIN. Subsequent registrations → DEVELOPER (the
  // least-privileged role that can still use the system). Promotions are
  // done by an admin from the Users module.
  const userCount = await db.user.count();
  const role = userCount === 0 ? "SUPER_ADMIN" : "DEVELOPER";

  const user = await db.user.create({
    data: {
      email,
      name: body.name.trim(),
      role,
      passwordHash: await hashPassword(body.password),
    },
  });

  // Auto-login after registration — set the session cookie so the user
  // lands on the dashboard without a separate login step.
  const { token, maxAgeSeconds } = signSessionToken({
    id: user.id, email: user.email, name: user.name, role: user.role,
  });
  const isHttps = new URL(req.url).protocol === "https:";
  const res = NextResponse.json({
    ok: true,
    user: {
      id: user.id, email: user.email, name: user.name, role: user.role,
      twoFactorEnabled: false,
      twoFactorRequired: TWO_FACTOR_REQUIRED_ROLES.has(user.role),
    },
  });
  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: isHttps,
    sameSite: "lax",
    maxAge: maxAgeSeconds,
    path: "/",
  });
  return res;
}
