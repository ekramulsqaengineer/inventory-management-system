/**
 * Server-only helpers for resolving the CompanySettings singleton row.
 *
 * Important: the singleton row's `id` is resolved from the database, not hardcoded.
 * This avoids coupling to a specific id literal (and avoids UUID/text mismatches).
 */

import crypto from "crypto";

export type CompanySettingsRow = Record<string, unknown>;

type QueryResult = { rows: Record<string, unknown>[]; rowCount: number | null };

type Queryable = {
  query: (text: string, params?: unknown[]) => Promise<QueryResult>;
};

const TABLE = '"CompanySettings"';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}

/**
 * Deterministic UUID (v5-shaped) derived from a stable string.
 * Used only for audit-log entity_id when a real entity id is a non-UUID singleton key.
 * This is derived (not random) so the same entity always maps to the same audit entity_id.
 */
export function deterministicUuid(input: string): string {
  const hex = crypto.createHash("sha1").update(input).digest("hex").slice(0, 32).split("");
  hex[12] = "5"; // version 5
  hex[16] = ((parseInt(hex[16]!, 16) & 0x3) | 0x8).toString(16); // variant
  const h = hex.join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
}

/** Resolve an entity id that is safe for AuditLog.entity_id (UUID column). */
export function auditEntityId(entityType: string, entityId: string): string {
  if (isUuid(entityId)) return entityId;
  return deterministicUuid(`${entityType}:${entityId}`);
}

/**
 * Return the singleton settings row, creating it if missing.
 * Uses DEFAULT VALUES so the database applies its own column defaults (including id).
 */
export async function getOrCreateCompanySettingsRow<T extends Queryable>(db: T): Promise<CompanySettingsRow> {
  const existing = await db.query(`SELECT * FROM ${TABLE} ORDER BY created_at ASC, id ASC LIMIT 1`);
  if (existing.rows[0]) return existing.rows[0];

  // No row exists — create one using DB defaults. If a concurrent insert won the race,
  // re-read the row instead of failing.
  try {
    const inserted = await db.query(`INSERT INTO ${TABLE} DEFAULT VALUES RETURNING *`);
    if (inserted.rows[0]) return inserted.rows[0];
  } catch {
    const reread = await db.query(`SELECT * FROM ${TABLE} ORDER BY created_at ASC, id ASC LIMIT 1`);
    if (reread.rows[0]) return reread.rows[0];
    throw new Error("Failed to create CompanySettings singleton row");
  }

  const reread = await db.query(`SELECT * FROM ${TABLE} ORDER BY created_at ASC, id ASC LIMIT 1`);
  if (reread.rows[0]) return reread.rows[0];
  throw new Error("Failed to load CompanySettings singleton row");
}

/** Read the singleton settings row id without creating a row. */
export async function getCompanySettingsRowId<T extends Queryable>(db: T): Promise<string | null> {
  const existing = await db.query(`SELECT id FROM ${TABLE} ORDER BY created_at ASC, id ASC LIMIT 1`);
  const id = existing.rows[0]?.id;
  return typeof id === "string" && id.length > 0 ? id : id == null ? null : String(id);
}
