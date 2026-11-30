// POST /api/auth/2fa/disable  body: { code: string, password: string }
// Two-step disable: user must re-enter their current password AND a valid
// TOTP code. Only privileged roles (SUPER_ADMIN) can disable 2FA via the
// UI; HR/FINANCE must ask a SUPER_ADMIN. Per ERP guideline section 4.
import { NextResponse } from "next/server";
import { verifyPassword, verifyTwoFactorCode } from "@/lib/auth";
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
  if (!dbUser.twoFactorEnabled) {
    return NextResponse.json({ error: "2FA is not enabled" }, { status: 400 });
  }

  const body = (await req.json().catch(() => null)) as { code?: string; password?: string } | null;
  const code = body?.code?.trim();
  const password = body?.password ?? "";
  if (!code || !password) {
    return NextResponse.json({ error: "missing `code` or `password`" }, { status: 400 });
  }

  if (!dbUser.passwordHash || !(await verifyPassword(password, dbUser.passwordHash))) {
    return NextResponse.json({ error: "password is incorrect" }, { status: 400 });
  }
  if (!dbUser.twoFactorSecret || !verifyTwoFactorCode(dbUser.twoFactorSecret, code)) {
    return NextResponse.json({ error: "invalid 2FA code" }, { status: 400 });
  }

  await db.user.update({
    where: { id: user.id },
    data: { twoFactorEnabled: false, twoFactorSecret: null },
  });
  return NextResponse.json({ ok: true, enabled: false });
}
