import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { SESSION_COOKIE, verifySessionToken, isAdminRole } from "./lib/session";

/**
 * Next.js 16 Proxy (formerly middleware) — runs on the Node.js runtime before every request.
 *
 * - Pages: unauthenticated users are redirected to /login.
 * - /users (and user-management APIs): admin-only (SUPER_ADMIN / ADMIN) — 403/redirect otherwise.
 * - APIs (everything except /api/auth): unauthenticated requests get 401 JSON.
 * - /login and /api/auth handle their own access rules (public login, per-action checks).
 *   Session is HMAC-signed; verification happens here AND inside the /api/auth handler.
 */

const ADMIN_ONLY_PAGE_PREFIXES = ["/users", "/settings"];
const ADMIN_ONLY_API_PREFIXES = ["/api/UserRole", "/api/user"];

function isAdminOnlyPage(pathname: string): boolean {
  return ADMIN_ONLY_PAGE_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

function isAdminOnlyApi(pathname: string): boolean {
  return ADMIN_ONLY_API_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

/** /api/settings is readable by any authenticated user (branding is shown everywhere);
 *  only admins may change it (PUT/POST/DELETE, including logo upload/remove). */
function isSettingsMutation(pathname: string, method: string): boolean {
  if (!pathname.startsWith("/api/settings")) return false;
  return method !== "GET" && method !== "HEAD" && method !== "OPTIONS";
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

  if (isAdminOnlyApi(pathname) && !isAdminRole(session.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (isSettingsMutation(pathname, request.method) && !isAdminRole(session.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (isAdminOnlyPage(pathname) && !isAdminRole(session.role)) {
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
