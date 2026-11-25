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
}

export interface ApplyStockMutationResult {
  before: StockBalanceSnapshot;
  after: StockBalanceSnapshot;
  movementInserted: boolean;
  movementId?: string;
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

  const result = await client.query(
    `INSERT INTO "StockMovement"
       (product_id, warehouse_id, transaction_type, quantity, previous_stock, new_stock, reference_id, reference_type, user_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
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
