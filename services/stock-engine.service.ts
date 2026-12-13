import type { PoolClient } from "pg";

export type StockBucketName =
  | "totalStock"
  | "availableStock"
  | "reservedStock"
  | "damagedStock"
  | "expiredStock";

export interface StockBuckets {
  totalStock: number;
  availableStock: number;
  reservedStock: number;
  damagedStock: number;
  expiredStock: number;
}

export interface StockBalanceSnapshot extends StockBuckets {
  productId: string;
  warehouseId: string;
  exists: boolean;
}

export interface StockMutationInput {
  warehouseId: string;
  productId: string;
  /** Physical total stock delta. Use 0 for pure reclassification/reservation changes. */
  deltaTotalStock?: number;
  /** Reserved bucket delta (positive reserves, negative releases/consumes reservation bucket). */
  deltaReservedStock?: number;
  /** Damaged bucket delta. */
  deltaDamagedStock?: number;
  /** Expired bucket delta. */
  deltaExpiredStock?: number;
}

export interface StockMovementRecordInput {
  transactionType: string;
  quantity: number;
  previousStock: number;
  newStock: number;
  referenceId?: string | null;
  referenceType?: string | null;
  userId: string;
  /**
   * A7.1 (governed): pair version for (product_id,warehouse_id) obtained via acquireGovernedStockPairLocks in the same tx.
   * Optional for now; legacy callers may omit. When set, must be stamped on StockMovement.pair_version.
   */
  pairVersion?: number | bigint | null;
}

export interface ApplyStockMutationResult {
  before: StockBalanceSnapshot;
  after: StockBalanceSnapshot;
  movementInserted: boolean;
  movementId?: string;
}

/** Affected (product_id, warehouse_id) pair for A7 governance. */
export type StockPair = { productId: string; warehouseId: string };

/** Canonical A7 pair key string (not SQL). */
export function stockPairKey(pair: StockPair): string {
  return `${pair.productId}\0${pair.warehouseId}`;
}

/**
 * Normalize, deduplicate, and sort by (product_id ASC, warehouse_id ASC).
 * Rejects empty/invalid IDs. Does not touch the database.
 */
export function normalizeAndSortStockPairs(pairs: StockPair[]): StockPair[] {
  const seen = new Set<string>();
  const out: StockPair[] = [];
  for (const p of pairs) {
    if (!p || typeof p.productId !== "string" || typeof p.warehouseId !== "string") {
      throw new StockEngineError("Each stock pair must include productId and warehouseId strings.", "INVALID_STOCK_PAIR");
    }
    const productId = p.productId.trim();
    const warehouseId = p.warehouseId.trim();
    if (!productId || !warehouseId) {
      throw new StockEngineError("Stock pair productId and warehouseId must be non-empty.", "INVALID_STOCK_PAIR");
    }
    const k = `${productId}\0${warehouseId}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push({ productId, warehouseId });
  }
  out.sort((a, b) => {
    const c = a.productId.localeCompare(b.productId);
    if (c !== 0) return c;
    return a.warehouseId.localeCompare(b.warehouseId);
  });
  return out;
}

export interface PhysicalStockDeltaInput {
  warehouseId: string;
  productId: string;
  /** Positive for increase/receipt, negative for physical decrease/loss. */
  delta: number;
}

export interface ReclassificationInput {
  warehouseId: string;
  productId: string;
  quantity: number;
  to: "DAMAGED" | "EXPIRED";
}

export interface GrnReceiptInput {
  warehouseId: string;
  productId: string;
  /** Accepted physical quantity that becomes available stock. Must be >= 0. */
  acceptedQuantity: number;
  /** Damaged received quantity. Increases total physical stock and damaged bucket. Must be >= 0. */
  damagedQuantity: number;
}

export class StockEngineError extends Error {
  code?: string;
  details?: unknown;

  constructor(message: string, code = "STOCK_ENGINE_ERROR", details?: unknown) {
    super(message);
    this.name = "DatabaseError"; // compatible with existing api-helpers error mapping
    this.code = code;
    this.details = details;
  }
}

const EPSILON = 1e-9;

function toNumber(value: unknown, field: string): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) {
    throw new StockEngineError(`Invalid numeric value for ${field}.`, "INVALID_STOCK_VALUE", { field, value });
  }
  return n;
}

function assertNonNegative(name: StockBucketName, value: number): void {
  if (value < -EPSILON) {
    throw new StockEngineError(`${name} cannot be negative.`, "NEGATIVE_STOCK_BUCKET", {
      bucket: name,
      value,
    });
  }
}

function normalizeZero(value: number): number {
  return Math.abs(value) < EPSILON ? 0 : value;
}

/**
 * Approved Phase 1 invariant:
 * available_stock = total_stock - reserved_stock - damaged_stock - expired_stock
 */
export function computeAvailableStock(buckets: Pick<StockBuckets, "totalStock" | "reservedStock" | "damagedStock" | "expiredStock">): number {
  const totalStock = toNumber(buckets.totalStock, "totalStock");
  const reservedStock = toNumber(buckets.reservedStock, "reservedStock");
  const damagedStock = toNumber(buckets.damagedStock, "damagedStock");
  const expiredStock = toNumber(buckets.expiredStock, "expiredStock");
  return normalizeZero(totalStock - reservedStock - damagedStock - expiredStock);
}

export function assertValidStockBuckets(buckets: StockBuckets): StockBuckets {
  const normalized: StockBuckets = {
    totalStock: normalizeZero(toNumber(buckets.totalStock, "totalStock")),
    availableStock: normalizeZero(toNumber(buckets.availableStock, "availableStock")),
    reservedStock: normalizeZero(toNumber(buckets.reservedStock, "reservedStock")),
    damagedStock: normalizeZero(toNumber(buckets.damagedStock, "damagedStock")),
    expiredStock: normalizeZero(toNumber(buckets.expiredStock, "expiredStock")),
  };

  (Object.keys(normalized) as StockBucketName[]).forEach((key) => assertNonNegative(key, normalized[key]));

  // Total physical stock includes damaged and expired quantities, so they cannot exceed total.
  if (normalized.damagedStock - normalized.totalStock > EPSILON) {
    throw new StockEngineError("damagedStock cannot exceed totalStock.", "INVALID_STOCK_BUCKET_RELATION", normalized);
  }
  if (normalized.expiredStock - normalized.totalStock > EPSILON) {
    throw new StockEngineError("expiredStock cannot exceed totalStock.", "INVALID_STOCK_BUCKET_RELATION", normalized);
  }
  if (normalized.reservedStock + normalized.damagedStock + normalized.expiredStock - normalized.totalStock > EPSILON) {
    throw new StockEngineError(
      "reservedStock + damagedStock + expiredStock cannot exceed totalStock.",
      "INVALID_STOCK_BUCKET_RELATION",
      normalized
    );
  }

  const expectedAvailable = computeAvailableStock(normalized);
  if (Math.abs(normalized.availableStock - expectedAvailable) > EPSILON) {
    throw new StockEngineError(
      "availableStock is inconsistent with the approved stock invariant.",
      "INVALID_AVAILABLE_STOCK",
      { ...normalized, expectedAvailable }
    );
  }

  return normalized;
}

function emptyBuckets(): StockBuckets {
  return {
    totalStock: 0,
    availableStock: 0,
    reservedStock: 0,
    damagedStock: 0,
    expiredStock: 0,
  };
}

function rowToBuckets(row: Record<string, unknown>): StockBuckets {
  return {
    totalStock: toNumber(row.total_stock ?? 0, "total_stock"),
    availableStock: toNumber(row.available_stock ?? 0, "available_stock"),
    reservedStock: toNumber(row.reserved_stock ?? 0, "reserved_stock"),
    damagedStock: toNumber(row.damaged_stock ?? 0, "damaged_stock"),
    expiredStock: toNumber(row.expired_stock ?? 0, "expired_stock"),
  };
}

/**
 * Locks the StockBalance row for (warehouseId, productId) inside the active transaction.
 * Returns a zeroed snapshot when no row exists yet. The row is NOT created here.
 */
export async function lockStockBalance(
  client: PoolClient,
  warehouseId: string,
  productId: string
): Promise<StockBalanceSnapshot> {
  if (!warehouseId) throw new StockEngineError("warehouseId is required.", "INVALID_STOCK_INPUT");
  if (!productId) throw new StockEngineError("productId is required.", "INVALID_STOCK_INPUT");

  const result = await client.query(
    `SELECT total_stock, available_stock, reserved_stock, damaged_stock, expired_stock
     FROM "StockBalance"
     WHERE warehouse_id = $1 AND product_id = $2
     FOR UPDATE`,
    [warehouseId, productId]
  );

  if (result.rows.length === 0) {
    return { productId, warehouseId, exists: false, ...emptyBuckets() };
  }

  const buckets = rowToBuckets(result.rows[0]);
  // Validate current DB state before mutating; inconsistent existing data should fail loudly.
  const validated = assertValidStockBuckets(buckets);
  return { productId, warehouseId, exists: true, ...validated };
}

async function persistBuckets(
  client: PoolClient,
  warehouseId: string,
  productId: string,
  exists: boolean,
  buckets: StockBuckets
): Promise<void> {
  if (exists) {
    await client.query(
      `UPDATE "StockBalance"
       SET total_stock = $3,
           available_stock = $4,
           reserved_stock = $5,
           damaged_stock = $6,
           expired_stock = $7,
           last_updated = NOW()
       WHERE warehouse_id = $1 AND product_id = $2`,
      [
        warehouseId,
        productId,
        buckets.totalStock,
        buckets.availableStock,
        buckets.reservedStock,
        buckets.damagedStock,
        buckets.expiredStock,
      ]
    );
    return;
  }

  await client.query(
    `INSERT INTO "StockBalance"
       (warehouse_id, product_id, total_stock, available_stock, reserved_stock, damaged_stock, expired_stock, last_updated)
     VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())`,
    [
      warehouseId,
      productId,
      buckets.totalStock,
      buckets.availableStock,
      buckets.reservedStock,
      buckets.damagedStock,
      buckets.expiredStock,
    ]
  );
}

async function insertMovement(
  client: PoolClient,
  snapshot: StockBalanceSnapshot,
  movement: StockMovementRecordInput
): Promise<string> {
  if (!movement.userId) {
    throw new StockEngineError("A valid user is required to attribute the stock movement.", "INVALID_STOCK_MOVEMENT");
  }
  const qty = toNumber(movement.quantity, "movement.quantity");
  if (qty < -EPSILON) {
    throw new StockEngineError("Movement quantity cannot be negative.", "INVALID_STOCK_MOVEMENT", { quantity: qty });
  }

  const pv = movement.pairVersion;
  const hasPairVersion =
    pv !== undefined && pv !== null && !(typeof pv === "number" && Number.isNaN(pv));
  let pairVersionParam: number | string | null = null;
  if (hasPairVersion) {
    if (typeof pv === "bigint") {
      pairVersionParam = pv.toString();
    } else if (typeof pv === "number") {
      if (!Number.isInteger(pv) || pv < 0) {
        throw new StockEngineError("pairVersion must be a non-negative integer.", "INVALID_PAIR_VERSION", { pv });
      }
      pairVersionParam = pv;
    } else {
      throw new StockEngineError("pairVersion must be a number or bigint.", "INVALID_PAIR_VERSION", { pv });
    }
  }

  const result = await client.query(
    `INSERT INTO "StockMovement"
       (product_id, warehouse_id, transaction_type, quantity, previous_stock, new_stock, reference_id, reference_type, user_id, pair_version)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     RETURNING id`,
    [
      snapshot.productId,
      snapshot.warehouseId,
      movement.transactionType,
      normalizeZero(qty),
      toNumber(movement.previousStock, "movement.previousStock"),
      toNumber(movement.newStock, "movement.newStock"),
      movement.referenceId ?? null,
      movement.referenceType ?? null,
      movement.userId,
      pairVersionParam,
    ]
  );
  const movementId = result.rows[0]?.id;
  if (!movementId) {
    throw new StockEngineError("Failed to insert stock movement.", "STOCK_MOVEMENT_INSERT_FAILED");
  }
  return String(movementId);
}

function isStockBalanceUniqueViolation(error: unknown): boolean {
  const e = error as { code?: string; constraint?: string; table?: string } | undefined;
  if (e?.code !== "23505") return false;
  // Be specific when metadata is available; otherwise accept 23505 only from StockBalance insert context.
  if (e.constraint && e.constraint !== "StockBalance_product_id_warehouse_id_key") return false;
  if (e.table && e.table !== "StockBalance") return false;
  return true;
}

async function computeNextBuckets(before: StockBalanceSnapshot, input: StockMutationInput): Promise<StockBuckets> {
  const next: StockBuckets = {
    totalStock: normalizeZero(before.totalStock + toNumber(input.deltaTotalStock ?? 0, "deltaTotalStock")),
    reservedStock: normalizeZero(before.reservedStock + toNumber(input.deltaReservedStock ?? 0, "deltaReservedStock")),
    damagedStock: normalizeZero(before.damagedStock + toNumber(input.deltaDamagedStock ?? 0, "deltaDamagedStock")),
    expiredStock: normalizeZero(before.expiredStock + toNumber(input.deltaExpiredStock ?? 0, "deltaExpiredStock")),
    availableStock: 0,
  };
  next.availableStock = computeAvailableStock(next);
  return assertValidStockBuckets(next);
}

/**
 * Generic bucket-aware stock mutation.
 * - Locks current row
 * - Applies deltas
 * - Recalculates available using approved invariant
 * - Rejects invalid/negative/inconsistent states
 * - Persists balance and optional movement in the same transaction
 * - Handles concurrent first-insert races safely (H-01) using SAVEPOINT + re-lock/recompute
 */
export async function applyStockMutation(
  client: PoolClient,
  input: StockMutationInput,
  movement?: StockMovementRecordInput
): Promise<ApplyStockMutationResult> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const before = await lockStockBalance(client, input.warehouseId, input.productId);
    const validated = await computeNextBuckets(before, input);

    if (!before.exists) {
      // Missing-row insert can race with concurrent tx. Use SAVEPOINT so 23505 does not abort whole tx.
      await client.query("SAVEPOINT stock_engine_insert");
      try {
        await persistBuckets(client, input.warehouseId, input.productId, false, validated);
        await client.query("RELEASE SAVEPOINT stock_engine_insert");
      } catch (error) {
        await client.query("ROLLBACK TO SAVEPOINT stock_engine_insert").catch(() => undefined);
        await client.query("RELEASE SAVEPOINT stock_engine_insert").catch(() => undefined);
        if (isStockBalanceUniqueViolation(error) && attempt === 0) {
          // Another tx inserted the row. Re-lock, recompute from current state, persist as UPDATE.
          continue;
        }
        throw error;
      }
    } else {
      await persistBuckets(client, input.warehouseId, input.productId, true, validated);
    }

    const after: StockBalanceSnapshot = {
      productId: input.productId,
      warehouseId: input.warehouseId,
      exists: true,
      ...validated,
    };

    let movementId: string | undefined;
    if (movement) {
      movementId = await insertMovement(client, after, movement);
    }

    return { before, after, movementInserted: Boolean(movement), movementId };
  }

  throw new StockEngineError(
    "Concurrent stock balance insert conflict could not be resolved safely.",
    "STOCK_BALANCE_CONCURRENCY_CONFLICT",
    { warehouseId: input.warehouseId, productId: input.productId }
  );
}

/**
 * Physical stock delta: increases/decreases total physical stock.
 * - INCREASE: delta > 0
 * - DECREASE/LOST: delta < 0
 * Available stock is recalculated by the invariant.
 */
export async function applyPhysicalStockDelta(
  client: PoolClient,
  input: PhysicalStockDeltaInput,
  movement?: StockMovementRecordInput
): Promise<ApplyStockMutationResult> {
  const delta = toNumber(input.delta, "delta");
  if (Math.abs(delta) < EPSILON) {
    throw new StockEngineError("Physical stock delta cannot be zero.", "INVALID_STOCK_DELTA", input);
  }
  return applyStockMutation(
    client,
    {
      warehouseId: input.warehouseId,
      productId: input.productId,
      deltaTotalStock: delta,
    },
    movement
  );
}

/**
 * DAMAGED/EXPIRED reclassification:
 * - total physical stock unchanged
 * - target bucket increases
 * - available stock decreases via invariant
 */
export async function applyReclassification(
  client: PoolClient,
  input: ReclassificationInput,
  movement?: StockMovementRecordInput
): Promise<ApplyStockMutationResult> {
  const quantity = toNumber(input.quantity, "quantity");
  if (quantity <= EPSILON) {
    throw new StockEngineError("Reclassification quantity must be greater than zero.", "INVALID_STOCK_QUANTITY", input);
  }
  if (input.to !== "DAMAGED" && input.to !== "EXPIRED") {
    throw new StockEngineError("Reclassification target must be DAMAGED or EXPIRED.", "INVALID_RECLASSIFICATION_TARGET", input);
  }

  return applyStockMutation(
    client,
    {
      warehouseId: input.warehouseId,
      productId: input.productId,
      deltaTotalStock: 0,
      deltaDamagedStock: input.to === "DAMAGED" ? quantity : 0,
      deltaExpiredStock: input.to === "EXPIRED" ? quantity : 0,
    },
    movement
  );
}

/**
 * GRN receipt foundation:
 * - accepted physical quantity increases total stock (available via invariant)
 * - damaged received quantity increases total physical stock and damaged bucket
 *   (net available impact for damaged qty is zero, but physical total increases)
 */
export async function applyGrnReceipt(
  client: PoolClient,
  input: GrnReceiptInput,
  movement?: StockMovementRecordInput
): Promise<ApplyStockMutationResult> {
  const acceptedQuantity = toNumber(input.acceptedQuantity, "acceptedQuantity");
  const damagedQuantity = toNumber(input.damagedQuantity, "damagedQuantity");
  if (acceptedQuantity < -EPSILON || damagedQuantity < -EPSILON) {
    throw new StockEngineError("GRN quantities cannot be negative.", "INVALID_GRN_QUANTITY", input);
  }
  if (acceptedQuantity + damagedQuantity <= EPSILON) {
    throw new StockEngineError("GRN receipt must include accepted or damaged quantity.", "INVALID_GRN_QUANTITY", input);
  }

  return applyStockMutation(
    client,
    {
      warehouseId: input.warehouseId,
      productId: input.productId,
      deltaTotalStock: normalizeZero(acceptedQuantity + damagedQuantity),
      deltaDamagedStock: damagedQuantity,
    },
    movement
  );
}

/**
 * Validates current persisted stock row against the approved invariant.
 * Intended for read-only diagnostics; does not mutate data.
 */
export async function getValidatedStockBalance(
  client: PoolClient,
  warehouseId: string,
  productId: string
): Promise<StockBalanceSnapshot> {
  return lockStockBalance(client, warehouseId, productId);
}

/**
 * A7.1 — governed StockPairLock primitive (transaction-scoped).
 *
 * IMPORTANT (unresolved policy): global domain-row lock order relative to StockPairLock and StockBalance is
 * NOT USER-APPROVED. Do not wire this into business workflows that could deadlock until that order is approved.
 * ENGINEERING DEFAULT (NOT USER-APPROVED): callers should acquire this AFTER collecting/deduping/sorting all pairs
 * and BEFORE mutating StockBalance in governed paths; callers may also follow existing per-workflow ordering carefully.
 */

export type AcquireGovernedStockPairLocksResult = {
  /** All pairs in the established canonical set for this context (product_id asc, warehouse_id asc), deduped. */
  pairs: StockPair[];
  /** pair_version for each pair in the established set (after first acquisition). */
  versionsByKey: Map<string, number>;
  /**
   * Entries for the pairs requested in THIS call, in canonical order of those requested pairs (subset of established set).
   */
  entries: Array<{ pair: StockPair; pairVersion: number }>;
};

function readPairVersionSafe(raw: unknown, pair: StockPair): number {
  if (typeof raw === "bigint") {
    if (raw < BigInt(0)) {
      throw new StockEngineError("pair_version cannot be negative.", "INVALID_PAIR_VERSION", { raw, pair });
    }
    const maxSafe = BigInt(Number.MAX_SAFE_INTEGER);
    if (raw > maxSafe) {
      throw new StockEngineError(
        "pair_version exceeds Number.MAX_SAFE_INTEGER; cannot represent losslessly in current JS/TS handling. Use a lossless BigInt API path before exceeding safe integer.",
        "PAIR_VERSION_EXCEEDS_SAFE_INTEGER",
        { raw: raw.toString(), pair }
      );
    }
    return Number(raw);
  }
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0 || !Number.isInteger(n)) {
    throw new StockEngineError("Invalid pair_version in StockPairLock.", "INVALID_PAIR_VERSION", { raw, pair });
  }
  if (n > Number.MAX_SAFE_INTEGER) {
    throw new StockEngineError(
      "pair_version exceeds Number.MAX_SAFE_INTEGER; cannot represent losslessly in current JS/TS handling.",
      "PAIR_VERSION_EXCEEDS_SAFE_INTEGER",
      { raw, pair }
    );
  }
  return n;
}

/**
 * A7.1 transaction-scoped governed pair-lock context (conservative contract).
 *
 * Lifecycle (caller responsibility — this API does not detect transaction boundaries):
 * - Create **one** context per actual logical database transaction (after BEGIN, using the transaction client).
 * - Use that same context for all governed pair-lock acquisitions in that transaction.
 * - **Discard** the context after COMMIT or after ROLLBACK. Do not reuse it for another transaction.
 * - Do **not** create a second context for the same transaction.
 *
 * Contract:
 * - The **first** `acquire(pairs)` call establishes the **complete canonical pair set** for this context/transaction:
 *   normalize + dedupe the requested set, sort ascending by `(product_id, warehouse_id)`, lock those rows in that
 *   order, increment each **once** in this transaction, cache results. After this, **no additional DB locks/increments**
 *   are performed by this context.
 * - Subsequent `acquire(...)` calls may request only **subsets** of the established set (any order of those pairs in
 *   the input is fine; results returned in canonical order of the requested subset). Repeated/subset requests return
 *   cached versions with **no** DB work and **no** increment.
 * - If any requested pair is **not** in the established set, `acquire` throws `StockEngineError` with code
 *   `PAIR_SET_LOCKED` (late additions rejected). Empty input after normalization is allowed and returns an empty result
 *   for that call (does not change the established set).
 * - Do **not** key global state by a pooled `PoolClient` alone; the context instance is the boundary. Never use a
 *   separate DB connection.
 *
 * Lock-order note: establishing the full set on the first call is a conservative engineering choice to avoid undefined
 * incremental lock ordering across workflows; this is **not** USER-APPROVED as a global domain-row lock order policy.
 */
export type GovernedStockPairLockContext = {
  readonly client: PoolClient;
  /** True after the first successful `acquire` that established the set (even if the established set is empty). */
  readonly isEstablished: boolean;
  /**
   * First call: establish full canonical set (may be empty if normalized input is empty) by locking/incrementing once.
   * Later calls: only subsets of established set allowed; returns cached versions (no increment). Throws `PAIR_SET_LOCKED`
   * if any pair not in the established set.
   */
  acquire(pairsInput: StockPair[]): Promise<AcquireGovernedStockPairLocksResult>;
  /** Get a cached version if this pair is in the established set; undefined otherwise. */
  get(pair: StockPair): number | undefined;
  /** All established pairs in canonical order with versions (snapshot). Empty before first acquire. */
  getAll(): AcquireGovernedStockPairLocksResult;
};

export function createGovernedStockPairLockContext(client: PoolClient): GovernedStockPairLockContext {
  const cache = new Map<string, number>();
  const pairByKey = new Map<string, StockPair>();
  let established = false;

  function get(pair: StockPair): number | undefined {
    const k = stockPairKey(pair);
    return cache.get(k);
  }

  function getAll(): AcquireGovernedStockPairLocksResult {
    const entries: Array<{ pair: StockPair; pairVersion: number }> = [];
    for (const [k, v] of cache.entries()) {
      const p = pairByKey.get(k);
      if (p) entries.push({ pair: p, pairVersion: v });
    }
    entries.sort((a, b) => {
      const c = a.pair.productId.localeCompare(b.pair.productId);
      if (c !== 0) return c;
      return a.pair.warehouseId.localeCompare(b.pair.warehouseId);
    });
    return {
      pairs: entries.map((e) => e.pair),
      versionsByKey: new Map(entries.map((e) => [stockPairKey(e.pair), e.pairVersion])),
      entries,
    };
  }

  async function acquire(pairsInput: StockPair[]): Promise<AcquireGovernedStockPairLocksResult> {
    const requested = normalizeAndSortStockPairs(pairsInput);

    if (!established) {
      for (const pair of requested) {
        await client.query(
          `INSERT INTO "StockPairLock" (product_id, warehouse_id, pair_version)
           VALUES ($1, $2, 0)
           ON CONFLICT (product_id, warehouse_id) DO NOTHING`,
          [pair.productId, pair.warehouseId]
        );
        const locked = await client.query(
          `SELECT pair_version
           FROM "StockPairLock"
           WHERE product_id = $1 AND warehouse_id = $2
           FOR UPDATE`,
          [pair.productId, pair.warehouseId]
        );
        if (locked.rows.length === 0) {
          throw new StockEngineError(
            "Failed to lock StockPairLock row after upsert.",
            "STOCK_PAIR_LOCK_MISSING",
            pair
          );
        }
        const raw = locked.rows[0].pair_version;
        const current = readPairVersionSafe(raw, pair);
        const next = current + 1;
        await client.query(
          `UPDATE "StockPairLock"
           SET pair_version = $3, updated_at = NOW()
           WHERE product_id = $1 AND warehouse_id = $2`,
          [pair.productId, pair.warehouseId, next]
        );
        const k = stockPairKey(pair);
        cache.set(k, next);
        pairByKey.set(k, pair);
      }
      established = true;
    } else {
      const unknown: StockPair[] = [];
      for (const p of requested) {
        if (!cache.has(stockPairKey(p))) unknown.push(p);
      }
      if (unknown.length > 0) {
        throw new StockEngineError(
          "Late pair acquisition is not allowed: one or more pairs were not in the established set for this transaction context (acquire the full canonical set on the first call).",
          "PAIR_SET_LOCKED",
          { unknown }
        );
      }
    }

    const entries: Array<{ pair: StockPair; pairVersion: number }> = [];
    for (const p of requested) {
      const k = stockPairKey(p);
      const v = cache.get(k);
      if (v === undefined) {
        throw new StockEngineError("Internal error: missing cached pair version.", "INTERNAL_PAIR_CACHE_MISS", p);
      }
      entries.push({ pair: p, pairVersion: v });
    }
    const pairsSorted = Array.from(pairByKey.values()).sort((a, b) => {
      const c = a.productId.localeCompare(b.productId);
      if (c !== 0) return c;
      return a.warehouseId.localeCompare(b.warehouseId);
    });
    return {
      pairs: pairsSorted,
      versionsByKey: new Map(pairsSorted.map((p) => [stockPairKey(p), cache.get(stockPairKey(p))!])),
      entries,
    };
  }

  return {
    client,
    get isEstablished() {
      return established;
    },
    acquire,
    get,
    getAll,
  };
}

/**
 * Convenience (one-shot): creates a context, acquires the given set (establishes it), returns result.
 * Callers that need idempotent late subset checks or multi-step logic in one tx should use
 * `createGovernedStockPairLockContext(client)` explicitly and discard it after COMMIT/ROLLBACK.
 */
export async function acquireGovernedStockPairLocks(
  client: PoolClient,
  pairsInput: StockPair[]
): Promise<AcquireGovernedStockPairLocksResult> {
  const ctx = createGovernedStockPairLockContext(client);
  return ctx.acquire(pairsInput);
}
