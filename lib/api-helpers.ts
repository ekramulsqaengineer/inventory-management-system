import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { SESSION_COOKIE, verifySessionToken, type SessionUser } from "@/lib/session";
import {
  effectivePermissions,
  hasPermission,
  requiredApiPermission,
  resolveEffectivePermissions,
  type PermissionName,
  type UserPermissionOverrideRecord,
} from "@/lib/permissions";
import { authService } from "@/services/database.service";

/**
 * Shared API error → HTTP response mapper.
 * Maps PostgreSQL error codes (and common service errors) to appropriate
 * status codes and meaningful messages. Used by all API routes.
 */
export function jsonError(error: any): NextResponse {
  const code = error?.code as string | undefined;
  const message = (error?.message as string) || "Internal server error";

  // Unique constraint violation
  if (code === "23505") {
    return NextResponse.json({ error: message }, { status: 409 });
  }
  // Foreign key violation
  if (code === "23503") {
    return NextResponse.json({ error: message }, { status: 409 });
  }
  // Not-null constraint violation
  if (code === "23502") {
    return NextResponse.json({ error: message }, { status: 400 });
  }
  // Invalid text representation (e.g. bad uuid)
  if (code === "22P02") {
    return NextResponse.json({ error: message }, { status: 400 });
  }
  // Custom DatabaseError from the service layer (carries pg code too)
  if (error?.name === "DatabaseError") {
    const status = code === "23505" || code === "23503" ? 409 : 400;
    return NextResponse.json({ error: message }, { status });
  }
  return NextResponse.json({ error: message }, { status: 500 });
}

/** Parse a route parameter that must be a uuid. Returns null when invalid. */
export function parseId(id: string | undefined): string | null {
  if (!id) return null;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) ? id : null;
}

export type AuthOk = {
  ok: true;
  session: SessionUser;
  actorUserId: string;
  permissionVersion: number;
  effectivePerms: Set<PermissionName>;
  overrides: UserPermissionOverrideRecord[];
};
export type AuthFail = { ok: false; response: NextResponse };

function getCookieFromRequest(request: Request, name: string): string | undefined {
  const header = request.headers.get("cookie") || "";
  for (const part of header.split(";")) {
    const [k, ...rest] = part.trim().split("=");
    if (k === name) return decodeURIComponent(rest.join("=") || "");
  }
  return undefined;
}

async function getRequestSession(request: Request): Promise<SessionUser | null> {
  let token = getCookieFromRequest(request, SESSION_COOKIE);
  if (!token) {
    try {
      const cookieStore = await cookies();
      token = cookieStore.get(SESSION_COOKIE)?.value;
    } catch {
      token = undefined;
    }
  }
  return verifySessionToken(token);
}

export async function requireAuth(request: Request): Promise<AuthOk | AuthFail> {
  const session = await getRequestSession(request);
  if (!session) {
    return { ok: false, response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }

  const snapshot = await authService.getAuthorizationSnapshot(session.sub);
  if (!snapshot || !snapshot.isActive) {
    return { ok: false, response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }

  const tokenPv = typeof session.pv === "number" ? session.pv : 0;
  if (tokenPv !== snapshot.permissionVersion) {
    return { ok: false, response: NextResponse.json({ error: "Session expired. Please sign in again.", code: "SESSION_STALE" }, { status: 401 }) };
  }

  // Use current DB role for enforcement; token role may be stale.
  const effectivePerms = resolveEffectivePermissions({
    role: snapshot.role,
    rolePermissions: snapshot.rolePermissions,
    overrides: snapshot.overrides,
  });

  const normalizedSession: SessionUser = {
    ...session,
    role: snapshot.role,
    pv: snapshot.permissionVersion,
    perms: Array.from(effectivePerms),
  };

  return {
    ok: true,
    session: normalizedSession,
    actorUserId: session.sub,
    permissionVersion: snapshot.permissionVersion,
    effectivePerms,
    overrides: snapshot.overrides,
  };
}

export async function requireAuthAndPermission(
  request: Request,
  explicitPermission?: PermissionName
): Promise<AuthOk | AuthFail> {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth;
  const url = new URL(request.url);
  const required = explicitPermission ?? requiredApiPermission(url.pathname, request.method);
  if (required) {
    const allowed = auth.effectivePerms.has(required);
    if (!allowed) {
      return { ok: false, response: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
    }
  }
  return auth;
}
