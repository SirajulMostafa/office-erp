// JWT session helpers — Edge-safe (no Prisma import). Imported by the
// middleware which runs on the Edge runtime, and also by `src/lib/auth.ts`
// for the server-side login + 2FA helpers.
//
// We keep this file dependency-free so it can be imported by the Edge
// middleware without pulling in Prisma / bcrypt / otplib.

import jwt from "jsonwebtoken";

export const SESSION_COOKIE_NAME = "office-erp-session";

const SESSION_SECRET = process.env.NEXTAUTH_SECRET
  ?? process.env.SESSION_SECRET
  ?? "office-erp-dev-session-secret-change-me";

// Per-role session timeout — must match `src/lib/auth.ts`.
function maxAgeForRole(role: string): number {
  const PRIVILEGED = new Set(["SUPER_ADMIN", "FINANCE", "HR"]);
  return PRIVILEGED.has(role) ? 30 * 60 : 8 * 60 * 60;
}

export interface SessionToken {
  id: string;
  email: string;
  name: string;
  role: string;
  iat: number;
  exp: number;
}

/// Sign a session JWT. Edge-safe — does NOT touch the DB.
export function signSessionToken(user: { id: string; email: string; name: string; role: string }): {
  token: string;
  maxAgeSeconds: number;
} {
  const maxAge = maxAgeForRole(user.role);
  const token = jwt.sign(
    { id: user.id, email: user.email, name: user.name, role: user.role },
    SESSION_SECRET,
    { expiresIn: maxAge },
  );
  return { token, maxAgeSeconds: maxAge };
}

/// Verify a session JWT. Edge-safe — returns null on any failure.
export function verifySessionToken(token: string | undefined | null): SessionToken | null {
  if (!token) return null;
  try {
    const payload = jwt.verify(token, SESSION_SECRET) as SessionToken;
    if (payload.exp && payload.exp * 1000 < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}
