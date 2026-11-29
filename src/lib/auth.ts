// Lightweight session helper for the dynamic-column demo.
//
// Production-grade 2FA / NextAuth is intentionally out of scope here (the
// user's ask is "user-based dynamic columns for all modules" — not auth).
// We still expose a real `User.role` and a swappable current-user concept so
// every API can pull `getCurrentUser()` and apply RBAC where it matters.
//
// The "current user" is selected from a top-bar dropdown in the UI and
// stored as `x-erp-user-id` header on every API call. If the header is
// missing we default to the SUPER_ADMIN seed user so the demo works on a
// cold reload.

import { db } from "@/lib/db";

export async function getCurrentUser(req: Request) {
  const userId = req.headers.get("x-erp-user-id");
  if (userId) {
    const u = await db.user.findUnique({ where: { id: userId } });
    if (u) return u;
  }
  const fallback = await db.user.findFirst({ where: { role: "SUPER_ADMIN" } });
  return fallback;
}

export function authHeaders(userId: string): Record<string, string> {
  return { "x-erp-user-id": userId };
}
