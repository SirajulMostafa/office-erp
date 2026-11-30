// Lightweight custom session library for the Office ERP.
//
// Why not NextAuth? NextAuth v4 has an outstanding incompatibility with
// Next.js 16's App Router — POST /api/auth/callback/* returns a 400
// "This action with HTTP POST is not supported" error. NextAuth v5
// (Auth.js) is still in beta. So we roll a tiny cookie-based session:
//
//   * jsonwebtoken to sign a JWT containing { id, email, role, exp }
//   * bcrypt password hashes on the User row (added in schema)
//   * TOTP 2FA via otplib (already wired)
//   * HttpOnly + SameSite=Lax cookies, 8h staff / 30m privileged idle
//     timeout per ERP guideline section 4
//   * getSessionUser() is the only call every API route needs
//
// The Edge-safe token helpers (signSessionToken, verifySessionToken,
// SESSION_COOKIE_NAME) live in @/lib/session-token so the middleware
// can import them without pulling in Prisma. We re-export them here so
// consumers can keep importing from @/lib/auth if they prefer.

import bcrypt from "bcryptjs";
import { TOTP, generateSecret, generateURI } from "otplib";
import { db } from "@/lib/db";

export {
  SESSION_COOKIE_NAME,
  signSessionToken,
  verifySessionToken,
  type SessionToken,
} from "@/lib/session-token";

// Roles that require TOTP 2FA. Per ERP guideline section 4.
export const TWO_FACTOR_REQUIRED_ROLES = new Set(["SUPER_ADMIN", "FINANCE", "HR"]);

const TOTP_SECRET = process.env.TOTP_SECRET
  ?? "office-erp-dev-totp-secret-change-me";

// ---------------------------------------------------------------------------
// TOTP secret encryption (XOR-with-env-key) so a DB leak doesn't expose
// raw TOTP seeds. For production use AES-GCM via the platform's KMS — this
// XOR is a demo-only stopgap.
// ---------------------------------------------------------------------------

function xorEncrypt(plain: string): string {
  const key = TOTP_SECRET;
  const out: number[] = [];
  for (let i = 0; i < plain.length; i++) {
    out.push(plain.charCodeAt(i) ^ key.charCodeAt(i % key.length));
  }
  return Buffer.from(out).toString("base64");
}

function xorDecrypt(b64: string): string {
  const key = TOTP_SECRET;
  const buf = Buffer.from(b64, "base64");
  let out = "";
  for (let i = 0; i < buf.length; i++) {
    out += String.fromCharCode(buf[i] ^ key.charCodeAt(i % key.length));
  }
  return out;
}

export function encryptSecret(secret: string): string { return xorEncrypt(secret); }
export function decryptSecret(encrypted: string): string { return xorDecrypt(encrypted); }

// ---------------------------------------------------------------------------
// Public auth helpers
// ---------------------------------------------------------------------------

/// Hash a password using bcrypt (10 rounds). Used by the register +
/// password-reset routes.
export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 10);
}

/// Verify a password against the stored bcrypt hash.
export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

// Create a single TOTP instance (stateless).
const totp = new TOTP();

/// Generate a new TOTP secret + otpauth URI for QR-code scanning.
export function generateTwoFactorSecret(email: string): { secret: string; otpauthUrl: string } {
  const secret = generateSecret();
  const otpauthUrl = generateURI({
    secret,
    accountName: email,
    issuer: "Office ERP",
  });
  return { secret, otpauthUrl };
}

/// Verify a 6-digit TOTP code against a stored (encrypted) secret.
export function verifyTwoFactorCode(encryptedSecret: string, code: string): boolean {
  const secret = decryptSecret(encryptedSecret);
  return totp.verify({ token: code.trim(), secret });
}
