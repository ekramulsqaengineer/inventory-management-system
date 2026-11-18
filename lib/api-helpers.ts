import { NextResponse } from "next/server";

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
