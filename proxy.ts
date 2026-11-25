import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { SESSION_COOKIE, verifySessionToken, isAdminRole } from "./lib/session";

/**
 * Next.js 16 Proxy (Node.js runtime) — lightweight, optimistic request gate.
 *
 * - Verifies signed session cookie presence/integrity/expiry only (no DB lookup).
 * - Pages: unauthenticated users are redirected to /login.
 * - APIs (except /api/auth): unauthenticated requests get 401 JSON.
 * - /users pages: lightweight admin-role check from signed token claim (optimistic;
 *   authoritative role/active/permission-version/override checks happen server-side).
 *
 * IMPORTANT:
 * - This proxy is NOT authoritative for sensitive authorization.
 * - Do not treat token permissions/role claims as authoritative for sensitive operations.
 * - Authoritative authentication, active-user checks, permission-version stale-session
 *   invalidation, override-aware permission resolution, and required-permission enforcement
 *   MUST occur at server-side request boundaries (API handlers/server actions/services),
 *   e.g. via requireAuth/requireAuthAndPermission.
 */
const ADMIN_ONLY_PAGE_PREFIXES = ["/users"];

function isAdminOnlyPage(pathname: string): boolean {
  return ADMIN_ONLY_PAGE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isApiRoute = pathname.startsWith("/api/");
  const session = verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value);

  if (!session) {
    if (isApiRoute) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("from", pathname);
    return NextResponse.redirect(loginUrl);
  }

  // Lightweight optimistic page guard only. Authoritative checks are server-side.
  if (!isApiRoute && isAdminOnlyPage(pathname) && !isAdminRole(session.role)) {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    // Everything except the login page, /api/auth, Next internals and static assets.
    "/((?!login|api/auth|_next/static|_next/image|_next/webpack-hmr|favicon.ico|site.webmanifest|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|map|txt|woff2?|ttf|otf)$).*)",
  ],
};
