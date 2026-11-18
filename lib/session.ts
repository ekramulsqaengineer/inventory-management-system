import crypto from "crypto";

/**
 * Stateless, HMAC-signed session tokens (Node.js crypto only — no new dependencies).
 *
 * Token format: base64url(payload).base64url(signature)
 * Payload: { sub: userId, role, name, email, iat, exp }
 * Signature: HMAC-SHA256 with SESSION_SECRET (env JWT_SECRET / SESSION_SECRET).
 *
 * Security notes:
 * - Tokens are stored in an HttpOnly, SameSite=Lax cookie (Secure in production).
 * - The session is verified on every protected request (page + API) — never copied from the client.
 * - No secret is ever exposed to the browser (only the signed token).
 * - Expiry is enforced at verification time (exp claim).
 */

export const SESSION_COOKIE = "ims_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 8; // 8 hours

export interface SessionUser {
  sub: string; // user id
  role: string;
  name: string | null;
  email: string;
  iat: number;
  exp: number;
}

function getSecret(): string {
  const secret = process.env.JWT_SECRET || process.env.SESSION_SECRET;
  if (secret && secret.length >= 16) return secret;
  // Never hardcode a production secret. If missing, derive a random per-process key
  // (safe default — forces re-login on restart but never ships a guessable value).
  return process.env.__SESSION_SECRET_FALLBACK ?? (process.env.__SESSION_SECRET_FALLBACK = crypto.randomBytes(32).toString("hex"));
}

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input).toString("base64url");
}

function sign(data: string): string {
  return crypto.createHmac("sha256", getSecret()).update(data).digest("base64url");
}

export function createSessionToken(user: { id: string; role: string; name: string | null; email: string }): string {
  const now = Math.floor(Date.now() / 1000);
  const payload: SessionUser = {
    sub: user.id,
    role: user.role,
    name: user.name ?? null,
    email: user.email,
    iat: now,
    exp: now + SESSION_TTL_SECONDS,
  };
  const encodedPayload = base64UrlEncode(JSON.stringify(payload));
  const signature = sign(encodedPayload);
  return `${encodedPayload}.${signature}`;
}

export function verifySessionToken(token: string | undefined | null): SessionUser | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encodedPayload, signature] = parts;

  const expected = sign(encodedPayload);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  let payload: SessionUser;
  try {
    payload = JSON.parse(Buffer.from(encodedPayload, "base64url").toString("utf8")) as SessionUser;
  } catch {
    return null;
  }

  if (!payload?.sub || !payload?.role || !payload?.exp || !payload?.iat) return null;
  if (Math.floor(Date.now() / 1000) >= payload.exp) return null;
  return payload;
}

export function sessionCookieOptions() {
  const secure = process.env.NODE_ENV === "production";
  return {
    name: SESSION_COOKIE,
    httpOnly: true,
    sameSite: "lax" as const,
    secure,
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  };
}

export function sessionClearCookieOptions() {
  const secure = process.env.NODE_ENV === "production";
  return {
    name: SESSION_COOKIE,
    httpOnly: true,
    sameSite: "lax" as const,
    secure,
    path: "/",
    maxAge: 0,
  };
}

/** Roles that may access the user-management area. */
export const ADMIN_ROLES = new Set(["SUPER_ADMIN", "ADMIN"]);
export function isAdminRole(role: string | undefined | null): boolean {
  return !!role && ADMIN_ROLES.has(role);
}
