import { Pool, PoolClient } from "pg";
import crypto from "crypto";
import {
  applyPhysicalStockDelta,
  createGovernedStockPairLockContext,
  getValidatedStockBalance,
} from "./stock-engine.service";

export class DatabaseError extends Error {
  code?: string;

  constructor(message: string, code?: string) {
    super(message);
    this.name = "DatabaseError";
    this.code = code;
  }
}

function mapDatabaseError(error: unknown): DatabaseError {
  if (error instanceof DatabaseError) {
    return error;
  }
  if (error instanceof Error && error.message === "__INJECTED_ROLLBACK_TEST__") {
    throw error;
  }
  const err = error as { code?: string; message?: string } | null | undefined;
  if (err?.code === "23505") {
    return new DatabaseError("A record with these details already exists.", "DUPLICATE_ERROR");
  }
  if (err?.code === "23503") {
    return new DatabaseError("This record is referenced by other records and cannot be deleted.", "FOREIGN_KEY_ERROR");
  }
  if (err?.code === "23502") {
    return new DatabaseError("Required fields are missing.", "REQUIRED_FIELD_ERROR");
  }
  if (err?.code === "23514") {
    return new DatabaseError("Data validation failed.", "VALIDATION_ERROR");
  }
  return new DatabaseError(
    typeof err?.message === "string" && err.message.trim().length > 0 ? err.message : "Database operation failed",
    err?.code
  );
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
});

async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

async function writeAuditLog(
  client: PoolClient,
  params: {
    action: string;
    entityType: string;
    entityId: string;
    userId: string;
    details?: unknown;
  }
) {
  await client.query(
    `INSERT INTO "AuditLog" (action, entity_type, entity_id, user_id, details)
     VALUES ($1, $2, $3, $4, $5)`,
    [params.action, params.entityType, params.entityId, params.userId, JSON.stringify(params.details ?? {})]
  );
}

export type OpeningStockServiceGetAllFilters = {
  warehouseId?: string;
  status?: string;
};

async function getOpeningStockEntryByIdOnClient(client: PoolClient, id: string) {
  const headerQ = `
    SELECT ose.id, ose.entry_number, ose.warehouse_id, ose.status, ose.opening_date, ose.source, ose.notes,
           ose.created_by, ose.confirmed_by, ose.confirmed_at, ose.cancelled_by, ose.cancelled_at,
           ose.created_at, ose.updated_at,
           w.name as warehouse_name
    FROM "OpeningStockEntry" ose
    LEFT JOIN "Warehouse" w ON w.id = ose.warehouse_id
    WHERE ose.id = $1
  `;
  const h = await client.query(headerQ, [id]);
  if (h.rows.length === 0) return null;
  const row = h.rows[0];
  const itemsQ = `
    SELECT osi.id, osi.entry_id, osi.product_id, osi.quantity, osi.unit_cost, osi.notes, osi.created_at, osi.updated_at,
           p.name as product_name, p.sku as product_sku
    FROM "OpeningStockEntryItem" osi
    LEFT JOIN "Product" p ON p.id = osi.product_id
    WHERE osi.entry_id = $1
    ORDER BY osi.created_at ASC, osi.id ASC
  `;
  const ir = await client.query(itemsQ, [id]);
  type ItemRowDb = {
    id: string;
    entry_id: string;
    product_id: string;
    product_name: string | null;
    product_sku: string | null;
    quantity: number | string;
    unit_cost: number | string;
    notes: string | null;
    created_at: Date;
    updated_at: Date;
  };
  return {
    id: row.id,
    entryNumber: row.entry_number,
    warehouseId: row.warehouse_id,
    warehouseName: row.warehouse_name || null,
    status: row.status,
    openingDate: row.opening_date,
    source: row.source,
    notes: row.notes,
    createdBy: row.created_by,
    confirmedBy: row.confirmed_by,
    confirmedAt: row.confirmed_at,
    cancelledBy: row.cancelled_by,
    cancelledAt: row.cancelled_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    items: (ir.rows as ItemRowDb[]).map((it) => ({
      id: it.id,
      entryId: it.entry_id,
      productId: it.product_id,
      productName: it.product_name || null,
      productSku: it.product_sku || null,
      quantity: Number(it.quantity),
      unitCost: Number(it.unit_cost),
      notes: it.notes,
      createdAt: it.created_at,
      updatedAt: it.updated_at,
    })),
  };
}

async function getOpeningStockEntryById(id: string) {
  return withTransaction((client) => getOpeningStockEntryByIdOnClient(client, id));
}

async function confirmDraftOnClient(client: PoolClient, id: string, actorUserId: string) {
  const r = await client.query('SELECT * FROM "OpeningStockEntry" WHERE id = $1 FOR UPDATE', [id]);
  if (r.rows.length === 0) return null;
  const row = r.rows[0];
  if (row.status !== "Draft") {
    throw new DatabaseError("Only Draft opening stock entries can be confirmed.");
  }
  const itemsQ = await client.query(
    'SELECT product_id, quantity, unit_cost FROM "OpeningStockEntryItem" WHERE entry_id = $1 ORDER BY product_id ASC, id ASC',
    [id]
  );
  if (itemsQ.rows.length === 0) {
    throw new DatabaseError("Cannot confirm an opening stock entry with zero items.");
  }
  const byProd = new Map<string, { productId: string; quantity: number; unitCost: number }>();
  for (const it of itemsQ.rows) {
    const pid = it.product_id as string;
    const q = Number(it.quantity);
    if (!(q > 0)) throw new DatabaseError("All item quantities must be greater than 0.");
    if (byProd.has(pid)) {
      throw new DatabaseError("Duplicate product lines detected in entry; cannot confirm.");
    }
    byProd.set(pid, { productId: pid, quantity: q, unitCost: Number(it.unit_cost) });
  }
  const pairs = Array.from(byProd.values()).map((v) => ({
    productId: v.productId,
    warehouseId: row.warehouse_id as string,
  }));
  const pairCtx = createGovernedStockPairLockContext(client);
  await pairCtx.acquire(pairs);
  const canonicalPairs = pairCtx.getAll().pairs;
  const balMap = new Map<string, Awaited<ReturnType<typeof getValidatedStockBalance>>>();
  for (const p of canonicalPairs) {
    balMap.set(
      `${p.productId}\0${p.warehouseId}`,
      await getValidatedStockBalance(client, p.warehouseId, p.productId)
    );
  }
  for (const p of canonicalPairs) {
    const b = balMap.get(`${p.productId}\0${p.warehouseId}`)!;
    // Missing StockBalance row is treated as an allowed zero baseline.
    if (b.exists) {
      const nz =
        Math.abs(b.totalStock) > 1e-9 ||
        Math.abs(b.availableStock) > 1e-9 ||
        Math.abs(b.reservedStock) > 1e-9 ||
        Math.abs(b.damagedStock) > 1e-9 ||
        Math.abs(b.expiredStock) > 1e-9;
      if (nz) {
        throw new DatabaseError(
          `Opening stock cannot be confirmed for product ${p.productId}: existing non-zero stock/buckets found in this warehouse.`
        );
      }
    }
  }
  for (const p of canonicalPairs) {
    const item = byProd.get(p.productId)!;
    const pv = pairCtx.get(p);
    if (pv === undefined || pv === null || !Number.isInteger(pv) || pv < 0) {
      throw new DatabaseError(
        `Missing or invalid pair version for product ${p.productId} in warehouse ${p.warehouseId}.`,
        "MISSING_PAIR_VERSION"
      );
    }
    const mv = {
      transactionType: "STOCK_IN" as const,
      quantity: item.quantity,
      previousStock: 0,
      newStock: item.quantity,
      referenceId: id,
      referenceType: "OPENING_STOCK",
      userId: actorUserId,
      pairVersion: pv,
    };
    await applyPhysicalStockDelta(client, { warehouseId: row.warehouse_id, productId: p.productId, delta: item.quantity }, mv);
  }
  if (openingStockService.__testHooks.afterPostBeforeConfirm) {
    try {
      await openingStockService.__testHooks.afterPostBeforeConfirm({ entryId: id, warehouseId: row.warehouse_id });
    } catch (hookErr) {
      throw hookErr;
    }
  }
  const now = new Date();
  await client.query(
    `UPDATE "OpeningStockEntry"
     SET status = 'Confirmed'::opening_stock_entry_status_enum,
         confirmed_by = $1,
         confirmed_at = $2,
         updated_at = NOW()
     WHERE id = $3`,
    [actorUserId, now, id]
  );
  await writeAuditLog(client, {
    action: "CONFIRM",
    entityType: "OpeningStockEntry",
    entityId: id,
    userId: actorUserId,
    details: { entryNumber: row.entry_number, warehouseId: row.warehouse_id, itemCount: canonicalPairs.length },
  });
  return await getOpeningStockEntryByIdOnClient(client, id);
}

const IMPORT_PAYLOAD_HASH_VERSION = 1 as const;

function sha256HexLower(input: string): string {
  return crypto.createHash("sha256").update(input, "utf8").digest("hex");
}

function buildImportIdempotencyEntryNumber(idempotencyKey: string): string {
  // Legacy-compatible derived identity (truncated 96-bit SHA-256, uppercase hex).
  const hash = crypto.createHash("sha256").update(idempotencyKey).digest("hex").slice(0, 24).toUpperCase();
  return `OPN-IMP-${hash}`;
}

function buildImportIdempotencyKeyHash(idempotencyKey: string): string {
  // Full lowercase SHA-256 hex of the trimmed idempotency key (not the raw key).
  return sha256HexLower(idempotencyKey);
}

function advisoryLockPairFromKeyHash(keyHashHex: string): [number, number] {
  // Deterministic 64-bit lock key derived from full SHA-256 key hash, split into two int32 values
  // for PostgreSQL pg_advisory_xact_lock(int4,int4). No raw key is passed to SQL.
  if (!/^[0-9a-f]{64}$/.test(keyHashHex)) {
    throw new DatabaseError("Invalid idempotency key hash.", "IDEMPOTENCY_HASH_ERROR");
  }
  const toInt32 = (hex8: string): number => {
    const v = Number.parseInt(hex8, 16);
    return v > 0x7fffffff ? v - 0x100000000 : v;
  };
  return [toInt32(keyHashHex.slice(0, 8)), toInt32(keyHashHex.slice(8, 16))];
}

function normalizeImportNotes(notes: string | null | undefined): string | null {
  if (notes == null) return null;
  const t = String(notes).trim();
  return t.length === 0 ? null : t;
}

function normalizeOpeningDateForFingerprint(value: Date | string | undefined): string {
  if (value === undefined || value === null || String(value).trim() === "") return "__UNSPECIFIED__";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "__INVALID_DATE__" : d.toISOString();
}

function normalizeOpeningDateIso(value: Date | string | undefined): string | null {
  if (value === undefined || value === null || String(value).trim() === "") return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) {
    throw new DatabaseError("openingDate is invalid.", "INVALID_OPENING_DATE");
  }
  return d.toISOString();
}

function canonicalizePlainDecimalString(rawInput: string, fieldName: string): string {
  const raw = rawInput.trim();
  if (!raw) throw new DatabaseError(`${fieldName} is required.`, "INVALID_DECIMAL");
  if (/[eE]/.test(raw)) {
    throw new DatabaseError(`${fieldName} has unsupported numeric format.`, "INVALID_DECIMAL");
  }
  if (!/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(raw)) {
    throw new DatabaseError(`${fieldName} has invalid decimal format.`, "INVALID_DECIMAL");
  }
  const sign = raw.startsWith("-") ? "-" : "";
  const unsigned = raw.replace(/^[+-]/, "");
  const [intPartRaw, fracPartRaw = ""] = unsigned.split(".");
  const intPart = (intPartRaw === "" ? "0" : intPartRaw).replace(/^0+(?=\d)/, "") || "0";
  const fracPart = fracPartRaw.replace(/0+$/, "");
  if (!/^\d+$/.test(intPart) || (fracPart && !/^\d+$/.test(fracPart))) {
    throw new DatabaseError(`${fieldName} has invalid decimal format.`, "INVALID_DECIMAL");
  }
  return fracPart.length > 0 ? `${sign}${intPart}.${fracPart}` : `${sign}${intPart}`;
}

function expandExponentDecimal(rawInput: string, fieldName: string): string {
  const raw = rawInput.trim();
  const m = raw.match(/^([+-]?)(\d+(?:\.\d+)?|\.\d+)[eE]([+-]?\d+)$/);
  if (!m) throw new DatabaseError(`${fieldName} has invalid decimal format.`, "INVALID_DECIMAL");
  const sign = m[1] === "-" ? "-" : "";
  const mantissa = m[2];
  const exp = Number.parseInt(m[3], 10);
  if (!Number.isInteger(exp)) throw new DatabaseError(`${fieldName} has invalid decimal format.`, "INVALID_DECIMAL");
  const [intPartRaw, fracPartRaw = ""] = mantissa.split(".");
  const digits = ((intPartRaw === "" ? "0" : intPartRaw) + fracPartRaw).replace(/^0+(?=\d)/, "") || "0";
  const fracLen = fracPartRaw.length;
  const newDecimalPos = (intPartRaw === "" ? 0 : intPartRaw.length) - (intPartRaw === "" ? 1 : 0); // not used
  // position of decimal relative to digits (index from left where decimal would be)
  const decimalIndexFromLeft = (intPartRaw === "" ? 1 : intPartRaw.length) + exp;
  if (digits === "0") return "0";
  if (decimalIndexFromLeft <= 0) {
    const zeros = "0".repeat(Math.abs(decimalIndexFromLeft));
    return canonicalizePlainDecimalString(`${sign}0.${zeros}${digits}`, fieldName);
  }
  if (decimalIndexFromLeft >= digits.length) {
    const zeros = "0".repeat(decimalIndexFromLeft - digits.length);
    return canonicalizePlainDecimalString(`${sign}${digits}${zeros}`, fieldName);
  }
  const left = digits.slice(0, decimalIndexFromLeft);
  const right = digits.slice(decimalIndexFromLeft);
  return canonicalizePlainDecimalString(`${sign}${left}.${right}`, fieldName);
}

function canonicalizeDecimalString(value: number | string, fieldName: string): string {
  // Preserve original decimal strings; do not coerce to JS Number before canonicalization.
  let raw: string;
  if (typeof value === "string") {
    raw = value.trim();
  } else if (typeof value === "number") {
    // Legacy/numeric callers: convert via String() only at boundary. (May produce exponent for some JS numbers;
    // exponent is rejected below to avoid ambiguous canonicalization.)
    if (!Number.isFinite(value)) throw new DatabaseError(`${fieldName} has invalid decimal value.`, "INVALID_DECIMAL");
    raw = String(value);
  } else {
    raw = "";
  }
  if (!raw) throw new DatabaseError(`${fieldName} is required.`, "INVALID_DECIMAL");
  if (/[eE]/.test(raw)) {
    // Reject exponent notation on request/canonical path to avoid ambiguous canonicalization/precision drift.
    throw new DatabaseError(`${fieldName} has unsupported numeric format.`, "INVALID_DECIMAL");
  }
  return canonicalizePlainDecimalString(raw, fieldName);
}

function canonicalizeDbDecimalValue(value: number | string | null | undefined, fieldName: string): string {
  // Dedicated DB-number normalization path: DB float8 values may round-trip through JS as exponent-form strings
  // (e.g. 0.0000001 -> "1e-7"). Convert exponent form deterministically to plain decimal, then canonicalize.
  // Do NOT use this for CSV/request payload strings.
  if (value === null || value === undefined) {
    throw new DatabaseError(`${fieldName} is required.`, "INVALID_DECIMAL");
  }
  let raw: string;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new DatabaseError(`${fieldName} has invalid decimal value.`, "INVALID_DECIMAL");
    raw = String(value);
  } else {
    raw = String(value).trim();
  }
  if (!raw) throw new DatabaseError(`${fieldName} is required.`, "INVALID_DECIMAL");
  if (/[eE]/.test(raw)) {
    return expandExponentDecimal(raw, fieldName);
  }
  return canonicalizePlainDecimalString(raw, fieldName);
}

function decimalIsZero(canonical: string): boolean {
  return /^-?0(?:\.0+)?$/.test(canonical) || canonical === "0";
}

function canonicalIsNegative(canonical: string): boolean {
  return canonical.startsWith("-");
}

function canonicalizeQuantity(value: number | string): string {
  const canonical = canonicalizeDecimalString(value, "quantity");
  if (canonicalIsNegative(canonical) || decimalIsZero(canonical)) {
    throw new DatabaseError("Item quantity must be greater than 0.", "INVALID_QUANTITY");
  }
  return canonical;
}

function canonicalizeUnitCost(value: number | string): string {
  const canonical = canonicalizeDecimalString(value, "unitCost");
  if (canonicalIsNegative(canonical)) {
    throw new DatabaseError("Item unit cost must be >= 0.", "INVALID_UNIT_COST");
  }
  // zero is allowed
  return canonical;
}

type CanonicalImportItem = {
  productId: string;
  quantity: number | string;
  unitCost: number | string;
  notes?: string | null;
};

function buildCanonicalImportPayloadV1(data: {
  warehouseId: string;
  notes?: string | null;
  openingDate?: Date | string;
  openingDateExplicit: boolean;
  items: CanonicalImportItem[];
}): string {
  const payload = {
    version: IMPORT_PAYLOAD_HASH_VERSION,
    source: "IMPORT" as const,
    warehouseId: data.warehouseId,
    notes: normalizeImportNotes(data.notes),
    openingDateExplicit: data.openingDateExplicit,
    openingDate: data.openingDateExplicit ? normalizeOpeningDateIso(data.openingDate) : null,
    items: [...data.items]
      .map((it) => ({
        productId: it.productId,
        quantity: canonicalizeQuantity(it.quantity),
        unitCost: canonicalizeUnitCost(it.unitCost),
        notes: normalizeImportNotes(it.notes),
      }))
      .sort((a, b) => a.productId.localeCompare(b.productId)),
  };
  return JSON.stringify(payload);
}

function buildImportPayloadHashV1(payloadJson: string): string {
  return sha256HexLower(payloadJson);
}

export const openingStockService = {
  __testHooks: {
    afterPostBeforeConfirm: null as null | ((ctx: { entryId: string; warehouseId: string }) => void | Promise<void>),
  },
  async getAll(filters?: OpeningStockServiceGetAllFilters) {
    let query = `
      SELECT ose.id, ose.entry_number, ose.warehouse_id, ose.status, ose.opening_date, ose.source, ose.notes,
             ose.created_by, ose.confirmed_by, ose.confirmed_at, ose.cancelled_by, ose.cancelled_at,
             ose.created_at, ose.updated_at,
             w.name as warehouse_name
      FROM "OpeningStockEntry" ose
      LEFT JOIN "Warehouse" w ON w.id = ose.warehouse_id
    `;
    const params: Array<string> = [];
    let pc = 0;
    if (filters?.warehouseId) {
      pc++;
      query += ` WHERE ose.warehouse_id = $${pc}`;
      params.push(filters.warehouseId);
    }
    if (filters?.status) {
      if (pc === 0) {
        pc++;
        query += ` WHERE ose.status = $${pc}`;
      } else {
        pc++;
        query += ` AND ose.status = $${pc}`;
      }
      params.push(filters.status);
    }
    query += " ORDER BY ose.created_at DESC";
    const result = await pool.query(query, params);
    type OpeningStockListRow = {
      id: string;
      entry_number: string;
      warehouse_id: string;
      warehouse_name: string | null;
      status: string;
      opening_date: Date;
      source: string;
      notes: string | null;
      created_by: string;
      confirmed_by: string | null;
      confirmed_at: Date | null;
      cancelled_by: string | null;
      cancelled_at: Date | null;
      created_at: Date;
      updated_at: Date;
    };
    return (result.rows as OpeningStockListRow[]).map((row) => ({
      id: row.id,
      entryNumber: row.entry_number,
      warehouseId: row.warehouse_id,
      warehouseName: row.warehouse_name || null,
      status: row.status,
      openingDate: row.opening_date,
      source: row.source,
      notes: row.notes,
      createdBy: row.created_by,
      confirmedBy: row.confirmed_by,
      confirmedAt: row.confirmed_at,
      cancelledBy: row.cancelled_by,
      cancelledAt: row.cancelled_at,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
  },

  async getById(id: string) {
    return getOpeningStockEntryById(id);
  },

  async create(
    data: {
      warehouseId: string;
      openingDate?: Date | string;
      source?: "MANUAL" | "IMPORT";
      notes?: string | null;
      items: Array<{ productId: string; quantity: number; unitCost: number; notes?: string | null }>;
    },
    actorUserId: string
  ) {
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    const warehouseId = data.warehouseId;
    const source = data.source || "MANUAL";
    if (!data.items || data.items.length === 0) {
      throw new DatabaseError("At least one item is required.");
    }
    const seen = new Set<string>();
    for (const it of data.items) {
      if (!it.productId) throw new DatabaseError("Each item must include productId.");
      if (!(Number(it.quantity) > 0)) throw new DatabaseError("Item quantity must be greater than 0.");
      if (!(Number(it.unitCost) >= 0)) throw new DatabaseError("Item unit cost must be >= 0.");
      if (seen.has(it.productId)) {
        throw new DatabaseError("Duplicate product in the same opening stock entry is not allowed.");
      }
      seen.add(it.productId);
    }
    try {
      return await withTransaction(async (client: PoolClient) => {
        const wCheck = await client.query('SELECT id FROM "Warehouse" WHERE id = $1', [warehouseId]);
        if (wCheck.rows.length === 0) throw new DatabaseError("Selected warehouse does not exist.");
        for (const it of data.items) {
          const pCheck = await client.query('SELECT id FROM "Product" WHERE id = $1', [it.productId]);
          if (pCheck.rows.length === 0) throw new DatabaseError(`Product not found: ${it.productId}`);
        }
        const entryNumber = `OPN-${Date.now()}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
        const openingDate = data.openingDate ? new Date(data.openingDate) : new Date();
        const ins = await client.query(
          `INSERT INTO "OpeningStockEntry"
             (entry_number, warehouse_id, status, opening_date, source, notes, created_by)
           VALUES ($1,$2,'Draft',$3,$4::opening_stock_source_enum,$5,$6)
           RETURNING id`,
          [entryNumber, warehouseId, openingDate, source, data.notes ?? null, actorUserId]
        );
        const entryId = ins.rows[0].id as string;
        for (const it of data.items) {
          await client.query(
            `INSERT INTO "OpeningStockEntryItem" (entry_id, product_id, quantity, unit_cost, notes)
             VALUES ($1,$2,$3,$4,$5)`,
            [entryId, it.productId, it.quantity, it.unitCost, it.notes ?? null]
          );
        }
        await writeAuditLog(client, {
          action: "CREATE",
          entityType: "OpeningStockEntry",
          entityId: entryId,
          userId: actorUserId,
          details: { entryNumber, warehouseId, source, itemCount: data.items.length },
        });
        return await getOpeningStockEntryByIdOnClient(client, entryId);
      });
    } catch (error: unknown) {
      throw mapDatabaseError(error);
    }
  },

  async updateDraft(
    id: string,
    data: {
      notes?: string | null;
      openingDate?: Date | string;
      source?: "MANUAL" | "IMPORT";
      items?: Array<{ productId: string; quantity: number; unitCost: number; notes?: string | null }>;
    },
    actorUserId: string
  ) {
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    try {
      return await withTransaction(async (client: PoolClient) => {
        const r = await client.query('SELECT * FROM "OpeningStockEntry" WHERE id = $1 FOR UPDATE', [id]);
        if (r.rows.length === 0) return null;
        const row = r.rows[0];
        if (row.status !== "Draft") {
          throw new DatabaseError("Only Draft opening stock entries can be edited.");
        }
        if (data.items !== undefined) {
          if (!data.items || data.items.length === 0) {
            throw new DatabaseError("At least one item is required.");
          }
          const seen = new Set<string>();
          for (const it of data.items) {
            if (!it.productId) throw new DatabaseError("Each item must include productId.");
            if (!(Number(it.quantity) > 0)) throw new DatabaseError("Item quantity must be greater than 0.");
            if (!(Number(it.unitCost) >= 0)) throw new DatabaseError("Item unit cost must be >= 0.");
            if (seen.has(it.productId))
              throw new DatabaseError("Duplicate product in the same opening stock entry is not allowed.");
            seen.add(it.productId);
          }
          for (const it of data.items) {
            const pCheck = await client.query('SELECT id FROM "Product" WHERE id = $1', [it.productId]);
            if (pCheck.rows.length === 0) throw new DatabaseError(`Product not found: ${it.productId}`);
          }
          await client.query('DELETE FROM "OpeningStockEntryItem" WHERE entry_id = $1', [id]);
          for (const it of data.items) {
            await client.query(
              `INSERT INTO "OpeningStockEntryItem" (entry_id, product_id, quantity, unit_cost, notes)
               VALUES ($1,$2,$3,$4,$5)`,
              [id, it.productId, it.quantity, it.unitCost, it.notes ?? null]
            );
          }
        }
        const openingDate = data.openingDate !== undefined ? new Date(data.openingDate) : row.opening_date;
        const source = data.source !== undefined ? data.source : row.source;
        const notes = data.notes !== undefined ? data.notes : row.notes;
        await client.query(
          `UPDATE "OpeningStockEntry"
           SET opening_date = $1, source = $2::opening_stock_source_enum, notes = $3, updated_at = NOW()
           WHERE id = $4`,
          [openingDate, source, notes, id]
        );
        await writeAuditLog(client, {
          action: "UPDATE",
          entityType: "OpeningStockEntry",
          entityId: id,
          userId: actorUserId,
          details: { status: "Draft", itemsReplaced: data.items !== undefined },
        });
        return await getOpeningStockEntryByIdOnClient(client, id);
      });
    } catch (error: unknown) {
      throw mapDatabaseError(error);
    }
  },

  async deleteDraft(id: string, actorUserId: string) {
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    try {
      return await withTransaction(async (client: PoolClient) => {
        const r = await client.query('SELECT * FROM "OpeningStockEntry" WHERE id = $1 FOR UPDATE', [id]);
        if (r.rows.length === 0) return false;
        const row = r.rows[0];
        if (row.status !== "Draft") {
          throw new DatabaseError("Only Draft opening stock entries can be deleted.");
        }
        await client.query('DELETE FROM "OpeningStockEntryItem" WHERE entry_id = $1', [id]);
        await client.query('DELETE FROM "OpeningStockEntry" WHERE id = $1', [id]);
        await writeAuditLog(client, {
          action: "DELETE",
          entityType: "OpeningStockEntry",
          entityId: id,
          userId: actorUserId,
          details: { entryNumber: row.entry_number },
        });
        return true;
      });
    } catch (error: unknown) {
      throw mapDatabaseError(error);
    }
  },

  async confirm(id: string, actorUserId: string) {
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    try {
      return await withTransaction(async (client: PoolClient) => {
        return await confirmDraftOnClient(client, id, actorUserId);
      });
    } catch (error: unknown) {
      throw mapDatabaseError(error);
    }
  },

  /**
   * Idempotent import confirmation (server-revalidated). Creates the same OpeningStockEntry + Items
   * (Draft) and confirms via the same governed posting path as manual confirmation.
   */
  async confirmImport(
    data: {
      warehouseId: string;
      source?: "IMPORT";
      notes?: string | null;
      openingDate?: Date | string;
      items: Array<{ productId: string; quantity: number | string; unitCost: number | string; notes?: string | null }>;
      idempotencyKey: string;
    },
    actorUserId: string
  ) {
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    const idempotencyKey = String(data.idempotencyKey || "").trim();
    if (!idempotencyKey) throw new DatabaseError("Idempotency key is required for import confirmation.");
    if (idempotencyKey.length > 200) throw new DatabaseError("Idempotency key is too long.");

    const warehouseId = data.warehouseId;
    const source = "IMPORT" as const;
    if (!data.items || data.items.length === 0) {
      throw new DatabaseError("At least one item is required.");
    }
    const seen = new Set<string>();
    for (const it of data.items) {
      if (!it.productId) throw new DatabaseError("Each item must include productId.");
      // Validate numeric business rules and canonicalizable decimal form.
      canonicalizeQuantity(it.quantity);
      canonicalizeUnitCost(it.unitCost);
      if (seen.has(it.productId)) {
        throw new DatabaseError("Duplicate product in the same opening stock import is not allowed.");
      }
      seen.add(it.productId);
    }

    const entryNumber = buildImportIdempotencyEntryNumber(idempotencyKey);
    const importIdempotencyKeyHash = buildImportIdempotencyKeyHash(idempotencyKey);
    const lockPair = advisoryLockPairFromKeyHash(importIdempotencyKeyHash);
    const openingDateExplicit =
      data.openingDate !== undefined && data.openingDate !== null && String(data.openingDate).trim() !== "";
    const canonicalPayloadV1 = buildCanonicalImportPayloadV1({
      warehouseId,
      notes: data.notes ?? null,
      openingDate: data.openingDate,
      openingDateExplicit,
      items: data.items,
    });
    const importPayloadHash = buildImportPayloadHashV1(canonicalPayloadV1);

    try {
      return await withTransaction(async (client: PoolClient) => {
        // Serialize concurrent requests for the same idempotency key (full key hash derived lock).
        await client.query("SELECT pg_advisory_xact_lock($1::int4, $2::int4)", [lockPair[0], lockPair[1]]);

        // Lookup by legacy entry_number identity and by full key hash (new-format).
        const existing = await client.query(
          `SELECT id, status, warehouse_id, source, notes, opening_date, import_opening_date_explicit,
                  import_idempotency_key_hash, import_payload_hash, import_payload_hash_version
           FROM "OpeningStockEntry"
           WHERE entry_number = $1 OR (import_idempotency_key_hash IS NOT NULL AND import_idempotency_key_hash = $2)
           ORDER BY CASE WHEN entry_number = $1 THEN 0 ELSE 1 END
           FOR UPDATE`,
          [entryNumber, importIdempotencyKeyHash]
        );

        if (existing.rows.length > 0) {
          // If multiple rows somehow match (should not), fail safely.
          if (existing.rows.length > 1) {
            throw new DatabaseError("Idempotency key lookup matched multiple opening stock entries.", "IDEMPOTENCY_INTEGRITY_ERROR");
          }
          const ex = existing.rows[0] as {
            id: string;
            status: string;
            warehouse_id: string;
            source: string;
            notes: string | null;
            opening_date: Date;
            import_opening_date_explicit: boolean | null;
            import_idempotency_key_hash: string | null;
            import_payload_hash: string | null;
            import_payload_hash_version: number | null;
          };

          if (ex.source !== "IMPORT") {
            throw new DatabaseError("Idempotency key conflicts with a non-import opening stock entry.", "IDEMPOTENCY_CONFLICT");
          }

          const hasKeyHash = ex.import_idempotency_key_hash != null;
          const hasPayloadHash = ex.import_payload_hash != null;
          const hasPayloadVersion = ex.import_payload_hash_version != null;
          const metadataCount = [hasKeyHash, hasPayloadHash, hasPayloadVersion].filter(Boolean).length;
          if (metadataCount > 0 && metadataCount < 3) {
            throw new DatabaseError("Opening stock import idempotency metadata is in an invalid partial state.", "IDEMPOTENCY_METADATA_INTEGRITY_ERROR");
          }
          const isLegacyRow = metadataCount === 0;
          const isNewFormatRow = metadataCount === 3;

          let samePayload = false;
          if (isNewFormatRow) {
            if (ex.import_idempotency_key_hash !== importIdempotencyKeyHash) {
              throw new DatabaseError("Idempotency key lookup mismatch.", "IDEMPOTENCY_INTEGRITY_ERROR");
            }
            if (ex.import_payload_hash_version !== IMPORT_PAYLOAD_HASH_VERSION) {
              // Unknown/newer version cannot be safely compared here.
              throw new DatabaseError("Opening stock import idempotency payload version is not supported.", "IDEMPOTENCY_VERSION_UNSUPPORTED");
            }
            samePayload = ex.import_payload_hash === importPayloadHash;
          } else if (isLegacyRow) {
            // Legacy compatibility: reconstruct comparison from persisted entry/items (no metadata update on legacy rows).
            const existingItems = await client.query(
              'SELECT product_id, quantity, unit_cost, notes FROM "OpeningStockEntryItem" WHERE entry_id = $1',
              [ex.id]
            );
            const normalizeRequestItems = (items: Array<{ productId: string; quantity: number | string; unitCost: number | string; notes?: string | null }>) =>
              [...items]
                .map((it) => ({
                  productId: it.productId,
                  // Request canonicalization contract (v1): reject exponent/ambiguous formats; no JS float pre-canonicalization.
                  quantity: canonicalizeQuantity(it.quantity),
                  unitCost: canonicalizeUnitCost(it.unitCost),
                  notes: normalizeImportNotes(it.notes),
                }))
                .sort((a, b) => a.productId.localeCompare(b.productId));
            const normalizeDbItems = (items: Array<{ productId: string; quantity: number | string; unitCost: number | string; notes?: string | null }>) =>
              [...items]
                .map((it) => ({
                  productId: it.productId,
                  // Dedicated DB-number normalization: handles exponent-form JS number strings from float8 round-trip.
                  quantity: canonicalizeDbDecimalValue(it.quantity, "quantity"),
                  unitCost: canonicalizeDbDecimalValue(it.unitCost, "unitCost"),
                  notes: normalizeImportNotes(it.notes),
                }))
                .sort((a, b) => a.productId.localeCompare(b.productId));

            const incomingItems = normalizeRequestItems(data.items);
            const existingItemsNorm = normalizeDbItems(existingItems.rows.map((r: any) => ({
              productId: r.product_id as string,
              quantity: r.quantity as number | string,
              unitCost: r.unit_cost as number | string,
              notes: normalizeImportNotes(r.notes),
            })));

            const sameWarehouse = ex.warehouse_id === warehouseId;
            const sameNotes = normalizeImportNotes(ex.notes) === normalizeImportNotes(data.notes);
            const sameSource = ex.source === source;
            const existingOpeningDateExplicit = ex.import_opening_date_explicit === true;
            const sameOpeningDateMode = existingOpeningDateExplicit === openingDateExplicit;
            const sameOpeningDate =
              !sameOpeningDateMode
                ? false
                : (!openingDateExplicit
                    ? true // both omitted: do not compare server-generated timestamps
                    : normalizeOpeningDateForFingerprint(ex.opening_date) === normalizeOpeningDateForFingerprint(data.openingDate));
            const sameItems = JSON.stringify(existingItemsNorm) === JSON.stringify(incomingItems);
            samePayload = sameWarehouse && sameSource && sameNotes && sameOpeningDate && sameItems;
          } else {
            throw new DatabaseError("Opening stock import idempotency metadata state is invalid.", "IDEMPOTENCY_METADATA_INTEGRITY_ERROR");
          }

          if (!samePayload) {
            throw new DatabaseError(
              "Idempotency-Key was already used for a different opening stock import payload.",
              "IDEMPOTENCY_PAYLOAD_MISMATCH"
            );
          }
          if (ex.status === "Confirmed") {
            // Do NOT update legacy Confirmed rows or create side effects.
            return { idempotent: true, openingStock: await getOpeningStockEntryByIdOnClient(client, ex.id) };
          }
          if (ex.status === "Cancelled") {
            throw new DatabaseError("This import was previously cancelled; use a new idempotency key.", "IDEMPOTENCY_CONFLICT");
          }
          // Draft exists (e.g. prior interrupted attempt before confirm) - confirm it via same governed path.
          const confirmed = await confirmDraftOnClient(client, ex.id, actorUserId);
          return { idempotent: true, openingStock: confirmed };
        }

        const wCheck = await client.query('SELECT id FROM "Warehouse" WHERE id = $1', [warehouseId]);
        if (wCheck.rows.length === 0) throw new DatabaseError("Selected warehouse does not exist.");
        for (const it of data.items) {
          const pCheck = await client.query('SELECT id FROM "Product" WHERE id = $1', [it.productId]);
          if (pCheck.rows.length === 0) throw new DatabaseError(`Product not found: ${it.productId}`);
        }
        const openingDate = openingDateExplicit ? new Date(data.openingDate as Date | string) : new Date();

        let entryId: string;
        try {
          await client.query("SAVEPOINT opening_stock_import_insert");
          const ins = await client.query(
            `INSERT INTO "OpeningStockEntry"
               (entry_number, warehouse_id, status, opening_date, import_opening_date_explicit, source, notes, created_by,
                import_idempotency_key_hash, import_payload_hash, import_payload_hash_version)
             VALUES ($1,$2,'Draft',$3,$4,$5::opening_stock_source_enum,$6,$7,$8,$9,$10)
             RETURNING id`,
            [
              entryNumber,
              warehouseId,
              openingDate,
              openingDateExplicit,
              source,
              data.notes ?? null,
              actorUserId,
              importIdempotencyKeyHash,
              importPayloadHash,
              IMPORT_PAYLOAD_HASH_VERSION,
            ]
          );
          entryId = ins.rows[0].id as string;
          await client.query("RELEASE SAVEPOINT opening_stock_import_insert");
        } catch (insertErr: unknown) {
          await client.query("ROLLBACK TO SAVEPOINT opening_stock_import_insert");
          await client.query("RELEASE SAVEPOINT opening_stock_import_insert");
          const err = insertErr as { code?: string; constraint?: string; message?: string } | null | undefined;
          const isUnique = err?.code === "23505";
          const constraint = String(err?.constraint || "");
          const isExpectedIdempotencyUnique =
            isUnique &&
            (constraint === "OpeningStockEntry_entry_number_key" ||
              constraint === "OpeningStockEntry_import_idempotency_key_hash_uidx" ||
              constraint.toLowerCase().includes("import_idempotency_key_hash") ||
              constraint.toLowerCase().includes("entry_number"));

          if (!isExpectedIdempotencyUnique) {
            throw insertErr;
          }

          // Concurrent winner inserted first: re-read and compare safely.
          const raced = await client.query(
            `SELECT id, status, warehouse_id, source, notes, opening_date, import_opening_date_explicit,
                    import_idempotency_key_hash, import_payload_hash, import_payload_hash_version
             FROM "OpeningStockEntry"
             WHERE entry_number = $1 OR (import_idempotency_key_hash IS NOT NULL AND import_idempotency_key_hash = $2)
             ORDER BY CASE WHEN entry_number = $1 THEN 0 ELSE 1 END
             FOR UPDATE`,
            [entryNumber, importIdempotencyKeyHash]
          );
          if (raced.rows.length !== 1) {
            throw new DatabaseError("Idempotency key conflict could not be resolved safely.", "IDEMPOTENCY_CONFLICT_UNRESOLVED");
          }
          const ex = raced.rows[0] as any;
          if (ex.source !== "IMPORT") {
            throw new DatabaseError("Idempotency key conflicts with a non-import opening stock entry.", "IDEMPOTENCY_CONFLICT");
          }
          const hasKeyHash = ex.import_idempotency_key_hash != null;
          const hasPayloadHash = ex.import_payload_hash != null;
          const hasPayloadVersion = ex.import_payload_hash_version != null;
          const metadataCount = [hasKeyHash, hasPayloadHash, hasPayloadVersion].filter(Boolean).length;
          if (metadataCount > 0 && metadataCount < 3) {
            throw new DatabaseError("Opening stock import idempotency metadata is in an invalid partial state.", "IDEMPOTENCY_METADATA_INTEGRITY_ERROR");
          }
          let samePayload = false;
          if (metadataCount === 3) {
            if (ex.import_idempotency_key_hash !== importIdempotencyKeyHash) {
              throw new DatabaseError("Idempotency key lookup mismatch.", "IDEMPOTENCY_INTEGRITY_ERROR");
            }
            if (ex.import_payload_hash_version !== IMPORT_PAYLOAD_HASH_VERSION) {
              throw new DatabaseError("Opening stock import idempotency payload version is not supported.", "IDEMPOTENCY_VERSION_UNSUPPORTED");
            }
            samePayload = ex.import_payload_hash === importPayloadHash;
          } else {
            // Legacy row won/raced: compare from persisted rows.
            const existingItems = await client.query(
              'SELECT product_id, quantity, unit_cost, notes FROM "OpeningStockEntryItem" WHERE entry_id = $1',
              [ex.id]
            );
            const normalizeRequestItems = (items: Array<{ productId: string; quantity: number | string; unitCost: number | string; notes?: string | null }>) =>
              [...items]
                .map((it) => ({
                  productId: it.productId,
                  // Request canonicalization contract (v1): reject exponent/ambiguous formats; no JS float pre-canonicalization.
                  quantity: canonicalizeQuantity(it.quantity),
                  unitCost: canonicalizeUnitCost(it.unitCost),
                  notes: normalizeImportNotes(it.notes),
                }))
                .sort((a, b) => a.productId.localeCompare(b.productId));
            const normalizeDbItems = (items: Array<{ productId: string; quantity: number | string; unitCost: number | string; notes?: string | null }>) =>
              [...items]
                .map((it) => ({
                  productId: it.productId,
                  // Dedicated DB-number normalization: handles exponent-form JS number strings from float8 round-trip.
                  quantity: canonicalizeDbDecimalValue(it.quantity, "quantity"),
                  unitCost: canonicalizeDbDecimalValue(it.unitCost, "unitCost"),
                  notes: normalizeImportNotes(it.notes),
                }))
                .sort((a, b) => a.productId.localeCompare(b.productId));
            const incomingItems = normalizeRequestItems(data.items);
            const existingItemsNorm = normalizeDbItems(existingItems.rows.map((r: any) => ({
              productId: r.product_id as string,
              quantity: r.quantity as number | string,
              unitCost: r.unit_cost as number | string,
              notes: normalizeImportNotes(r.notes),
            })));
            const sameWarehouse = ex.warehouse_id === warehouseId;
            const sameNotes = normalizeImportNotes(ex.notes) === normalizeImportNotes(data.notes);
            const sameSource = ex.source === source;
            const existingOpeningDateExplicit = ex.import_opening_date_explicit === true;
            const sameOpeningDateMode = existingOpeningDateExplicit === openingDateExplicit;
            const sameOpeningDate =
              !sameOpeningDateMode
                ? false
                : (!openingDateExplicit
                    ? true
                    : normalizeOpeningDateForFingerprint(ex.opening_date) === normalizeOpeningDateForFingerprint(data.openingDate));
            const sameItems = JSON.stringify(existingItemsNorm) === JSON.stringify(incomingItems);
            samePayload = sameWarehouse && sameSource && sameNotes && sameOpeningDate && sameItems;
          }
          if (!samePayload) {
            throw new DatabaseError("Idempotency-Key was already used for a different opening stock import payload.", "IDEMPOTENCY_PAYLOAD_MISMATCH");
          }
          if (ex.status === "Confirmed") {
            return { idempotent: true, openingStock: await getOpeningStockEntryByIdOnClient(client, ex.id) };
          }
          if (ex.status === "Cancelled") {
            throw new DatabaseError("This import was previously cancelled; use a new idempotency key.", "IDEMPOTENCY_CONFLICT");
          }
          const confirmed = await confirmDraftOnClient(client, ex.id, actorUserId);
          return { idempotent: true, openingStock: confirmed };
        }

        for (const it of data.items) {
          const qty = canonicalizeQuantity(it.quantity);
          const unitCost = canonicalizeUnitCost(it.unitCost);
          await client.query(
            `INSERT INTO "OpeningStockEntryItem" (entry_id, product_id, quantity, unit_cost, notes)
             VALUES ($1,$2,$3::double precision,$4::double precision,$5)`,
            [entryId, it.productId, qty, unitCost, it.notes ?? null]
          );
        }
        await writeAuditLog(client, {
          action: "CREATE",
          entityType: "OpeningStockEntry",
          entityId: entryId,
          userId: actorUserId,
          // Do not log raw idempotency key; store only full key hash.
          details: { entryNumber, warehouseId, source, itemCount: data.items.length, idempotencyKeyHash: importIdempotencyKeyHash, payloadHashVersion: IMPORT_PAYLOAD_HASH_VERSION },
        });

        // Same governed confirmation/posting path as manual.
        const confirmed = await confirmDraftOnClient(client, entryId, actorUserId);
        return { idempotent: false, openingStock: confirmed };
      });
    } catch (error: unknown) {
      throw mapDatabaseError(error);
    }
  },
};
