// POST /api/auth/2fa/setup
// Generate a new TOTP secret for the authenticated user, store it (encrypted),
// and return the otpauth URI + a QR data URL so the UI can render the QR.
// The user is then expected to scan the QR, type a 6-digit code into
// /api/auth/2fa/verify to enable 2FA.
import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { generateTwoFactorSecret, encryptSecret } from "@/lib/auth";
import { getSessionUser } from "@/lib/session";
import { db } from "@/lib/db";

export async function POST() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  }

  // Don't allow re-setup if already enabled (must disable first).
  if (user.twoFactorEnabled) {
    return NextResponse.json(
      { error: "2FA is already enabled. Disable it first if you want to re-enroll." },
      { status: 400 },
    );
  }

  const { secret, otpauthUrl } = generateTwoFactorSecret(user.email);
  await db.user.update({
    where: { id: user.id },
    data: { twoFactorSecret: encryptSecret(secret) },
  });

  // Render the otpauth URI as a base64 data URL PNG. The UI just needs to
  // drop it into an <img src="...">.
  const qrDataUrl = await QRCode.toDataURL(otpauthUrl, { width: 220, margin: 1 });
  return NextResponse.json({
    secret,           // displayed as a fallback so users can type it manually
    otpauthUrl,
    qrDataUrl,
  });
}
