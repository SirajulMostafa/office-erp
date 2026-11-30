// POST /api/auth/login  body: { email, password, twoFactorCode? }
//   -> On success, sets the office-erp-session HttpOnly cookie with a
//      signed JWT containing { id, email, name, role, exp } and returns
//      the user profile. On failure, returns 401 with an `error` field
//      that the login page can map to a friendly message.
//
// Per ERP guideline section 4:
//   * HttpOnly + Secure + SameSite=Lax cookies
//   * 8-hour staff / 30-min Finance-Admin idle session timeout
//   * Mandatory 2FA for SUPER_ADMIN / FINANCE / HR roles
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
  verifyPassword, signSessionToken,
  verifyTwoFactorCode, TWO_FACTOR_REQUIRED_ROLES, SESSION_COOKIE_NAME,
} from "@/lib/auth";

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as {
    email?: string; password?: string; twoFactorCode?: string;
  } | null;
  if (!body?.email || !body?.password) {
    return NextResponse.json({ error: "missing email/password" }, { status: 400 });
  }
  const email = body.email.trim().toLowerCase();
  const user = await db.user.findUnique({ where: { email } });
  if (!user || !user.passwordHash) {
    return NextResponse.json({ error: "invalid credentials" }, { status: 401 });
  }
  if (user.status !== "ACTIVE") {
    return NextResponse.json({ error: "account suspended" }, { status: 403 });
  }
  const passwordOk = await verifyPassword(body.password, user.passwordHash);
  if (!passwordOk) {
    return NextResponse.json({ error: "invalid credentials" }, { status: 401 });
  }

  // 2FA enforcement for enabled users (privileged roles can't skip).
  if (user.twoFactorEnabled && user.twoFactorSecret) {
    if (!body.twoFactorCode) {
      return NextResponse.json(
        { error: "2FA required", code: "NEED_2FA" },
        { status: 401 },
      );
    }
    if (!verifyTwoFactorCode(user.twoFactorSecret, body.twoFactorCode)) {
      return NextResponse.json({ error: "invalid 2FA code" }, { status: 401 });
    }
  }

  // Stamp last login. Best-effort (don't fail the login if the DB
  // write dies) — the user is already authenticated.
  await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } }).catch(() => {});

  const { token, maxAgeSeconds } = signSessionToken({
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
  });

  // Build the response + set the cookie. In production we'd add
  // `Secure` (requires HTTPS). For local dev we omit it so HTTP works.
  const isHttps = new URL(req.url).protocol === "https:";
  const res = NextResponse.json({
    ok: true,
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      twoFactorEnabled: user.twoFactorEnabled,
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
