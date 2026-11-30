// Edge middleware — protect everything except /login, /api/auth/*,
// public assets. If there's no `office-erp-session` cookie (or it's
// invalid), redirect to /login for browser routes / 401 for API routes.
//
// The API routes themselves ALSO re-check the session server-side via
// `getSessionUser()`, so this middleware is just a UX nicety that
// short-circuits the redirect for unauthenticated browsers.
import { NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/session-token";

// Public paths that don't require authentication.
const PUBLIC_PATHS = new Set([
  "/login",
  "/api/auth/login",
  "/api/auth/register",
  "/api/auth/logout",
]);

function isPublic(pathname: string): boolean {
  if (PUBLIC_PATHS.has(pathname)) return true;
  if (pathname.startsWith("/api/auth/")) return true;
  if (pathname.startsWith("/_next/")) return true;
  if (pathname === "/favicon.ico" || pathname === "/logo.svg" || pathname === "/robots.txt") return true;
  return false;
}

export function middleware(req: Request) {
  const url = new URL(req.url);
  if (isPublic(url.pathname)) {
    return NextResponse.next();
  }
  // Read the session cookie from the request.
  const cookieHeader = req.headers.get("cookie") ?? "";
  const cookies = Object.fromEntries(
    cookieHeader.split(";").map((c) => {
      const [k, ...v] = c.trim().split("=");
      return [k, v.join("=")];
    }),
  );
  const token = cookies[SESSION_COOKIE_NAME];
  const session = verifySessionToken(token);
  if (session) {
    return NextResponse.next();
  }
  // Unauthenticated — redirect or 401.
  if (url.pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  }
  return NextResponse.redirect(new URL("/login", req.url));
}

export const config = {
  // Run on the Node.js runtime (not Edge) so we can use `jsonwebtoken`'s
  // crypto + the env var. Edge runtime can't load jsonwebtoken.
  runtime: "nodejs",
  matcher: [
    "/((?!login|api/auth|_next/static|_next/image|favicon.ico|logo.svg|robots.txt).*)",
  ],
};
