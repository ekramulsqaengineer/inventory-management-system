import { getCloudflareContext } from "@opennextjs/cloudflare";
import { Pool } from "pg";
import type { PoolClient, QueryResult, QueryResultRow } from "pg";

type CloudflareEnvLike = {
  HYPERDRIVE?: { connectionString?: string };
};

let _pool: Pool | undefined;
let _poolConnectionString: string | undefined;

function resolveConnectionString(): string {
  // Prefer Cloudflare Hyperdrive binding when available (Worker request runtime).
  // getCloudflareContext() is called lazily (never at module import time).
  try {
    const ctx = getCloudflareContext({ async: false });
    const env = (ctx?.env as CloudflareEnvLike | undefined);
    const hyperdrive = env?.HYPERDRIVE?.connectionString;
    if (typeof hyperdrive === "string" && hyperdrive.trim().length > 0) {
      return hyperdrive;
    }
  } catch {
    // Not in a Cloudflare Worker request context or binding unavailable; fall back to local env.
  }

  const databaseUrl = process.env.DATABASE_URL;
  if (typeof databaseUrl === "string" && databaseUrl.trim().length > 0) {
    return databaseUrl;
  }

  throw new Error(
    "Database connection is not configured. Set a Hyperdrive binding (Cloudflare) or DATABASE_URL (local Node.js)."
  );
}

/**
 * Lazily creates and returns the shared pg Pool.
 * No Pool is created and no DB connection is made at module import time.
 * The connection source is resolved once on first use and not switched silently.
 */
export function getPool(): Pool {
  if (_pool) return _pool;

  const connectionString = resolveConnectionString();
  _poolConnectionString = connectionString;
  _pool = new Pool({
    connectionString,
    // Conservative defaults; do not claim final Worker/Hyperdrive tuning without runtime evidence.
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  });
  return _pool;
}

export async function query<T extends QueryResultRow = any>(
  text: string,
  params?: any[]
): Promise<QueryResult<T>> {
  return getPool().query<T>(text, params);
}

/**
 * Run a function inside a PostgreSQL transaction using one acquired PoolClient.
 * Preserves BEGIN/COMMIT/ROLLBACK semantics and releases the client in finally.
 */
export async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // best effort rollback
    }
    throw error;
  } finally {
    client.release();
  }
}

export type { PoolClient, QueryResult, QueryResultRow };
