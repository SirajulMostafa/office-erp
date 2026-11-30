// POST /api/auth/2fa/verify  body: { code: string }
// Confirm the user can produce a valid 6-digit TOTP code from the secret
// we just generated, then flip twoFactorEnabled=true. Until this step
// completes, login does NOT require a code.
import { NextResponse } from "next/server";
import { verifyTwoFactorCode, TWO_FACTOR_REQUIRED_ROLES } from "@/lib/auth";
import { getSessionUser } from "@/lib/session";
import { db } from "@/lib/db";

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  }
  const dbUser = await db.user.findUnique({ where: { id: user.id } });
  if (!dbUser) {
    return NextResponse.json({ error: "user not found" }, { status: 404 });
  }
  if (!dbUser.twoFactorSecret) {
    return NextResponse.json({ error: "no 2FA secret pending — call /api/auth/2fa/setup first" }, { status: 400 });
  }
  if (dbUser.twoFactorEnabled) {
    return NextResponse.json({ error: "2FA already enabled" }, { status: 400 });
  }

  const body = (await req.json().catch(() => null)) as { code?: string } | null;
  const code = body?.code?.trim();
  if (!code) {
    return NextResponse.json({ error: "missing `code`" }, { status: 400 });
  }

  if (!verifyTwoFactorCode(dbUser.twoFactorSecret, code)) {
    return NextResponse.json({ error: "invalid code" }, { status: 400 });
  }

  await db.user.update({
    where: { id: user.id },
    data: { twoFactorEnabled: true },
  });
  const required = TWO_FACTOR_REQUIRED_ROLES.has(user.role);
  return NextResponse.json({
    ok: true,
    enabled: true,
    required,
    message: required
      ? "2FA enabled — your role requires it."
      : "2FA enabled. You will be asked for a code on every login.",
  });
}
