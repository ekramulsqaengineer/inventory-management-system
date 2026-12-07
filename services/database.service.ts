import { Pool } from "pg";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import {
  User,
  Role,
  RoleItem,
  PurchaseOrderStatus,
  GRNStatus,
  TransferStatus,
  AdjustmentType,
  Product,
  Category,
  Brand,
  Unit,
  Supplier,
  Customer,
  Warehouse,
  WarehouseLocation,
  PurchaseOrder,
  PurchaseOrderItem,
  GoodsReceivedNote,
  GoodsReceivedItem,
  StockTransfer,
  StockTransferItem,
  StockAdjustment,
  StockBalance,
  StockMovement,
  KPIData,
  MonthlyPurchaseChartData,
  MonthlySalesChartData,
  StockMovementChartData,
  CategoryStockChartData,
  WarehouseStockChartData,
  StockLedgerEntry,
  AuditLog,
  Payment,
  UserProfile,
  CompanySettings,
} from "../lib/types";
import { ALL_PERMISSIONS, isPermissionName } from "../lib/permissions";
import {
  applyPhysicalStockDelta,
  applyReclassification,
  applyStockMutation,
  applyGrnReceipt,
  getValidatedStockBalance,
} from "./stock-engine.service";
import {
  ProductFormValues,
  CategoryFormValues,
  BrandFormValues,
  UnitFormValues,
  SupplierFormValues,
  CustomerFormValues,
  WarehouseFormValues,
  WarehouseLocationFormValues,
  PurchaseOrderFormValues,
  PurchaseItemFormValues,
  GRNFormValues,
  GRNItemFormValues,
  StockTransferFormValues,
  StockTransferItemFormValues,
  StockAdjustmentFormValues,
  UserProfileSchema,
  CompanySettingsSchema,
  CompanySettingsFormValues,
  PermissionSchema,
  PermissionValues,
  ProductSearchSchema,
  ProductSearchValues,
  PurchaseOrderSearchSchema,
  PurchaseOrderSearchValues,
  LoginSchema,
  LoginValues,
  RegisterSchema,
  ChangePasswordSchema,
  ChangePasswordValues,
  ForgotPasswordSchema,
  ForgotPasswordValues,
  UserRoleSchema,
  UserRoleFormValues,
  AuditLogFormValues,
  PaymentFormValues,
  UserFormValues,
  RoleFormValues,
} from "../lib/validations";

// Database connection
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

/**
 * Run a function inside a PostgreSQL transaction.
 * Every multi-step inventory write MUST go through this helper so a
 * failure anywhere in the chain rolls everything back atomically.
 */
async function withTransaction<T>(fn: (client: import("pg").PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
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

/** Map common PostgreSQL error codes to friendly HTTP-ish errors. */
class DatabaseError extends Error {
  code?: string;
  constructor(message: string, code?: string) {
    super(message);
    this.name = "DatabaseError";
    this.code = code;
  }
}

function mapDatabaseError(error: any): DatabaseError {
  const code = error?.code as string | undefined;
  const detail = error?.detail as string | undefined;
  const constraint = error?.constraint as string | undefined;
  if (code === "23505") {
    const field = constraint ? constraint.replace(/_key$/, "") : "record";
    return new DatabaseError(`Duplicate ${field}. A record with this value already exists.`, code);
  }
  if (code === "23503") {
    return new DatabaseError("This record is referenced by other data and cannot be changed or removed.", code);
  }
  if (code === "23502") {
    return new DatabaseError(`Missing required field: ${detail || "unknown"}.`, code);
  }
  if (code === "22P02") {
    return new DatabaseError("Invalid data format.", code);
  }
  return new DatabaseError(error?.message || "Database operation failed", code);
}

/** Resolve the first SUPER_ADMIN user id for test/bootstrap utilities only. Never use for runtime attribution. */
async function getSystemUserId(client?: import("pg").PoolClient): Promise<string | null> {
  const q = client ?? pool;
  const result = await q.query(
    'SELECT id FROM "User" WHERE role = \'SUPER_ADMIN\' ORDER BY created_at ASC LIMIT 1'
  );
  return result.rows[0]?.id ?? null;
}

/**
 * Upsert a stock balance row for (product, warehouse) and return previous/new TOTAL stock.
 * Phase 1A: delegates physical stock delta to the centralized stock engine so
 * available_stock is recalculated by the approved invariant:
 *   available_stock = total_stock - reserved_stock - damaged_stock - expired_stock
 */
async function upsertStockBalance(
  client: import("pg").PoolClient,
  warehouseId: string,
  productId: string,
  delta: number
): Promise<{ previousStock: number; newStock: number }> {
  const numericDelta = Number(delta);
  if (!Number.isFinite(numericDelta)) {
    throw new DatabaseError("Invalid stock delta.", "INVALID_STOCK_DELTA");
  }
  if (Math.abs(numericDelta) < 1e-9) {
    const locked = await client.query(
      'SELECT total_stock FROM "StockBalance" WHERE warehouse_id = $1 AND product_id = $2 FOR UPDATE',
      [warehouseId, productId]
    );
    const current = locked.rows.length > 0 ? Number(locked.rows[0].total_stock) : 0;
    return { previousStock: current, newStock: current };
  }

  const result = await applyPhysicalStockDelta(client, {
    warehouseId,
    productId,
    delta: numericDelta,
  });
  return {
    previousStock: result.before.totalStock,
    newStock: result.after.totalStock,
  };
}

/** Write a stock movement row (audit trail). */
async function insertStockMovement(
  client: import("pg").PoolClient,
  params: {
    productId: string;
    warehouseId: string;
    transactionType: "STOCK_IN" | "STOCK_OUT" | "ADJUSTMENT" | "TRANSFER_IN" | "TRANSFER_OUT";
    quantity: number;
    previousStock: number;
    newStock: number;
    referenceId: string | null;
    referenceType: string;
    userId?: string | null;
  }
): Promise<void> {
  if (!params.userId) {
    throw new DatabaseError("A valid user is required to attribute the stock movement.");
  }
  await client.query(
    `INSERT INTO "StockMovement" (product_id, warehouse_id, transaction_type, quantity, previous_stock, new_stock, reference_id, reference_type, user_id)
     VALUES ($1, $2, $3::stock_movement_type_enum, $4, $5, $6, $7, $8, $9)`,
    [
      params.productId,
      params.warehouseId,
      params.transactionType,
      params.quantity,
      params.previousStock,
      params.newStock,
      params.referenceId,
      params.referenceType,
      params.userId,
    ]
  );
}

/**
 * Write an audit record on the caller's transaction connection.
 * Callers MUST pass the same client used for the business change so the audit
 * row and the mutation commit or roll back together (R2).
 */
async function writeAuditLog(
  client: import("pg").PoolClient,
  entry: {
    action: string;
    entityType: string;
    entityId: string;
    userId?: string | null;
    details?: unknown;
  }
): Promise<void> {
  if (!entry.userId) {
    throw new DatabaseError("A valid user is required to attribute the audit log entry.");
  }
  await client.query(
    `INSERT INTO "AuditLog" (action, entity_type, entity_id, user_id, details)
     VALUES ($1, $2, $3, $4, $5)`,
    [entry.action, entry.entityType, entry.entityId, entry.userId, entry.details ?? null]
  );
}

// Test connection
pool.connect()
  .then(client => {
    console.log("Database connected successfully");
    client.release();
  })
  .catch(err => {
    console.error("Database connection failed:", err.message);
  });

// ============ USER AUTH SERVICE ============

export const authService = {
  async login(email: string, password: string): Promise<User> {
    const normalizedEmail = email.trim();
    try {
      const result = await pool.query(
        'SELECT id, name, email, role, is_active, password FROM "User" WHERE LOWER(email) = LOWER($1)',
        [normalizedEmail]
      );
      if (result.rows.length === 0) {
        throw Object.assign(new Error("Invalid email or password"), { authCategory: "USER_NOT_FOUND" as const });
      }
      const user = result.rows[0];
      // Verify the scrypt "salt:hash" password. Legacy rows without a salt segment fail verification safely.
      if (!user.is_active) {
        throw Object.assign(new Error("Account is deactivated"), { authCategory: "DEACTIVATED" as const });
      }
      if (!verifyPassword(password, user.password)) {
        throw Object.assign(new Error("Invalid email or password"), { authCategory: "PASSWORD_MISMATCH" as const });
      }
      await pool.query('UPDATE "User" SET last_login = NOW() WHERE id = $1', [user.id]);
      return {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role as Role,
        isActive: user.is_active,
        lastLogin: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
    } catch (error: unknown) {
      const authCategory = (error as { authCategory?: unknown } | null | undefined)?.authCategory;
      if (authCategory === "USER_NOT_FOUND" || authCategory === "PASSWORD_MISMATCH" || authCategory === "DEACTIVATED") {
        throw error;
      }
      throw Object.assign(new Error("Invalid email or password"), { authCategory: "UNEXPECTED" as const, cause: error });
    }
  },

  async register(name: string, email: string, password: string, role: Role): Promise<User> {
    // Check if user exists
    const existing = await pool.query("SELECT email FROM \"User\" WHERE email = $1", [email]);
    if (existing.rows.length > 0) {
      throw new Error("Email already registered");
    }

    // Hash password securely (same format as userService.create)
    const { hash, salt } = hashPassword(password);
    const result = await pool.query(
      "INSERT INTO \"User\" (name, email, password, role, is_active) VALUES ($1, $2, $3, $4, true) RETURNING id, name, email, role, is_active",
      [name, email, `${salt}:${hash}`, role]
    );
    
    return {
      id: result.rows[0].id,
      name: result.rows[0].name,
      email: result.rows[0].email,
      role: result.rows[0].role as Role,
      isActive: true,
      lastLogin: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  },

  async getProfile(userId: string): Promise<UserProfile> {
    const result = await pool.query(
      "SELECT id, name, email, role, is_active FROM \"User\" WHERE id = $1",
      [userId]
    );
    if (result.rows.length === 0) {
      throw new Error("User not found");
    }
    const user = result.rows[0];
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role as Role,
      isActive: user.is_active,
    };
  },

  async getPermissionsForRole(role: string): Promise<string[]> {
    const result = await pool.query(
      `SELECT rp.permission
       FROM "RolePermission" rp
       JOIN "Role" r ON rp.role_id = r.id
       WHERE r.name = $1::role_enum`,
      [role]
    );
    return result.rows.map((row) => String(row.permission));
  },

  async getSessionSecurityState(userId: string): Promise<{ permissionVersion: number; role: string; isActive: boolean } | null> {
    let result;
    try {
      result = await pool.query(
        'SELECT role, is_active, COALESCE(permission_version, 0) AS permission_version FROM "User" WHERE id = $1',
        [userId]
      );
    } catch (error: any) {
      // Backward compatibility before additive migration adds permission_version.
      if (error?.code !== "42703") throw error;
      result = await pool.query(
        'SELECT role, is_active FROM "User" WHERE id = $1',
        [userId]
      );
    }
    if (result.rows.length === 0) return null;
    const row = result.rows[0];
    return {
      permissionVersion: Number(row.permission_version ?? 0),
      role: String(row.role),
      isActive: Boolean(row.is_active),
    };
  },

  async getAuthorizationSnapshot(userId: string): Promise<{
    permissionVersion: number;
    role: string;
    isActive: boolean;
    rolePermissions: string[];
    overrides: Array<{ permission: string; effect: "ALLOW" | "DENY"; reason: string | null }>;
  } | null> {
    const state = await this.getSessionSecurityState(userId);
    if (!state) return null;
    const rolePermissions = await this.getPermissionsForRole(state.role);
    let overrides: Array<{ permission: string; effect: "ALLOW" | "DENY"; reason: string | null }> = [];
    try {
      const ovr = await pool.query(
        'SELECT permission, effect, reason FROM "UserPermissionOverride" WHERE user_id = $1',
        [userId]
      );
      overrides = ovr.rows
        .map((r: any) => ({
          permission: String(r.permission),
          effect: String(r.effect) as "ALLOW" | "DENY",
          reason: typeof r.reason === "string" ? r.reason : null,
        }))
        .filter((r: any) => r.effect === "ALLOW" || r.effect === "DENY");
    } catch (error: any) {
      // Backward compatibility before additive migration is applied.
      if (error?.code !== "42P01") throw error;
    }
    return { ...state, rolePermissions, overrides };
  },

  async changePassword(userId: string, currentPassword: string, newPassword: string): Promise<boolean> {
    const existing = await pool.query('SELECT password FROM "User" WHERE id = $1', [userId]);
    if (existing.rows.length === 0) {
      throw new Error("User not found");
    }
    if (!verifyPassword(currentPassword, existing.rows[0].password)) {
      throw new Error("Current password is incorrect");
    }
    const { hash, salt } = hashPassword(newPassword);
    const result = await pool.query(
      'UPDATE "User" SET password = $1, updated_at = NOW() WHERE id = $2',
      [`${salt}:${hash}`, userId]
    );
    return (result.rowCount ?? 0) > 0;
  },
};

/**
 * Validate a proposed parent for `categoryId` (pass null on create).
 * Enforces:
 * - the parent exists,
 * - a category is never its own parent,
 * - no circular relationships (walking up the ancestor chain from the proposed parent).
 */
async function assertValidParent(
  categoryId: string | null,
  parentId: string | null | undefined,
  db: Pick<import("pg").PoolClient, "query"> | import("pg").Pool = pool
): Promise<void> {
  if (!parentId) return;
  if (categoryId && parentId === categoryId) {
    throw new DatabaseError("A category cannot be its own parent.");
  }
  const seen = new Set<string>();
  let current: string | null = parentId;
  while (current) {
    if (categoryId && current === categoryId) {
      throw new DatabaseError("Circular category relationships are not allowed.");
    }
    if (seen.has(current)) {
      // Pre-existing inconsistency in the data — stop walking to avoid an infinite loop.
      break;
    }
    seen.add(current);
    const result: import("pg").QueryResult<{ parent_id: string | null }> = await db.query<{
      parent_id: string | null;
    }>('SELECT parent_id FROM "Category" WHERE id = $1', [current]);
    if (result.rows.length === 0) {
      throw new DatabaseError("Selected parent category does not exist.");
    }
    current = result.rows[0].parent_id ?? null;
  }
}

// ============ CATEGORY SERVICE ============

export const categoryService = {
  async getAll(): Promise<Category[]> {
    // Fetch everything, then flatten to a tree order (parents first, alphabetical)
    // so the UI can render an indented hierarchy and depth is available per row.
    const result = await pool.query(
      "SELECT id, name, description, parent_id, image_url, is_active, created_at, updated_at FROM \"Category\""
    );
    const rows = result.rows;

    const mapRow = (row: any, depth: number): Category => ({
      id: row.id,
      name: row.name,
      description: row.description,
      parentId: row.parent_id,
      parent: null, // Will be fetched separately if needed
      children: [], // Will be fetched separately if needed
      imageUrl: row.image_url,
      isActive: row.is_active,
      depth,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    });

    const byParent = new Map<string | null, any[]>();
    for (const row of rows) {
      const key = row.parent_id ?? null;
      const bucket = byParent.get(key) ?? [];
      bucket.push(row);
      byParent.set(key, bucket);
    }
    const byName = (a: any, b: any) => String(a.name).localeCompare(String(b.name));
    for (const bucket of byParent.values()) bucket.sort(byName);

    const flat: Category[] = [];
    const walk = (parentId: string | null, depth: number) => {
      for (const row of byParent.get(parentId) ?? []) {
        flat.push(mapRow(row, depth));
        walk(row.id, depth + 1);
      }
    };
    walk(null, 0);
    if (flat.length < rows.length) {
      // Surface orphaned rows rather than silently dropping them from the listing.
      const seen = new Set(flat.map((category) => category.id));
      rows
        .filter((row: any) => !seen.has(row.id))
        .sort(byName)
        .forEach((row: any) => flat.push(mapRow(row, 0)));
    }
    return flat;
  },

  async getById(id: string): Promise<Category | null> {
    const result = await pool.query(
      "SELECT id, name, description, parent_id, image_url, is_active, created_at, updated_at FROM \"Category\" WHERE id = $1",
      [id]
    );
    if (result.rows.length === 0) return null;
    
    const row = result.rows[0];
    return {
      id: row.id,
      name: row.name,
      description: row.description,
      parentId: row.parent_id,
      parent: null,
      children: [],
      imageUrl: row.image_url,
      isActive: row.is_active,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  },

  async create(data: CategoryFormValues, actorUserId: string): Promise<Category> {
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    const parentId = data.parentId ?? null;
    return await withTransaction(async (client) => {
      await assertValidParent(null, parentId, client);
      const result = await client.query(
        "INSERT INTO \"Category\" (name, description, parent_id, image_url, is_active) VALUES ($1, $2, $3, $4, $5) RETURNING *",
        [data.name, data.description ?? null, parentId, data.imageUrl ?? null, data.isActive]
      );
      const row = result.rows[0];
      await writeAuditLog(client, {
        action: "CREATE",
        entityType: "Category",
        entityId: row.id,
        userId: actorUserId,
        details: { name: row.name, parentId: row.parent_id, isActive: row.is_active },
      });
      return {
        id: row.id,
        name: row.name,
        description: row.description,
        parentId: row.parent_id,
        parent: null,
        children: [],
        imageUrl: row.image_url,
        isActive: row.is_active,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };
    });
  },

  async update(id: string, data: CategoryFormValues, actorUserId: string): Promise<Category | null> {
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    const parentId = data.parentId ?? null;
    return await withTransaction(async (client) => {
      await assertValidParent(id, parentId, client);
      const result = await client.query(
        "UPDATE \"Category\" SET name = $1, description = $2, parent_id = $3, image_url = $4, is_active = $5, updated_at = NOW() WHERE id = $6 RETURNING *",
        [data.name, data.description ?? null, parentId, data.imageUrl ?? null, data.isActive, id]
      );
      if (result.rows.length === 0) return null;
      const row = result.rows[0];
      await writeAuditLog(client, {
        action: "UPDATE",
        entityType: "Category",
        entityId: id,
        userId: actorUserId,
        details: { name: row.name, parentId: row.parent_id, isActive: row.is_active },
      });
      return {
        id: row.id,
        name: row.name,
        description: row.description,
        parentId: row.parent_id,
        parent: null,
        children: [],
        imageUrl: row.image_url,
        isActive: row.is_active,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };
    });
  },

  async delete(id: string, actorUserId: string): Promise<boolean> {
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    return await withTransaction(async (client) => {
      // Soft delete - just set is_active to false
      const result = await client.query(
        "UPDATE \"Category\" SET is_active = false, updated_at = NOW() WHERE id = $1 RETURNING id, name",
        [id]
      );
      const deleted = (result.rowCount ?? 0) > 0;
      if (deleted) {
        await writeAuditLog(client, {
          action: "DELETE",
          entityType: "Category",
          entityId: id,
          userId: actorUserId,
          details: { name: result.rows[0].name, softDelete: true },
        });
      }
      return deleted;
    });
  },
};

// ============ BRAND SERVICE ============

export const brandService = {
  async getAll(): Promise<Brand[]> {
    const result = await pool.query(
      "SELECT id, name, description, is_active, created_at, updated_at FROM \"Brand\" ORDER BY name"
    );
    return result.rows.map(row => ({
      id: row.id,
      name: row.name,
      description: row.description,
      isActive: row.is_active,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
  },

  async getById(id: string): Promise<Brand | null> {
    const result = await pool.query(
      "SELECT id, name, description, is_active, created_at, updated_at FROM \"Brand\" WHERE id = $1",
      [id]
    );
    if (result.rows.length === 0) return null;
    
    return {
      id: result.rows[0].id,
      name: result.rows[0].name,
      description: result.rows[0].description,
      isActive: result.rows[0].is_active,
      createdAt: result.rows[0].created_at,
      updatedAt: result.rows[0].updated_at,
    };
  },

  async create(data: BrandFormValues, actorUserId: string): Promise<Brand> {
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    return await withTransaction(async (client) => {
      const result = await client.query(
        "INSERT INTO \"Brand\" (name, description, is_active) VALUES ($1, $2, $3) RETURNING *",
        [data.name, data.description, data.isActive]
      );
      const row = result.rows[0];
      await writeAuditLog(client, {
        action: "CREATE",
        entityType: "Brand",
        entityId: row.id,
        userId: actorUserId,
        details: { name: row.name, isActive: row.is_active },
      });
      return {
        id: row.id,
        name: row.name,
        description: row.description,
        isActive: row.is_active,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };
    });
  },

  async update(id: string, data: BrandFormValues, actorUserId: string): Promise<Brand | null> {
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    return await withTransaction(async (client) => {
      const result = await client.query(
        "UPDATE \"Brand\" SET name = $1, description = $2, is_active = $3, updated_at = NOW() WHERE id = $4 RETURNING *",
        [data.name, data.description, data.isActive, id]
      );
      if (result.rows.length === 0) return null;
      const row = result.rows[0];
      await writeAuditLog(client, {
        action: "UPDATE",
        entityType: "Brand",
        entityId: id,
        userId: actorUserId,
        details: { name: row.name, isActive: row.is_active },
      });
      return {
        id: row.id,
        name: row.name,
        description: row.description,
        isActive: row.is_active,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };
    });
  },

  async delete(id: string, actorUserId: string): Promise<boolean> {
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    return await withTransaction(async (client) => {
      const result = await client.query(
        'UPDATE "Brand" SET is_active = false, updated_at = NOW() WHERE id = $1 RETURNING id, name',
        [id]
      );
      const deleted = (result.rowCount ?? 0) > 0;
      if (deleted) {
        await writeAuditLog(client, {
          action: "DELETE",
          entityType: "Brand",
          entityId: id,
          userId: actorUserId,
          details: { name: result.rows[0].name, softDelete: true },
        });
      }
      return deleted;
    });
  },
};

// ============ UNIT SERVICE ============

export const unitService = {
  async getAll(): Promise<Unit[]> {
    const result = await pool.query(
      "SELECT id, name, symbol, conversion_factor, is_active, created_at, updated_at FROM \"Unit\" ORDER BY name"
    );
    return result.rows.map(row => ({
      id: row.id,
      name: row.name,
      symbol: row.symbol,
      conversionFactor: row.conversion_factor,
      isActive: row.is_active,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
  },

  async create(data: UnitFormValues, actorUserId: string): Promise<Unit> {
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    try {
      return await withTransaction(async (client) => {
        const result = await client.query(
          "INSERT INTO \"Unit\" (name, symbol, conversion_factor, is_active) VALUES ($1, $2, $3, $4) RETURNING *",
          [data.name, data.symbol, data.conversionFactor, data.isActive]
        );
        const row = result.rows[0];
        await writeAuditLog(client, {
          action: "CREATE",
          entityType: "Unit",
          entityId: row.id,
          userId: actorUserId,
          details: { name: row.name, symbol: row.symbol, isActive: row.is_active },
        });
        return {
          id: row.id,
          name: row.name,
          symbol: row.symbol,
          conversionFactor: row.conversion_factor,
          isActive: row.is_active,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
        };
      });
    } catch (error: any) {
      throw mapDatabaseError(error);
    }
  },

  async getById(id: string): Promise<Unit | null> {
    const result = await pool.query('SELECT * FROM "Unit" WHERE id = $1', [id]);
    if (result.rows.length === 0) return null;
    return {
      id: result.rows[0].id,
      name: result.rows[0].name,
      symbol: result.rows[0].symbol,
      conversionFactor: result.rows[0].conversion_factor,
      isActive: result.rows[0].is_active,
      createdAt: result.rows[0].created_at,
      updatedAt: result.rows[0].updated_at,
    };
  },

  async update(id: string, data: UnitFormValues, actorUserId: string): Promise<Unit | null> {
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    try {
      return await withTransaction(async (client) => {
        const result = await client.query(
          "UPDATE \"Unit\" SET name = $1, symbol = $2, conversion_factor = $3, is_active = $4, updated_at = NOW() WHERE id = $5 RETURNING *",
          [data.name, data.symbol, data.conversionFactor, data.isActive, id]
        );
        if (result.rows.length === 0) return null;
        const row = result.rows[0];
        await writeAuditLog(client, {
          action: "UPDATE",
          entityType: "Unit",
          entityId: id,
          userId: actorUserId,
          details: { name: row.name, symbol: row.symbol, isActive: row.is_active },
        });
        return {
          id: row.id,
          name: row.name,
          symbol: row.symbol,
          conversionFactor: row.conversion_factor,
          isActive: row.is_active,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
        };
      });
    } catch (error: any) {
      throw mapDatabaseError(error);
    }
  },

  async delete(id: string, actorUserId: string): Promise<boolean> {
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    return await withTransaction(async (client) => {
      const result = await client.query(
        "UPDATE \"Unit\" SET is_active = false, updated_at = NOW() WHERE id = $1 RETURNING id, name",
        [id]
      );
      const deleted = (result.rowCount ?? 0) > 0;
      if (deleted) {
        await writeAuditLog(client, {
          action: "DELETE",
          entityType: "Unit",
          entityId: id,
          userId: actorUserId,
          details: { name: result.rows[0].name, softDelete: true },
        });
      }
      return deleted;
    });
  },
};

// ============ PRODUCT SERVICE ============

export const productService = {
  async getAll(filters?: { 
    search?: string; 
    categoryId?: string; 
    brandId?: string; 
    unitId?: string; 
    minPrice?: number; 
    maxPrice?: number; 
  }): Promise<Product[]> {
    let query = `
      SELECT p.id, p.sku, p.barcode, p.qr_code, p.name, p.description, 
             p.category_id, p.brand_id, p.unit_id,
             p.purchase_price, p.selling_price, p.minimum_stock, p.maximum_stock,
             p.tax_rate, p.is_active, p.track_batch, p.track_serial, p.track_expiry,
             p.reorder_point, p.created_at, p.updated_at,
             c.name as category_name, b.name as brand_name, u.name as unit_name
      FROM "Product" p
      LEFT JOIN "Category" c ON p.category_id = c.id
      LEFT JOIN "Brand" b ON p.brand_id = b.id
      LEFT JOIN "Unit" u ON p.unit_id = u.id
    `;
    const params: any[] = [];
    let paramCount = 0;
    
    if (filters?.search) {
      paramCount++;
      query += ` WHERE p.name ILIKE $${paramCount} OR p.sku ILIKE $${paramCount}`;
      params.push(`%${filters.search}%`);
    }
    
    if (filters?.categoryId) {
      if (paramCount === 0) {
        query += " WHERE";
        paramCount++;
      } else {
        query += " AND";
        paramCount++;
      }
      query += ` p.category_id = $${paramCount}`;
      params.push(filters.categoryId);
    }
    
    if (filters?.brandId) {
      if (paramCount === 0) {
        query += " WHERE";
        paramCount++;
      } else {
        query += " AND";
        paramCount++;
      }
      query += ` p.brand_id = $${paramCount}`;
      params.push(filters.brandId);
    }
    
    if (filters?.unitId) {
      if (paramCount === 0) {
        query += " WHERE";
        paramCount++;
      } else {
        query += " AND";
        paramCount++;
      }
      query += ` p.unit_id = $${paramCount}`;
      params.push(filters.unitId);
    }
    
    if (filters?.minPrice !== undefined) {
      if (paramCount === 0) {
        query += " WHERE";
        paramCount++;
      } else {
        query += " AND";
        paramCount++;
      }
      query += ` p.purchase_price >= $${paramCount}`;
      params.push(filters.minPrice);
    }
    
    if (filters?.maxPrice !== undefined) {
      if (paramCount === 0) {
        query += " WHERE";
        paramCount++;
      } else {
        query += " AND";
        paramCount++;
      }
      query += ` p.purchase_price <= $${paramCount}`;
      params.push(filters.maxPrice);
    }
    
    query += " ORDER BY p.name";
    
    const result = await pool.query(query, params);
    return result.rows.map(row => ({
      id: row.id,
      sku: row.sku,
      barcode: row.barcode,
      qrCode: row.qr_code,
      name: row.name,
      description: row.description,
      categoryId: row.category_id,
      brandId: row.brand_id,
      unitId: row.unit_id,
      purchasePrice: row.purchase_price,
      sellingPrice: row.selling_price,
      minimumStock: row.minimum_stock,
      maximumStock: row.maximum_stock,
      taxRate: row.tax_rate,
      isActive: row.is_active,
      trackBatch: row.track_batch,
      trackSerial: row.track_serial,
      trackExpiry: row.track_expiry,
      reorderPoint: row.reorder_point,
      category: row.category_name ? { id: row.category_id || '', name: row.category_name, description: null, parentId: null, parent: null, children: [], imageUrl: null, isActive: true, createdAt: new Date(), updatedAt: new Date() } : null,
      brand: row.brand_name ? { id: row.brand_id || '', name: row.brand_name, description: null, isActive: true, createdAt: new Date(), updatedAt: new Date() } : null,
      unit: { id: row.unit_id || '', name: row.unit_name || '', symbol: null, conversionFactor: 1, isActive: true, createdAt: new Date(), updatedAt: new Date() },
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
  },

  async getById(id: string): Promise<Product | null> {
    const result = await pool.query(
      "SELECT p.*, c.name as category_name, b.name as brand_name, u.name as unit_name FROM \"Product\" p LEFT JOIN \"Category\" c ON p.category_id = c.id LEFT JOIN \"Brand\" b ON p.brand_id = b.id LEFT JOIN \"Unit\" u ON p.unit_id = u.id WHERE p.id = $1",
      [id]
    );
    if (result.rows.length === 0) return null;
    
    const row = result.rows[0];
    return {
      id: row.id,
      sku: row.sku,
      barcode: row.barcode,
      qrCode: row.qr_code,
      name: row.name,
      description: row.description,
      categoryId: row.category_id,
      brandId: row.brand_id,
      unitId: row.unit_id,
      purchasePrice: row.purchase_price,
      sellingPrice: row.selling_price,
      minimumStock: row.minimum_stock,
      maximumStock: row.maximum_stock,
      taxRate: row.tax_rate,
      isActive: row.is_active,
      trackBatch: row.track_batch,
      trackSerial: row.track_serial,
      trackExpiry: row.track_expiry,
      reorderPoint: row.reorder_point,
      category: row.category_name ? { id: row.category_id || '', name: row.category_name, description: row.description || null, parentId: null, parent: null, children: [], imageUrl: null, isActive: true, createdAt: new Date(), updatedAt: new Date() } : null,
      brand: row.brand_name ? { id: row.brand_id || '', name: row.brand_name, description: row.description || null, isActive: true, createdAt: new Date(), updatedAt: new Date() } : null,
      unit: { id: row.unit_id || '', name: row.unit_name || '', symbol: row.symbol, conversionFactor: row.conversion_factor || 1, isActive: true, createdAt: new Date(), updatedAt: new Date() },
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  },

  async create(data: ProductFormValues, actorUserId: string): Promise<Product> {
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    try {
      return await withTransaction(async (client) => {
        const result = await client.query(
          `INSERT INTO "Product" (sku, barcode, qr_code, name, description, category_id, brand_id, unit_id, purchase_price, selling_price, minimum_stock, maximum_stock, tax_rate, is_active, track_batch, track_serial, track_expiry, reorder_point)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18) RETURNING *`,
          [
            data.sku,
            data.barcode,
            data.qrCode,
            data.name,
            data.description,
            data.categoryId,
            data.brandId,
            data.unitId,
            data.purchasePrice,
            data.sellingPrice,
            data.minimumStock,
            data.maximumStock,
            data.taxRate,
            data.isActive,
            data.trackBatch,
            data.trackSerial,
            data.trackExpiry,
            data.reorderPoint,
          ]
        );
        const row = result.rows[0];
        await writeAuditLog(client, {
          action: "CREATE",
          entityType: "Product",
          entityId: row.id,
          userId: actorUserId,
          details: { sku: row.sku, name: row.name, categoryId: row.category_id, brandId: row.brand_id, isActive: row.is_active },
        });
        return {
          id: row.id,
          sku: row.sku,
          barcode: row.barcode,
          qrCode: row.qr_code,
          name: row.name,
          description: row.description,
          categoryId: row.category_id,
          brandId: row.brand_id,
          unitId: row.unit_id,
          purchasePrice: row.purchase_price,
          sellingPrice: row.selling_price,
          minimumStock: row.minimum_stock,
          maximumStock: row.maximum_stock,
          taxRate: row.tax_rate,
          isActive: row.is_active,
          trackBatch: row.track_batch,
          trackSerial: row.track_serial,
          trackExpiry: row.track_expiry,
          reorderPoint: row.reorder_point,
          category: null,
          brand: null,
          unit: { id: row.unit_id || '', name: '', symbol: null, conversionFactor: 1, isActive: true, createdAt: new Date(), updatedAt: new Date() },
          createdAt: row.created_at,
          updatedAt: row.updated_at,
        };
      });
    } catch (error: any) {
      throw mapDatabaseError(error);
    }
  },

  async update(id: string, data: ProductFormValues, actorUserId: string): Promise<Product | null> {
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    try {
      return await withTransaction(async (client) => {
        const result = await client.query(
          `UPDATE "Product" SET sku = $1, barcode = $2, qr_code = $3, name = $4, description = $5, category_id = $6, brand_id = $7, unit_id = $8, purchase_price = $9, selling_price = $10, minimum_stock = $11, maximum_stock = $12, tax_rate = $13, is_active = $14, track_batch = $15, track_serial = $16, track_expiry = $17, reorder_point = $18, updated_at = NOW() WHERE id = $19 RETURNING *`,
          [
            data.sku,
            data.barcode,
            data.qrCode,
            data.name,
            data.description,
            data.categoryId,
            data.brandId,
            data.unitId,
            data.purchasePrice,
            data.sellingPrice,
            data.minimumStock,
            data.maximumStock,
            data.taxRate,
            data.isActive,
            data.trackBatch,
            data.trackSerial,
            data.trackExpiry,
            data.reorderPoint,
            id,
          ]
        );
        if (result.rows.length === 0) return null;
        const row = result.rows[0];
        await writeAuditLog(client, {
          action: "UPDATE",
          entityType: "Product",
          entityId: id,
          userId: actorUserId,
          details: { sku: row.sku, name: row.name, isActive: row.is_active },
        });
        return {
          id: row.id,
          sku: row.sku,
          barcode: row.barcode,
          qrCode: row.qr_code,
          name: row.name,
          description: row.description,
          categoryId: row.category_id,
          brandId: row.brand_id,
          unitId: row.unit_id,
          purchasePrice: row.purchase_price,
          sellingPrice: row.selling_price,
          minimumStock: row.minimum_stock,
          maximumStock: row.maximum_stock,
          taxRate: row.tax_rate,
          isActive: row.is_active,
          trackBatch: row.track_batch,
          trackSerial: row.track_serial,
          trackExpiry: row.track_expiry,
          reorderPoint: row.reorder_point,
          category: null,
          brand: null,
          unit: { id: row.unit_id || '', name: '', symbol: null, conversionFactor: 1, isActive: true, createdAt: new Date(), updatedAt: new Date() },
          createdAt: row.created_at,
          updatedAt: row.updated_at,
        };
      });
    } catch (error: any) {
      throw mapDatabaseError(error);
    }
  },

  async delete(id: string, actorUserId: string): Promise<boolean> {
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    return await withTransaction(async (client) => {
      // Refuse to delete products referenced by dependent transactions/records
      const references = await client.query(
        `SELECT
           (SELECT COUNT(*) FROM "PurchaseItem" WHERE product_id = $1) AS purchase_items,
           (SELECT COUNT(*) FROM "GoodsReceivedItem" WHERE product_id = $1) AS grn_items,
           (SELECT COUNT(*) FROM "StockTransferItem" WHERE product_id = $1) AS transfer_items,
           (SELECT COUNT(*) FROM "StockAdjustment" WHERE product_id = $1) AS adjustments,
           (SELECT COUNT(*) FROM "StockMovement" WHERE product_id = $1) AS movements,
           (SELECT COALESCE(SUM(total_stock), 0) FROM "StockBalance" WHERE product_id = $1) AS stock_on_hand`,
        [id]
      );
      const refs = references.rows[0];
      const totalRefs =
        Number(refs.purchase_items) +
        Number(refs.grn_items) +
        Number(refs.transfer_items) +
        Number(refs.adjustments) +
        Number(refs.movements);
      if (totalRefs > 0 || Number(refs.stock_on_hand) > 0) {
        throw new DatabaseError(
          "Product is referenced by purchase orders, stock movements or existing stock. Deactivate it instead of deleting."
        );
      }
      const existing = await client.query('SELECT id, sku, name FROM "Product" WHERE id = $1', [id]);
      if (existing.rows.length === 0) return false;
      const result = await client.query('DELETE FROM "Product" WHERE id = $1', [id]);
      const deleted = (result.rowCount ?? 0) > 0;
      if (deleted) {
        await writeAuditLog(client, {
          action: "DELETE",
          entityType: "Product",
          entityId: id,
          userId: actorUserId,
          details: { sku: existing.rows[0].sku, name: existing.rows[0].name },
        });
      }
      return deleted;
    });
  },
};

export interface ProductBulkImportPreviewRowInput {
  rowNumber: number;
  rawData: Record<string, unknown>;
  normalizedData: Record<string, unknown>;
  status: "VALID" | "INVALID" | "NEEDS_REVIEW";
  errors: Array<{ field: string; message: string }>;
  reviewFlags: string[];
}

export interface CreateProductBulkImportPreviewInput {
  idempotencyKey: string;
  fileName: string;
  fileSha256: string;
  fileSizeBytes: number;
  fileFormat: "xlsx" | "csv";
  uploadedBy: string;
  // Legacy field accepted for backward compatibility; ignored (product-only import creates no stock).
  defaultWarehouseId?: string | null;
  rows: ProductBulkImportPreviewRowInput[];
}

export const productBulkImportService = {
  async createPreview(input: CreateProductBulkImportPreviewInput) {
    if (!input.rows.length || input.rows.length > 1000) {
      throw new Error("Import must contain between 1 and 1,000 rows.");
    }

    if (
      !/^[a-fA-F0-9]{64}$/.test(input.fileSha256) ||
      input.fileSizeBytes <= 0 ||
      input.fileSizeBytes > 5 * 1024 * 1024
    ) {
      throw new Error("Invalid import file metadata.");
    }

    if (!input.idempotencyKey.trim() || input.idempotencyKey.length > 128) {
      throw new Error("Invalid idempotency key.");
    }

    //const validRows = input.rows.filter((row) => row.status === "VALID").length;
    //const invalidRows = input.rows.filter((row) => row.status === "INVALID").length;
    //const reviewRows = input.rows.filter((row) => row.status === "NEEDS_REVIEW").length;

    return withTransaction(async (client) => {
      const existing = await client.query(
        `SELECT *
         FROM "ProductBulkImportBatch"
         WHERE idempotency_key = $1
         FOR UPDATE`,
        [input.idempotencyKey],
      );

      if (existing.rows.length > 0) {
        const batch = existing.rows[0];

        if (
          batch.uploaded_by !== input.uploadedBy ||
          batch.file_sha256 !== input.fileSha256 ||
          batch.file_size_bytes !== input.fileSizeBytes
        ) {
          throw new Error("Idempotency key already belongs to another import request.");
        }

        const existingRows = await client.query(
          `SELECT *
           FROM "ProductBulkImportRow"
           WHERE batch_id = $1
           ORDER BY row_number`,
          [batch.id],
        );

        return {
          batch,
          rows: existingRows.rows,
          reused: true,
        };
      }
      const lookupCache = new Map<string, string[]>();

      const fileSkus = [...new Set(input.rows.map((r) => String((r.normalizedData as any)?.sku ?? "").trim()).filter(Boolean))];
      const fileBarcodes = [...new Set(input.rows.map((r) => String((r.normalizedData as any)?.barcode ?? "").trim()).filter(Boolean))];

      const existingSkuRows = fileSkus.length > 0
        ? await client.query<{ sku: string }>(
            `SELECT sku FROM "Product" WHERE LOWER(sku) = ANY($1::text[])`,
            [fileSkus.map((s) => s.toLowerCase())],
          )
        : { rows: [] as Array<{ sku: string }> };
      const existingBarcodeRows = fileBarcodes.length > 0
        ? await client.query<{ barcode: string }>(
            `SELECT barcode FROM "Product" WHERE barcode IS NOT NULL AND LOWER(barcode) = ANY($1::text[])`,
            [fileBarcodes.map((s) => s.toLowerCase())],
          )
        : { rows: [] as Array<{ barcode: string }> };
      const existingSkuSet = new Set(existingSkuRows.rows.map((r) => String(r.sku).toLowerCase()));
      const existingBarcodeSet = new Set(existingBarcodeRows.rows.map((r) => String(r.barcode).toLowerCase()));

      const findReferenceIds = async (
        type: "category" | "brand" | "unit" | "warehouse",
        value: string,
      ): Promise<string[]> => {
        const cacheKey = `${type}:${value}`;

        if (lookupCache.has(cacheKey)) {
          return lookupCache.get(cacheKey)!;
        }

        const queries = {
          category: `SELECT id FROM "Category"
                     WHERE name = $1 AND is_active = TRUE LIMIT 2`,
          brand: `SELECT id FROM "Brand"
                  WHERE name = $1 AND is_active = TRUE LIMIT 2`,
          unit: `SELECT id FROM "Unit"
                 WHERE (name = $1 OR symbol = $1)
                 AND is_active = TRUE LIMIT 2`,
          warehouse: `SELECT id FROM "Warehouse"
                      WHERE code = $1 AND is_active = TRUE LIMIT 2`,
        };

        const result = await client.query<{ id: string }>(
          queries[type],
          [value],
        );

        const ids = result.rows.map((item) => item.id);
        lookupCache.set(cacheKey, ids);

        return ids;
      };

      const preparedRows = [];

      for (const row of input.rows) {
        const normalizedData = { ...row.normalizedData };
        const errors = [...row.errors];
        const reviewFlags = [...row.reviewFlags];

        const references = [
          {
            type: "category" as const,
            field: "category",
            idField: "categoryId",
            value: normalizedData.category,
            required: false,
          },
          {
            type: "brand" as const,
            field: "brand",
            idField: "brandId",
            value: normalizedData.brand,
            required: false,
          },
          {
            type: "unit" as const,
            field: "unit",
            idField: "unitId",
            value: normalizedData.unit,
            required: true,
          },
        ];

        for (const reference of references) {
          const value =
            typeof reference.value === "string"
              ? reference.value.trim()
              : "";

          if (!value) {
            normalizedData[reference.idField] = null;

            if (
              reference.required &&
              !errors.some((error) => error.field === reference.field)
            ) {
              errors.push({
                field: reference.field,
                message: `${reference.field} is required.`,
              });
            }

            continue;
          }

          const ids = await findReferenceIds(reference.type, value);

          if (ids.length === 0) {
            if (reference.type === "unit") {
              // Missing Unit: mark for confirm-time auto-creation (no Unit writes in preview).
              reviewFlags.push("UNIT_MISSING_CREATE_ON_CONFIRM");
              normalizedData[reference.idField] = null;
            } else {
              errors.push({
                field: reference.field,
                message: `No active ${reference.field} found matching "${value}".`,
              });
            }
          } else if (ids.length > 1) {
            reviewFlags.push(
              `${reference.type.toUpperCase()}_AMBIGUOUS_MATCH`,
            );
            normalizedData[reference.idField] = null;
          } else {
            normalizedData[reference.idField] = ids[0];
          }
        }

        const skuValue = typeof normalizedData.sku === "string" ? normalizedData.sku.trim() : "";
        const barcodeValue = typeof normalizedData.barcode === "string" ? normalizedData.barcode.trim() : "";
        if (skuValue && existingSkuSet.has(skuValue.toLowerCase())) {
          errors.push({ field: "sku", message: `A product with SKU "${skuValue}" already exists.` });
        }
        if (barcodeValue && existingBarcodeSet.has(barcodeValue.toLowerCase())) {
          errors.push({ field: "barcode", message: `A product with Barcode "${barcodeValue}" already exists.` });
        }

        const status =
          errors.length > 0
            ? "INVALID"
            : reviewFlags.length > 0
              ? "NEEDS_REVIEW"
              : "VALID";

        preparedRows.push({
          ...row,
          normalizedData,
          errors,
          reviewFlags,
          status,
        });
      }

      const validRows = preparedRows.filter(
        (row) => row.status === "VALID",
      ).length;

      const invalidRows = preparedRows.filter(
        (row) => row.status === "INVALID",
      ).length;

      const reviewRows = preparedRows.filter(
        (row) => row.status === "NEEDS_REVIEW",
      ).length;

      let batch: any;
      await client.query("SAVEPOINT product_bulk_import_batch_insert");
      try {
        const batchResult = await client.query(
          `INSERT INTO "ProductBulkImportBatch" (
            idempotency_key,
            file_name,
            file_sha256,
            file_size_bytes,
            file_format,
            uploaded_by,
            default_warehouse_id,
            status,
            total_rows,
            valid_rows,
            invalid_rows,
            review_rows,
            preview_created_at,
            preview_expires_at
          )
          VALUES (
            $1, $2, $3, $4, $5, $6, $7,
            'preview_ready', $8, $9, $10, $11,
            NOW(), NOW() + INTERVAL '15 minutes'
          )
          RETURNING *`,
          [
            input.idempotencyKey,
            input.fileName,
            input.fileSha256,
            input.fileSizeBytes,
            input.fileFormat,
            input.uploadedBy,
            null,
            input.rows.length,
            validRows,
            invalidRows,
            reviewRows,
          ],
        );

        batch = batchResult.rows[0];
        await client.query("RELEASE SAVEPOINT product_bulk_import_batch_insert");
      } catch (insertError) {
        await client.query("ROLLBACK TO SAVEPOINT product_bulk_import_batch_insert");
        await client.query("RELEASE SAVEPOINT product_bulk_import_batch_insert").catch(() => undefined);

        const err = insertError as { code?: string; constraint?: string };
        const isIdempotencyConflict =
          err?.code === "23505" &&
          (!err.constraint || err.constraint === "ProductBulkImportBatch_idempotency_key_key");

        if (!isIdempotencyConflict) throw insertError;

        const existingAfterConflict = await client.query(
          `SELECT *
           FROM "ProductBulkImportBatch"
           WHERE idempotency_key = $1
           FOR UPDATE`,
          [input.idempotencyKey],
        );
        const existingBatch = existingAfterConflict.rows[0];
        if (!existingBatch) throw insertError;

        if (
          existingBatch.uploaded_by !== input.uploadedBy ||
          existingBatch.file_sha256 !== input.fileSha256 ||
          existingBatch.file_size_bytes !== input.fileSizeBytes
        ) {
          throw new Error("Idempotency key already belongs to another import request.");
        }

        const existingRows = await client.query(
          `SELECT *
           FROM "ProductBulkImportRow"
           WHERE batch_id = $1
           ORDER BY row_number`,
          [existingBatch.id],
        );

        return {
          batch: existingBatch,
          rows: existingRows.rows,
          reused: true,
        };
      }
      const savedRows = [];

      for (const row of preparedRows) {
        const rowResult = await client.query(
  `INSERT INTO "ProductBulkImportRow" (
    batch_id,
    row_number,
    row_idempotency_key,
    raw_data,
    normalized_data,
    validation_errors,
    review_flags,
    status,
    warehouse_id
  )
  VALUES ($1, $2, $3, $4::jsonb, $5::jsonb, $6::jsonb, $7::jsonb, $8, $9)
  RETURNING *`,
  [
    batch.id,
    row.rowNumber,
    `${input.fileSha256}:${row.rowNumber}`,
    JSON.stringify(row.rawData),
    JSON.stringify(row.normalizedData),
    JSON.stringify(row.errors),
    JSON.stringify(row.reviewFlags),
    row.status.toLowerCase(),
    typeof row.normalizedData.warehouseId === "string"
      ? row.normalizedData.warehouseId
      : null,
  ],
);

        savedRows.push(rowResult.rows[0]);
      }

      return {
        batch,
        rows: savedRows,
        reused: false,
      };
    });
  },

  async getBatch(batchId: string) {
    if (!batchId) throw new Error("Batch id is required.");

    const batchResult = await pool.query(
      `SELECT * FROM "ProductBulkImportBatch" WHERE id = $1`,
      [batchId],
    );
    const batch = batchResult.rows[0];
    if (!batch) return null;

    const rowsResult = await pool.query(
      `SELECT *
       FROM "ProductBulkImportRow"
       WHERE batch_id = $1
       ORDER BY row_number`,
      [batchId],
    );

    return { batch, rows: rowsResult.rows };
  },

  async confirmImport(input: { batchId: string; actorUserId: string }) {
    const { batchId, actorUserId } = input;
    if (!batchId) throw new Error("Batch id is required.");
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");

    const client = await pool.connect();
    let committed = false;
    try {
      await client.query("BEGIN");

      const batchResult = await client.query(
        `SELECT * FROM "ProductBulkImportBatch" WHERE id = $1 FOR UPDATE`,
        [batchId],
      );
      const batch = batchResult.rows[0];
      if (!batch) throw new Error("Import batch not found.");

      // Idempotent replay for already-finalized batches.
      if (batch.status === "completed" || batch.status === "completed_with_errors") {
        const rows = await client.query(
          `SELECT * FROM "ProductBulkImportRow" WHERE batch_id = $1 ORDER BY row_number`,
          [batchId],
        );
        await client.query("COMMIT");
        committed = true;
        return { batch, rows: rows.rows, reused: true };
      }

      if (batch.status === "processing" || batch.status === "queued") {
        throw new Error("This import is already being processed.");
      }

      if (batch.status === "expired") {
        throw new Error("Preview has expired. Please upload the file again.");
      }

      // Expiry is handled inside the main transaction (after row lock) so the
      // status transition is atomic and persists without an out-of-transaction write.
      if (batch.status === "preview_ready" && batch.preview_expires_at && new Date(batch.preview_expires_at).getTime() < Date.now()) {
        await client.query(
          `UPDATE "ProductBulkImportBatch" SET status = 'expired', updated_at = NOW() WHERE id = $1`,
          [batchId],
        );
        await client.query("COMMIT");
        committed = true;
        throw new Error("Preview has expired. Please upload the file again.");
      }

      if (batch.status !== "preview_ready") {
        throw new Error(`Batch cannot be confirmed from status "${batch.status}".`);
      }

      const rowsResult = await client.query(
        `SELECT * FROM "ProductBulkImportRow"
         WHERE batch_id = $1
         ORDER BY row_number
         FOR UPDATE`,
        [batchId],
      );

      const isPendingUnitCreateRow = (row: any): boolean => {
        if (row.status !== "needs_review") return false;
        const flags = Array.isArray(row.review_flags) ? row.review_flags : [];
        const errs = Array.isArray(row.validation_errors) ? row.validation_errors : [];
        return errs.length === 0 && flags.length === 1 && flags[0] === "UNIT_MISSING_CREATE_ON_CONFIRM";
      };
      const isConfirmEligible = (row: any): boolean => row.status === "valid" || isPendingUnitCreateRow(row);
      const eligibleCount = rowsResult.rows.filter(isConfirmEligible).length;
      if (eligibleCount <= 0) {
        throw new Error("There are no valid rows to import.");
      }

      await client.query(
        `UPDATE "ProductBulkImportBatch"
         SET status = 'processing',
             confirmed_by = $2,
             confirmed_at = NOW(),
             started_at = COALESCE(started_at, NOW()),
             updated_at = NOW()
         WHERE id = $1`,
        [batchId, actorUserId],
      );

      let importedRows = 0;
      let failedRows = 0;
      let skippedRows = 0;

      for (const row of rowsResult.rows) {
        const pendingUnitCreate = isPendingUnitCreateRow(row);
        if (row.status !== "valid" && !pendingUnitCreate) {
          await client.query(
            `UPDATE "ProductBulkImportRow"
             SET status = 'skipped', processed_at = NOW(), updated_at = NOW(),
                 error_message = COALESCE(error_message, 'Row was not valid at confirmation time.')
             WHERE id = $1`,
            [row.id],
          );
          skippedRows += 1;
          continue;
        }

        const normalized = (row.normalized_data ?? {}) as Record<string, unknown>;
        const sku = typeof normalized.sku === "string" ? normalized.sku.trim() : "";
        const name = typeof normalized.name === "string" ? normalized.name.trim() : "";
        let unitId = typeof normalized.unitId === "string" ? normalized.unitId : null;
        const categoryId = typeof normalized.categoryId === "string" ? normalized.categoryId : null;
        const brandId = typeof normalized.brandId === "string" ? normalized.brandId : null;
        const purchasePrice = Number(normalized.purchasePrice ?? 0);
        const sellingPrice = Number(normalized.sellingPrice ?? 0);
        const minimumStock = Number(normalized.minimumStock ?? 0);
        const maximumStock =
          normalized.maximumStock === null || normalized.maximumStock === undefined || normalized.maximumStock === ""
            ? null
            : Number(normalized.maximumStock);
        const description =
          typeof normalized.description === "string" && normalized.description.trim()
            ? normalized.description.trim()
            : null;
        const barcode =
          typeof normalized.barcode === "string" && normalized.barcode.trim()
            ? normalized.barcode.trim()
            : null;
        const unitName = typeof normalized.unit === "string" ? normalized.unit.trim() : "";

        await client.query("SAVEPOINT product_bulk_import_row");
        try {
          if (!sku || !name) {
            throw new Error("Row is missing required resolved fields (sku/name).");
          }

          if (pendingUnitCreate) {
            if (!unitName) {
              throw new Error("Unit is required.");
            }
            if (unitName.length > 50) {
              throw new Error("Unit must be 50 characters or fewer.");
            }

            // Serialize same-name confirm-import unit creation within this transaction scope.
            // This prevents confirm-vs-confirm races for the same missing unit name.
            // It does NOT coordinate with other Unit creation paths (e.g. unitService.create/update),
            // so it is not a full cross-path race-proof guarantee.
            await client.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`product_bulk_import_unit:${unitName}`]);

            // Re-check active matches inside confirm transaction (name OR symbol, exact).
            const activeMatches = await client.query<{ id: string }>(
              `SELECT id FROM "Unit" WHERE (name = $1 OR symbol = $1) AND is_active = TRUE LIMIT 2`,
              [unitName],
            );
            if (activeMatches.rows.length === 1) {
              unitId = activeMatches.rows[0].id;
            } else if (activeMatches.rows.length > 1) {
              throw new Error(`Unit "${unitName}" is ambiguous; cannot auto-create.`);
            } else {
              // Zero active matches: create Unit in same transaction/client.
              const insertedUnit = await client.query(
                `INSERT INTO "Unit" (name, symbol, conversion_factor, is_active)
                 VALUES ($1, NULL, 1, TRUE)
                 ON CONFLICT (name) DO NOTHING
                 RETURNING id, name, symbol, is_active`,
                [unitName],
              );

              if (insertedUnit.rows.length === 1) {
                const createdUnit = insertedUnit.rows[0];
                unitId = String(createdUnit.id);

                // Post-insert ambiguity guard (M4): if another already-committed active Unit now
                // matches the same name/symbol, fail safely and roll back this row's savepoint.
                // Under READ COMMITTED this cannot see uncommitted concurrent writes from other paths.
                const postInsertMatches = await client.query<{ id: string }>(
                  `SELECT id FROM "Unit" WHERE (name = $1 OR symbol = $1) AND is_active = TRUE LIMIT 2`,
                  [unitName],
                );
                if (postInsertMatches.rows.length > 1) {
                  throw new Error(`Unit "${unitName}" became ambiguous during creation; cannot auto-create.`);
                }

                await writeAuditLog(client, {
                  action: "CREATE",
                  entityType: "Unit",
                  entityId: unitId,
                  userId: actorUserId,
                  details: {
                    name: createdUnit.name,
                    symbol: createdUnit.symbol,
                    isActive: createdUnit.is_active,
                    source: "PRODUCT_BULK_IMPORT_CONFIRM",
                    batchId,
                    rowNumber: row.row_number,
                  },
                });
              } else {
                // Conflict on unique(name): re-query safely; never reactivate, never duplicate.
                const existingByName = await client.query<{ id: string; is_active: boolean }>(
                  `SELECT id, is_active FROM "Unit" WHERE name = $1 LIMIT 2`,
                  [unitName],
                );
                if (existingByName.rows.length > 1) {
                  throw new Error(`Unit "${unitName}" conflicts with multiple existing Unit records; cannot auto-create.`);
                }
                const existingUnit = existingByName.rows[0];
                if (!existingUnit) {
                  throw new Error(`Unit "${unitName}" could not be created safely. Please retry.`);
                }
                if (!existingUnit.is_active) {
                  throw new Error(`Unit "${unitName}" exists but is inactive; cannot auto-create or reactivate.`);
                }

                const activeAfterConflict = await client.query<{ id: string }>(
                  `SELECT id FROM "Unit" WHERE (name = $1 OR symbol = $1) AND is_active = TRUE LIMIT 2`,
                  [unitName],
                );
                if (activeAfterConflict.rows.length === 1) {
                  unitId = activeAfterConflict.rows[0].id;
                } else if (activeAfterConflict.rows.length > 1) {
                  throw new Error(`Unit "${unitName}" is ambiguous; cannot auto-create.`);
                } else {
                  throw new Error(`Unit "${unitName}" could not be resolved safely after name conflict.`);
                }
              }
            }
          }

          if (!unitId) {
            throw new Error("Row is missing required resolved fields (sku/name/unit).");
          }

          const inserted = await client.query(
            `INSERT INTO "Product" (
              sku, barcode, qr_code, name, description,
              category_id, brand_id, unit_id,
              purchase_price, selling_price, minimum_stock, maximum_stock,
              is_active, track_batch, track_serial, track_expiry
            )
            VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,TRUE,FALSE,FALSE,FALSE)
            RETURNING id`,
            [
              sku,
              barcode,
              null,
              name,
              description,
              categoryId,
              brandId,
              unitId,
              purchasePrice,
              sellingPrice,
              minimumStock,
              maximumStock,
            ],
          );

          const productId = inserted.rows[0]?.id as string;
          if (!productId) throw new Error("Failed to create product.");

          // Product-only import: never apply stock/movements here.
          // Stock is added only via Purchase -> GRN -> Accept/Receive workflow.

          await writeAuditLog(client, {
            action: "CREATE",
            entityType: "Product",
            entityId: productId,
            userId: actorUserId,
            details: {
              source: "PRODUCT_BULK_IMPORT",
              batchId,
              rowNumber: row.row_number,
              sku,
            },
          });

          await client.query(
            `UPDATE "ProductBulkImportRow"
             SET status = 'imported',
                 matched_by = 'sku',
                 imported_product_id = $2,
                 stock_movement_id = NULL,
                 result_data = $3::jsonb,
                 error_message = NULL,
                 attempt_count = attempt_count + 1,
                 processed_at = NOW(),
                 updated_at = NOW()
             WHERE id = $1`,
            [
              row.id,
              productId,
              JSON.stringify({
                productId,
                stockApplied: false,
              }),
            ],
          );

          await client.query("RELEASE SAVEPOINT product_bulk_import_row");
          importedRows += 1;
        } catch (rowError) {
          await client.query("ROLLBACK TO SAVEPOINT product_bulk_import_row");
          await client.query("RELEASE SAVEPOINT product_bulk_import_row").catch(() => undefined);

          const mapped = mapDatabaseError(rowError);
          const message = mapped?.message || (rowError instanceof Error ? rowError.message : "Failed to import row.");
          await client.query(
            `UPDATE "ProductBulkImportRow"
             SET status = 'failed',
                 error_message = $2,
                 attempt_count = attempt_count + 1,
                 processed_at = NOW(),
                 updated_at = NOW()
             WHERE id = $1`,
            [row.id, message],
          );
          failedRows += 1;
        }
      }

      const finalStatus =
        failedRows > 0 && importedRows > 0
          ? "completed_with_errors"
          : failedRows > 0 && importedRows === 0
            ? "failed"
            : "completed";

      const batchUpdate = await client.query(
        `UPDATE "ProductBulkImportBatch"
         SET status = $2,
             imported_rows = $3,
             failed_rows = $4,
             completed_at = NOW(),
             updated_at = NOW(),
             last_error = $5
         WHERE id = $1
         RETURNING *`,
        [
          batchId,
          finalStatus,
          importedRows,
          failedRows,
          failedRows > 0 ? `${failedRows} row(s) failed during import.` : null,
        ],
      );

      const finalRows = await client.query(
        `SELECT * FROM "ProductBulkImportRow" WHERE batch_id = $1 ORDER BY row_number`,
        [batchId],
      );

      await client.query("COMMIT");
      committed = true;
      return {
        batch: batchUpdate.rows[0],
        rows: finalRows.rows,
        reused: false,
        summary: {
          importedRows,
          failedRows,
          skippedRows,
        },
      };
    } catch (error) {
      if (!committed) {
        try {
          await client.query("ROLLBACK");
        } catch {
          // best effort rollback
        }
      }
      throw error;
    } finally {
      client.release();
    }
  },
};


// ============ SUPPLIER SERVICE ============

export const supplierService = {
  async getAll(): Promise<Supplier[]> {
    const result = await pool.query(
      "SELECT id, name, company_name, contact_person, email, phone, address, city, country, tax_id, payment_terms, opening_balance, outstanding_balance, is_active, created_at, updated_at FROM \"Supplier\" ORDER BY name"
    );
    return result.rows.map(row => ({
      id: row.id,
      name: row.name,
      companyName: row.company_name,
      contactPerson: row.contact_person,
      email: row.email,
      phone: row.phone,
      address: row.address,
      city: row.city,
      country: row.country,
      taxId: row.tax_id,
      paymentTerms: row.payment_terms,
      openingBalance: row.opening_balance,
      outstandingBalance: row.outstanding_balance,
      isActive: row.is_active,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
  },

  async getById(id: string): Promise<Supplier | null> {
    const result = await pool.query(
      "SELECT * FROM \"Supplier\" WHERE id = $1",
      [id]
    );
    if (result.rows.length === 0) return null;
    
    return {
      id: result.rows[0].id,
      name: result.rows[0].name,
      companyName: result.rows[0].company_name,
      contactPerson: result.rows[0].contact_person,
      email: result.rows[0].email,
      phone: result.rows[0].phone,
      address: result.rows[0].address,
      city: result.rows[0].city,
      country: result.rows[0].country,
      taxId: result.rows[0].tax_id,
      paymentTerms: result.rows[0].payment_terms,
      openingBalance: result.rows[0].opening_balance,
      outstandingBalance: result.rows[0].outstanding_balance,
      isActive: result.rows[0].is_active,
      createdAt: result.rows[0].created_at,
      updatedAt: result.rows[0].updated_at,
    };
  },

  async create(data: SupplierFormValues, actorUserId: string): Promise<Supplier> {
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    try {
      return await withTransaction(async (client) => {
        const result = await client.query(
          `INSERT INTO "Supplier" (name, company_name, contact_person, email, phone, address, city, country, tax_id, payment_terms, opening_balance, outstanding_balance, is_active)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) RETURNING *`,
          [
            data.name,
            data.companyName,
            data.contactPerson,
            data.email,
            data.phone,
            data.address,
            data.city,
            data.country,
            data.taxId,
            data.paymentTerms,
            data.openingBalance,
            data.outstandingBalance,
            data.isActive,
          ]
        );
        const row = result.rows[0];
        await writeAuditLog(client, {
          action: "CREATE",
          entityType: "Supplier",
          entityId: row.id,
          userId: actorUserId,
          details: { name: row.name, companyName: row.company_name, isActive: row.is_active },
        });
        return {
          id: row.id,
          name: row.name,
          companyName: row.company_name,
          contactPerson: row.contact_person,
          email: row.email,
          phone: row.phone,
          address: row.address,
          city: row.city,
          country: row.country,
          taxId: row.tax_id,
          paymentTerms: row.payment_terms,
          openingBalance: row.opening_balance,
          outstandingBalance: row.outstanding_balance,
          isActive: row.is_active,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
        };
      });
    } catch (error: any) {
      throw mapDatabaseError(error);
    }
  },

  async update(id: string, data: SupplierFormValues, actorUserId: string): Promise<Supplier | null> {
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    try {
      return await withTransaction(async (client) => {
        const result = await client.query(
          `UPDATE "Supplier" SET name = $1, company_name = $2, contact_person = $3, email = $4, phone = $5, address = $6, city = $7, country = $8, tax_id = $9, payment_terms = $10, opening_balance = $11, outstanding_balance = $12, is_active = $13, updated_at = NOW()
           WHERE id = $14 RETURNING *`,
          [
            data.name,
            data.companyName,
            data.contactPerson,
            data.email,
            data.phone,
            data.address,
            data.city,
            data.country,
            data.taxId,
            data.paymentTerms,
            data.openingBalance,
            data.outstandingBalance,
            data.isActive,
            id,
          ]
        );
        if (result.rows.length === 0) return null;
        const row = result.rows[0];
        await writeAuditLog(client, {
          action: "UPDATE",
          entityType: "Supplier",
          entityId: id,
          userId: actorUserId,
          details: { name: row.name, companyName: row.company_name, isActive: row.is_active },
        });
        return {
          id: row.id,
          name: row.name,
          companyName: row.company_name,
          contactPerson: row.contact_person,
          email: row.email,
          phone: row.phone,
          address: row.address,
          city: row.city,
          country: row.country,
          taxId: row.tax_id,
          paymentTerms: row.payment_terms,
          openingBalance: row.opening_balance,
          outstandingBalance: row.outstanding_balance,
          isActive: row.is_active,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
        };
      });
    } catch (error: any) {
      throw mapDatabaseError(error);
    }
  },

  async delete(id: string, actorUserId: string): Promise<boolean> {
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    return await withTransaction(async (client) => {
      const result = await client.query(
        'UPDATE "Supplier" SET is_active = false, updated_at = NOW() WHERE id = $1 RETURNING id, name',
        [id]
      );
      const deleted = (result.rowCount ?? 0) > 0;
      if (deleted) {
        await writeAuditLog(client, {
          action: "DELETE",
          entityType: "Supplier",
          entityId: id,
          userId: actorUserId,
          details: { name: result.rows[0].name, softDelete: true },
        });
      }
      return deleted;
    });
  },
};

// ============ CUSTOMER SERVICE ============

export const customerService = {
  async getAll(): Promise<Customer[]> {
    const result = await pool.query(
      "SELECT id, name, contact_person, email, phone, address, customer_type, credit_limit, opening_balance, outstanding_balance, is_active, created_at, updated_at FROM \"Customer\" ORDER BY name"
    );
    return result.rows.map(row => ({
      id: row.id,
      name: row.name,
      contactPerson: row.contact_person,
      email: row.email,
      phone: row.phone,
      address: row.address,
      customerType: row.customer_type,
      creditLimit: row.credit_limit,
      openingBalance: row.opening_balance,
      outstandingBalance: row.outstanding_balance,
      isActive: row.is_active,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
  },

  async getById(id: string): Promise<Customer | null> {
    const result = await pool.query(
      "SELECT * FROM \"Customer\" WHERE id = $1",
      [id]
    );
    if (result.rows.length === 0) return null;

    return {
      id: result.rows[0].id,
      name: result.rows[0].name,
      contactPerson: result.rows[0].contact_person,
      email: result.rows[0].email,
      phone: result.rows[0].phone,
      address: result.rows[0].address,
      customerType: result.rows[0].customer_type,
      creditLimit: result.rows[0].credit_limit,
      openingBalance: result.rows[0].opening_balance,
      outstandingBalance: result.rows[0].outstanding_balance,
      isActive: result.rows[0].is_active,
      createdAt: result.rows[0].created_at,
      updatedAt: result.rows[0].updated_at,
    };
  },

  async create(data: CustomerFormValues, actorUserId: string): Promise<Customer> {
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    try {
      return await withTransaction(async (client) => {
        const result = await client.query(
          `INSERT INTO "Customer" (name, contact_person, email, phone, address, customer_type, credit_limit, opening_balance, outstanding_balance, is_active)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING *`,
          [
            data.name,
            data.contactPerson,
            data.email,
            data.phone,
            data.address,
            data.customerType,
            data.creditLimit,
            data.openingBalance,
            data.outstandingBalance,
            data.isActive,
          ]
        );
        const row = result.rows[0];
        await writeAuditLog(client, {
          action: "CREATE",
          entityType: "Customer",
          entityId: row.id,
          userId: actorUserId,
          details: { name: row.name, customerType: row.customer_type, isActive: row.is_active },
        });
        return {
          id: row.id,
          name: row.name,
          contactPerson: row.contact_person,
          email: row.email,
          phone: row.phone,
          address: row.address,
          customerType: row.customer_type,
          creditLimit: row.credit_limit,
          openingBalance: row.opening_balance,
          outstandingBalance: row.outstanding_balance,
          isActive: row.is_active,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
        };
      });
    } catch (error: any) {
      throw mapDatabaseError(error);
    }
  },

  async update(id: string, data: CustomerFormValues, actorUserId: string): Promise<Customer | null> {
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    try {
      return await withTransaction(async (client) => {
        const result = await client.query(
          `UPDATE "Customer" SET name = $1, contact_person = $2, email = $3, phone = $4, address = $5, customer_type = $6, credit_limit = $7, opening_balance = $8, outstanding_balance = $9, is_active = $10, updated_at = NOW()
           WHERE id = $11 RETURNING *`,
          [
            data.name,
            data.contactPerson,
            data.email,
            data.phone,
            data.address,
            data.customerType,
            data.creditLimit,
            data.openingBalance,
            data.outstandingBalance,
            data.isActive,
            id,
          ]
        );
        if (result.rows.length === 0) return null;
        const row = result.rows[0];
        await writeAuditLog(client, {
          action: "UPDATE",
          entityType: "Customer",
          entityId: id,
          userId: actorUserId,
          details: { name: row.name, customerType: row.customer_type, isActive: row.is_active },
        });
        return {
          id: row.id,
          name: row.name,
          contactPerson: row.contact_person,
          email: row.email,
          phone: row.phone,
          address: row.address,
          customerType: row.customer_type,
          creditLimit: row.credit_limit,
          openingBalance: row.opening_balance,
          outstandingBalance: row.outstanding_balance,
          isActive: row.is_active,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
        };
      });
    } catch (error: any) {
      throw mapDatabaseError(error);
    }
  },

  async delete(id: string, actorUserId: string): Promise<boolean> {
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    return await withTransaction(async (client) => {
      const result = await client.query(
        'UPDATE "Customer" SET is_active = false, updated_at = NOW() WHERE id = $1 RETURNING id, name',
        [id]
      );
      const deleted = (result.rowCount ?? 0) > 0;
      if (deleted) {
        await writeAuditLog(client, {
          action: "DELETE",
          entityType: "Customer",
          entityId: id,
          userId: actorUserId,
          details: { name: result.rows[0].name, softDelete: true },
        });
      }
      return deleted;
    });
  },
};

// ============ WAREHOUSE SERVICE ============

export const warehouseService = {
  async getAll(): Promise<Warehouse[]> {
    const result = await pool.query(
      "SELECT id, name, code, address, contact_person, phone, capacity, is_active, created_at, updated_at FROM \"Warehouse\" ORDER BY name"
    );
    return result.rows.map(row => ({
      id: row.id,
      name: row.name,
      code: row.code,
      address: row.address,
      contactPerson: row.contact_person,
      phone: row.phone,
      capacity: row.capacity,
      isActive: row.is_active,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
  },

  async getById(id: string): Promise<Warehouse | null> {
    const result = await pool.query(
      "SELECT * FROM \"Warehouse\" WHERE id = $1",
      [id]
    );
    if (result.rows.length === 0) return null;
    
    return {
      id: result.rows[0].id,
      name: result.rows[0].name,
      code: result.rows[0].code,
      address: result.rows[0].address,
      contactPerson: result.rows[0].contact_person,
      phone: result.rows[0].phone,
      capacity: result.rows[0].capacity,
      isActive: result.rows[0].is_active,
      createdAt: result.rows[0].created_at,
      updatedAt: result.rows[0].updated_at,
    };
  },

  async create(data: WarehouseFormValues, actorUserId: string): Promise<Warehouse> {
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    try {
      return await withTransaction(async (client) => {
        const result = await client.query(
          `INSERT INTO "Warehouse" (name, code, address, contact_person, phone, capacity, is_active)
           VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
          [
            data.name,
            data.code,
            data.address,
            data.contactPerson,
            data.phone,
            data.capacity,
            data.isActive,
          ]
        );
        const row = result.rows[0];
        await writeAuditLog(client, {
          action: "CREATE",
          entityType: "Warehouse",
          entityId: row.id,
          userId: actorUserId,
          details: { name: row.name, code: row.code, isActive: row.is_active },
        });
        return {
          id: row.id,
          name: row.name,
          code: row.code,
          address: row.address,
          contactPerson: row.contact_person,
          phone: row.phone,
          capacity: row.capacity,
          isActive: row.is_active,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
        };
      });
    } catch (error: any) {
      throw mapDatabaseError(error);
    }
  },

  async update(id: string, data: WarehouseFormValues, actorUserId: string): Promise<Warehouse | null> {
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    try {
      return await withTransaction(async (client) => {
        const result = await client.query(
          `UPDATE "Warehouse" SET name = $1, code = $2, address = $3, contact_person = $4, phone = $5, capacity = $6, is_active = $7, updated_at = NOW()
           WHERE id = $8 RETURNING *`,
          [
            data.name,
            data.code,
            data.address,
            data.contactPerson,
            data.phone,
            data.capacity,
            data.isActive,
            id,
          ]
        );
        if (result.rows.length === 0) return null;
        const row = result.rows[0];
        await writeAuditLog(client, {
          action: "UPDATE",
          entityType: "Warehouse",
          entityId: id,
          userId: actorUserId,
          details: { name: row.name, code: row.code, isActive: row.is_active },
        });
        return {
          id: row.id,
          name: row.name,
          code: row.code,
          address: row.address,
          contactPerson: row.contact_person,
          phone: row.phone,
          capacity: row.capacity,
          isActive: row.is_active,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
        };
      });
    } catch (error: any) {
      throw mapDatabaseError(error);
    }
  },

  async delete(id: string, actorUserId: string): Promise<boolean> {
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    // Refuse if the warehouse still holds stock - never lose track of inventory.
    return await withTransaction(async (client) => {
      const stockCheck = await client.query(
        'SELECT COALESCE(SUM(total_stock), 0) AS stock FROM "StockBalance" WHERE warehouse_id = $1',
        [id]
      );
      if (Number(stockCheck.rows[0]?.stock ?? 0) > 0) {
        throw new DatabaseError("Warehouse still holds stock. Transfer or adjust the stock out first.");
      }
      const result = await client.query(
        'UPDATE "Warehouse" SET is_active = false, updated_at = NOW() WHERE id = $1 RETURNING id, name, code',
        [id]
      );
      const deleted = (result.rowCount ?? 0) > 0;
      if (deleted) {
        await writeAuditLog(client, {
          action: "DELETE",
          entityType: "Warehouse",
          entityId: id,
          userId: actorUserId,
          details: { name: result.rows[0].name, code: result.rows[0].code, softDelete: true },
        });
      }
      return deleted;
    });
  },
  
  async getStockBalance(warehouseId: string): Promise<any[]> {
    const result = await pool.query(
      `SELECT p.id, p.sku, p.name, p.selling_price, COALESCE(sb.total_stock, 0) as total_stock, 
               COALESCE(sb.available_stock, 0) as available_stock, 
               COALESCE(sb.reserved_stock, 0) as reserved_stock,
               COALESCE(sb.damaged_stock, 0) as damaged_stock
        FROM "Product" p
        LEFT JOIN "StockBalance" sb ON p.id = sb.product_id AND sb.warehouse_id = $1
        ORDER BY p.name`,
      [warehouseId]
    );
    return result.rows;
  },
};

// ============ PURCHASE ORDER SERVICE ============

export const purchaseOrderService = {
  async getAll(filters?: {
    supplierId?: string;
    status?: string;
    dateFrom?: Date;
    dateTo?: Date;
  }): Promise<PurchaseOrder[]> {
    let query = `
      SELECT po.id, po.po_number, po.supplier_id, po.status, po.total_amount, po.discount, po.tax, po.shipping_cost, po.grand_total,
             po.receiving_status, po.expected_delivery_date, po.received_at, po.notes,
             s.name as supplier_name
      FROM "PurchaseOrder" po
      LEFT JOIN "Supplier" s ON po.supplier_id = s.id
    `;
    const params: any[] = [];
    let paramCount = 0;
    
    if (filters?.supplierId) {
      paramCount++;
      query += ` WHERE po.supplier_id = $${paramCount}`;
      params.push(filters.supplierId);
    }
    
    if (filters?.status) {
      if (paramCount === 0) {
        query += " WHERE";
        paramCount++;
      } else {
        query += " AND";
        paramCount++;
      }
      query += ` po.status = $${paramCount}`;
      params.push(filters.status);
    }
    
    if (filters?.dateFrom) {
      if (paramCount === 0) {
        query += " WHERE";
        paramCount++;
      } else {
        query += " AND";
        paramCount++;
      }
      query += ` po.created_at >= $${paramCount}`;
      params.push(filters.dateFrom);
    }
    
    if (filters?.dateTo) {
      if (paramCount === 0) {
        query += " WHERE";
        paramCount++;
      } else {
        query += " AND";
        paramCount++;
      }
      query += ` po.created_at <= $${paramCount}`;
      params.push(filters.dateTo);
    }
    
    query += " ORDER BY po.created_at DESC";
    
    const result = await pool.query(query, params);
    return result.rows.map(row => ({
      id: row.id,
      poNumber: row.po_number,
      supplierId: row.supplier_id,
      status: row.status as PurchaseOrderStatus,
      totalAmount: row.total_amount,
      discount: row.discount,
      tax: row.tax,
      shippingCost: row.shipping_cost,
      grandTotal: row.grand_total,
      receivingStatus: row.receiving_status,
      expectedDeliveryDate: row.expected_delivery_date,
      receivedAt: row.received_at,
      notes: row.notes,
      supplier: { id: row.supplier_id || '', name: row.supplier_name || '', companyName: null, contactPerson: null, email: null, phone: null, address: null, city: null, country: null, taxId: null, paymentTerms: null, openingBalance: 0, outstandingBalance: 0, isActive: true, createdAt: new Date(), updatedAt: new Date() },
      items: [], // Will be fetched separately
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
  },

  async getById(id: string) {
    // Get purchase order
    const poResult = await pool.query(
      "SELECT po.*, s.name as supplier_name FROM \"PurchaseOrder\" po LEFT JOIN \"Supplier\" s ON po.supplier_id = s.id WHERE po.id = $1",
      [id]
    );
    if (poResult.rows.length === 0) return null;
    
    const po = poResult.rows[0];
    
    // Get purchase order items
    const itemsResult = await pool.query(
      `SELECT pi.*, p.name as product_name
       FROM "PurchaseItem" pi
       LEFT JOIN "Product" p ON pi.product_id = p.id
       WHERE pi.purchase_order_id = $1`,
      [id]
    );

    return {
      id: po.id,
      poNumber: po.po_number,
      supplierId: po.supplier_id,
      status: po.status as PurchaseOrderStatus,
      totalAmount: po.total_amount,
      discount: po.discount,
      tax: po.tax,
      shippingCost: po.shipping_cost,
      grandTotal: po.grand_total,
      receivingStatus: po.receiving_status,
      expectedDeliveryDate: po.expected_delivery_date,
      receivedAt: po.received_at,
      notes: po.notes,
      supplier: { id: po.supplier_id || '', name: po.supplier_name || '', companyName: null, contactPerson: null, email: null, phone: null, address: null, city: null, country: null, taxId: null, paymentTerms: null, openingBalance: 0, outstandingBalance: 0, isActive: true, createdAt: new Date(), updatedAt: new Date() },
      items: itemsResult.rows.map(item => ({
        id: item.id,
        productId: item.product_id,
        product: { id: item.product_id || '', name: item.product_name || '', description: null, categoryId: null, brandId: null, unitId: null, purchasePrice: 0, sellingPrice: 0, minimumStock: 0, maximumStock: null, taxRate: 0, isActive: true, trackBatch: false, trackSerial: false, trackExpiry: false, reorderPoint: 0, category: null, brand: null, unit: { id: '', name: '', symbol: null, conversionFactor: 1, isActive: true, createdAt: new Date(), updatedAt: new Date() } },
        quantity: item.quantity,
        unitPrice: item.unit_price,
        discount: item.discount,
        tax: item.tax,
        totalAmount: item.total_amount,
        receivedQuantity: item.received_quantity,
        acceptedQuantity: item.accepted_quantity,
        batchNumber: item.batch_number,
        expiryDate: item.expiry_date,
        createdAt: item.created_at,
        updatedAt: item.updated_at,
      })),
      createdAt: po.created_at,
      updatedAt: po.updated_at,
    };
  },

  async create(data: PurchaseOrderFormValues, items: PurchaseItemFormValues[], actorUserId: string) {
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    if ((data.status as string) === "Received" || (data.status as string) === "PartiallyReceived") {
      throw new DatabaseError("Purchase order status cannot be manually set to Received or PartiallyReceived. Receiving status is derived from GRN postings.");
    }
    if (!Array.isArray(items) || items.length === 0) {
      throw new DatabaseError("At least one purchase item is required.");
    }
    for (const item of items) {
      if (!item.productId) throw new DatabaseError("Every item requires a product.");
      if (!(item.quantity > 0)) throw new DatabaseError("Item quantity must be positive.");
      if (!(item.unitPrice >= 0)) throw new DatabaseError("Item unit price is invalid.");
    }

    // Calculate totals (server-side, authoritative)
    let totalAmount = 0;
    for (const item of items) {
      const itemGross = item.quantity * item.unitPrice;
      const itemDiscount = Number(item.discount || 0);
      const itemTax = Number(item.tax || 0);
      totalAmount += itemGross - itemDiscount + itemTax;
    }
    const discount = Number(data.discount || 0);
    const tax = Number(data.tax || 0);
    const shippingCost = Number(data.shippingCost || 0);
    const grandTotal = totalAmount - discount + tax + shippingCost;

    try {
      return await withTransaction(async (client) => {
        // Verify referenced supplier exists
        const supplierCheck = await client.query('SELECT id FROM "Supplier" WHERE id = $1', [data.supplierId]);
        if (supplierCheck.rows.length === 0) {
          throw new DatabaseError("Selected supplier does not exist.");
        }

        // Verify referenced products exist
        const productIds = [...new Set(items.map((i) => i.productId))];
        const productCheck = await client.query('SELECT id FROM "Product" WHERE id = ANY($1::uuid[])', [productIds]);
        if (productCheck.rows.length !== productIds.length) {
          throw new DatabaseError("One or more selected products do not exist.");
        }

        const result = await client.query(
          `INSERT INTO "PurchaseOrder" (po_number, supplier_id, status, total_amount, discount, tax, shipping_cost, grand_total, receiving_status, received_at, expected_delivery_date, notes)
           VALUES ($1, $2, $3::purchase_order_status_enum, $4, $5, $6, $7, $8, $9, $10, $11, $12) RETURNING *`,
          [
            data.poNumber,
            data.supplierId,
            data.status,
            totalAmount,
            discount,
            tax,
            shippingCost,
            grandTotal,
            "None",
            null,
            data.expectedDeliveryDate,
            data.notes ?? null,
          ]
        );

        // Insert purchase items
        for (const item of items) {
          const itemTotal = item.quantity * item.unitPrice - Number(item.discount || 0) + Number(item.tax || 0);
          await client.query(
            `INSERT INTO "PurchaseItem" (purchase_order_id, product_id, quantity, unit_price, discount, tax, total_amount)
             VALUES ($1, $2, $3, $4, $5, $6, $7)`,
            [
              result.rows[0].id,
              item.productId,
              item.quantity,
              item.unitPrice,
              Number(item.discount || 0),
              Number(item.tax || 0),
              itemTotal,
            ]
          );
        }

        await writeAuditLog(client, {
          action: "CREATE",
          entityType: "PurchaseOrder",
          entityId: result.rows[0].id,
          userId: actorUserId,
          details: { poNumber: result.rows[0].po_number, supplierId: data.supplierId, status: result.rows[0].status, grandTotal },
        });

        return {
          id: result.rows[0].id,
          poNumber: result.rows[0].po_number,
          supplierId: result.rows[0].supplier_id,
          status: result.rows[0].status as PurchaseOrderStatus,
          totalAmount: result.rows[0].total_amount,
          discount: result.rows[0].discount,
          tax: result.rows[0].tax,
          shippingCost: result.rows[0].shipping_cost,
          grandTotal: result.rows[0].grand_total,
          receivingStatus: result.rows[0].receiving_status,
          expectedDeliveryDate: result.rows[0].expected_delivery_date,
          receivedAt: result.rows[0].received_at,
          notes: result.rows[0].notes,
          supplier: { id: result.rows[0].supplier_id || '', name: '', companyName: null, contactPerson: null, email: null, phone: null, address: null, city: null, country: null, taxId: null, paymentTerms: null, openingBalance: 0, outstandingBalance: 0, isActive: true, createdAt: new Date(), updatedAt: new Date() },
          items: items.map(item => ({
            id: '',
            productId: item.productId,
            product: { id: item.productId || '', name: '', description: null, categoryId: null, brandId: null, unitId: null, purchasePrice: 0, sellingPrice: 0, minimumStock: 0, maximumStock: null, taxRate: 0, isActive: true, trackBatch: false, trackSerial: false, trackExpiry: false, reorderPoint: 0, category: null, brand: null, unit: { id: '', name: '', symbol: null, conversionFactor: 1, isActive: true, createdAt: new Date(), updatedAt: new Date() } },
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            discount: item.discount,
            tax: item.tax,
            totalAmount: item.quantity * item.unitPrice - Number(item.discount || 0) + Number(item.tax || 0),
            receivedQuantity: 0,
            acceptedQuantity: 0,
            batchNumber: '',
            expiryDate: null,
          })),
          createdAt: result.rows[0].created_at,
          updatedAt: result.rows[0].updated_at,
        };
      });
    } catch (error: any) {
      throw mapDatabaseError(error);
    }
  },
  async update(id: string, data: Partial<PurchaseOrderFormValues> & { items?: PurchaseItemFormValues[] }, actorUserId?: string) {
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    try {
      return await withTransaction(async (client) => {
        const existing = await client.query('SELECT * FROM "PurchaseOrder" WHERE id = $1 FOR UPDATE', [id]);
        if (existing.rows.length === 0) return null;
        const current = existing.rows[0];
        if (current.status === "Received" || current.status === "Cancelled") {
          throw new DatabaseError(`Purchase order is ${current.status} and cannot be edited.`);
        }
        if (
          ((data.status as string) === "Received" || (data.status as string) === "PartiallyReceived") &&
          data.status !== current.status
        ) {
          throw new DatabaseError("Purchase order status cannot be manually set to Received or PartiallyReceived. Receiving status is derived from GRN postings.");
        }

        // Replace items when provided (draft orders only)
        if (data.items) {
          await client.query('DELETE FROM "PurchaseItem" WHERE purchase_order_id = $1', [id]);
          let totalAmount = 0;
          for (const item of data.items) {
            const itemTotal = item.quantity * item.unitPrice - Number(item.discount || 0) + Number(item.tax || 0);
            totalAmount += itemTotal;
            await client.query(
              `INSERT INTO "PurchaseItem" (purchase_order_id, product_id, quantity, unit_price, discount, tax, total_amount)
               VALUES ($1, $2, $3, $4, $5, $6, $7)`,
              [id, item.productId, item.quantity, item.unitPrice, Number(item.discount || 0), Number(item.tax || 0), itemTotal]
            );
          }
          const discount = data.discount !== undefined ? Number(data.discount) : Number(current.discount);
          const tax = data.tax !== undefined ? Number(data.tax) : Number(current.tax);
          const shippingCost = data.shippingCost !== undefined ? Number(data.shippingCost) : Number(current.shipping_cost);
          const grandTotal = totalAmount - discount + tax + shippingCost;
          await client.query(
            `UPDATE "PurchaseOrder" SET po_number = $1, supplier_id = $2, status = $3::purchase_order_status_enum, total_amount = $4, discount = $5, tax = $6, shipping_cost = $7, grand_total = $8, expected_delivery_date = $9, notes = $10, updated_at = NOW() WHERE id = $11`,
            [
              data.poNumber ?? current.po_number,
              data.supplierId ?? current.supplier_id,
              data.status ?? current.status,
              totalAmount,
              discount,
              tax,
              shippingCost,
              grandTotal,
              data.expectedDeliveryDate !== undefined ? data.expectedDeliveryDate : current.expected_delivery_date,
              data.notes !== undefined ? data.notes : current.notes,
              id,
            ]
          );
        } else {
          // Header-only update (status transitions allowed)
          if (data.status && !["Draft", "Pending", "Approved", "PartiallyReceived", "Received", "Cancelled"].includes(data.status)) {
            throw new DatabaseError("Invalid status.");
          }
          await client.query(
            `UPDATE "PurchaseOrder" SET status = $1::purchase_order_status_enum, expected_delivery_date = $2, notes = $3, updated_at = NOW() WHERE id = $4`,
            [
              data.status ?? current.status,
              data.expectedDeliveryDate !== undefined ? data.expectedDeliveryDate : current.expected_delivery_date,
              data.notes !== undefined ? data.notes : current.notes,
              id,
            ]
          );
        }

        await writeAuditLog(client, {
          action: "UPDATE",
          entityType: "PurchaseOrder",
          entityId: id,
          userId: actorUserId,
          details: { status: data.status ?? current.status, itemsReplaced: Boolean(data.items) },
        });

        return this.getById(id);
      });
    } catch (error: any) {
      throw mapDatabaseError(error);
    }
  },

  async delete(id: string, actorUserId: string): Promise<boolean> {
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    try {
      return await withTransaction(async (client) => {
        const existing = await client.query('SELECT status FROM "PurchaseOrder" WHERE id = $1 FOR UPDATE', [id]);
        if (existing.rows.length === 0) return false;
        const status = existing.rows[0].status as string;
        if (status !== "Draft" && status !== "Cancelled") {
          throw new DatabaseError(`Only Draft or Cancelled purchase orders can be deleted. This one is ${status}.`);
        }
        const result = await client.query('DELETE FROM "PurchaseOrder" WHERE id = $1', [id]);
        const deleted = (result.rowCount ?? 0) > 0;
        if (deleted) {
          await writeAuditLog(client, {
            action: "DELETE",
            entityType: "PurchaseOrder",
            entityId: id,
            userId: actorUserId,
            details: { previousStatus: status },
          });
        }
        return deleted;
      });
    } catch (error: any) {
      throw mapDatabaseError(error);
    }
  },
};

// ============ GOODS RECEIVED NOTE SERVICE ============

export const grnService = {
  async getAll(filters?: { 
    supplierId?: string; 
    warehouseId?: string; 
    status?: string; 
    poId?: string; 
  }) {
    let query = `
      SELECT grn.id, grn.grn_number, grn.purchase_order_id, grn.supplier_id, grn.warehouse_id, 
             grn.status, grn.received_date, grn.notes,
             s.name as supplier_name, w.name as warehouse_name, po.po_number as po_number
      FROM "GoodsReceivedNote" grn
      LEFT JOIN "Supplier" s ON grn.supplier_id = s.id
      LEFT JOIN "Warehouse" w ON grn.warehouse_id = w.id
      LEFT JOIN "PurchaseOrder" po ON po.id = grn.purchase_order_id
    `;
    const params: any[] = [];
    let paramCount = 0;
    
    if (filters?.supplierId) {
      paramCount++;
      query += ` WHERE grn.supplier_id = $${paramCount}`;
      params.push(filters.supplierId);
    }
    
    if (filters?.warehouseId) {
      if (paramCount === 0) {
        query += " WHERE";
        paramCount++;
      } else {
        query += " AND";
        paramCount++;
      }
      query += ` grn.warehouse_id = $${paramCount}`;
      params.push(filters.warehouseId);
    }
    
    if (filters?.status) {
      if (paramCount === 0) {
        query += " WHERE";
        paramCount++;
      } else {
        query += " AND";
        paramCount++;
      }
      query += ` grn.status = $${paramCount}`;
      params.push(filters.status);
    }
    
    if (filters?.poId) {
      if (paramCount === 0) {
        query += " WHERE";
        paramCount++;
      } else {
        query += " AND";
        paramCount++;
      }
      query += ` grn.purchase_order_id = $${paramCount}`;
      params.push(filters.poId);
    }
    
    query += " ORDER BY grn.received_date DESC";
    
    const result = await pool.query(query, params);
    return result.rows.map(row => ({
      id: row.id,
      grnNumber: row.grn_number,
      purchaseOrderId: row.purchase_order_id,
      poNumber: row.po_number ?? null,
      supplierId: row.supplier_id,
      warehouseId: row.warehouse_id,
      status: row.status as GRNStatus,
      receivedDate: row.received_date,
      notes: row.notes,
      supplier: { id: row.supplier_id || '', name: row.supplier_name || '', companyName: null, contactPerson: null, email: null, phone: null, address: null, city: null, country: null, taxId: null, paymentTerms: null, openingBalance: 0, outstandingBalance: 0, isActive: true, createdAt: new Date(), updatedAt: new Date() },
      warehouse: { id: row.warehouse_id || '', name: row.warehouse_name || '', code: null, address: null, contactPerson: null, phone: null, capacity: null, isActive: true, createdAt: new Date(), updatedAt: new Date() },
      items: [], // Will be fetched separately
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
  },

  async getById(id: string) {
    // Get GRN
    const grnResult = await pool.query(
      `SELECT grn.*, s.name as supplier_name, w.name as warehouse_name, po.po_number as po_number
       FROM "GoodsReceivedNote" grn
       LEFT JOIN "Supplier" s ON grn.supplier_id = s.id
       LEFT JOIN "Warehouse" w ON grn.warehouse_id = w.id
       LEFT JOIN "PurchaseOrder" po ON po.id = grn.purchase_order_id
       WHERE grn.id = $1`,
      [id]
    );
    if (grnResult.rows.length === 0) return null;
    
    const grn = grnResult.rows[0];
    
    // Get GRN items
    const itemsResult = await pool.query(
      `SELECT gi.*, p.name as product_name
       FROM "GoodsReceivedItem" gi
       LEFT JOIN "Product" p ON gi.product_id = p.id
       WHERE gi.grn_id = $1`,
      [id]
    );

    return {
      id: grn.id,
      grnNumber: grn.grn_number,
      purchaseOrderId: grn.purchase_order_id,
      poNumber: grn.po_number ?? null,
      supplierId: grn.supplier_id,
      warehouseId: grn.warehouse_id,
      status: grn.status as GRNStatus,
      receivedDate: grn.received_date,
      notes: grn.notes,
      supplier: { id: grn.supplier_id || '', name: grn.supplier_name || '', companyName: null, contactPerson: null, email: null, phone: null, address: null, city: null, country: null, taxId: null, paymentTerms: null, openingBalance: 0, outstandingBalance: 0, isActive: true, createdAt: new Date(), updatedAt: new Date() },
      warehouse: { id: grn.warehouse_id || '', name: grn.warehouse_name || '', code: null, address: null, contactPerson: null, phone: null, capacity: null, isActive: true, createdAt: new Date(), updatedAt: new Date() },
      items: itemsResult.rows.map(item => ({
        id: item.id,
        grnId: item.grn_id,
        productId: item.product_id,
        product: { id: item.product_id || '', name: item.product_name || '', description: null, categoryId: null, brandId: null, unitId: null, purchasePrice: 0, sellingPrice: 0, minimumStock: 0, maximumStock: null, taxRate: 0, isActive: true, trackBatch: false, trackSerial: false, trackExpiry: false, reorderPoint: 0, category: null, brand: null, unit: { id: '', name: '', symbol: null, conversionFactor: 1, isActive: true, createdAt: new Date(), updatedAt: new Date() } },
        quantity: item.quantity,
        receivedQuantity: item.received_quantity,
        acceptedQuantity: item.accepted_quantity,
        batchNumber: item.batch_number,
        expiryDate: item.expiry_date,
        unitPrice: item.unit_price,
        totalAmount: item.total_amount,
        damagedQuantity: item.damaged_quantity,
      })),
      createdAt: grn.created_at,
      updatedAt: grn.updated_at,
    };
  },
  
  async create(data: GRNFormValues, items: GRNItemFormValues[], actorUserId: string) {
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    if (!Array.isArray(items) || items.length === 0) {
      throw new DatabaseError("At least one received item is required.");
    }
    for (const item of items) {
      if (!item.productId) throw new DatabaseError("Every item requires a product.");
      const qty = Number(item.quantity);
      if (!(qty > 0)) throw new DatabaseError("Received quantity must be positive.");
    }

    try {
      return await withTransaction(async (client) => {
        // Validate supplier & warehouse
        const supplierCheck = await client.query('SELECT id FROM "Supplier" WHERE id = $1', [data.supplierId]);
        if (supplierCheck.rows.length === 0) throw new DatabaseError("Selected supplier does not exist.");
        const warehouseCheck = await client.query('SELECT id FROM "Warehouse" WHERE id = $1', [data.warehouseId]);
        if (warehouseCheck.rows.length === 0) throw new DatabaseError("Selected warehouse does not exist.");

        // Validate products exist
        const productIds = [...new Set(items.map((i) => i.productId))];
        const productCheck = await client.query('SELECT id FROM "Product" WHERE id = ANY($1::uuid[])', [productIds]);
        if (productCheck.rows.length !== productIds.length) {
          throw new DatabaseError("One or more selected products do not exist.");
        }

        // Optional purchase order linkage + over-receipt protection
        let poId: string | null = data.purchaseOrderId ?? null;
        if (poId) {
          const poResult = await client.query(
            'SELECT id, po_number, status FROM "PurchaseOrder" WHERE id = $1 FOR UPDATE',
            [poId]
          );
          if (poResult.rows.length === 0) throw new DatabaseError("Selected purchase order does not exist.");
          const po = poResult.rows[0];
          if (po.status === "Cancelled" || po.status === "Received") {
            throw new DatabaseError(`Purchase order ${po.po_number} is ${po.status} and cannot receive goods.`);
          }

          const orderedResult = await client.query(
            'SELECT product_id, quantity FROM "PurchaseItem" WHERE purchase_order_id = $1',
            [poId]
          );
          const orderedByProduct = new Map<string, number>(
            orderedResult.rows.map((r) => [r.product_id, Number(r.quantity)])
          );
          const receivedResult = await client.query(
            `SELECT gri.product_id, COALESCE(SUM(gri.received_quantity), 0) AS received
             FROM "GoodsReceivedItem" gri
             JOIN "GoodsReceivedNote" grn ON grn.id = gri.grn_id
             WHERE grn.purchase_order_id = $1
             GROUP BY gri.product_id`,
            [poId]
          );
          const receivedByProduct = new Map<string, number>(
            receivedResult.rows.map((r) => [r.product_id, Number(r.received)])
          );

          for (const item of items) {
            const ordered = orderedByProduct.get(item.productId);
            if (ordered === undefined) {
              throw new DatabaseError(`Product ${item.productId} is not part of purchase order ${po.po_number}.`);
            }
            const alreadyReceived = receivedByProduct.get(item.productId) ?? 0;
            const remaining = ordered - alreadyReceived;
            if (Number(item.receivedQuantity || item.quantity) > remaining) {
              throw new DatabaseError(
                `Over-receipt for product ${item.productId}. Ordered: ${ordered}, already received: ${alreadyReceived}, remaining: ${remaining}.`
              );
            }
          }
        }

        const result = await client.query(
          `INSERT INTO "GoodsReceivedNote" (grn_number, purchase_order_id, supplier_id, warehouse_id, status, received_date, notes)
           VALUES ($1, $2, $3, $4, $5::grn_status_enum, NOW(), $6) RETURNING *`,
          [
            data.grnNumber,
            data.purchaseOrderId,
            data.supplierId,
            data.warehouseId,
            data.status,
            data.notes,
          ]
        );
        const grn = result.rows[0];

        // Insert GRN items
        for (const item of items) {
          const receivedQty = Number(item.receivedQuantity || item.quantity);
          const acceptedQty = Number(item.acceptedQuantity || receivedQty);
          const damagedQty = Number(item.damagedQuantity || 0);
          const total = Number(item.unitPrice) * receivedQty;
          await client.query(
            `INSERT INTO "GoodsReceivedItem" (grn_id, product_id, purchase_item_id, quantity, received_quantity, accepted_quantity, batch_number, expiry_date, unit_price, total_amount, damaged_quantity)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
            [
              grn.id,
              item.productId,
              (item as any).purchaseItemId ?? null,
              item.quantity,
              receivedQty,
              acceptedQty,
              item.batchNumber ?? null,
              item.expiryDate ?? null,
              item.unitPrice,
              total,
              damagedQty,
            ]
          );
        }

        // Update stock balance + movements via stock engine (H-02: no direct StockBalance bypass).
        for (const item of items) {
          const acceptedQty = Number(item.acceptedQuantity || item.receivedQuantity || item.quantity);
          const damagedQty = Number(item.damagedQuantity || 0);
          if (acceptedQty <= 0 && damagedQty <= 0) continue;

          const before = await getValidatedStockBalance(client, data.warehouseId, item.productId);
          const movement =
            acceptedQty > 0
              ? {
                  transactionType: "STOCK_IN",
                  quantity: acceptedQty,
                  previousStock: before.totalStock,
                  newStock: before.totalStock + acceptedQty + damagedQty,
                  referenceId: grn.id,
                  referenceType: "GRN",
                  userId: actorUserId,
                }
              : undefined;

          await applyGrnReceipt(
            client,
            {
              warehouseId: data.warehouseId,
              productId: item.productId,
              acceptedQuantity: Math.max(0, acceptedQty),
              damagedQuantity: Math.max(0, damagedQty),
            },
            movement
          );
        }

        // Update purchase order progress (received quantities + status)
        if (poId) {
          for (const item of items) {
            const receivedQty = Number(item.receivedQuantity || item.quantity);
            const acceptedQty = Number(item.acceptedQuantity || receivedQty);
            await client.query(
              `UPDATE "PurchaseItem"
               SET received_quantity = COALESCE(received_quantity, 0) + $1,
                   accepted_quantity = COALESCE(accepted_quantity, 0) + $2
               WHERE purchase_order_id = $3 AND product_id = $4`,
              [receivedQty, acceptedQty, poId, item.productId]
            );
          }
          const progress = await client.query(
            `SELECT COALESCE(SUM(quantity), 0) AS ordered, COALESCE(SUM(COALESCE(received_quantity, 0)), 0) AS received
             FROM "PurchaseItem" WHERE purchase_order_id = $1`,
            [poId]
          );
          const ordered = Number(progress.rows[0].ordered);
          const received = Number(progress.rows[0].received);
          const newStatus = received <= 0 ? "Pending" : received >= ordered ? "Received" : "PartiallyReceived";
          const receivingStatus = received <= 0 ? "None" : received >= ordered ? "Complete" : "Partial";
          await client.query(
            'UPDATE "PurchaseOrder" SET status = $1::purchase_order_status_enum, receiving_status = $2, received_at = CASE WHEN $1 = \'Received\' THEN NOW() ELSE received_at END, updated_at = NOW() WHERE id = $3',
            [newStatus, receivingStatus, poId]
          );
        }

        await writeAuditLog(client, {
          action: "CREATE",
          entityType: "GoodsReceivedNote",
          entityId: grn.id,
          userId: actorUserId,
          details: {
            grnNumber: grn.grn_number,
            purchaseOrderId: data.purchaseOrderId ?? null,
            warehouseId: data.warehouseId,
            itemCount: items.length,
          },
        });

        return {
          id: grn.id,
          grnNumber: grn.grn_number,
          purchaseOrderId: grn.purchase_order_id,
          supplierId: grn.supplier_id,
          warehouseId: grn.warehouse_id,
          status: grn.status as GRNStatus,
          receivedDate: grn.received_date,
          notes: grn.notes,
          supplier: { id: grn.supplier_id || '', name: '', companyName: null, contactPerson: null, email: null, phone: null, address: null, city: null, country: null, taxId: null, paymentTerms: null, openingBalance: 0, outstandingBalance: 0, isActive: true, createdAt: new Date(), updatedAt: new Date() },
          warehouse: { id: grn.warehouse_id || '', name: '', code: null, address: null, contactPerson: null, phone: null, capacity: null, isActive: true, createdAt: new Date(), updatedAt: new Date() },
          items: items.map(item => ({
            id: '',
            grnId: grn.id,
            productId: item.productId,
            product: { id: item.productId || '', name: '', description: null, categoryId: null, brandId: null, unitId: null, purchasePrice: 0, sellingPrice: 0, minimumStock: 0, maximumStock: null, taxRate: 0, isActive: true, trackBatch: false, trackSerial: false, trackExpiry: false, reorderPoint: 0, category: null, brand: null, unit: { id: '', name: '', symbol: null, conversionFactor: 1, isActive: true, createdAt: new Date(), updatedAt: new Date() } },
            quantity: item.quantity,
            receivedQuantity: Number(item.receivedQuantity || item.quantity),
            acceptedQuantity: Number(item.acceptedQuantity || item.receivedQuantity || item.quantity),
            batchNumber: item.batchNumber ?? '',
            expiryDate: item.expiryDate ?? null,
            unitPrice: item.unitPrice,
            totalAmount: item.quantity * item.unitPrice,
            damagedQuantity: Number(item.damagedQuantity || 0),
          })),
          createdAt: grn.created_at,
          updatedAt: grn.updated_at,
        };
      });
    } catch (error: any) {
      throw mapDatabaseError(error);
    }
  },

  async updateStockBalance(warehouseId: string, productId: string, quantity: number, type: string, actorUserId?: string) {
    // Kept for backward compatibility; delegates to the transactional-aware logic.
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    return withTransaction(async (client) => {
      const { previousStock, newStock } = await upsertStockBalance(client, warehouseId, productId, Number(quantity));
      await insertStockMovement(client, {
        productId,
        warehouseId,
        transactionType: (type === "STOCK_IN" || type === "STOCK_OUT" || type === "ADJUSTMENT" || type === "TRANSFER_IN" || type === "TRANSFER_OUT") ? type : "ADJUSTMENT",
        quantity: Math.abs(Number(quantity)),
        previousStock,
        newStock,
        referenceId: null,
        referenceType: "ADJUSTMENT",
        userId: actorUserId,
      });
    });
  },
  async delete(id: string, actorUserId: string): Promise<boolean> {
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    try {
      return await withTransaction(async (client) => {
        const grnResult = await client.query('SELECT * FROM "GoodsReceivedNote" WHERE id = $1 FOR UPDATE', [id]);
        if (grnResult.rows.length === 0) return false;
        const grn = grnResult.rows[0];

        const itemsResult = await client.query(
          'SELECT product_id, accepted_quantity, received_quantity, quantity, damaged_quantity FROM "GoodsReceivedItem" WHERE grn_id = $1',
          [id]
        );

        // Reverse the stock this GRN credited
        for (const item of itemsResult.rows) {
          const acceptedQty = Number(item.accepted_quantity ?? item.received_quantity ?? item.quantity);
          const damagedQty = Number(item.damaged_quantity || 0);
          if (acceptedQty > 0) {
            const rev = await upsertStockBalance(client, grn.warehouse_id, item.product_id, -acceptedQty);
            await insertStockMovement(client, {
              productId: item.product_id,
              warehouseId: grn.warehouse_id,
              transactionType: "STOCK_OUT",
              quantity: acceptedQty,
              previousStock: rev.previousStock,
              newStock: rev.newStock,
              referenceId: grn.id,
              referenceType: "GRN_DELETE",
              userId: actorUserId,
            });
          }
          if (damagedQty > 0) {
            // H-02: reverse damaged receipt via engine (no silent clamp, invariant recalculated).
            await applyStockMutation(
              client,
              {
                warehouseId: grn.warehouse_id,
                productId: item.product_id,
                deltaTotalStock: -damagedQty,
                deltaDamagedStock: -damagedQty,
              }
            );
          }
        }

        // Roll back purchase order progress if this was linked to one
        if (grn.purchase_order_id) {
          for (const item of itemsResult.rows) {
            const receivedQty = Number(item.received_quantity ?? item.quantity);
            const acceptedQty = Number(item.accepted_quantity ?? receivedQty);
            await client.query(
              `UPDATE "PurchaseItem"
               SET received_quantity = GREATEST(COALESCE(received_quantity, 0) - $1, 0),
                   accepted_quantity = GREATEST(COALESCE(accepted_quantity, 0) - $2, 0)
               WHERE purchase_order_id = $3 AND product_id = $4`,
              [receivedQty, acceptedQty, grn.purchase_order_id, item.product_id]
            );
          }
          const progress = await client.query(
            `SELECT COALESCE(SUM(quantity), 0) AS ordered, COALESCE(SUM(COALESCE(received_quantity, 0)), 0) AS received
             FROM "PurchaseItem" WHERE purchase_order_id = $1`,
            [grn.purchase_order_id]
          );
          const ordered = Number(progress.rows[0].ordered);
          const received = Number(progress.rows[0].received);
          const newStatus = received <= 0 ? "Approved" : received >= ordered ? "Received" : "PartiallyReceived";
          const receivingStatus = received <= 0 ? "None" : received >= ordered ? "Complete" : "Partial";
          await client.query(
            'UPDATE "PurchaseOrder" SET status = $1::purchase_order_status_enum, receiving_status = $2, received_at = CASE WHEN $1 = \'Received\' THEN NOW() ELSE NULL END, updated_at = NOW() WHERE id = $3',
            [newStatus, receivingStatus, grn.purchase_order_id]
          );
        }

        const result = await client.query('DELETE FROM "GoodsReceivedNote" WHERE id = $1', [id]);
        const deleted = (result.rowCount ?? 0) > 0;
        if (deleted) {
          await writeAuditLog(client, {
            action: "DELETE",
            entityType: "GoodsReceivedNote",
            entityId: id,
            userId: actorUserId,
            details: { grnNumber: grn.grn_number, purchaseOrderId: grn.purchase_order_id ?? null },
          });
        }
        return deleted;
      });
    } catch (error: any) {
      throw mapDatabaseError(error);
    }
  },

  async updateNotes(id: string, notes: string | null, actorUserId: string) {
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    return await withTransaction(async (client) => {
      const result = await client.query(
        'UPDATE "GoodsReceivedNote" SET notes = $1, updated_at = NOW() WHERE id = $2 RETURNING id, grn_number',
        [notes, id]
      );
      if (result.rows.length === 0) return null;
      await writeAuditLog(client, {
        action: "UPDATE",
        entityType: "GoodsReceivedNote",
        entityId: id,
        userId: actorUserId,
        details: { grnNumber: result.rows[0].grn_number, notesUpdated: true },
      });
      return this.getById(id);
    });
  },
};

// ============ STOCK TRANSFER SERVICE ============

export const stockTransferService = {
  async getAll(filters?: {
    status?: string;
    sourceWarehouseId?: string;
    destinationWarehouseId?: string;
  }) {
    let query = `
      SELECT st.id, st.transfer_number, st.source_warehouse_id, st.destination_warehouse_id,
             st.status, st.transfer_date, st.expected_delivery_date, st.actual_delivery_date, st.notes,
             st.approved_at, st.approved_by, st.dispatched_at, st.dispatched_by,
             st.received_completed_at, st.received_completed_by, st.cancelled_at, st.cancelled_by,
             st.rejected_at, st.rejected_by, st.legacy_reconciliation_required, st.legacy_reconciliation_note,
             st.created_at, st.updated_at,
             sw.name as source_name, dw.name as destination_name
      FROM "StockTransfer" st
      LEFT JOIN "Warehouse" sw ON st.source_warehouse_id = sw.id
      LEFT JOIN "Warehouse" dw ON st.destination_warehouse_id = dw.id
    `;
    const params: any[] = [];
    let paramCount = 0;
    const addWhere = (clause: string, value: any) => {
      paramCount++;
      query += (paramCount === 1 ? " WHERE " : " AND ") + clause.replace("$n", `$${paramCount}`);
      params.push(value);
    };
    if (filters?.status) addWhere("st.status = $n", filters.status);
    if (filters?.sourceWarehouseId) addWhere("st.source_warehouse_id = $n", filters.sourceWarehouseId);
    if (filters?.destinationWarehouseId) addWhere("st.destination_warehouse_id = $n", filters.destinationWarehouseId);
    query += " ORDER BY st.transfer_date DESC";

    const result = await pool.query(query, params);
    const ids = result.rows.map((r: any) => r.id);
    let itemsByTransfer = new Map<string, any[]>();
    if (ids.length > 0) {
      const itemsRes = await pool.query(
        `SELECT ti.id, ti.transfer_id, ti.product_id, ti.quantity, ti.quantity_transferred,
                COALESCE(ti.dispatched_quantity, 0) as dispatched_quantity,
                COALESCE(ti.received_quantity, 0) as received_quantity,
                COALESCE(ti.returned_quantity, 0) as returned_quantity,
                ti.unit_price, ti.total_amount,
                p.name as product_name, p.sku as product_sku
         FROM "StockTransferItem" ti
         LEFT JOIN "Product" p ON p.id = ti.product_id
         WHERE ti.transfer_id = ANY($1::uuid[])`,
        [ids]
      );
      for (const item of itemsRes.rows) {
        const arr = itemsByTransfer.get(item.transfer_id) || [];
        arr.push(this._mapItem(item));
        itemsByTransfer.set(item.transfer_id, arr);
      }
    }
    return result.rows.map((row: any) => this._mapTransfer(row, itemsByTransfer.get(row.id) || []));
  },

  _mapItem(item: any) {
    const dispatched = Number(item.dispatched_quantity ?? item.quantity_transferred ?? 0);
    const received = Number(item.received_quantity ?? 0);
    const returned = Number(item.returned_quantity ?? 0);
    const inTransit = Math.max(0, dispatched - received - returned);
    return {
      id: item.id,
      transferId: item.transfer_id,
      productId: item.product_id,
      quantity: Number(item.quantity ?? 0),
      quantityTransferred: Number(item.quantity_transferred ?? 0),
      dispatchedQuantity: dispatched,
      receivedQuantity: received,
      returnedQuantity: returned,
      inTransitQuantity: inTransit,
      unitPrice: Number(item.unit_price ?? 0),
      totalAmount: Number(item.total_amount ?? 0),
      product: {
        id: item.product_id || "",
        name: item.product_name || "",
        sku: item.product_sku || "",
        description: null, categoryId: null, brandId: null, unitId: null,
        purchasePrice: 0, sellingPrice: Number(item.unit_price ?? 0),
        minimumStock: 0, maximumStock: null, taxRate: 0,
        isActive: true, trackBatch: false, trackSerial: false, trackExpiry: false,
        reorderPoint: 0, category: null, brand: null,
        unit: { id: "", name: "", symbol: null, conversionFactor: 1, isActive: true, createdAt: new Date(), updatedAt: new Date() },
      },
    };
  },

  _mapTransfer(row: any, items: any[] = []) {
    return {
      id: row.id,
      transferNumber: row.transfer_number,
      sourceWarehouseId: row.source_warehouse_id,
      destinationWarehouseId: row.destination_warehouse_id,
      status: row.status as TransferStatus,
      transferDate: row.transfer_date,
      expectedDeliveryDate: row.expected_delivery_date,
      actualDeliveryDate: row.actual_delivery_date,
      notes: row.notes,
      approvedAt: row.approved_at ?? null,
      approvedBy: row.approved_by ?? null,
      dispatchedAt: row.dispatched_at ?? null,
      dispatchedBy: row.dispatched_by ?? null,
      receivedCompletedAt: row.received_completed_at ?? null,
      receivedCompletedBy: row.received_completed_by ?? null,
      cancelledAt: row.cancelled_at ?? null,
      cancelledBy: row.cancelled_by ?? null,
      rejectedAt: row.rejected_at ?? null,
      rejectedBy: row.rejected_by ?? null,
      legacyReconciliationRequired: Boolean(row.legacy_reconciliation_required),
      legacyReconciliationNote: row.legacy_reconciliation_note ?? null,
      sourceWarehouse: { id: row.source_warehouse_id || "", name: row.source_name || "", code: null, address: null, contactPerson: null, phone: null, capacity: null, isActive: true, createdAt: new Date(), updatedAt: new Date() },
      destinationWarehouse: { id: row.destination_warehouse_id || "", name: row.destination_name || "", code: null, address: null, contactPerson: null, phone: null, capacity: null, isActive: true, createdAt: new Date(), updatedAt: new Date() },
      items,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  },

  _assertNotLegacyBlocked(transfer: any) {
    if (transfer.legacy_reconciliation_required) {
      throw new DatabaseError(
        "This legacy transfer requires manual reconciliation and cannot participate in dispatch/receive/return lifecycle transitions."
      );
    }
  },

  async create(data: StockTransferFormValues, items: StockTransferItemFormValues[], actorUserId: string) {
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    if (!Array.isArray(items) || items.length === 0) {
      throw new DatabaseError("At least one transfer item is required.");
    }
    if (data.sourceWarehouseId === data.destinationWarehouseId) {
      throw new DatabaseError("Source and destination warehouse must be different.");
    }

    try {
      return await withTransaction(async (client) => {
        const whCheck = await client.query('SELECT id FROM "Warehouse" WHERE id = ANY($1::uuid[])', [
          [data.sourceWarehouseId, data.destinationWarehouseId],
        ]);
        if (whCheck.rows.length !== 2) {
          throw new DatabaseError("Source or destination warehouse does not exist.");
        }

        const productIds = [...new Set(items.map((i) => i.productId))];
        const productCheck = await client.query('SELECT id, selling_price FROM "Product" WHERE id = ANY($1::uuid[])', [productIds]);
        if (productCheck.rows.length !== productIds.length) {
          throw new DatabaseError("One or more selected products do not exist.");
        }

        for (const item of items) {
          if (!(Number(item.quantity) > 0)) throw new DatabaseError("Transfer quantity must be positive.");
        }

        // Server controls initial status (Draft/Pending only). No physical stock movement on create.
        const initialStatus = data.status === "Pending" ? "Pending" : "Draft";
        const unitPriceByProduct = new Map<string, number>(productCheck.rows.map((r: any) => [r.id, Number(r.selling_price)]));

        const result = await client.query(
          `INSERT INTO "StockTransfer" (transfer_number, source_warehouse_id, destination_warehouse_id, status, transfer_date, expected_delivery_date, actual_delivery_date, notes)
           VALUES ($1, $2, $3, $4, NOW(), $5, NULL, $6) RETURNING *`,
          [data.transferNumber, data.sourceWarehouseId, data.destinationWarehouseId, initialStatus, data.expectedDeliveryDate ?? null, data.notes ?? null]
        );
        const transfer = result.rows[0];

        for (const item of items) {
          const unitPrice = unitPriceByProduct.get(item.productId) ?? Number(item.unitPrice || 0);
          await client.query(
            `INSERT INTO "StockTransferItem" (transfer_id, product_id, quantity, quantity_transferred, dispatched_quantity, received_quantity, returned_quantity, unit_price, total_amount)
             VALUES ($1, $2, $3, 0, 0, 0, 0, $4, $5)`,
            [transfer.id, item.productId, item.quantity, unitPrice, Number(item.quantity) * unitPrice]
          );
        }

        await writeAuditLog(client, {
          action: "CREATE",
          entityType: "StockTransfer",
          entityId: transfer.id,
          userId: actorUserId,
          details: {
            transferNumber: transfer.transfer_number,
            sourceWarehouseId: data.sourceWarehouseId,
            destinationWarehouseId: data.destinationWarehouseId,
            itemCount: items.length,
            status: initialStatus,
            stockMoved: false,
          },
        });

        return await this.getById(transfer.id, client);
      });
    } catch (error: any) {
      throw mapDatabaseError(error);
    }
  },

  async getById(id: string, client?: any) {
    const db = client || pool;
    const result = await db.query(
      `SELECT st.id, st.transfer_number, st.source_warehouse_id, st.destination_warehouse_id,
              st.status, st.transfer_date, st.expected_delivery_date, st.actual_delivery_date, st.notes,
              st.approved_at, st.approved_by, st.dispatched_at, st.dispatched_by,
              st.received_completed_at, st.received_completed_by, st.cancelled_at, st.cancelled_by,
              st.rejected_at, st.rejected_by, st.legacy_reconciliation_required, st.legacy_reconciliation_note,
              st.created_at, st.updated_at,
              sw.name as source_name, dw.name as destination_name
       FROM "StockTransfer" st
       LEFT JOIN "Warehouse" sw ON st.source_warehouse_id = sw.id
       LEFT JOIN "Warehouse" dw ON st.destination_warehouse_id = dw.id
       WHERE st.id = $1`,
      [id]
    );
    if (result.rows.length === 0) return null;
    const itemsResult = await db.query(
      `SELECT ti.id, ti.transfer_id, ti.product_id, ti.quantity, ti.quantity_transferred,
              COALESCE(ti.dispatched_quantity, 0) as dispatched_quantity,
              COALESCE(ti.received_quantity, 0) as received_quantity,
              COALESCE(ti.returned_quantity, 0) as returned_quantity,
              ti.unit_price, ti.total_amount,
              p.name as product_name, p.sku as product_sku
       FROM "StockTransferItem" ti
       LEFT JOIN "Product" p ON p.id = ti.product_id
       WHERE ti.transfer_id = $1
       ORDER BY p.name`,
      [id]
    );
    const transfer = this._mapTransfer(result.rows[0], itemsResult.rows.map((r: any) => this._mapItem(r)));
    const movements = await db.query(
      `SELECT id, transfer_id, transfer_item_id, product_id, source_warehouse_id, destination_warehouse_id,
              movement_type, quantity, reason, reference_id, reference_type, actor_user_id, occurred_at, created_at
       FROM "StockTransferMovement"
       WHERE transfer_id = $1
       ORDER BY occurred_at ASC, created_at ASC`,
      [id]
    ).catch(() => ({ rows: [] }));
    (transfer as any).movements = movements.rows.map((m: any) => ({
      id: m.id,
      transferId: m.transfer_id,
      transferItemId: m.transfer_item_id,
      productId: m.product_id,
      sourceWarehouseId: m.source_warehouse_id,
      destinationWarehouseId: m.destination_warehouse_id,
      movementType: m.movement_type,
      quantity: Number(m.quantity),
      reason: m.reason ?? null,
      referenceId: m.reference_id ?? null,
      referenceType: m.reference_type ?? null,
      actorUserId: m.actor_user_id,
      occurredAt: m.occurred_at,
      createdAt: m.created_at,
    }));
    return transfer;
  },

  async getMovements(id: string) {
    const transfer = await this.getById(id);
    if (!transfer) return null;
    return (transfer as any).movements || [];
  },

  async approve(id: string, actorUserId: string, reason?: string | null) {
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    return withTransaction(async (client) => {
      const trRes = await client.query('SELECT * FROM "StockTransfer" WHERE id = $1 FOR UPDATE', [id]);
      if (trRes.rows.length === 0) return null;
      const tr = trRes.rows[0];
      this._assertNotLegacyBlocked(tr);
      if (!["Draft", "Pending"].includes(tr.status)) {
        throw new DatabaseError(`Cannot approve transfer from status ${tr.status}.`);
      }
      await client.query(
        `UPDATE "StockTransfer"
         SET status = 'Approved', approved_at = NOW(), approved_by = $2, rejected_at = NULL, rejected_by = NULL, notes = COALESCE($3, notes), updated_at = NOW()
         WHERE id = $1`,
        [id, actorUserId, reason ?? null]
      );
      await writeAuditLog(client, {
        action: "APPROVE", entityType: "StockTransfer", entityId: id, userId: actorUserId,
        details: { previousStatus: tr.status, status: "Approved", reason: reason ?? null, stockMoved: false },
      });
      return this.getById(id, client);
    });
  },

  async cancel(id: string, actorUserId: string, reason: string) {
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    if (!String(reason || "").trim()) throw new DatabaseError("Cancel/reject reason is required.");
    return withTransaction(async (client) => {
      const trRes = await client.query('SELECT * FROM "StockTransfer" WHERE id = $1 FOR UPDATE', [id]);
      if (trRes.rows.length === 0) return null;
      const tr = trRes.rows[0];
      this._assertNotLegacyBlocked(tr);
      if (["Received", "Cancelled", "Rejected"].includes(tr.status)) {
        throw new DatabaseError(`Cannot cancel/reject transfer from status ${tr.status}.`);
      }
      // Cancellation alone must never restore stock. Block if any in-transit quantity exists.
      const inTransitRes = await client.query(
        `SELECT COALESCE(SUM(GREATEST(COALESCE(dispatched_quantity,0)-COALESCE(received_quantity,0)-COALESCE(returned_quantity,0),0)),0) as in_transit
         FROM "StockTransferItem" WHERE transfer_id = $1`,
        [id]
      );
      const inTransit = Number(inTransitRes.rows[0]?.in_transit ?? 0);
      if (inTransit > 1e-9) {
        throw new DatabaseError("Transfer has in-transit quantity. Confirm physical return before cancelling; cancellation alone cannot restore stock.");
      }
      const nextStatus = tr.status === "Pending" ? "Rejected" : "Cancelled";
      await client.query(
        `UPDATE "StockTransfer"
         SET status = $2,
             cancelled_at = CASE WHEN $2 = 'Cancelled' THEN NOW() ELSE cancelled_at END,
             cancelled_by = CASE WHEN $2 = 'Cancelled' THEN $3 ELSE cancelled_by END,
             rejected_at = CASE WHEN $2 = 'Rejected' THEN NOW() ELSE rejected_at END,
             rejected_by = CASE WHEN $2 = 'Rejected' THEN $3 ELSE rejected_by END,
             notes = COALESCE($4, notes),
             updated_at = NOW()
         WHERE id = $1`,
        [id, nextStatus, actorUserId, reason]
      );
      await writeAuditLog(client, {
        action: nextStatus === "Rejected" ? "REJECT" : "CANCEL",
        entityType: "StockTransfer", entityId: id, userId: actorUserId,
        details: { previousStatus: tr.status, status: nextStatus, reason, stockMoved: false },
      });
      return this.getById(id, client);
    });
  },

  async dispatch(id: string, items: Array<{ transferItemId?: string; productId?: string; quantity: number }>, actorUserId: string, reason?: string | null) {
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    if (!Array.isArray(items) || items.length === 0) throw new DatabaseError("At least one dispatch item is required.");
    return withTransaction(async (client) => {
      const trRes = await client.query('SELECT * FROM "StockTransfer" WHERE id = $1 FOR UPDATE', [id]);
      if (trRes.rows.length === 0) return null;
      const tr = trRes.rows[0];
      this._assertNotLegacyBlocked(tr);
      if (!["Approved", "InTransit", "PartiallyReceived"].includes(tr.status)) {
        throw new DatabaseError(`Cannot dispatch transfer from status ${tr.status}. Only Approved/InTransit/PartiallyReceived transfers can be dispatched.`);
      }

      const itemRes = await client.query('SELECT * FROM "StockTransferItem" WHERE transfer_id = $1 FOR UPDATE', [id]);
      const byId = new Map(itemRes.rows.map((r: any) => [r.id, r]));
      const byProduct = new Map(itemRes.rows.map((r: any) => [r.product_id, r]));

      // Deterministic lock ordering for StockBalance rows: (warehouseId, productId)
      const reqs = items.map((it) => {
        const row = (it.transferItemId ? byId.get(it.transferItemId) : null) || (it.productId ? byProduct.get(it.productId) : null);
        if (!row) throw new DatabaseError("Transfer item not found for dispatch.");
        const qty = Number(it.quantity);
        if (!(qty > 0)) throw new DatabaseError("Dispatch quantity must be positive.");
        return { row, qty };
      }).sort((a, b) => String(a.row.product_id).localeCompare(String(b.row.product_id)));

      for (const { row, qty } of reqs) {
        const requested = Number(row.quantity ?? 0);
        const dispatched = Number(row.dispatched_quantity ?? 0);
        const received = Number(row.received_quantity ?? 0);
        const returned = Number(row.returned_quantity ?? 0);
        if (dispatched + qty - 1e-9 > requested) {
          throw new DatabaseError(`Dispatch quantity exceeds requested quantity for product ${row.product_id}. Requested: ${requested}, already dispatched: ${dispatched}, requested dispatch: ${qty}.`);
        }
        if (received + returned - 1e-9 > dispatched + qty) {
          throw new DatabaseError("Invalid transfer counters: received+returned cannot exceed dispatched.");
        }

        // Validate source availability via Stock Engine locked read (single read; engine re-validates under lock on mutation)
        const before = await getValidatedStockBalance(client, tr.source_warehouse_id, row.product_id);
        if (before.availableStock < qty - 1e-9) {
          throw new DatabaseError(`Insufficient source stock for product ${row.product_id}. Available: ${before.availableStock}, requested dispatch: ${qty}.`);
        }
        await applyPhysicalStockDelta(
          client,
          { warehouseId: tr.source_warehouse_id, productId: row.product_id, delta: -qty },
          {
            transactionType: "TRANSFER_OUT",
            quantity: qty,
            previousStock: before.totalStock,
            newStock: before.totalStock - qty,
            referenceId: tr.id,
            referenceType: "STOCK_TRANSFER_DISPATCH",
            userId: actorUserId,
          }
        );

        await client.query(
          `UPDATE "StockTransferItem"
           SET dispatched_quantity = COALESCE(dispatched_quantity,0) + $2, quantity_transferred = COALESCE(dispatched_quantity,0) + $2, updated_at = NOW()
           WHERE id = $1`,
          [row.id, qty]
        );
        await client.query(
          `INSERT INTO "StockTransferMovement" (transfer_id, transfer_item_id, product_id, source_warehouse_id, destination_warehouse_id, movement_type, quantity, reason, reference_id, reference_type, actor_user_id)
           VALUES ($1,$2,$3,$4,$5,'DISPATCH',$6,$7,$8,'STOCK_TRANSFER_DISPATCH',$9)`,
          [tr.id, row.id, row.product_id, tr.source_warehouse_id, tr.destination_warehouse_id, qty, reason ?? null, tr.id, actorUserId]
        );
      }

      const totals = await client.query(
        `SELECT
            COALESCE(SUM(quantity),0) as requested,
            COALESCE(SUM(dispatched_quantity),0) as dispatched,
            COALESCE(SUM(received_quantity),0) as received,
            COALESCE(SUM(returned_quantity),0) as returned
         FROM "StockTransferItem" WHERE transfer_id = $1`,
        [id]
      );
      const t = totals.rows[0];
      const inTransit = Math.max(0, Number(t.dispatched) - Number(t.received) - Number(t.returned));
      const nextStatus = inTransit > 1e-9 ? (Number(t.received) > 1e-9 ? "PartiallyReceived" : "InTransit") : (Number(t.received) + 1e-9 >= Number(t.dispatched) && Number(t.dispatched) > 0 ? "Received" : "Approved");
      await client.query(
        `UPDATE "StockTransfer" SET status = $2, dispatched_at = COALESCE(dispatched_at, NOW()), dispatched_by = COALESCE(dispatched_by, $3), updated_at = NOW() WHERE id = $1`,
        [id, nextStatus, actorUserId]
      );
      await writeAuditLog(client, {
        action: "DISPATCH", entityType: "StockTransfer", entityId: id, userId: actorUserId,
        details: { previousStatus: tr.status, status: nextStatus, items: reqs.map(({row, qty}) => ({ transferItemId: row.id, productId: row.product_id, quantity: qty })), reason: reason ?? null },
      });
      return this.getById(id, client);
    });
  },

  async receive(id: string, items: Array<{ transferItemId?: string; productId?: string; quantity: number }>, actorUserId: string, reason?: string | null) {
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    if (!Array.isArray(items) || items.length === 0) throw new DatabaseError("At least one receive item is required.");
    return withTransaction(async (client) => {
      const trRes = await client.query('SELECT * FROM "StockTransfer" WHERE id = $1 FOR UPDATE', [id]);
      if (trRes.rows.length === 0) return null;
      const tr = trRes.rows[0];
      this._assertNotLegacyBlocked(tr);
      if (!["InTransit", "PartiallyReceived"].includes(tr.status)) {
        throw new DatabaseError(`Cannot receive transfer from status ${tr.status}.`);
      }
      const itemRes = await client.query('SELECT * FROM "StockTransferItem" WHERE transfer_id = $1 FOR UPDATE', [id]);
      const byId = new Map(itemRes.rows.map((r: any) => [r.id, r]));
      const byProduct = new Map(itemRes.rows.map((r: any) => [r.product_id, r]));
      const reqs = items.map((it) => {
        const row = (it.transferItemId ? byId.get(it.transferItemId) : null) || (it.productId ? byProduct.get(it.productId) : null);
        if (!row) throw new DatabaseError("Transfer item not found for receive.");
        const qty = Number(it.quantity);
        if (!(qty > 0)) throw new DatabaseError("Receive quantity must be positive.");
        return { row, qty };
      }).sort((a, b) => String(a.row.product_id).localeCompare(String(b.row.product_id)));

      for (const { row, qty } of reqs) {
        const dispatched = Number(row.dispatched_quantity ?? 0);
        const received = Number(row.received_quantity ?? 0);
        const returned = Number(row.returned_quantity ?? 0);
        const inTransit = dispatched - received - returned;
        if (qty - 1e-9 > inTransit) {
          throw new DatabaseError(`Receive quantity exceeds in-transit quantity for product ${row.product_id}. In transit: ${inTransit}, requested receive: ${qty}.`);
        }
        const before = await getValidatedStockBalance(client, tr.destination_warehouse_id, row.product_id);
        await applyPhysicalStockDelta(
          client,
          { warehouseId: tr.destination_warehouse_id, productId: row.product_id, delta: qty },
          {
            transactionType: "TRANSFER_IN",
            quantity: qty,
            previousStock: before.totalStock,
            newStock: before.totalStock + qty,
            referenceId: tr.id,
            referenceType: "STOCK_TRANSFER_RECEIVE",
            userId: actorUserId,
          }
        );
        await client.query(
          `UPDATE "StockTransferItem" SET received_quantity = COALESCE(received_quantity,0) + $2, updated_at = NOW() WHERE id = $1`,
          [row.id, qty]
        );
        await client.query(
          `INSERT INTO "StockTransferMovement" (transfer_id, transfer_item_id, product_id, source_warehouse_id, destination_warehouse_id, movement_type, quantity, reason, reference_id, reference_type, actor_user_id)
           VALUES ($1,$2,$3,$4,$5,'RECEIVE',$6,$7,$8,'STOCK_TRANSFER_RECEIVE',$9)`,
          [tr.id, row.id, row.product_id, tr.source_warehouse_id, tr.destination_warehouse_id, qty, reason ?? null, tr.id, actorUserId]
        );
      }

      const totals = await client.query(
        `SELECT COALESCE(SUM(dispatched_quantity),0) as dispatched, COALESCE(SUM(received_quantity),0) as received, COALESCE(SUM(returned_quantity),0) as returned
         FROM "StockTransferItem" WHERE transfer_id = $1`, [id]);
      const t = totals.rows[0];
      const inTransit = Math.max(0, Number(t.dispatched) - Number(t.received) - Number(t.returned));
      const nextStatus = inTransit <= 1e-9 ? "Received" : "PartiallyReceived";
      await client.query(
       `UPDATE "StockTransfer"
 SET status = $2::transfer_status_enum,
     actual_delivery_date = CASE
       WHEN $2::transfer_status_enum = 'Received'::transfer_status_enum
       THEN NOW() ELSE actual_delivery_date
     END,
     received_completed_at = CASE
       WHEN $2::transfer_status_enum = 'Received'::transfer_status_enum
       THEN NOW() ELSE received_completed_at
     END,
     received_completed_by = CASE
       WHEN $2::transfer_status_enum = 'Received'::transfer_status_enum
       THEN $3 ELSE received_completed_by
     END,

    updated_at = NOW()
 WHERE id = $1`,
        [id, nextStatus, actorUserId]
      );
      await writeAuditLog(client, {
        action: "RECEIVE", entityType: "StockTransfer", entityId: id, userId: actorUserId,
        details: { previousStatus: tr.status, status: nextStatus, items: reqs.map(({row, qty}) => ({ transferItemId: row.id, productId: row.product_id, quantity: qty })), reason: reason ?? null },
      });
      return this.getById(id, client);
    });
  },

  async confirmReturn(id: string, items: Array<{ transferItemId?: string; productId?: string; quantity: number }>, actorUserId: string, reason: string) {
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    if (!String(reason || "").trim()) throw new DatabaseError("Physical return reason is required.");
    if (!Array.isArray(items) || items.length === 0) throw new DatabaseError("At least one return item is required.");
    return withTransaction(async (client) => {
      const trRes = await client.query('SELECT * FROM "StockTransfer" WHERE id = $1 FOR UPDATE', [id]);
      if (trRes.rows.length === 0) return null;
      const tr = trRes.rows[0];
      this._assertNotLegacyBlocked(tr);
      if (!["InTransit", "PartiallyReceived"].includes(tr.status)) {
        throw new DatabaseError(`Cannot confirm physical return from status ${tr.status}.`);
      }
      const itemRes = await client.query('SELECT * FROM "StockTransferItem" WHERE transfer_id = $1 FOR UPDATE', [id]);
      const byId = new Map(itemRes.rows.map((r: any) => [r.id, r]));
      const byProduct = new Map(itemRes.rows.map((r: any) => [r.product_id, r]));
      const reqs = items.map((it) => {
        const row = (it.transferItemId ? byId.get(it.transferItemId) : null) || (it.productId ? byProduct.get(it.productId) : null);
        if (!row) throw new DatabaseError("Transfer item not found for return.");
        const qty = Number(it.quantity);
        if (!(qty > 0)) throw new DatabaseError("Return quantity must be positive.");
        return { row, qty };
      }).sort((a, b) => String(a.row.product_id).localeCompare(String(b.row.product_id)));

      for (const { row, qty } of reqs) {
        const dispatched = Number(row.dispatched_quantity ?? 0);
        const received = Number(row.received_quantity ?? 0);
        const returned = Number(row.returned_quantity ?? 0);
        const inTransit = dispatched - received - returned;
        if (qty - 1e-9 > inTransit) {
          throw new DatabaseError(`Return quantity exceeds in-transit quantity for product ${row.product_id}. In transit: ${inTransit}, requested return: ${qty}.`);
        }
        // Physical return confirmation: increase source stock only now.
        const before = await getValidatedStockBalance(client, tr.source_warehouse_id, row.product_id);
        await applyPhysicalStockDelta(
          client,
          { warehouseId: tr.source_warehouse_id, productId: row.product_id, delta: qty },
          {
            transactionType: "TRANSFER_IN",
            quantity: qty,
            previousStock: before.totalStock,
            newStock: before.totalStock + qty,
            referenceId: tr.id,
            referenceType: "STOCK_TRANSFER_RETURN",
            userId: actorUserId,
          }
        );
        await client.query(
          `UPDATE "StockTransferItem" SET returned_quantity = COALESCE(returned_quantity,0) + $2, updated_at = NOW() WHERE id = $1`,
          [row.id, qty]
        );
        await client.query(
          `INSERT INTO "StockTransferMovement" (transfer_id, transfer_item_id, product_id, source_warehouse_id, destination_warehouse_id, movement_type, quantity, reason, reference_id, reference_type, actor_user_id)
           VALUES ($1,$2,$3,$4,$5,'RETURN',$6,$7,$8,'STOCK_TRANSFER_RETURN',$9)`,
          [tr.id, row.id, row.product_id, tr.source_warehouse_id, tr.destination_warehouse_id, qty, reason, tr.id, actorUserId]
        );
      }

      const totals = await client.query(
        `SELECT COALESCE(SUM(dispatched_quantity),0) as dispatched, COALESCE(SUM(received_quantity),0) as received, COALESCE(SUM(returned_quantity),0) as returned
         FROM "StockTransferItem" WHERE transfer_id = $1`, [id]);
      const t = totals.rows[0];
      const inTransit = Math.max(0, Number(t.dispatched) - Number(t.received) - Number(t.returned));
      const nextStatus = inTransit <= 1e-9 ? (Number(t.received) > 1e-9 ? "Received" : "Cancelled") : "PartiallyReceived";
      // If everything returned and nothing received, mark Cancelled; cancellation alone never restores stock, but physical return already did via explicit confirmation.
      await client.query(
        `UPDATE "StockTransfer" SET status = $2, updated_at = NOW(),
             cancelled_at = CASE WHEN $2='Cancelled' THEN COALESCE(cancelled_at, NOW()) ELSE cancelled_at END,
             cancelled_by = CASE WHEN $2='Cancelled' THEN COALESCE(cancelled_by, $3) ELSE cancelled_by END
         WHERE id = $1`,
        [id, nextStatus, actorUserId]
      );
      await writeAuditLog(client, {
        action: "RETURN", entityType: "StockTransfer", entityId: id, userId: actorUserId,
        details: { previousStatus: tr.status, status: nextStatus, items: reqs.map(({row, qty}) => ({ transferItemId: row.id, productId: row.product_id, quantity: qty })), reason, physicalReturnConfirmed: true },
      });
      return this.getById(id, client);
    });
  },

  async getStockBalance(warehouseId: string): Promise<any[]> {
    const result = await pool.query(
      `SELECT p.id, p.sku, p.name, COALESCE(sb.total_stock, 0) as total_stock,
               COALESCE(sb.available_stock, 0) as available_stock
        FROM "Product" p
        LEFT JOIN "StockBalance" sb ON p.id = sb.product_id AND sb.warehouse_id = $1
        ORDER BY p.name`,
      [warehouseId]
    );
    return result.rows;
  },

  async delete(id: string, actorUserId: string): Promise<boolean> {
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    try {
      return await withTransaction(async (client) => {
        const transferResult = await client.query('SELECT * FROM "StockTransfer" WHERE id = $1 FOR UPDATE', [id]);
        if (transferResult.rows.length === 0) return false;
        const transfer = transferResult.rows[0];

        if (transfer.legacy_reconciliation_required) {
          throw new DatabaseError("Legacy reconciliation-required transfers cannot be deleted through this flow.");
        }
        if (!["Draft", "Pending", "Rejected", "Cancelled"].includes(transfer.status)) {
          throw new DatabaseError(
            `Cannot delete a transfer with status ${transfer.status}. Only Draft, Pending, Rejected or Cancelled transfers with no movement history can be deleted.`
          );
        }

        const itemsResult = await client.query(
          'SELECT id, COALESCE(dispatched_quantity,0) as dispatched_quantity, COALESCE(received_quantity,0) as received_quantity, COALESCE(returned_quantity,0) as returned_quantity FROM "StockTransferItem" WHERE transfer_id = $1',
          [id]
        );
        const hasHistory = itemsResult.rows.some((r: any) => Number(r.dispatched_quantity) > 0 || Number(r.received_quantity) > 0 || Number(r.returned_quantity) > 0);
        if (hasHistory) {
          throw new DatabaseError("Cannot delete transfer with dispatch/receive/return history. Use lifecycle transitions; cancellation alone never restores stock.");
        }
        const movementHistory = await client.query('SELECT 1 FROM "StockTransferMovement" WHERE transfer_id = $1 LIMIT 1', [id]).catch(() => ({ rows: [] as any[] }));
        if (movementHistory.rows.length > 0) {
          throw new DatabaseError("Cannot delete transfer with immutable transfer movement history.");
        }

        // No automatic stock reversal. Delete is allowed only for no-movement transfers.
        const result = await client.query('DELETE FROM "StockTransferItem" WHERE transfer_id = $1', [id]);
        void result;
        const del = await client.query('DELETE FROM "StockTransfer" WHERE id = $1', [id]);
        const deleted = (del.rowCount ?? 0) > 0;
        if (deleted) {
          await writeAuditLog(client, {
            action: "DELETE",
            entityType: "StockTransfer",
            entityId: id,
            userId: actorUserId,
            details: { transferNumber: transfer.transfer_number, previousStatus: transfer.status, stockReversed: false },
          });
        }
        return deleted;
      });
    } catch (error: any) {
      throw mapDatabaseError(error);
    }
  },
};


/** Signed stock delta for a stock adjustment type (INCREASE adds, everything else subtracts). */
function adjustmentDelta(adjustmentType: string, quantity: number): number {
  return adjustmentType === "INCREASE" ? Number(quantity) : -Number(quantity);
}

// ============ STOCK ADJUSTMENT SERVICE ============

export const stockAdjustmentService = {
  async getAll(filters?: {
    productId?: string;
    warehouseId?: string;
    adjustmentType?: string;
    status?: string;
  }) {
    let query = `
      SELECT sa.id, sa.adjustment_number, sa.product_id, sa.warehouse_id, sa.adjustment_type, 
             sa.quantity, sa.previous_stock, sa.new_stock, sa.reason, sa.approved_by, 
             sa.approved_at, sa.status, p.name as product_name, w.name as warehouse_name
      FROM "StockAdjustment" sa
      LEFT JOIN "Product" p ON sa.product_id = p.id
      LEFT JOIN "Warehouse" w ON sa.warehouse_id = w.id
    `;
    const params: any[] = [];
    let paramCount = 0;
    
    if (filters?.productId) {
      paramCount++;
      query += ` WHERE sa.product_id = $${paramCount}`;
      params.push(filters.productId);
    }
    
    if (filters?.warehouseId) {
      if (paramCount === 0) {
        query += " WHERE";
        paramCount++;
      } else {
        query += " AND";
        paramCount++;
      }
      query += ` sa.warehouse_id = $${paramCount}`;
      params.push(filters.warehouseId);
    }
    
    if (filters?.adjustmentType) {
      if (paramCount === 0) {
        query += " WHERE";
        paramCount++;
      } else {
        query += " AND";
        paramCount++;
      }
      query += ` sa.adjustment_type = $${paramCount}`;
      params.push(filters.adjustmentType);
    }
    
    if (filters?.status) {
      if (paramCount === 0) {
        query += " WHERE";
        paramCount++;
      } else {
        query += " AND";
        paramCount++;
      }
      query += ` sa.status = $${paramCount}`;
      params.push(filters.status);
    }
    
    query += " ORDER BY sa.created_at DESC";
    
    const result = await pool.query(query, params);
    return result.rows.map(row => ({
      id: row.id,
      adjustmentNumber: row.adjustment_number,
      productId: row.product_id,
      warehouseId: row.warehouse_id,
      adjustmentType: row.adjustment_type as AdjustmentType,
      quantity: row.quantity,
      previousStock: row.previous_stock,
      newStock: row.new_stock,
      reason: row.reason,
      approvedBy: row.approved_by,
      approvedAt: row.approved_at,
      status: row.status,
      product: { id: row.product_id || '', name: row.product_name || '', description: null, categoryId: null, brandId: null, unitId: null, purchasePrice: 0, sellingPrice: 0, minimumStock: 0, maximumStock: null, taxRate: 0, isActive: true, trackBatch: false, trackSerial: false, trackExpiry: false, reorderPoint: 0, category: null, brand: null, unit: { id: '', name: '', symbol: null, conversionFactor: 1, isActive: true, createdAt: new Date(), updatedAt: new Date() } },
      warehouse: row.warehouse_name ? { id: row.warehouse_id || '', name: row.warehouse_name || '', code: null, address: null, contactPerson: null, phone: null, capacity: null, isActive: true, createdAt: new Date(), updatedAt: new Date() } : { id: row.warehouse_id || '', name: '', code: null, address: null, contactPerson: null, phone: null, capacity: null, isActive: true, createdAt: new Date(), updatedAt: new Date() },
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
  },
  
  /**
   * Create a PENDING stock adjustment. No stock is moved at this stage —
   * stock changes only when the adjustment is Approved (via update()).
   */
  async create(data: StockAdjustmentFormValues, actorUserId: string) {
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    if (!data.warehouseId) {
      throw new DatabaseError("Warehouse is required for stock adjustments.");
    }
    const warehouseId: string = data.warehouseId;
    if (!(Number(data.quantity) > 0)) {
      throw new DatabaseError("Adjustment quantity must be positive.");
    }
    if (!data.reason || String(data.reason).trim().length === 0) {
      throw new DatabaseError("Adjustment reason is required.");
    }

    try {
      return await withTransaction(async (client) => {
        // Validate product & warehouse exist
        const productCheck = await client.query('SELECT id FROM "Product" WHERE id = $1', [data.productId]);
        if (productCheck.rows.length === 0) throw new DatabaseError("Selected product does not exist.");
        const warehouseCheck = await client.query('SELECT id FROM "Warehouse" WHERE id = $1', [warehouseId]);
        if (warehouseCheck.rows.length === 0) throw new DatabaseError("Selected warehouse does not exist.");

        // Lock the balance row so the preview numbers are consistent
        const locked = await client.query(
          'SELECT total_stock FROM "StockBalance" WHERE warehouse_id = $1 AND product_id = $2 FOR UPDATE',
          [warehouseId, data.productId]
        );
        const previousStock = locked.rows.length > 0 ? Number(locked.rows[0].total_stock) : 0;

        const delta = adjustmentDelta(data.adjustmentType, Number(data.quantity));
        const previewNew = previousStock + delta;

        const adjustmentNumber = data.adjustmentNumber && String(data.adjustmentNumber).trim().length > 0
          ? String(data.adjustmentNumber).trim()
          : `ADJ-${Date.now()}`;

        const result = await client.query(
          `INSERT INTO "StockAdjustment" (adjustment_number, product_id, warehouse_id, adjustment_type, quantity, previous_stock, new_stock, reason, approved_by, approved_at, status)
           VALUES ($1, $2, $3, $4::adjustment_type_enum, $5, $6, $7, $8, $9, $10, 'Pending') RETURNING *`,
          [
            adjustmentNumber,
            data.productId,
            warehouseId,
            data.adjustmentType,
            data.quantity,
            previousStock,
            previewNew,
            data.reason,
            null,
            null,
          ]
        );

        await writeAuditLog(client, {
          action: "CREATE",
          entityType: "StockAdjustment",
          entityId: result.rows[0].id,
          userId: actorUserId,
          details: {
            adjustmentNumber: result.rows[0].adjustment_number,
            productId: data.productId,
            warehouseId,
            adjustmentType: data.adjustmentType,
            quantity: data.quantity,
            status: "Pending",
          },
        });

        return {
          id: result.rows[0].id,
          adjustmentNumber: result.rows[0].adjustment_number,
          productId: result.rows[0].product_id,
          warehouseId: result.rows[0].warehouse_id,
          adjustmentType: result.rows[0].adjustment_type as AdjustmentType,
          quantity: result.rows[0].quantity,
          previousStock: result.rows[0].previous_stock,
          newStock: result.rows[0].new_stock,
          reason: result.rows[0].reason,
          approvedBy: result.rows[0].approved_by,
          approvedAt: result.rows[0].approved_at,
          status: result.rows[0].status,
          product: { id: result.rows[0].product_id || '', name: '', description: null, categoryId: null, brandId: null, unitId: null, purchasePrice: 0, sellingPrice: 0, minimumStock: 0, maximumStock: null, taxRate: 0, isActive: true, trackBatch: false, trackSerial: false, trackExpiry: false, reorderPoint: 0, category: null, brand: null, unit: { id: '', name: '', symbol: null, conversionFactor: 1, isActive: true, createdAt: new Date(), updatedAt: new Date() } },
          warehouse: { id: warehouseId, name: '', code: null, address: null, contactPerson: null, phone: null, capacity: null, isActive: true, createdAt: new Date(), updatedAt: new Date() },
          createdAt: result.rows[0].created_at,
          updatedAt: result.rows[0].updated_at,
        };
      });
    } catch (error: any) {
      throw mapDatabaseError(error);
    }
  },

  /**
   * Update a stock adjustment. Only a Pending adjustment can change its core fields.
   * Status transitions:
   *   Pending -> Approved : apply the signed delta exactly once.
   *   Pending -> Rejected : mark rejected, no stock movement.
   *   Approved/Rejected   : only `reason` may be edited.
   */
  async update(id: string, data: Partial<StockAdjustmentFormValues> & { status?: string }, actorUserId: string): Promise<any> {
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    try {
      return await withTransaction(async (client) => {
        const result = await client.query('SELECT * FROM "StockAdjustment" WHERE id = $1 FOR UPDATE', [id]);
        if (result.rows.length === 0) return null;
        const current = result.rows[0];

        const newStatus = data.status ?? current.status;
        const allowed = ["Pending", "Approved", "Rejected"];
        if (!allowed.includes(newStatus)) {
          throw new DatabaseError("Invalid status. Use Pending, Approved or Rejected.");
        }

        const isApproving = current.status === "Pending" && newStatus === "Approved";
        const isRejecting = current.status === "Pending" && newStatus === "Rejected";
        const isEditingPending = current.status === "Pending" && newStatus === "Pending";

        if (current.status !== "Pending" && (data.adjustmentType || data.quantity || data.productId || data.warehouseId)) {
          throw new DatabaseError("Only a Pending adjustment can change type, quantity, product or warehouse.");
        }

        if (isEditingPending) {
          // Recompute preview numbers without moving stock
          const locked = await client.query(
            'SELECT total_stock FROM "StockBalance" WHERE warehouse_id = $1 AND product_id = $2 FOR UPDATE',
            [data.warehouseId ?? current.warehouse_id, data.productId ?? current.product_id]
          );
          const previousStock = locked.rows.length > 0 ? Number(locked.rows[0].total_stock) : 0;
          const quantity = Number(data.quantity ?? current.quantity);
          const newStock = previousStock + adjustmentDelta(data.adjustmentType ?? current.adjustment_type, quantity);
          await client.query(
            `UPDATE "StockAdjustment" SET adjustment_number = $1, product_id = $2, warehouse_id = $3, adjustment_type = $4::adjustment_type_enum, quantity = $5, previous_stock = $6, new_stock = $7, reason = $8, updated_at = NOW()
             WHERE id = $9`,
            [
              String(data.adjustmentNumber ?? current.adjustment_number),
              data.productId ?? current.product_id,
              data.warehouseId ?? current.warehouse_id,
              data.adjustmentType ?? current.adjustment_type,
              quantity,
              previousStock,
              newStock,
              data.reason ?? current.reason,
              id,
            ]
          );
          await writeAuditLog(client, {
            action: "UPDATE",
            entityType: "StockAdjustment",
            entityId: id,
            userId: actorUserId,
            details: { status: "Pending", quantity, adjustmentType: data.adjustmentType ?? current.adjustment_type },
          });
          return this.getById(id, client);
        }

        if (isRejecting) {
          await client.query(
            'UPDATE "StockAdjustment" SET status = $1, reason = $2, updated_at = NOW() WHERE id = $3',
            ['Rejected', data.reason ?? current.reason, id]
          );
          await writeAuditLog(client, {
            action: "REJECT",
            entityType: "StockAdjustment",
            entityId: id,
            userId: actorUserId,
            details: { adjustmentNumber: current.adjustment_number, reason: data.reason ?? current.reason },
          });
          return this.getById(id, client);
        }

        if (isApproving) {
          const qty = Number(current.quantity);
          const type = String(current.adjustment_type);

          // Phase 1A stock engine:
          // - DAMAGED/EXPIRED: reclassification only (total unchanged, bucket +qty, available recalculated)
          // - INCREASE/DECREASE/LOST: physical stock delta (total changes, available recalculated)
          const isReclassification = type === "DAMAGED" || type === "EXPIRED";
          const beforeBalance = await getValidatedStockBalance(client, current.warehouse_id, current.product_id);
          const movementPreviousStock = beforeBalance.totalStock;
          const movementNewStock = isReclassification
            ? beforeBalance.totalStock
            : beforeBalance.totalStock + adjustmentDelta(type, qty);

          const engineResult = isReclassification
            ? await applyReclassification(
                client,
                {
                  warehouseId: current.warehouse_id,
                  productId: current.product_id,
                  quantity: qty,
                  to: type as "DAMAGED" | "EXPIRED",
                },
                {
                  transactionType: "ADJUSTMENT",
                  quantity: qty,
                  previousStock: movementPreviousStock,
                  newStock: movementNewStock,
                  referenceId: id,
                  referenceType: "STOCK_ADJUSTMENT",
                  userId: actorUserId,
                }
              )
            : await (async () => {
                const delta = adjustmentDelta(type, qty);
                if (delta < 0) {
                  // Validate against available physical stock for physical decrease/loss.
                  if (beforeBalance.availableStock + delta < -1e-9) {
                    throw new DatabaseError(
                      `Insufficient stock for ${type} adjustment. Available: ${beforeBalance.availableStock}, requested: ${qty}.`
                    );
                  }
                }
                return applyPhysicalStockDelta(
                  client,
                  { warehouseId: current.warehouse_id, productId: current.product_id, delta },
                  {
                    transactionType: "ADJUSTMENT",
                    quantity: qty,
                    previousStock: movementPreviousStock,
                    newStock: movementNewStock,
                    referenceId: id,
                    referenceType: "STOCK_ADJUSTMENT",
                    userId: actorUserId,
                  }
                );
              })();

          const currentStock = engineResult.before.totalStock;
          const newBalance = engineResult.after.totalStock;

          // H-03: movement inserted by engine with correct previous/new and RETURNING id.
          // If engine result differs unexpectedly, correct only that exact movement id.
          if (engineResult.movementId && (movementPreviousStock !== currentStock || movementNewStock !== newBalance)) {
            await client.query(
              `UPDATE "StockMovement" SET previous_stock = $1, new_stock = $2 WHERE id = $3`,
              [currentStock, newBalance, engineResult.movementId]
            );
          }

          await client.query(
            `UPDATE "StockAdjustment" SET status = 'Approved', approved_by = $1, approved_at = NOW(), reason = $2, previous_stock = $3, new_stock = $4, updated_at = NOW() WHERE id = $5`,
            [actorUserId, data.reason ?? current.reason, currentStock, newBalance, id]
          );

          await writeAuditLog(client, {
            action: "APPROVE",
            entityType: "StockAdjustment",
            entityId: id,
            userId: actorUserId,
            details: {
              adjustmentNumber: current.adjustment_number,
              adjustmentType: type,
              quantity: qty,
              previousStock: currentStock,
              newStock: newBalance,
              availableStock: engineResult.after.availableStock,
              damagedStock: engineResult.after.damagedStock,
              expiredStock: engineResult.after.expiredStock,
              reservedStock: engineResult.after.reservedStock,
              approvedBy: actorUserId,
              movementId: engineResult.movementId ?? null,
            },
          });

          return this.getById(id, client);
        }

        // A status different from current is only legal via the explicit transitions above.
        if (data.status && data.status !== current.status) {
          throw new DatabaseError(`Cannot transition adjustment from ${current.status} to ${newStatus}.`);
        }

        // No transition requested — allow editing reason only on non-Pending rows
        if (data.reason !== undefined || data.status === current.status) {
          await client.query(
            'UPDATE "StockAdjustment" SET reason = $1, updated_at = NOW() WHERE id = $2',
            [data.reason ?? current.reason, id]
          );
          await writeAuditLog(client, {
            action: "UPDATE",
            entityType: "StockAdjustment",
            entityId: id,
            userId: actorUserId,
            details: { status: current.status, reason: data.reason ?? current.reason },
          });
          return this.getById(id, client);
        }

        throw new DatabaseError(`Cannot transition adjustment from ${current.status} to ${newStatus}.`);
      });
    } catch (error: any) {
      throw mapDatabaseError(error);
    }
  },

  async getById(id: string, client?: import("pg").PoolClient) {
    const db = client ?? pool;
    const result = await db.query(
      `SELECT sa.id, sa.adjustment_number, sa.product_id, sa.warehouse_id, sa.adjustment_type,
              sa.quantity, sa.previous_stock, sa.new_stock, sa.reason, sa.approved_by,
              sa.approved_at, sa.status, sa.created_at, sa.updated_at,
              p.name as product_name, p.sku as product_sku, w.name as warehouse_name
       FROM "StockAdjustment" sa
       LEFT JOIN "Product" p ON sa.product_id = p.id
       LEFT JOIN "Warehouse" w ON sa.warehouse_id = w.id
       WHERE sa.id = $1`,
      [id]
    );
    if (result.rows.length === 0) return null;
    const row = result.rows[0];
    return {
      id: row.id,
      adjustmentNumber: row.adjustment_number,
      productId: row.product_id,
      warehouseId: row.warehouse_id,
      adjustmentType: row.adjustment_type as AdjustmentType,
      quantity: row.quantity,
      previousStock: row.previous_stock,
      newStock: row.new_stock,
      reason: row.reason,
      approvedBy: row.approved_by,
      approvedAt: row.approved_at,
      status: row.status,
      product: {
        id: row.product_id || '',
        name: row.product_name || '',
        sku: row.product_sku || '',
        description: null, categoryId: null, brandId: null, unitId: null,
        purchasePrice: 0, sellingPrice: 0, minimumStock: 0, maximumStock: null, taxRate: 0,
        isActive: true, trackBatch: false, trackSerial: false, trackExpiry: false,
        reorderPoint: 0, category: null, brand: null,
        unit: { id: '', name: '', symbol: null, conversionFactor: 1, isActive: true, createdAt: new Date(), updatedAt: new Date() },
      },
      warehouse: row.warehouse_name
        ? { id: row.warehouse_id || '', name: row.warehouse_name || '', code: null, address: null, contactPerson: null, phone: null, capacity: null, isActive: true, createdAt: new Date(), updatedAt: new Date() }
        : { id: row.warehouse_id || '', name: '', code: null, address: null, contactPerson: null, phone: null, capacity: null, isActive: true, createdAt: new Date(), updatedAt: new Date() },
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  },


  async getWarehouseStock(warehouseId: string): Promise<any[]> {
    const result = await pool.query(
      `SELECT p.id, p.sku, p.name, p.selling_price,
               COALESCE(sb.total_stock, 0) as total_stock,
               COALESCE(sb.available_stock, 0) as available_stock,
               COALESCE(sb.damaged_stock, 0) as damaged_stock,
               COALESCE(sb.expired_stock, 0) as expired_stock
        FROM "Product" p
        LEFT JOIN "StockBalance" sb ON p.id = sb.product_id AND sb.warehouse_id = $1
        ORDER BY p.name`,
      [warehouseId]
    );
    return result.rows;
  },
  async delete(id: string, actorUserId: string): Promise<boolean> {
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    try {
      return await withTransaction(async (client) => {
        const result = await client.query('SELECT * FROM "StockAdjustment" WHERE id = $1 FOR UPDATE', [id]);
        if (result.rows.length === 0) return false;
        const adj = result.rows[0];

        // Pending / Rejected adjustments never moved stock — delete the row only.
        if (adj.status === "Pending" || adj.status === "Rejected") {
          const del = await client.query('DELETE FROM "StockAdjustment" WHERE id = $1', [id]);
          const deleted = (del.rowCount ?? 0) > 0;
          if (deleted) {
            await writeAuditLog(client, {
              action: "DELETE",
              entityType: "StockAdjustment",
              entityId: id,
              userId: actorUserId,
              details: { adjustmentNumber: adj.adjustment_number, previousStatus: adj.status },
            });
          }
          return deleted;
        }

        if (adj.status !== "Approved") {
          throw new DatabaseError("Only Pending, Rejected or Approved adjustments can be deleted.");
        }

        // Approved adjustments moved stock at approval time — reverse that delta exactly once.
        // Safe handling: warehouse_id may be null — if so, reject the reversal.
        if (!adj.warehouse_id) {
          throw new DatabaseError("Cannot reverse adjustment: warehouse_id is null and cannot be determined for reversal.");
        }
        const qty = Number(adj.quantity);
        const type = String(adj.adjustment_type);
        const isReclassification = type === "DAMAGED" || type === "EXPIRED";

        const beforeBalance = await getValidatedStockBalance(client, adj.warehouse_id, adj.product_id);
        const movementPreviousStock = beforeBalance.totalStock;
        const movementNewStock = isReclassification
          ? beforeBalance.totalStock
          : beforeBalance.totalStock + -adjustmentDelta(type, qty);

        const rev = isReclassification
          ? await applyStockMutation(
              client,
              {
                warehouseId: adj.warehouse_id,
                productId: adj.product_id,
                deltaDamagedStock: type === "DAMAGED" ? -qty : 0,
                deltaExpiredStock: type === "EXPIRED" ? -qty : 0,
              },
              {
                transactionType: "ADJUSTMENT",
                quantity: qty,
                previousStock: movementPreviousStock,
                newStock: movementNewStock,
                referenceId: adj.id,
                referenceType: "STOCK_ADJUSTMENT_DELETE",
                userId: actorUserId,
              }
            )
          : await (async () => {
              const delta = adjustmentDelta(type, qty);
              const reverseDelta = -delta;
              return applyPhysicalStockDelta(
                client,
                { warehouseId: adj.warehouse_id, productId: adj.product_id, delta: reverseDelta },
                {
                  transactionType: "ADJUSTMENT",
                  quantity: qty,
                  previousStock: movementPreviousStock,
                  newStock: movementNewStock,
                  referenceId: adj.id,
                  referenceType: "STOCK_ADJUSTMENT_DELETE",
                  userId: actorUserId,
                }
              );
            })();

        // H-03: use exact inserted movement id if a correction is genuinely necessary.
        if (rev.movementId && (movementPreviousStock !== rev.before.totalStock || movementNewStock !== rev.after.totalStock)) {
          await client.query(
            `UPDATE "StockMovement" SET previous_stock = $1, new_stock = $2 WHERE id = $3`,
            [rev.before.totalStock, rev.after.totalStock, rev.movementId]
          );
        }

        const del = await client.query('DELETE FROM "StockAdjustment" WHERE id = $1', [id]);
        const deleted = (del.rowCount ?? 0) > 0;
        if (deleted) {
          await writeAuditLog(client, {
            action: "DELETE",
            entityType: "StockAdjustment",
            entityId: id,
            userId: actorUserId,
            details: {
              adjustmentNumber: adj.adjustment_number,
              previousStatus: adj.status,
              reversalApplied: true,
              reversalDelta: rev.after.totalStock - rev.before.totalStock,
              reversedBy: actorUserId,
            },
          });
        }
        return deleted;
      });
    } catch (error: any) {
      throw mapDatabaseError(error);
    }
  },
};

// ============ AUDIT LOG SERVICE ============

export const auditLogService = {
  async getAll(filters?: {
    search?: string;
    module?: string;
    action?: string;
  }): Promise<AuditLog[]> {
    let query = `
      SELECT al.id, al.action, al.entity_type, al.entity_id, al.user_id, al.details, al.created_at,
             u.name as user_name
      FROM "AuditLog" al
      LEFT JOIN "User" u ON al.user_id = u.id
    `;
    const params: any[] = [];
    let paramCount = 0;

    if (filters?.search) {
      paramCount++;
      if (paramCount === 1) query += " WHERE";
      else query += " AND";
      query += ` (al.action ILIKE $${paramCount} OR al.entity_type ILIKE $${paramCount} OR al.entity_id ILIKE $${paramCount})`;
      params.push(`%${filters.search}%`);
    }

    if (filters?.module) {
      if (paramCount === 0) {
        query += " WHERE";
        paramCount++;
      } else {
        query += " AND";
        paramCount++;
      }
      query += ` al.entity_type = $${paramCount}`;
      params.push(filters.module);
    }

    if (filters?.action) {
      if (paramCount === 0) {
        query += " WHERE";
        paramCount++;
      } else {
        query += " AND";
        paramCount++;
      }
      query += ` al.action = $${paramCount}`;
      params.push(filters.action);
    }

    query += " ORDER BY al.created_at DESC";

    const result = await pool.query(query, params);
    return result.rows.map(row => ({
      id: row.id,
      action: row.action,
      entityType: row.entity_type,
      entityId: row.entity_id,
      userId: row.user_id,
      details: row.details,
      createdAt: row.created_at,
      userName: row.user_name,
    }));
  },

  async create(data: AuditLogFormValues, actorUserId?: string): Promise<AuditLog> {
    const effectiveUserId = actorUserId || data.userId;
    if (!effectiveUserId) throw new DatabaseError("A valid user is required for this operation.");
    const result = await pool.query(
      `INSERT INTO "AuditLog" (action, entity_type, entity_id, user_id, details)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [data.action, data.entityType, data.entityId, effectiveUserId, data.details ? JSON.stringify(data.details) : null]
    );
    const row = result.rows[0];
    return {
      id: row.id,
      action: row.action,
      entityType: row.entity_type,
      entityId: row.entity_id,
      userId: row.user_id,
      details: row.details,
      createdAt: row.created_at,
    };
  },
};

// ============ PAYMENT SERVICE ============

export const paymentService = {
  async getAll(filters?: {
    search?: string;
    type?: string;
    status?: string;
    dateFrom?: Date;
    dateTo?: Date;
  }): Promise<Payment[]> {
    let query = `
      SELECT ph.id, ph.supplier_id, ph.amount, ph.date, ph.type, ph.reference_number, ph.notes, ph.created_at,
             s.name as supplier_name
      FROM "PaymentHistory" ph
      LEFT JOIN "Supplier" s ON ph.supplier_id = s.id
    `;
    const params: any[] = [];
    let paramCount = 0;

    if (filters?.search) {
      paramCount++;
      if (paramCount === 1) query += " WHERE";
      else query += " AND";
      query += ` (ph.reference_number ILIKE $${paramCount} OR ph.notes ILIKE $${paramCount} OR s.name ILIKE $${paramCount})`;
      params.push(`%${filters.search}%`);
    }

    if (filters?.type) {
      if (paramCount === 0) {
        query += " WHERE";
        paramCount++;
      } else {
        query += " AND";
        paramCount++;
      }
      query += ` ph.type = $${paramCount}`;
      params.push(filters.type);
    }

    if (filters?.dateFrom) {
      if (paramCount === 0) {
        query += " WHERE";
        paramCount++;
      } else {
        query += " AND";
        paramCount++;
      }
      query += ` ph.date >= $${paramCount}`;
      params.push(filters.dateFrom);
    }

    if (filters?.dateTo) {
      if (paramCount === 0) {
        query += " WHERE";
        paramCount++;
      } else {
        query += " AND";
        paramCount++;
      }
      query += ` ph.date <= $${paramCount}`;
      params.push(filters.dateTo);
    }

    query += " ORDER BY ph.date DESC";

    const result = await pool.query(query, params);
    return result.rows.map(row => ({
      id: row.id,
      supplierId: row.supplier_id,
      amount: row.amount,
      date: row.date,
      type: row.type,
      referenceNumber: row.reference_number,
      notes: row.notes,
      createdAt: row.created_at,
      supplierName: row.supplier_name,
    }));
  },

  async getById(id: string): Promise<Payment | null> {
    const result = await pool.query(
      `SELECT ph.id, ph.supplier_id, ph.amount, ph.date, ph.type, ph.reference_number, ph.notes, ph.created_at,
             s.name as supplier_name
       FROM "PaymentHistory" ph
       LEFT JOIN "Supplier" s ON ph.supplier_id = s.id
       WHERE ph.id = $1`,
      [id]
    );
    if (result.rows.length === 0) return null;
    const row = result.rows[0];
    return {
      id: row.id,
      supplierId: row.supplier_id,
      amount: row.amount,
      date: row.date,
      type: row.type,
      referenceNumber: row.reference_number,
      notes: row.notes,
      createdAt: row.created_at,
      supplierName: row.supplier_name,
    };
  },

  async create(data: PaymentFormValues, actorUserId: string): Promise<Payment> {
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    try {
      if (!data.supplierId) {
        throw new DatabaseError(
          'Customer payments are not supported yet: the "PaymentHistory" table has no customer_id column. Provide supplierId, or ask your DBA to add customer_id to PaymentHistory.'
        );
      }
      return await withTransaction(async (client) => {
        const result = await client.query(
          `INSERT INTO "PaymentHistory" (supplier_id, amount, date, type, reference_number, notes)
           VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
          [
            data.supplierId,
            data.amount,
            data.date,
            data.type,
            data.referenceNumber ?? null,
            data.notes ?? null,
          ]
        );
        const row = result.rows[0];
        await writeAuditLog(client, {
          action: "CREATE",
          entityType: "PaymentHistory",
          entityId: row.id,
          userId: actorUserId,
          details: { supplierId: row.supplier_id, amount: row.amount, type: row.type, date: row.date },
        });
        return {
          id: row.id,
          supplierId: row.supplier_id,
          amount: row.amount,
          date: row.date,
          type: row.type,
          referenceNumber: row.reference_number,
          notes: row.notes,
          createdAt: row.created_at,
        };
      });
    } catch (error: any) {
      throw mapDatabaseError(error);
    }
  },

  async update(id: string, data: Partial<PaymentFormValues>, actorUserId?: string): Promise<Payment | null> {
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    const updates: string[] = [];
    const params: any[] = [];
    let paramCount = 0;

    if (data.supplierId !== undefined) {
      paramCount++;
      updates.push(`supplier_id = $${paramCount}`);
      params.push(data.supplierId);
    }
    if (data.amount !== undefined) {
      paramCount++;
      updates.push(`amount = $${paramCount}`);
      params.push(data.amount);
    }
    if (data.type !== undefined) {
      paramCount++;
      updates.push(`type = $${paramCount}`);
      params.push(data.type);
    }
    if (data.referenceNumber !== undefined) {
      paramCount++;
      updates.push(`reference_number = $${paramCount}`);
      params.push(data.referenceNumber);
    }
    if (data.notes !== undefined) {
      paramCount++;
      updates.push(`notes = $${paramCount}`);
      params.push(data.notes);
    }
    if (data.date !== undefined) {
      paramCount++;
      updates.push(`date = $${paramCount}`);
      params.push(data.date);
    }

    if (updates.length === 0) {
      return this.getById(id);
    }

    paramCount++;
    params.push(id);
    updates.push(`updated_at = NOW()`);

    return await withTransaction(async (client) => {
      const result = await client.query(
        `UPDATE "PaymentHistory" SET ${updates.join(", ")} WHERE id = $${paramCount} RETURNING *`,
        params
      );
      if (result.rows.length === 0) return null;
      const row = result.rows[0];
      await writeAuditLog(client, {
        action: "UPDATE",
        entityType: "PaymentHistory",
        entityId: row.id,
        userId: actorUserId,
        details: { supplierId: row.supplier_id, amount: row.amount, type: row.type },
      });
      return {
        id: row.id,
        supplierId: row.supplier_id,
        amount: row.amount,
        date: row.date,
        type: row.type,
        referenceNumber: row.reference_number,
        notes: row.notes,
        createdAt: row.created_at,
      };
    });
  },

  async delete(id: string, actorUserId: string): Promise<boolean> {
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    return await withTransaction(async (client) => {
      const result = await client.query(
        `DELETE FROM "PaymentHistory" WHERE id = $1`,
        [id]
      );
      const deleted = (result.rowCount ?? 0) > 0;
      if (deleted) {
        await writeAuditLog(client, {
          action: "DELETE",
          entityType: "PaymentHistory",
          entityId: id,
          userId: actorUserId,
        });
      }
      return deleted;
    });
  },
};

// ============ USER SERVICE ============

const SALT_LENGTH = 16;

function hashPassword(password: string): { hash: string; salt: string } {
  const salt = crypto.randomBytes(SALT_LENGTH).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return { hash, salt };
}

/** Verify a password against a stored "salt:hash" (scrypt) string. */
function verifyPassword(password: string, stored: string): boolean {
  try {
    const [salt, hash] = String(stored).split(":");
    if (!salt || !hash) return false;
    const candidate = crypto.scryptSync(password, salt, 64).toString("hex");
    const a = Buffer.from(hash, "utf8");
    const b = Buffer.from(candidate, "utf8");
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export const userService = {
  async getAll(filters?: {
    search?: string;
    roleId?: string;
    status?: string;
  }): Promise<User[]> {
    let query = `
      SELECT id, name, email, role, is_active, last_login, created_at, updated_at
      FROM "User"
    `;
    const params: any[] = [];
    let paramCount = 0;

    if (filters?.search) {
      paramCount++;
      if (paramCount === 1) query += " WHERE";
      else query += " AND";
      query += ` (name ILIKE $${paramCount} OR email ILIKE $${paramCount})`;
      params.push(`%${filters.search}%`);
    }

    if (filters?.roleId) {
      if (paramCount === 0) {
        query += " WHERE";
        paramCount++;
      } else {
        query += " AND";
        paramCount++;
      }
      query += ` role = $${paramCount}::role_enum`;
      params.push(filters.roleId);
    }

    if (filters?.status) {
      if (paramCount === 0) {
        query += " WHERE";
        paramCount++;
      } else {
        query += " AND";
        paramCount++;
      }
      query += ` is_active = $${paramCount}`;
      params.push(filters.status === "active");
    }

    query += " ORDER BY created_at DESC";

    const result = await pool.query(query, params);
    return result.rows.map(row => ({
      id: row.id,
      name: row.name,
      email: row.email,
      role: row.role as Role,
      isActive: row.is_active,
      lastLogin: row.last_login,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
  },

  async create(data: UserFormValues, password: string, actorUserId: string): Promise<User> {
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    return await withTransaction(async (client) => {
      // Check if email already exists
      const existing = await client.query("SELECT id FROM \"User\" WHERE email = $1", [data.email]);
      if (existing.rows.length > 0) {
        throw new DatabaseError("Email already registered", "23505");
      }

      // Hash password securely — store "salt:hash" so verification can re-derive it.
      const { hash, salt } = hashPassword(password);

      const result = await client.query(
        `INSERT INTO "User" (name, email, password, role, is_active)
         VALUES ($1, $2, $3, $4, $5) RETURNING id, name, email, role, is_active, last_login, created_at, updated_at`,
        [data.name || null, data.email, `${salt}:${hash}`, data.role, data.isActive !== undefined ? data.isActive : true]
      );
      const row = result.rows[0];
      await writeAuditLog(client, {
        action: "CREATE",
        entityType: "User",
        entityId: row.id,
        userId: actorUserId,
        details: { name: row.name, email: row.email, role: row.role, isActive: row.is_active },
      });
      return {
        id: row.id,
        name: row.name,
        email: row.email,
        role: row.role as Role,
        isActive: row.is_active,
        lastLogin: row.last_login,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };
    });
  },

  async update(id: string, data: Partial<UserFormValues>, actorUserId: string): Promise<User | null> {
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    return await withTransaction(async (client) => {
      const existing = await client.query('SELECT * FROM "User" WHERE id = $1 FOR UPDATE', [id]);
      if (existing.rows.length === 0) return null;

      const current = existing.rows[0];
      const email = data.email ?? current.email;
      if (email !== current.email) {
        const dup = await client.query('SELECT id FROM "User" WHERE email = $1 AND id <> $2', [email, id]);
        if (dup.rows.length > 0) {
          throw new DatabaseError("Email already registered to another user.", "23505");
        }
      }

      const nextName = data.name !== undefined ? data.name : current.name;
      const nextRole = data.role !== undefined ? data.role : current.role;
      const nextIsActive = data.isActive !== undefined ? data.isActive : current.is_active;
      const shouldBumpPermissionVersion = String(nextRole) !== String(current.role) || Boolean(nextIsActive) !== Boolean(current.is_active);

      let result;
      try {
        result = await client.query(
          `UPDATE "User"
           SET name = $1,
               email = $2,
               role = $3::role_enum,
               is_active = $4,
               permission_version = CASE WHEN $6::boolean THEN COALESCE(permission_version, 0) + 1 ELSE COALESCE(permission_version, 0) END,
               updated_at = NOW()
           WHERE id = $5
           RETURNING id, name, email, role, is_active, last_login, created_at, updated_at`,
          [
            nextName,
            email,
            nextRole,
            nextIsActive,
            id,
            shouldBumpPermissionVersion,
          ]
        );
      } catch (error: any) {
        // Backward compatibility before additive migration adds permission_version.
        if (error?.code !== "42703") throw error;
        result = await client.query(
          `UPDATE "User" SET name = $1, email = $2, role = $3::role_enum, is_active = $4, updated_at = NOW()
           WHERE id = $5 RETURNING id, name, email, role, is_active, last_login, created_at, updated_at`,
          [nextName, email, nextRole, nextIsActive, id]
        );
      }
      const row = result.rows[0];
      await writeAuditLog(client, {
        action: "UPDATE",
        entityType: "User",
        entityId: id,
        userId: actorUserId,
        details: { name: row.name, email: row.email, role: row.role, isActive: row.is_active },
      });
      return {
        id: row.id,
        name: row.name,
        email: row.email,
        role: row.role as Role,
        isActive: row.is_active,
        lastLogin: row.last_login,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };
    });
  },

  async delete(id: string, actorUserId: string): Promise<boolean> {
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    return await withTransaction(async (client) => {
      // Never deactivate the last active SUPER_ADMIN — that would lock everyone out.
      const target = await client.query('SELECT role, is_active, name, email FROM "User" WHERE id = $1 FOR UPDATE', [id]);
      if (target.rows.length === 0) return false;
      if (target.rows[0].role === "SUPER_ADMIN" && target.rows[0].is_active) {
        const count = await client.query(
          'SELECT COUNT(*) AS count FROM "User" WHERE role = \'SUPER_ADMIN\' AND is_active = true AND id <> $1',
          [id]
        );
        if (Number(count.rows[0]?.count ?? 0) === 0) {
          throw new DatabaseError("Cannot deactivate the last active SUPER_ADMIN account.");
        }
      }
      const result = await client.query(
        'UPDATE "User" SET is_active = false, updated_at = NOW() WHERE id = $1 RETURNING id',
        [id]
      );
      const deleted = (result.rowCount ?? 0) > 0;
      if (deleted) {
        await writeAuditLog(client, {
          action: "DELETE",
          entityType: "User",
          entityId: id,
          userId: actorUserId,
          details: { softDelete: true, email: target.rows[0].email, role: target.rows[0].role },
        });
      }
      return deleted;
    });
  },
};

// ============ USER PERMISSION OVERRIDE SERVICE ============

export const userPermissionOverrideService = {
  async listByUserId(userId: string): Promise<Array<{
    id: string;
    userId: string;
    permission: string;
    effect: "ALLOW" | "DENY";
    reason: string | null;
    createdBy: string | null;
    createdAt: Date;
    updatedAt: Date;
  }>> {
    const result = await pool.query(
      `SELECT id, user_id, permission, effect, reason, created_by, created_at, updated_at
       FROM "UserPermissionOverride"
       WHERE user_id = $1
       ORDER BY permission ASC`,
      [userId]
    );
    return result.rows.map((row) => ({
      id: row.id,
      userId: row.user_id,
      permission: String(row.permission),
      effect: String(row.effect) as "ALLOW" | "DENY",
      reason: row.reason ?? null,
      createdBy: row.created_by ?? null,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
  },

  async setOverride(args: {
    targetUserId: string;
    permission: string;
    effect: "ALLOW" | "DENY" | "INHERIT";
    reason?: string | null;
    actorUserId: string;
  }): Promise<{ action: "UPSERTED" | "REMOVED" | "UNCHANGED"; permissionVersion: number }> {
    const { targetUserId, permission, effect, reason, actorUserId } = args;
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    if (!isPermissionName(permission)) {
      throw new DatabaseError("Invalid permission.");
    }
    if (effect !== "ALLOW" && effect !== "DENY" && effect !== "INHERIT") {
      throw new DatabaseError("Invalid override effect.");
    }
    const trimmedReason = typeof reason === "string" ? reason.trim() : "";
    if ((effect === "ALLOW" || effect === "DENY") && trimmedReason.length === 0) {
      throw new DatabaseError(`Reason is required for ${effect} override on ${permission}.`);
    }
    const normalizedReason = (effect === "ALLOW" || effect === "DENY") ? trimmedReason : null;

    return await withTransaction(async (client) => {
      const userRes = await client.query(
        'SELECT id, role, is_active, COALESCE(permission_version, 0) AS permission_version FROM "User" WHERE id = $1 FOR UPDATE',
        [targetUserId]
      );
      if (userRes.rows.length === 0) throw new DatabaseError("User not found.", "P0002");
      const currentVersion = Number(userRes.rows[0].permission_version ?? 0);

      const existingRes = await client.query(
        'SELECT id, effect, reason FROM "UserPermissionOverride" WHERE user_id = $1 AND permission = $2 FOR UPDATE',
        [targetUserId, permission]
      );
      const existing = existingRes.rows[0] ?? null;

      let action: "UPSERTED" | "REMOVED" | "UNCHANGED" = "UNCHANGED";
      let changed = false;

      if (effect === "INHERIT") {
        if (existing) {
          await client.query('DELETE FROM "UserPermissionOverride" WHERE id = $1', [existing.id]);
          action = "REMOVED";
          changed = true;
        }
      } else if (!existing) {
        await client.query(
          `INSERT INTO "UserPermissionOverride" (user_id, permission, effect, reason, created_by, created_at, updated_at)
           VALUES ($1, $2::permission_enum, $3::permission_effect_enum, $4, $5, NOW(), NOW())`,
          [targetUserId, permission, effect, normalizedReason, actorUserId]
        );
        action = "UPSERTED";
        changed = true;
      } else if (String(existing.effect) !== effect || (existing.reason ?? null) !== normalizedReason) {
        await client.query(
          `UPDATE "UserPermissionOverride"
           SET effect = $3::permission_effect_enum, reason = $4, updated_at = NOW()
           WHERE id = $1 AND user_id = $2`,
          [existing.id, targetUserId, effect, normalizedReason]
        );
        action = "UPSERTED";
        changed = true;
      }

      let permissionVersion = currentVersion;
      if (changed) {
        const bump = await client.query(
          'UPDATE "User" SET permission_version = COALESCE(permission_version, 0) + 1, updated_at = NOW() WHERE id = $1 RETURNING COALESCE(permission_version, 0) AS permission_version',
          [targetUserId]
        );
        permissionVersion = Number(bump.rows[0]?.permission_version ?? currentVersion + 1);

        await writeAuditLog(client, {
          action: action === "REMOVED" ? "PERMISSION_OVERRIDE_REMOVED" : "PERMISSION_OVERRIDE_UPSERTED",
          entityType: "UserPermissionOverride",
          entityId: targetUserId,
          userId: actorUserId,
          details: {
            targetUserId,
            permission,
            previousEffect: existing ? String(existing.effect) : "INHERIT",
            nextEffect: effect,
            reason: normalizedReason,
            permissionVersion,
          },
        });
      }

      return { action, permissionVersion };
    });
  },

  async setOverridesBulk(args: {
    targetUserId: string;
    overrides: Array<{ permission: string; effect: "ALLOW" | "DENY" | "INHERIT"; reason?: string | null }>;
    actorUserId: string;
  }): Promise<{ changed: number; permissionVersion: number }> {
    const { targetUserId, overrides, actorUserId } = args;
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    if (!Array.isArray(overrides) || overrides.length === 0) {
      throw new DatabaseError("At least one override is required.");
    }
    for (const o of overrides) {
      if (!isPermissionName(o.permission)) throw new DatabaseError(`Invalid permission: ${o.permission}`);
      if (o.effect !== "ALLOW" && o.effect !== "DENY" && o.effect !== "INHERIT") {
        throw new DatabaseError("Invalid override effect.");
      }
      const trimmedReason = typeof o.reason === "string" ? o.reason.trim() : "";
      if ((o.effect === "ALLOW" || o.effect === "DENY") && trimmedReason.length === 0) {
        throw new DatabaseError(`Reason is required for ${o.effect} override on ${o.permission}.`);
      }
    }

    return await withTransaction(async (client) => {
      const userRes = await client.query(
        'SELECT id, role, is_active, COALESCE(permission_version, 0) AS permission_version FROM "User" WHERE id = $1 FOR UPDATE',
        [targetUserId]
      );
      if (userRes.rows.length === 0) throw new DatabaseError("User not found.", "P0002");
      const currentVersion = Number(userRes.rows[0].permission_version ?? 0);

      const existingRes = await client.query(
        'SELECT id, permission, effect, reason FROM "UserPermissionOverride" WHERE user_id = $1 FOR UPDATE',
        [targetUserId]
      );
      const existingByPermission = new Map<string, any>();
      for (const row of existingRes.rows) existingByPermission.set(String(row.permission), row);

      const changes: Array<any> = [];
      for (const o of overrides) {
        const existing = existingByPermission.get(o.permission) ?? null;
        const trimmedReason = typeof o.reason === "string" ? o.reason.trim() : "";
        const reason = (o.effect === "ALLOW" || o.effect === "DENY") ? trimmedReason : null;
        if (o.effect === "INHERIT") {
          if (existing) {
            await client.query('DELETE FROM "UserPermissionOverride" WHERE id = $1', [existing.id]);
            changes.push({ permission: o.permission, from: String(existing.effect), to: "INHERIT", reason });
          }
          continue;
        }
        if (!existing) {
          await client.query(
            `INSERT INTO "UserPermissionOverride" (user_id, permission, effect, reason, created_by, created_at, updated_at)
             VALUES ($1, $2::permission_enum, $3::permission_effect_enum, $4, $5, NOW(), NOW())`,
            [targetUserId, o.permission, o.effect, reason, actorUserId]
          );
          changes.push({ permission: o.permission, from: "INHERIT", to: o.effect, reason });
          continue;
        }
        if (String(existing.effect) !== o.effect || (existing.reason ?? null) !== reason) {
          await client.query(
            `UPDATE "UserPermissionOverride"
             SET effect = $1::permission_effect_enum, reason = $2, updated_at = NOW()
             WHERE id = $3`,
            [o.effect, reason, existing.id]
          );
          changes.push({ permission: o.permission, from: String(existing.effect), to: o.effect, reason });
        }
      }

      let permissionVersion = currentVersion;
      if (changes.length > 0) {
        const bump = await client.query(
          'UPDATE "User" SET permission_version = COALESCE(permission_version, 0) + 1, updated_at = NOW() WHERE id = $1 RETURNING COALESCE(permission_version, 0) AS permission_version',
          [targetUserId]
        );
        permissionVersion = Number(bump.rows[0]?.permission_version ?? currentVersion + 1);

        await writeAuditLog(client, {
          action: "PERMISSION_OVERRIDES_UPDATED",
          entityType: "UserPermissionOverride",
          entityId: targetUserId,
          userId: actorUserId,
          details: {
            targetUserId,
            changes,
            permissionVersion,
          },
        });
      }

      return { changed: changes.length, permissionVersion };
    });
  },
};

// ============ ROLE SERVICE ============

export const roleService = {
  async getAll(filters?: {
    search?: string;
    status?: string;
  }): Promise<RoleItem[]> {
    let query = `
      SELECT id, name, description, created_at, updated_at
      FROM "Role"
    `;
    const params: any[] = [];
    let paramCount = 0;

    if (filters?.search) {
      paramCount++;
      if (paramCount === 1) query += " WHERE";
      else query += " AND";
      query += ` (name::text ILIKE $${paramCount} OR description ILIKE $${paramCount})`;
      params.push(`%${filters.search}%`);
    }
    // `status` is accepted for API compatibility but Role rows have no status column.

    query += " ORDER BY name";

    const result = await pool.query(query, params);
    return result.rows.map(row => ({
      id: row.id,
      name: row.name as Role,
      description: row.description,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
  },

  async create(data: RoleFormValues, actorUserId: string): Promise<RoleItem> {
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    return await withTransaction(async (client) => {
      // Check if role name already exists
      const existing = await client.query("SELECT id FROM \"Role\" WHERE name = $1", [data.name]);
      if (existing.rows.length > 0) {
        throw new DatabaseError("Role already exists.", "23505");
      }

      const result = await client.query(
        `INSERT INTO "Role" (name, description)
         VALUES ($1, $2) RETURNING id, name, description, created_at, updated_at`,
        [data.name, data.description || null]
      );
      const row = result.rows[0];
      await writeAuditLog(client, {
        action: "CREATE",
        entityType: "Role",
        entityId: row.id,
        userId: actorUserId,
        details: { name: row.name },
      });
      return {
        id: row.id,
        name: row.name as Role,
        description: row.description,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };
    });
  },

  async update(id: string, data: Partial<RoleFormValues>, actorUserId: string): Promise<RoleItem | null> {
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    return await withTransaction(async (client) => {
      const existing = await client.query('SELECT * FROM "Role" WHERE id = $1 FOR UPDATE', [id]);
      if (existing.rows.length === 0) return null;
      const current = existing.rows[0];

      const nextName = data.name ?? current.name;
      if (nextName !== current.name) {
        const dup = await client.query('SELECT id FROM "Role" WHERE name = $1 AND id <> $2', [nextName, id]);
        if (dup.rows.length > 0) {
          throw new DatabaseError("Role already exists.", "23505");
        }
      }

      const result = await client.query(
        'UPDATE "Role" SET name = $1, description = $2, updated_at = NOW() WHERE id = $3 RETURNING id, name, description, created_at, updated_at',
        [nextName, data.description !== undefined ? data.description : current.description, id]
      );
      const row = result.rows[0];
      await writeAuditLog(client, {
        action: "UPDATE",
        entityType: "Role",
        entityId: id,
        userId: actorUserId,
        details: { name: row.name },
      });
      return {
        id: row.id,
        name: row.name as Role,
        description: row.description,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };
    });
  },

  async delete(id: string, actorUserId: string): Promise<boolean> {
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    return await withTransaction(async (client) => {
      const role = await client.query('SELECT name FROM "Role" WHERE id = $1 FOR UPDATE', [id]);
      if (role.rows.length === 0) return false;
      const inUse = await client.query('SELECT COUNT(*) AS count FROM "User" WHERE role = $1::role_enum', [role.rows[0].name]);
      if (Number(inUse.rows[0]?.count ?? 0) > 0) {
        throw new DatabaseError("Role is assigned to existing users and cannot be deleted.");
      }
      const result = await client.query('DELETE FROM "Role" WHERE id = $1', [id]);
      const deleted = (result.rowCount ?? 0) > 0;
      if (deleted) {
        await writeAuditLog(client, {
          action: "DELETE",
          entityType: "Role",
          entityId: id,
          userId: actorUserId,
          details: { name: role.rows[0].name },
        });
      }
      return deleted;
    });
  },
};

// ============ KPI & REPORTS SERVICE ============

export const reportService = {
  async getKPIs(): Promise<KPIData> {
    // Total Products
    const totalProductsResult = await pool.query("SELECT COUNT(*) as count FROM \"Product\" WHERE is_active = true");
    const totalProducts = parseInt(totalProductsResult.rows[0].count);
    
    // Total Categories
    const totalCategoriesResult = await pool.query("SELECT COUNT(*) as count FROM \"Category\" WHERE is_active = true");
    const totalCategories = parseInt(totalCategoriesResult.rows[0].count);
    
    // Total Stock
    const totalStockResult = await pool.query("SELECT COALESCE(SUM(total_stock), 0) as total FROM \"StockBalance\"");
    const totalStock = parseInt(totalStockResult.rows[0].total);
    
    // Total Inventory Value
    const inventoryValueResult = await pool.query(`
      SELECT SUM(sb.total_stock * p.selling_price) as total_value 
      FROM "StockBalance" sb
      JOIN "Product" p ON sb.product_id = p.id
      WHERE p.is_active = true
    `);
    const totalInventoryValue = parseFloat(inventoryValueResult.rows[0].total_value || "0");
    
    // Low Stock Products
    const lowStockResult = await pool.query(`
      SELECT COUNT(*) as count FROM "Product" 
      WHERE is_active = true AND minimum_stock > 0 
      AND (SELECT COALESCE(SUM(total_stock), 0) FROM "StockBalance" WHERE product_id = "Product".id) < minimum_stock
    `);
    const lowStockProducts = parseInt(lowStockResult.rows[0].count);
    
    // Out of Stock Products
    const outOfStockResult = await pool.query(`
      SELECT COUNT(*) as count FROM "Product" 
      WHERE is_active = true 
      AND (SELECT COALESCE(SUM(total_stock), 0) FROM "StockBalance" WHERE product_id = "Product".id) = 0
    `);
    const outOfStockProducts = parseInt(outOfStockResult.rows[0].count);
    
    // Total Suppliers
    const totalSuppliersResult = await pool.query("SELECT COUNT(*) as count FROM \"Supplier\" WHERE is_active = true");
    const totalSuppliers = parseInt(totalSuppliersResult.rows[0].count);
    
    // Total Customers
    const totalCustomersResult = await pool.query("SELECT COUNT(*) as count FROM \"Customer\" WHERE is_active = true");
    const totalCustomers = parseInt(totalCustomersResult.rows[0].count);
    
    // Total Purchase (last month)
    const totalPurchaseResult = await pool.query(`
      SELECT COALESCE(SUM(grand_total), 0) as total FROM "PurchaseOrder" 
      WHERE status = 'Received' AND created_at >= NOW() - INTERVAL '30 days'
    `);
    const totalPurchase = parseFloat(totalPurchaseResult.rows[0].total || "0");
    
    // Total Sales (last 30 days) — read from SalesOrder, not PurchaseOrder
    const totalSalesResult = await pool.query(`
      SELECT COALESCE(SUM(grand_total), 0) as total FROM "SalesOrder"
      WHERE status = 'Completed' AND created_at >= NOW() - INTERVAL '30 days'
    `);
    const totalSales = parseFloat(totalSalesResult.rows[0].total || "0");
    
    return {
      totalProducts,
      totalCategories,
      totalStock,
      totalInventoryValue,
      lowStockProducts,
      outOfStockProducts,
      totalSuppliers,
      totalCustomers,
      totalPurchase,
      totalSales,
    };
  },
  
  async getLowStockProducts(): Promise<any[]> {
    const result = await pool.query(`
      SELECT p.id, p.sku, p.name, p.minimum_stock, p.reorder_point,
             COALESCE(SUM(sb.total_stock), 0) AS total_stock
      FROM "Product" p
      LEFT JOIN "StockBalance" sb ON p.id = sb.product_id
      WHERE p.is_active = true AND p.minimum_stock > 0
      GROUP BY p.id, p.sku, p.name, p.minimum_stock, p.reorder_point
      HAVING COALESCE(SUM(sb.total_stock), 0) < p.minimum_stock
      ORDER BY p.name
    `);
    return result.rows.map((row) => ({
      id: row.id,
      sku: row.sku,
      name: row.name,
      minimumStock: row.minimum_stock,
      reorderPoint: row.reorder_point,
      totalStock: parseFloat(row.total_stock || "0"),
    }));
  },

  async getMonthlyPurchaseChart(): Promise<MonthlyPurchaseChartData[]> {
    const result = await pool.query(`
      SELECT TO_CHAR(created_at, 'YYYY-MM') as month, SUM(grand_total) as "purchaseAmount"
      FROM "PurchaseOrder"
      WHERE status = 'Received'
      GROUP BY TO_CHAR(created_at, 'YYYY-MM')
      ORDER BY month DESC
      LIMIT 12
    `);
    return result.rows.map(row => ({
      month: row.month,
      purchaseAmount: parseFloat(row.purchaseAmount || "0"),
    }));
  },
  
  async getMonthlySalesChart(): Promise<MonthlySalesChartData[]> {
    const result = await pool.query(`
      SELECT TO_CHAR(created_at, 'YYYY-MM') as month, SUM(grand_total) as "salesAmount"
      FROM "SalesOrder"
      WHERE status = 'Completed'
      GROUP BY TO_CHAR(created_at, 'YYYY-MM')
      ORDER BY month DESC
      LIMIT 12
    `);
    return result.rows.map(row => ({
      month: row.month,
      salesAmount: parseFloat(row.salesAmount || "0"),
    }));
  },
  
  async getStockMovementChart(filters?: { warehouseId?: string; dateFrom?: Date; dateTo?: Date }): Promise<StockMovementChartData[]> {
    let query = `
      SELECT DATE(created_at) AS day,
             SUM(CASE WHEN transaction_type IN ('STOCK_IN', 'TRANSFER_IN') THEN quantity ELSE 0 END) as inflow,
             SUM(CASE WHEN transaction_type IN ('STOCK_OUT', 'TRANSFER_OUT') THEN quantity ELSE 0 END) as outflow,
             SUM(quantity) as net_change
      FROM "StockMovement"
    `;
    const params: any[] = [];
    let paramCount = 0;
    
    if (filters?.warehouseId) {
      paramCount++;
      query += ` WHERE warehouse_id = $${paramCount}`;
      params.push(filters.warehouseId);
    }
    
    if (filters?.dateFrom) {
      if (paramCount === 0) {
        query += " WHERE";
      } else {
        query += " AND";
      }
      paramCount++;
      query += ` created_at >= $${paramCount}`;
      params.push(filters.dateFrom);
    }
    
    if (filters?.dateTo) {
      if (paramCount === 0) {
        query += " WHERE";
      } else {
        query += " AND";
      }
      paramCount++;
      query += ` created_at <= $${paramCount}`;
      params.push(filters.dateTo);
    }
    
    query += " GROUP BY DATE(created_at) ORDER BY day";
    
    const result = await pool.query(query, params);
    return result.rows.map(row => {
      const day = row.day instanceof Date ? row.day : new Date(row.day);
      return {
        date: day.toISOString().split('T')[0],
        openingStock: 0, // Will be calculated based on previous data
        closingStock: 0,
        inflow: parseFloat(row.inflow || "0"),
        outflow: parseFloat(row.outflow || "0"),
      };
    });
  },
  
  async getCategoryStockChart(): Promise<CategoryStockChartData[]> {
    const result = await pool.query(`
      SELECT c.name, COUNT(p.id) as product_count, COALESCE(SUM(sb.total_stock), 0) as stock
      FROM "Product" p
      JOIN "Category" c ON p.category_id = c.id
      LEFT JOIN "StockBalance" sb ON p.id = sb.product_id
      WHERE p.is_active = true
      GROUP BY c.name
      ORDER BY stock DESC
    `);
    return result.rows.map(row => ({
      category: row.name,
      stock: parseInt(row.stock || "0"),
      productCount: parseInt(row.product_count || "0"),
    }));
  },
  
  async getWarehouseStockChart(): Promise<WarehouseStockChartData[]> {
    const result = await pool.query(`
      SELECT w.name, COALESCE(SUM(sb.total_stock), 0) as stock
      FROM "Warehouse" w
      LEFT JOIN "StockBalance" sb ON w.id = sb.warehouse_id
      GROUP BY w.name
      ORDER BY stock DESC
    `);
    return result.rows.map(row => ({
      warehouse: row.name,
      stock: parseInt(row.stock || "0"),
    }));
  },
  
  async getStockLedger(filters?: {
    productId?: string;
    warehouseId?: string;
    dateFrom?: Date;
    dateTo?: Date;
  }): Promise<StockLedgerEntry[]> {
    let query = `
      SELECT sm.id, sm.product_id, sm.warehouse_id, sm.user_id,
             sm.transaction_type, sm.quantity, sm.previous_stock, sm.new_stock,
             sm.reference_id, sm.reference_type, sm.created_at, u.name as user_name,
             p.sku, p.name as product_name, w.name as warehouse_name
      FROM "StockMovement" sm
      LEFT JOIN "User" u ON sm.user_id = u.id
      LEFT JOIN "Product" p ON sm.product_id = p.id
      LEFT JOIN "Warehouse" w ON sm.warehouse_id = w.id
    `;
    const params: any[] = [];
    let paramCount = 0;
    
    if (filters?.productId) {
      paramCount++;
      query += ` WHERE sm.product_id = $${paramCount}`;
      params.push(filters.productId);
    }
    
    if (filters?.warehouseId) {
      if (paramCount === 0) {
        query += " WHERE";
        paramCount++;
      } else {
        query += " AND";
        paramCount++;
      }
      query += ` sm.warehouse_id = $${paramCount}`;
      params.push(filters.warehouseId);
    }
    
    if (filters?.dateFrom) {
      if (paramCount === 0) {
        query += " WHERE";
        paramCount++;
      } else {
        query += " AND";
        paramCount++;
      }
      query += ` sm.created_at >= $${paramCount}`;
      params.push(filters.dateFrom);
    }
    
    if (filters?.dateTo) {
      if (paramCount === 0) {
        query += " WHERE";
        paramCount++;
      } else {
        query += " AND";
        paramCount++;
      }
      query += ` sm.created_at <= $${paramCount}`;
      params.push(filters.dateTo);
    }
    
    query += " ORDER BY sm.created_at DESC LIMIT 100";
    
    const result = await pool.query(query, params);
    return result.rows.map(row => ({
      transactionId: row.id,
      productId: row.product_id,
      warehouseId: row.warehouse_id,
      transactionType: row.transaction_type,
      quantity: row.quantity,
      previousStock: row.previous_stock,
      newStock: row.new_stock,
      referenceNumber: row.reference_id || '',
      userId: row.user_id,
      productName: row.product_name,
      warehouseName: row.warehouse_name,
      userName: row.user_name,
      date: row.created_at,
      remarks: `${row.transaction_type} - ${row.reference_type || ''}`,
    }));
  },

  /* eslint-disable @typescript-eslint/no-explicit-any -- product-wise stock report uses dynamic SQL row shapes */
  async getProductWiseStock(filters?: {
    search?: string;
    categoryId?: string;
    brandId?: string;
    warehouseId?: string;
    lowStock?: boolean;
    outOfStock?: boolean;
    sortBy?: string;
    sortDir?: "asc" | "desc";
    page?: number;
    limit?: number;
  }): Promise<any> {
    const page = Number.isFinite(filters?.page as number) && (filters?.page as number) > 0 ? Math.floor(filters!.page as number) : 1;
    const rawLimit = Number.isFinite(filters?.limit as number) && (filters?.limit as number) > 0 ? Math.floor(filters!.limit as number) : 20;
    const limit = Math.min(rawLimit, 100);
    const offset = (page - 1) * limit;

    const sortMap: Record<string, string> = {
      name: "product_name",
      sku: "sku",
      category: "category_name",
      totalStock: "grand_total_stock",
      reservedStock: "grand_reserved_stock",
      damagedStock: "grand_damaged_stock",
      expiredStock: "grand_expired_stock",
      availableStock: "grand_available_stock",
      stockValue: "grand_stock_value",
    };
    const sortCol = sortMap[String(filters?.sortBy || "name")] || "product_name";
    const sortDir = String(filters?.sortDir || "asc").toLowerCase() === "desc" ? "DESC" : "ASC";

    const where: string[] = ["p.is_active = true"];
    const params: any[] = [];

    if (filters?.search?.trim()) {
      params.push(`%${filters.search.trim()}%`);
      where.push(`(p.name ILIKE $${params.length} OR p.sku ILIKE $${params.length})`);
    }
    if (filters?.categoryId) {
      params.push(filters.categoryId);
      where.push(`p.category_id = $${params.length}`);
    }
    if (filters?.brandId) {
      params.push(filters.brandId);
      where.push(`p.brand_id = $${params.length}`);
    }
    // Warehouse filter affects displayed warehouse rows; grand totals remain across all warehouses for the product.

    const having: string[] = [];
    if (filters?.lowStock) {
      having.push("COALESCE(SUM(sb.total_stock), 0) < p.minimum_stock AND p.minimum_stock > 0");
    }
    if (filters?.outOfStock) {
      having.push("COALESCE(SUM(sb.total_stock), 0) = 0");
    }
    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
    const havingSql = having.length ? `HAVING ${having.join(" AND ")}` : "";

    const baseCte = `
      WITH product_totals AS (
        SELECT
          p.id AS product_id,
          p.name AS product_name,
          p.sku,
          p.minimum_stock,
          p.selling_price,
          c.id AS category_id,
          c.name AS category_name,
          COALESCE(SUM(sb.total_stock), 0) AS grand_total_stock,
          COALESCE(SUM(sb.reserved_stock), 0) AS grand_reserved_stock,
          COALESCE(SUM(sb.damaged_stock), 0) AS grand_damaged_stock,
          COALESCE(SUM(sb.expired_stock), 0) AS grand_expired_stock,
          COALESCE(SUM(sb.total_stock - sb.reserved_stock - sb.damaged_stock - sb.expired_stock), 0) AS grand_available_stock,
          COALESCE(SUM(sb.total_stock * p.selling_price), 0) AS grand_stock_value
        FROM "Product" p
        LEFT JOIN "Category" c ON c.id = p.category_id
        LEFT JOIN "StockBalance" sb ON sb.product_id = p.id
        ${whereSql}
        GROUP BY p.id, p.name, p.sku, p.minimum_stock, p.selling_price, c.id, c.name
        ${havingSql}
      )
    `;

    const countRes = await pool.query(`${baseCte} SELECT COUNT(*)::int AS count FROM product_totals`, params);
    const totalProducts = Number(countRes.rows[0]?.count || 0);

    const summaryRes = await pool.query(
      `${baseCte}
       SELECT
         COUNT(*)::int AS total_products,
         COALESCE(SUM(grand_total_stock), 0) AS total_stock,
         COALESCE(SUM(grand_reserved_stock), 0) AS total_reserved_stock,
         COALESCE(SUM(grand_available_stock), 0) AS total_available_stock,
         COALESCE(SUM(grand_stock_value), 0) AS total_stock_value
       FROM product_totals`,
      params
    );

    const dataParams = [...params, limit, offset];
    const limitIdx = dataParams.length - 1;
    const offsetIdx = dataParams.length;
    const productsRes = await pool.query(
      `${baseCte}
       SELECT *
       FROM product_totals
       ORDER BY ${sortCol} ${sortDir}, product_name ASC
       LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
      dataParams
    );

    const productIds = productsRes.rows.map((r: any) => r.product_id);
    let warehouseRows: any[] = [];
    if (productIds.length > 0) {
      const wrParams: any[] = [productIds];
      let warehouseFilterSql = "";
      if (filters?.warehouseId) {
        wrParams.push(filters.warehouseId);
        warehouseFilterSql = `AND sb.warehouse_id = $${wrParams.length}`;
      }
      const wrRes = await pool.query(
        `SELECT
           sb.product_id,
           w.id AS warehouse_id,
           w.name AS warehouse_name,
           COALESCE(sb.total_stock, 0) AS total_stock,
           COALESCE(sb.reserved_stock, 0) AS reserved_stock,
           COALESCE(sb.damaged_stock, 0) AS damaged_stock,
           COALESCE(sb.expired_stock, 0) AS expired_stock,
           COALESCE(sb.total_stock - sb.reserved_stock - sb.damaged_stock - sb.expired_stock, 0) AS available_stock,
           COALESCE(sb.total_stock * p.selling_price, 0) AS stock_value
         FROM "StockBalance" sb
         JOIN "Warehouse" w ON w.id = sb.warehouse_id
         JOIN "Product" p ON p.id = sb.product_id
         WHERE sb.product_id = ANY($1::uuid[])
           ${warehouseFilterSql}
         ORDER BY w.name ASC`,
        wrParams
      );
      warehouseRows = wrRes.rows;
    }

    const rowsByProduct = new Map<string, any[]>();
    for (const r of warehouseRows) {
      const arr = rowsByProduct.get(r.product_id) || [];
      arr.push({
        warehouseId: r.warehouse_id,
        warehouseName: r.warehouse_name,
        totalStock: Number(r.total_stock || 0),
        reservedStock: Number(r.reserved_stock || 0),
        damagedStock: Number(r.damaged_stock || 0),
        expiredStock: Number(r.expired_stock || 0),
        availableStock: Number(r.available_stock || 0),
        stockValue: Number(r.stock_value || 0),
      });
      rowsByProduct.set(r.product_id, arr);
    }

    const items = productsRes.rows.map((r: any) => ({
      productId: r.product_id,
      productName: r.product_name,
      sku: r.sku,
      categoryId: r.category_id,
      categoryName: r.category_name || "—",
      minimumStock: Number(r.minimum_stock || 0),
      grandTotal: {
        totalStock: Number(r.grand_total_stock || 0),
        reservedStock: Number(r.grand_reserved_stock || 0),
        damagedStock: Number(r.grand_damaged_stock || 0),
        expiredStock: Number(r.grand_expired_stock || 0),
        availableStock: Number(r.grand_available_stock || 0),
        stockValue: Number(r.grand_stock_value || 0),
      },
      warehouses: rowsByProduct.get(r.product_id) || [],
    }));

    const summary = summaryRes.rows[0] || {};
    return {
      summary: {
        totalProducts: Number(summary.total_products || 0),
        totalStock: Number(summary.total_stock || 0),
        totalReservedStock: Number(summary.total_reserved_stock || 0),
        totalAvailableStock: Number(summary.total_available_stock || 0),
        totalStockValue: Number(summary.total_stock_value || 0),
      },
      items,
      pagination: {
        page,
        limit,
        total: totalProducts,
        totalPages: Math.max(1, Math.ceil(totalProducts / limit)),
      },
    };
  },
  /* eslint-enable @typescript-eslint/no-explicit-any */
};

// ============ INVENTORY READ SERVICE (Phase 1C.1 - read-only) ============
/* eslint-disable @typescript-eslint/no-explicit-any -- inventory read models use dynamic SQL row shapes */
/** Clamp pagination to safe bounds. No DB writes. */
function clampInventoryPage(page?: number, limit?: number) {
  const p = Number.isFinite(page as number) && (page as number) > 0 ? Math.floor(page as number) : 1;
  const l = Number.isFinite(limit as number) && (limit as number) > 0 ? Math.floor(limit as number) : 20;
  return { page: p, limit: Math.min(l, 100), offset: (p - 1) * Math.min(l, 100) };
}

export const inventoryReadService = {
  /**
   * Overview KPIs for inventory pages. Reuses approved stock formula:
   * available = total_stock - reserved_stock - damaged_stock - expired_stock
   */
  async getOverview(): Promise<any> {
    const [kpiRes, lowCountRes, outCountRes, damagedExpiredRes] = await Promise.all([
      pool.query(`
        SELECT
          COALESCE(SUM(sb.total_stock), 0) AS total_stock,
          COALESCE(SUM(sb.available_stock), 0) AS available_stock,
          COALESCE(SUM(sb.reserved_stock), 0) AS reserved_stock,
          COALESCE(SUM(sb.damaged_stock), 0) AS damaged_stock,
          COALESCE(SUM(sb.expired_stock), 0) AS expired_stock,
          COALESCE(SUM(sb.total_stock * p.selling_price), 0) AS inventory_value
        FROM "StockBalance" sb
        JOIN "Product" p ON p.id = sb.product_id
        WHERE p.is_active = true
      `),
      pool.query(`
        SELECT COUNT(*)::int AS count FROM (
          SELECT p.id
          FROM "Product" p
          LEFT JOIN "StockBalance" sb ON p.id = sb.product_id
          WHERE p.is_active = true AND p.minimum_stock > 0
          GROUP BY p.id, p.minimum_stock
          HAVING COALESCE(SUM(sb.total_stock), 0) < p.minimum_stock
        ) t
      `),
      pool.query(`
        SELECT COUNT(*)::int AS count FROM (
          SELECT p.id
          FROM "Product" p
          LEFT JOIN "StockBalance" sb ON p.id = sb.product_id
          LEFT JOIN "Warehouse" w ON w.id = sb.warehouse_id
          WHERE p.is_active = true
          GROUP BY p.id, p.sku, p.name, p.minimum_stock, p.reorder_point, sb.warehouse_id, w.name
          HAVING COALESCE(
            SUM(
              COALESCE(sb.total_stock, 0)
              - COALESCE(sb.reserved_stock, 0)
              - COALESCE(sb.damaged_stock, 0)
              - COALESCE(sb.expired_stock, 0)
            ),
            0
          ) = 0
        ) t
      `),
      pool.query(`
        SELECT
          COALESCE(SUM(sb.damaged_stock), 0) AS damaged_stock,
          COALESCE(SUM(sb.expired_stock), 0) AS expired_stock
        FROM "StockBalance" sb
        JOIN "Product" p ON p.id = sb.product_id
        WHERE p.is_active = true
      `),
    ]);
    const k = kpiRes.rows[0] || {};
    const de = damagedExpiredRes.rows[0] || {};
    const totalStock = Number(k.total_stock || 0);
    const reservedStock = Number(k.reserved_stock || 0);
    const damagedStock = Number(k.damaged_stock || 0);
    const expiredStock = Number(k.expired_stock || 0);
    const computedAvailable = totalStock - reservedStock - damagedStock - expiredStock;
    return {
      totalStock,
      availableStock: Number(k.available_stock || 0),
      computedAvailableStock: computedAvailable,
      reservedStock,
      damagedStock: Number(de.damaged_stock || 0),
      expiredStock: Number(de.expired_stock || 0),
      inventoryValue: Number(k.inventory_value || 0),
      lowStockCount: Number(lowCountRes.rows[0]?.count || 0),
      outOfStockCount: Number(outCountRes.rows[0]?.count || 0),
      stockFormula: "available_stock = total_stock - reserved_stock - damaged_stock - expired_stock",
    };
  },

  async getStockOverview(): Promise<any> {
    const [overview, categoryRes, warehouseRes] = await Promise.all([
      this.getOverview(),
      pool.query(`
        SELECT c.name AS category,
               COALESCE(SUM(sb.total_stock), 0) AS total_stock,
               COALESCE(SUM(sb.available_stock), 0) AS available_stock,
               COALESCE(SUM(sb.reserved_stock), 0) AS reserved_stock,
               COALESCE(SUM(sb.damaged_stock), 0) AS damaged_stock,
               COALESCE(SUM(sb.expired_stock), 0) AS expired_stock
        FROM "Product" p
        JOIN "Category" c ON p.category_id = c.id
        LEFT JOIN "StockBalance" sb ON p.id = sb.product_id
        WHERE p.is_active = true
        GROUP BY c.id, c.name
        ORDER BY total_stock DESC
      `),
      pool.query(`
        SELECT w.id AS warehouse_id, w.name AS warehouse,
               COALESCE(SUM(sb.total_stock), 0) AS total_stock,
               COALESCE(SUM(sb.available_stock), 0) AS available_stock,
               COALESCE(SUM(sb.reserved_stock), 0) AS reserved_stock,
               COALESCE(SUM(sb.damaged_stock), 0) AS damaged_stock,
               COALESCE(SUM(sb.expired_stock), 0) AS expired_stock
        FROM "Warehouse" w
        LEFT JOIN "StockBalance" sb ON w.id = sb.warehouse_id
        LEFT JOIN "Product" p ON p.id = sb.product_id AND p.is_active = true
        GROUP BY w.id, w.name
        ORDER BY total_stock DESC
      `),
    ]);

    const mapRow = (r: any) => {
      const totalStock = Number(r.total_stock || 0);
      const reservedStock = Number(r.reserved_stock || 0);
      const damagedStock = Number(r.damaged_stock || 0);
      const expiredStock = Number(r.expired_stock || 0);
      return {
        ...r,
        totalStock,
        availableStock: Number(r.available_stock || 0),
        computedAvailableStock: totalStock - reservedStock - damagedStock - expiredStock,
        reservedStock,
        damagedStock,
        expiredStock,
      };
    };

    return {
      overview,
      categoryStock: categoryRes.rows.map((r: any) => ({ category: r.category, ...mapRow(r) })),
      warehouseStock: warehouseRes.rows.map((r: any) => ({ warehouseId: r.warehouse_id, warehouse: r.warehouse, ...mapRow(r) })),
    };
  },

  async getWarehouseStock(filters?: { search?: string; page?: number; limit?: number }): Promise<any> {
    const { page, limit, offset } = clampInventoryPage(filters?.page, filters?.limit);
    const params: any[] = [];
    let where = "";
    if (filters?.search?.trim()) {
      params.push(`%${filters.search.trim()}%`);
      where = `WHERE w.name ILIKE $${params.length} OR w.code ILIKE $${params.length}`;
    }
    const countRes = await pool.query(`SELECT COUNT(*)::int AS count FROM "Warehouse" w ${where}`, params);
    params.push(limit, offset);
    const result = await pool.query(
      `SELECT w.id AS warehouse_id, w.name AS warehouse, w.code AS warehouse_code,
              COALESCE(SUM(sb.total_stock), 0) AS total_stock,
              COALESCE(SUM(sb.available_stock), 0) AS available_stock,
              COALESCE(SUM(sb.reserved_stock), 0) AS reserved_stock,
              COALESCE(SUM(sb.damaged_stock), 0) AS damaged_stock,
              COALESCE(SUM(sb.expired_stock), 0) AS expired_stock,
              COUNT(DISTINCT sb.product_id)::int AS product_count
       FROM "Warehouse" w
       LEFT JOIN "StockBalance" sb ON w.id = sb.warehouse_id
       LEFT JOIN "Product" p ON p.id = sb.product_id AND p.is_active = true
       ${where}
       GROUP BY w.id, w.name, w.code
       ORDER BY total_stock DESC, w.name ASC
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );
    const items = result.rows.map((r: any) => {
      const totalStock = Number(r.total_stock || 0);
      const reservedStock = Number(r.reserved_stock || 0);
      const damagedStock = Number(r.damaged_stock || 0);
      const expiredStock = Number(r.expired_stock || 0);
      return {
        warehouseId: r.warehouse_id,
        warehouse: r.warehouse,
        warehouseCode: r.warehouse_code,
        productCount: Number(r.product_count || 0),
        totalStock,
        availableStock: Number(r.available_stock || 0),
        computedAvailableStock: totalStock - reservedStock - damagedStock - expiredStock,
        reservedStock,
        damagedStock,
        expiredStock,
      };
    });
    const total = Number(countRes.rows[0]?.count || 0);
    return { items, pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) } };
  },

  async getLowStock(filters?: { search?: string; warehouseId?: string; page?: number; limit?: number }): Promise<any> {
    const { page, limit, offset } = clampInventoryPage(filters?.page, filters?.limit);
    const params: any[] = [];
    const where: string[] = ["p.is_active = true", "p.minimum_stock > 0"];
    if (filters?.warehouseId) { params.push(filters.warehouseId); where.push(`sb.warehouse_id = $${params.length}`); }
    if (filters?.search?.trim()) { params.push(`%${filters.search.trim()}%`); where.push(`(p.name ILIKE $${params.length} OR p.sku ILIKE $${params.length})`); }
    const whereSql = `WHERE ${where.join(" AND ")}`;
    const base = `
      FROM "Product" p
      LEFT JOIN "StockBalance" sb ON p.id = sb.product_id
      LEFT JOIN "Warehouse" w ON w.id = sb.warehouse_id
      ${whereSql}
      GROUP BY p.id, p.sku, p.name, p.minimum_stock, p.reorder_point, sb.warehouse_id, w.name
      HAVING COALESCE(SUM(sb.total_stock), 0) < p.minimum_stock
    `;
    const countRes = await pool.query(`SELECT COUNT(*)::int AS count FROM (SELECT p.id ${base}) t`, params);
    params.push(limit, offset);
    const result = await pool.query(
      `SELECT p.id, p.sku, p.name, p.minimum_stock, p.reorder_point,
              sb.warehouse_id, w.name AS warehouse_name,
              COALESCE(SUM(sb.total_stock), 0) AS total_stock,
              COALESCE(SUM(sb.available_stock), 0) AS available_stock,
              COALESCE(SUM(sb.reserved_stock), 0) AS reserved_stock,
              COALESCE(SUM(sb.damaged_stock), 0) AS damaged_stock,
              COALESCE(SUM(sb.expired_stock), 0) AS expired_stock
       ${base}
       ORDER BY COALESCE(SUM(sb.total_stock), 0) ASC, p.name ASC
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );
    const items = result.rows.map((r: any) => {
      const totalStock = Number(r.total_stock || 0);
      const reservedStock = Number(r.reserved_stock || 0);
      const damagedStock = Number(r.damaged_stock || 0);
      const expiredStock = Number(r.expired_stock || 0);
      return {
        id: r.id,
        sku: r.sku,
        name: r.name,
        warehouseId: r.warehouse_id,
        warehouseName: r.warehouse_name,
        minimumStock: Number(r.minimum_stock || 0),
        reorderPoint: Number(r.reorder_point || 0),
        totalStock,
        availableStock: Number(r.available_stock || 0),
        computedAvailableStock: totalStock - reservedStock - damagedStock - expiredStock,
        reservedStock,
        damagedStock,
        expiredStock,
      };
    });
    const total = Number(countRes.rows[0]?.count || 0);
    return { items, pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) } };
  },

  async getOutOfStock(filters?: { search?: string; warehouseId?: string; page?: number; limit?: number }): Promise<any> {
    const { page, limit, offset } = clampInventoryPage(filters?.page, filters?.limit);
    const params: any[] = [];
    const where: string[] = ["p.is_active = true"];
    if (filters?.warehouseId) { params.push(filters.warehouseId); where.push(`sb.warehouse_id = $${params.length}`); }
    if (filters?.search?.trim()) { params.push(`%${filters.search.trim()}%`); where.push(`(p.name ILIKE $${params.length} OR p.sku ILIKE $${params.length})`); }
    const whereSql = `WHERE ${where.join(" AND ")}`;
    const base = `
      FROM "Product" p
      LEFT JOIN "StockBalance" sb ON p.id = sb.product_id
      LEFT JOIN "Warehouse" w ON w.id = sb.warehouse_id
      ${whereSql}
      GROUP BY p.id, p.sku, p.name, p.minimum_stock, p.reorder_point, sb.warehouse_id, w.name
      HAVING COALESCE(
        SUM(
          COALESCE(sb.total_stock, 0)
          - COALESCE(sb.reserved_stock, 0)
          - COALESCE(sb.damaged_stock, 0)
          - COALESCE(sb.expired_stock, 0)
        ),
        0
      ) = 0
    `;
    const countRes = await pool.query(`SELECT COUNT(*)::int AS count FROM (SELECT p.id ${base}) t`, params);
    params.push(limit, offset);
    const result = await pool.query(
      `SELECT p.id, p.sku, p.name, p.minimum_stock, p.reorder_point,
              sb.warehouse_id, w.name AS warehouse_name,
              COALESCE(SUM(sb.total_stock), 0) AS total_stock,
              COALESCE(SUM(sb.available_stock), 0) AS available_stock,
              COALESCE(SUM(sb.reserved_stock), 0) AS reserved_stock,
              COALESCE(SUM(sb.damaged_stock), 0) AS damaged_stock,
              COALESCE(SUM(sb.expired_stock), 0) AS expired_stock
       ${base}
       ORDER BY p.name ASC
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );
    const items = result.rows.map((r: any) => {
      const totalStock = Number(r.total_stock || 0);
      const reservedStock = Number(r.reserved_stock || 0);
      const damagedStock = Number(r.damaged_stock || 0);
      const expiredStock = Number(r.expired_stock || 0);
      return {
        id: r.id,
        sku: r.sku,
        name: r.name,
        warehouseId: r.warehouse_id,
        warehouseName: r.warehouse_name,
        minimumStock: Number(r.minimum_stock || 0),
        reorderPoint: Number(r.reorder_point || 0),
        totalStock,
        availableStock: Number(r.available_stock || 0),
        computedAvailableStock: totalStock - reservedStock - damagedStock - expiredStock,
        reservedStock,
        damagedStock,
        expiredStock,
      };
    });
    const total = Number(countRes.rows[0]?.count || 0);
    return { items, pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) } };
  },

  async getDamagedExpired(filters?: { search?: string; warehouseId?: string; type?: "damaged" | "expired" | "all"; page?: number; limit?: number }): Promise<any> {
    const { page, limit, offset } = clampInventoryPage(filters?.page, filters?.limit);
    const type = filters?.type === "damaged" || filters?.type === "expired" ? filters.type : "all";
    const params: any[] = [];
    const where: string[] = ["p.is_active = true"];
    if (filters?.warehouseId) { params.push(filters.warehouseId); where.push(`sb.warehouse_id = $${params.length}`); }
    if (filters?.search?.trim()) { params.push(`%${filters.search.trim()}%`); where.push(`(p.name ILIKE $${params.length} OR p.sku ILIKE $${params.length} OR w.name ILIKE $${params.length})`); }
    const bucketWhere = type === "damaged"
      ? "COALESCE(sb.damaged_stock, 0) > 0"
      : type === "expired"
        ? "COALESCE(sb.expired_stock, 0) > 0"
        : "(COALESCE(sb.damaged_stock, 0) > 0 OR COALESCE(sb.expired_stock, 0) > 0)";
    where.push(bucketWhere);
    const whereSql = `WHERE ${where.join(" AND ")}`;

    const summaryRes = await pool.query(`
      SELECT
        COALESCE(SUM(sb.damaged_stock), 0) AS damaged_stock,
        COALESCE(SUM(sb.expired_stock), 0) AS expired_stock,
        COUNT(*) FILTER (WHERE COALESCE(sb.damaged_stock, 0) > 0)::int AS damaged_rows,
        COUNT(*) FILTER (WHERE COALESCE(sb.expired_stock, 0) > 0)::int AS expired_rows
      FROM "StockBalance" sb
      JOIN "Product" p ON p.id = sb.product_id
      JOIN "Warehouse" w ON w.id = sb.warehouse_id
      ${whereSql}
    `, params);

    const countRes = await pool.query(`
      SELECT COUNT(*)::int AS count
      FROM "StockBalance" sb
      JOIN "Product" p ON p.id = sb.product_id
      JOIN "Warehouse" w ON w.id = sb.warehouse_id
      ${whereSql}
    `, params);

    params.push(limit, offset);
    const result = await pool.query(`
      SELECT sb.product_id, p.name AS product_name, p.sku AS product_sku,
             sb.warehouse_id, w.name AS warehouse_name,
             COALESCE(sb.total_stock, 0) AS total_stock,
             COALESCE(sb.available_stock, 0) AS available_stock,
             COALESCE(sb.reserved_stock, 0) AS reserved_stock,
             COALESCE(sb.damaged_stock, 0) AS damaged_stock,
             COALESCE(sb.expired_stock, 0) AS expired_stock
      FROM "StockBalance" sb
      JOIN "Product" p ON p.id = sb.product_id
      JOIN "Warehouse" w ON w.id = sb.warehouse_id
      ${whereSql}
      ORDER BY (COALESCE(sb.damaged_stock, 0) + COALESCE(sb.expired_stock, 0)) DESC, p.name ASC
      LIMIT $${params.length - 1} OFFSET $${params.length}
    `, params);

    const items = result.rows.map((r: any) => {
      const totalStock = Number(r.total_stock || 0);
      const reservedStock = Number(r.reserved_stock || 0);
      const damagedStock = Number(r.damaged_stock || 0);
      const expiredStock = Number(r.expired_stock || 0);
      return {
        productId: r.product_id,
        productName: r.product_name,
        productSku: r.product_sku,
        warehouseId: r.warehouse_id,
        warehouseName: r.warehouse_name,
        totalStock,
        availableStock: Number(r.available_stock || 0),
        computedAvailableStock: totalStock - reservedStock - damagedStock - expiredStock,
        reservedStock,
        damagedStock,
        expiredStock,
      };
    });
    const s = summaryRes.rows[0] || {};
    const total = Number(countRes.rows[0]?.count || 0);
    return {
      summary: {
        damagedStock: Number(s.damaged_stock || 0),
        expiredStock: Number(s.expired_stock || 0),
        damagedRows: Number(s.damaged_rows || 0),
        expiredRows: Number(s.expired_rows || 0),
        stockFormula: "available_stock = total_stock - reserved_stock - damaged_stock - expired_stock",
        note: "Damaged/expired quantities are from StockBalance buckets. Batch expiry dates are separate batch metadata and are not the same as the expired stock bucket.",
      },
      items,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  },

  async getStockLedger(filters?: { search?: string; productId?: string; warehouseId?: string; transactionType?: string; dateFrom?: string; dateTo?: string; page?: number; limit?: number }): Promise<any> {
    const { page, limit, offset } = clampInventoryPage(filters?.page, filters?.limit);
    const params: any[] = [];
    const where: string[] = [];
    if (filters?.productId) { params.push(filters.productId); where.push(`sm.product_id = $${params.length}`); }
    if (filters?.warehouseId) { params.push(filters.warehouseId); where.push(`sm.warehouse_id = $${params.length}`); }
    if (filters?.transactionType?.trim()) { params.push(filters.transactionType.trim()); where.push(`sm.transaction_type = $${params.length}`); }
    if (filters?.dateFrom) { const d = new Date(filters.dateFrom); if (!Number.isNaN(d.getTime())) { params.push(d.toISOString()); where.push(`sm.created_at >= $${params.length}::timestamptz`); } }
    if (filters?.dateTo) { const d = new Date(filters.dateTo); if (!Number.isNaN(d.getTime())) { params.push(d.toISOString()); where.push(`sm.created_at <= $${params.length}::timestamptz`); } }
    if (filters?.search?.trim()) { params.push(`%${filters.search.trim()}%`); where.push(`(p.name ILIKE $${params.length} OR p.sku ILIKE $${params.length} OR w.name ILIKE $${params.length} OR sm.reference_id ILIKE $${params.length} OR sm.transaction_type ILIKE $${params.length})`); }
    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

    const countRes = await pool.query(`
      SELECT COUNT(*)::int AS count
      FROM "StockMovement" sm
      LEFT JOIN "Product" p ON sm.product_id = p.id
      LEFT JOIN "Warehouse" w ON sm.warehouse_id = w.id
      ${whereSql}
    `, params);

    params.push(limit, offset);
    const result = await pool.query(`
      SELECT sm.id, sm.product_id, sm.warehouse_id, sm.user_id,
             sm.transaction_type, sm.quantity, sm.previous_stock, sm.new_stock,
             sm.reference_id, sm.reference_type, sm.created_at,
             u.name AS user_name, p.sku, p.name AS product_name, w.name AS warehouse_name
      FROM "StockMovement" sm
      LEFT JOIN "User" u ON sm.user_id = u.id
      LEFT JOIN "Product" p ON sm.product_id = p.id
      LEFT JOIN "Warehouse" w ON sm.warehouse_id = w.id
      ${whereSql}
      ORDER BY sm.created_at DESC
      LIMIT $${params.length - 1} OFFSET $${params.length}
    `, params);

    const items = result.rows.map((row: any) => ({
      transactionId: row.id,
      productId: row.product_id,
      productName: row.product_name,
      productSku: row.sku,
      warehouseId: row.warehouse_id,
      warehouseName: row.warehouse_name,
      transactionType: row.transaction_type,
      quantity: Number(row.quantity || 0),
      previousStock: Number(row.previous_stock || 0),
      newStock: Number(row.new_stock || 0),
      referenceNumber: row.reference_id || "",
      referenceType: row.reference_type || "",
      userId: row.user_id,
      userName: row.user_name,
      date: row.created_at,
      remarks: `${row.transaction_type || ""}${row.reference_type ? ` - ${row.reference_type}` : ""}`,
    }));
    const total = Number(countRes.rows[0]?.count || 0);
    return { items, pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) } };
  },
};
/* eslint-enable @typescript-eslint/no-explicit-any */

// ============ BATCH EXPIRY SERVICE (ProductBatch) ============

export const batchExpiryService = {
  async getAll(filters?: {
    search?: string | null;
    productId?: string | null;
    warehouseId?: string | null;
    status?: string | null;
  }): Promise<any[]> {
    const params: any[] = [];
    let paramCount = 0;
    const conditions: string[] = ['pb.is_active = true'];

    if (filters?.productId) {
      paramCount++;
      conditions.push(`pb.product_id = $${paramCount}`);
      params.push(filters.productId);
    }
    if (filters?.search) {
      paramCount++;
      conditions.push(`(pb.batch_number ILIKE $${paramCount} OR p.name ILIKE $${paramCount} OR p.sku ILIKE $${paramCount})`);
      params.push(`%${filters.search}%`);
    }
    if (filters?.status === 'active') {
      conditions.push('pb.expiry_date > NOW()');
    } else if (filters?.status === 'expired') {
      conditions.push('pb.expiry_date <= NOW()');
    } else if (filters?.status === 'alert') {
      conditions.push("pb.expiry_date BETWEEN NOW() AND NOW() + INTERVAL '30 days'");
    }

    const where = `WHERE ${conditions.join(' AND ')}`;
    const result = await pool.query(
      `SELECT pb.id, pb.product_id, pb.batch_number, pb.expiry_date, pb.manufacturing_date,
              pb.quantity, pb.current_stock, pb.min_stock_level, pb.max_stock_level, pb.is_active,
              p.name AS product_name, p.sku AS product_sku
       FROM "ProductBatch" pb
       JOIN "Product" p ON p.id = pb.product_id
       ${where}
       ORDER BY pb.expiry_date ASC NULLS LAST`,
      params
    );
    return result.rows.map((row) => ({
      id: row.id,
      productId: row.product_id,
      productName: row.product_name,
      productSku: row.product_sku,
      batchNumber: row.batch_number,
      expiryDate: row.expiry_date,
      manufacturingDate: row.manufacturing_date,
      quantity: row.quantity,
      currentStock: row.current_stock,
      minStockLevel: row.min_stock_level,
      maxStockLevel: row.max_stock_level,
      isActive: row.is_active,
    }));
  },

  async getById(id: string): Promise<any | null> {
    const result = await pool.query(
      `SELECT pb.id, pb.product_id, pb.batch_number, pb.expiry_date, pb.manufacturing_date,
              pb.quantity, pb.current_stock, pb.min_stock_level, pb.max_stock_level, pb.is_active,
              p.name AS product_name, p.sku AS product_sku
       FROM "ProductBatch" pb
       JOIN "Product" p ON p.id = pb.product_id
       WHERE pb.id = $1`,
      [id]
    );
    if (result.rows.length === 0) return null;
    const row = result.rows[0];
    return {
      id: row.id,
      productId: row.product_id,
      productName: row.product_name,
      productSku: row.product_sku,
      batchNumber: row.batch_number,
      expiryDate: row.expiry_date,
      manufacturingDate: row.manufacturing_date,
      quantity: row.quantity,
      currentStock: row.current_stock,
      minStockLevel: row.min_stock_level,
      maxStockLevel: row.max_stock_level,
      isActive: row.is_active,
    };
  },

  async create(data: import('../lib/validations').BatchExpiryFormValues, actorUserId: string): Promise<any> {
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    try {
      return await withTransaction(async (client) => {
        const result = await client.query(
          `INSERT INTO "ProductBatch" (product_id, batch_number, expiry_date, manufacturing_date,
                                       quantity, current_stock, min_stock_level, max_stock_level, is_active)
           VALUES ($1, $2, $3, $4, $5, $5, $6, $7, true) RETURNING *`,
          [
            data.productId,
            data.batchNumber,
            data.expiryDate,
            null, // manufacturingDate not in form
            data.quantity,
            0,
            null,
          ]
        );
        const row = result.rows[0];
        await writeAuditLog(client, {
          action: "CREATE",
          entityType: "ProductBatch",
          entityId: row.id,
          userId: actorUserId,
          details: { productId: row.product_id, batchNumber: row.batch_number, quantity: row.quantity },
        });
        return {
          id: row.id,
          productId: row.product_id,
          batchNumber: row.batch_number,
          expiryDate: row.expiry_date,
          quantity: row.quantity,
          currentStock: row.current_stock,
          isActive: row.is_active,
        };
      });
    } catch (error: any) {
      throw mapDatabaseError(error);
    }
  },

  async update(id: string, data: Partial<import('../lib/validations').BatchExpiryFormValues>, actorUserId: string): Promise<any | null> {
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    try {
      return await withTransaction(async (client) => {
        // Only safe metadata fields are updatable — quantity changes require stock transactions
        const result = await client.query(
          `UPDATE "ProductBatch"
           SET batch_number = COALESCE($1, batch_number),
               expiry_date  = COALESCE($2, expiry_date),
               is_active    = COALESCE($3, is_active)
           WHERE id = $4
           RETURNING *`,
          [data.batchNumber ?? null, data.expiryDate ?? null, (data as any).isActive ?? null, id]
        );
        if (result.rows.length === 0) return null;
        const row = result.rows[0];
        await writeAuditLog(client, {
          action: "UPDATE",
          entityType: "ProductBatch",
          entityId: id,
          userId: actorUserId,
          details: { batchNumber: row.batch_number, isActive: row.is_active },
        });
        return {
          id: row.id,
          productId: row.product_id,
          batchNumber: row.batch_number,
          expiryDate: row.expiry_date,
          quantity: row.quantity,
          currentStock: row.current_stock,
          isActive: row.is_active,
        };
      });
    } catch (error: any) {
      throw mapDatabaseError(error);
    }
  },

  async delete(id: string, actorUserId: string): Promise<boolean> {
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    return await withTransaction(async (client) => {
      const result = await client.query(
        'UPDATE "ProductBatch" SET is_active = false WHERE id = $1 RETURNING id, batch_number, product_id',
        [id]
      );
      const deleted = (result.rowCount ?? 0) > 0;
      if (deleted) {
        await writeAuditLog(client, {
          action: "DELETE",
          entityType: "ProductBatch",
          entityId: id,
          userId: actorUserId,
          details: { batchNumber: result.rows[0].batch_number, productId: result.rows[0].product_id, softDelete: true },
        });
      }
      return deleted;
    });
  },
};

// ============ GLOBAL SEARCH SERVICE ============

export const globalSearchService = {
  async search(query: string): Promise<Record<string, any[]>> {
    const q = `%${query}%`;
    const [products, categories, brands, suppliers, customers] = await Promise.all([
      pool.query(
        `SELECT id, sku, name, selling_price, is_active FROM "Product"
         WHERE is_active = true AND (name ILIKE $1 OR sku ILIKE $1 OR barcode ILIKE $1)
         ORDER BY name LIMIT 10`,
        [q]
      ),
      pool.query(`SELECT id, name, is_active FROM "Category" WHERE is_active = true AND name ILIKE $1 ORDER BY name LIMIT 5`, [q]),
      pool.query(`SELECT id, name, is_active FROM "Brand" WHERE is_active = true AND name ILIKE $1 ORDER BY name LIMIT 5`, [q]),
      pool.query(`SELECT id, name, company_name, contact_person, is_active FROM "Supplier" WHERE is_active = true AND (name ILIKE $1 OR company_name ILIKE $1 OR contact_person ILIKE $1) ORDER BY name LIMIT 5`, [q]),
      pool.query(`SELECT id, name, contact_person, is_active FROM "Customer" WHERE is_active = true AND (name ILIKE $1 OR contact_person ILIKE $1) ORDER BY name LIMIT 5`, [q]),
    ]);

    return {
      products: products.rows,
      categories: categories.rows,
      brands: brands.rows,
      suppliers: suppliers.rows,
      customers: customers.rows,
    };
  },
};

// ============ BARCODE/QR SERVICE (read-only from Product) ============

export const barcodeQrService = {
  async getAll(filters?: {
    search?: string | null;
    productId?: string | null;
    type?: string | null;
  }): Promise<any[]> {
    const params: any[] = [];
    let paramCount = 0;
    const conditions: string[] = [];

    if (filters?.productId) {
      paramCount++;
      conditions.push(`id = $${paramCount}`);
      params.push(filters.productId);
    }
    if (filters?.search) {
      paramCount++;
      conditions.push(`(name ILIKE $${paramCount} OR sku ILIKE $${paramCount} OR barcode ILIKE $${paramCount} OR qr_code ILIKE $${paramCount})`);
      params.push(`%${filters.search}%`);
    }
    if (filters?.type === 'barcode') {
      conditions.push('barcode IS NOT NULL');
    } else if (filters?.type === 'qr') {
      conditions.push('qr_code IS NOT NULL');
    } else {
      conditions.push('(barcode IS NOT NULL OR qr_code IS NOT NULL)');
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const result = await pool.query(
      `SELECT id, sku, name, barcode, qr_code, is_active FROM "Product" ${where} ORDER BY name LIMIT 100`,
      params
    );
    return result.rows.map((row) => ({
      id: row.id,
      productId: row.id,
      productName: row.name,
      productSku: row.sku,
      type: row.barcode ? 'barcode' : 'qr',
      value: row.barcode || row.qr_code || '',
      isActive: row.is_active,
    }));
  },

  async getById(id: string): Promise<any | null> {
    const result = await pool.query(
      `SELECT id, sku, name, barcode, qr_code, is_active FROM "Product" WHERE id = $1`,
      [id]
    );
    if (result.rows.length === 0) return null;
    const row = result.rows[0];
    return {
      id: row.id,
      productId: row.id,
      productName: row.name,
      productSku: row.sku,
      type: row.barcode ? 'barcode' : 'qr',
      value: row.barcode || row.qr_code || '',
      isActive: row.is_active,
    };
  },

  async create(_data: import('../lib/validations').BarcodeQRFormValues, _actorUserId?: string): Promise<any> {
    throw new DatabaseError(
      'Barcode/QR module requires a dedicated BarcodeQR table. Product barcode/qr_code columns are read-only via this endpoint. Please ask your DBA to provision the BarcodeQR table.'
    );
  },

  async update(_id: string, _data: Partial<import('../lib/validations').BarcodeQRFormValues>, _actorUserId?: string): Promise<any | null> {
    throw new DatabaseError(
      'Barcode/QR module requires a dedicated BarcodeQR table. Product barcode/qr_code columns are read-only via this endpoint. Please ask your DBA to provision the BarcodeQR table.'
    );
  },

  async delete(_id: string, _actorUserId?: string): Promise<boolean> {
    throw new DatabaseError(
      'Barcode/QR module requires a dedicated BarcodeQR table. Product barcode/qr_code columns are read-only via this endpoint. Please ask your DBA to provision the BarcodeQR table.'
    );
  },
};

// ============ DELIVERY ORDER SERVICE (stub — requires schema) ============
export const deliveryService = {
  async getAll(..._args: any[]): Promise<any[]> {
    throw new DatabaseError(
      'Delivery module is not available. It requires DeliveryOrder and SalesOrder tables which do not exist in this database.'
    );
  },
  async getById(..._args: any[]): Promise<any> {
    throw new DatabaseError(
      'Delivery module is not available. It requires DeliveryOrder and SalesOrder tables which do not exist in this database.'
    );
  },
  async create(..._args: any[]): Promise<any> {
    throw new DatabaseError(
      'Delivery module is not available. It requires DeliveryOrder and SalesOrder tables which do not exist in this database.'
    );
  },
  async update(..._args: any[]): Promise<any> {
    throw new DatabaseError(
      'Delivery module is not available. It requires DeliveryOrder and SalesOrder tables which do not exist in this database.'
    );
  },
  async delete(..._args: any[]): Promise<boolean> {
    throw new DatabaseError(
      'Delivery module is not available. It requires DeliveryOrder and SalesOrder tables which do not exist in this database.'
    );
  },
};

// ============ NOTIFICATION SERVICE (stub — requires schema) ============
export const notificationService = {
  async getAll(..._args: any[]): Promise<any[]> {
    throw new DatabaseError(
      'Notification module is not available. It requires a Notification table which does not exist in this database.'
    );
  },
  async create(..._args: any[]): Promise<any> {
    throw new DatabaseError(
      'Notification module is not available. It requires a Notification table which does not exist in this database.'
    );
  },
};

// ============ SALES ORDER SERVICE ============

const SALE_NUMBER_PREFIX = "SALE-";

function paymentStatusFor(paid: number, due: number): "Unpaid" | "Partial" | "Paid" {
  if (due <= 0) return "Paid";
  return paid > 0 ? "Partial" : "Unpaid";
}

export const salesOrderService = {
  async getAll(filters?: {
    search?: string;
    customerId?: string | null;
    status?: string;
    paymentStatus?: string;
    dateFrom?: Date;
    dateTo?: Date;
  }) {
    let query = `
      SELECT s.id, s.sale_number, s.customer_id, s.customer_name, s.warehouse_id, s.status,
             s.total_amount, s.discount, s.tax, s.grand_total, s.paid_amount, s.due_amount,
             s.payment_status, s.payment_method, s.notes, s.created_at, s.updated_at,
             COALESCE(c.name, s.customer_name, 'Walk-in') AS customer_display,
             w.name AS warehouse_name
      FROM "SalesOrder" s
      LEFT JOIN "Customer" c ON s.customer_id = c.id
      LEFT JOIN "Warehouse" w ON s.warehouse_id = w.id
    `;
    const params: any[] = [];
    let paramCount = 0;

    if (filters?.search?.trim()) {
      paramCount++;
      query += ` ${paramCount === 1 ? "WHERE" : "AND"} (s.sale_number ILIKE $${paramCount} OR c.name ILIKE $${paramCount} OR s.customer_name ILIKE $${paramCount})`;
      params.push(`%${filters.search.trim()}%`);
    }
    if (filters?.customerId) {
      paramCount++;
      query += ` ${paramCount === 1 ? "WHERE" : "AND"} s.customer_id = $${paramCount}`;
      params.push(filters.customerId);
    }
    if (filters?.status) {
      paramCount++;
      query += ` ${paramCount === 1 ? "WHERE" : "AND"} s.status = $${paramCount}::sales_order_status_enum`;
      params.push(filters.status);
    }
    if (filters?.paymentStatus) {
      paramCount++;
      query += ` ${paramCount === 1 ? "WHERE" : "AND"} s.payment_status = $${paramCount}`;
      params.push(filters.paymentStatus);
    }
    if (filters?.dateFrom) {
      paramCount++;
      query += ` ${paramCount === 1 ? "WHERE" : "AND"} s.created_at >= $${paramCount}`;
      params.push(filters.dateFrom);
    }
    if (filters?.dateTo) {
      paramCount++;
      query += ` ${paramCount === 1 ? "WHERE" : "AND"} s.created_at <= $${paramCount}`;
      params.push(filters.dateTo);
    }

    query += " ORDER BY s.created_at DESC";

    const result = await pool.query(query, params);
    return result.rows.map((row) => ({
      id: row.id,
      saleNumber: row.sale_number,
      customerId: row.customer_id,
      customerName: row.customer_display,
      warehouseId: row.warehouse_id,
      warehouseName: row.warehouse_name,
      status: row.status,
      totalAmount: row.total_amount,
      discount: row.discount,
      tax: row.tax,
      grandTotal: row.grand_total,
      paidAmount: row.paid_amount,
      dueAmount: row.due_amount,
      paymentStatus: row.payment_status,
      paymentMethod: row.payment_method,
      notes: row.notes,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      // Keep the legacy `pos` consumer shape working (purchase-page style contract).
      poNumber: row.sale_number,
      supplier: { name: row.customer_display },
    }));
  },

  async getById(id: string) {
    const saleResult = await pool.query(
      `SELECT s.*, COALESCE(c.name, s.customer_name, 'Walk-in') AS customer_display,
              w.name AS warehouse_name, c.phone AS customer_phone, c.address AS customer_address,
              c.email AS customer_email
       FROM "SalesOrder" s
       LEFT JOIN "Customer" c ON s.customer_id = c.id
       LEFT JOIN "Warehouse" w ON s.warehouse_id = w.id
       WHERE s.id = $1`,
      [id]
    );
    if (saleResult.rows.length === 0) return null;
    const sale = saleResult.rows[0];

    const itemsResult = await pool.query(
      `SELECT si.id, si.product_id, si.quantity, si.unit_price, si.discount, si.tax, si.total_amount,
              p.name AS product_name, p.sku AS product_sku
       FROM "SalesOrderItem" si
       LEFT JOIN "Product" p ON si.product_id = p.id
       WHERE si.sale_id = $1
       ORDER BY si.id`,
      [id]
    );

    const paymentsResult = await pool.query(
      'SELECT id, amount, method, paid_at, notes FROM "SalesOrderPayment" WHERE sale_id = $1 ORDER BY paid_at',
      [id]
    );

    return {
      id: sale.id,
      saleNumber: sale.sale_number,
      customerId: sale.customer_id,
      customerName: sale.customer_display,
      customerPhone: sale.customer_phone,
      customerEmail: sale.customer_email,
      customerAddress: sale.customer_address,
      customer: sale.customer_id ? { id: sale.customer_id, name: sale.customer_display } : null,
      warehouseId: sale.warehouse_id,
      warehouseName: sale.warehouse_name,
      status: sale.status,
      totalAmount: sale.total_amount,
      discount: sale.discount,
      tax: sale.tax,
      grandTotal: sale.grand_total,
      paidAmount: sale.paid_amount,
      dueAmount: sale.due_amount,
      paymentStatus: sale.payment_status,
      paymentMethod: sale.payment_method,
      notes: sale.notes,
      createdAt: sale.created_at,
      updatedAt: sale.updated_at,
      items: itemsResult.rows.map((item) => ({
        id: item.id,
        productId: item.product_id,
        productName: item.product_name,
        productSku: item.product_sku,
        quantity: item.quantity,
        unitPrice: item.unit_price,
        discount: item.discount,
        tax: item.tax,
        totalAmount: item.total_amount,
      })),
      payments: paymentsResult.rows.map((p) => ({
        id: p.id,
        amount: p.amount,
        method: p.method,
        paidAt: p.paid_at,
        notes: p.notes,
      })),
      // Legacy contract aliases kept for the purchase-page style consumer.
      poNumber: sale.sale_number,
      supplier: { name: sale.customer_display },
    };
  },

  async create(data: any, items: any[], actorUserId: string) {
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    if (!Array.isArray(items) || items.length === 0) {
      throw new DatabaseError("At least one sale item is required.");
    }
    if (!data.warehouseId) {
      throw new DatabaseError("A warehouse must be selected for the sale (stock is deducted from it).");
    }
    for (const item of items) {
      if (!item?.productId) throw new DatabaseError("Every item requires a product.");
      if (!(Number(item.quantity) > 0)) throw new DatabaseError("Item quantity must be positive.");
      if (!(Number(item.unitPrice) >= 0)) throw new DatabaseError("Item unit price is invalid.");
    }
    const isWalkIn = !data.customerId;
    if (isWalkIn && !String(data.customerName ?? "").trim()) {
      throw new DatabaseError("Walk-in sales require a customer name.");
    }

    const createResult = await withTransaction(async (client) => {
      // Validate warehouse
      const warehouseCheck = await client.query('SELECT id FROM "Warehouse" WHERE id = $1', [data.warehouseId]);
      if (warehouseCheck.rows.length === 0) {
        throw new DatabaseError("Selected warehouse does not exist.");
      }
      // Validate customer (if any)
      if (data.customerId) {
        const customerCheck = await client.query('SELECT id FROM "Customer" WHERE id = $1', [data.customerId]);
        if (customerCheck.rows.length === 0) {
          throw new DatabaseError("Selected customer does not exist.");
        }
      }
      // Validate products exist
      const productIds = [...new Set(items.map((i) => i.productId))];
      const productCheck = await client.query('SELECT id, selling_price FROM "Product" WHERE id = ANY($1::uuid[])', [productIds]);
      if (productCheck.rows.length !== productIds.length) {
        throw new DatabaseError("One or more selected products do not exist.");
      }

      // Lock stock rows (FOR UPDATE) and verify availability before writing anything
      for (const item of items) {
        const stockResult = await client.query(
          'SELECT total_stock, available_stock FROM "StockBalance" WHERE warehouse_id = $1 AND product_id = $2 FOR UPDATE',
          [data.warehouseId, item.productId]
        );
        const available = stockResult.rows.length > 0 ? Number(stockResult.rows[0].available_stock) : 0;
        const product = productCheck.rows.find((r) => r.id === item.productId);
        const label = product ? `product ${item.productId}` : "product";
        if (available < Number(item.quantity)) {
          throw new DatabaseError(`Insufficient stock for ${label}. Available: ${available}, requested: ${item.quantity}.`);
        }
      }

      // Authoritative totals
      let totalAmount = 0;
      const computedItems = items.map((item) => {
        const quantity = Number(item.quantity);
        const unitPrice = Number(item.unitPrice);
        const itemDiscount = Number(item.discount || 0);
        const itemTax = Number(item.tax || 0);
        const lineGross = quantity * unitPrice;
        const itemTotal = lineGross - itemDiscount + itemTax;
        totalAmount += itemTotal;
        return { ...item, quantity, unitPrice, discount: itemDiscount, tax: itemTax, total: itemTotal };
      });

      const discount = Number(data.discount || 0);
      const tax = Number(data.tax || 0);
      if (discount < 0 || tax < 0) throw new DatabaseError("Discount and tax cannot be negative.");
      const grandTotal = totalAmount - discount + tax;
      if (grandTotal < 0) throw new DatabaseError("Grand total cannot be negative.");

      const paidAmount = Number(data.paidAmount || 0);
      if (paidAmount < 0) throw new DatabaseError("Paid amount cannot be negative.");
      if (paidAmount > grandTotal + 1e-9) {
        throw new DatabaseError("Paid amount cannot exceed the grand total.");
      }
      const dueAmount = Math.max(0, grandTotal - paidAmount);
      const paymentStatus = paymentStatusFor(paidAmount, dueAmount);

      const saleNumber = String(data.saleNumber ?? "").trim() || `${SALE_NUMBER_PREFIX}${Date.now()}`;

      const saleResult = await client.query(
        `INSERT INTO "SalesOrder" (sale_number, customer_id, customer_name, warehouse_id, status, total_amount, discount, tax, grand_total, paid_amount, due_amount, payment_status, payment_method, notes)
         VALUES ($1, $2, $3, $4, $5::sales_order_status_enum, $6, $7, $8, $9, $10, $11, $12, $13, $14)
         RETURNING *`,
        [
          saleNumber,
          data.customerId ?? null,
          isWalkIn ? String(data.customerName).trim() : null,
          data.warehouseId,
          data.status ?? "Completed",
          totalAmount,
          discount,
          tax,
          grandTotal,
          paidAmount,
          dueAmount,
          paymentStatus,
          data.paymentMethod ?? "Cash",
          data.notes ?? null,
        ]
      );
      const sale = saleResult.rows[0];

      // Insert items, deduct stock, write movements ΓÇö all inside the transaction
      for (const item of computedItems) {
        await client.query(
          `INSERT INTO "SalesOrderItem" (sale_id, product_id, quantity, unit_price, discount, tax, total_amount)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [sale.id, item.productId, item.quantity, item.unitPrice, item.discount, item.tax, item.total]
        );

        const out = await upsertStockBalance(client, data.warehouseId, item.productId, -item.quantity);
        await insertStockMovement(client, {
          productId: item.productId,
          warehouseId: data.warehouseId,
          transactionType: "STOCK_OUT",
          quantity: item.quantity,
          previousStock: out.previousStock,
          newStock: out.newStock,
          referenceId: sale.id,
          referenceType: "SALE",
          userId: actorUserId,
        });
      }

      // Record initial payment + outstanding balance
      if (paidAmount > 0) {
        await client.query(
          'INSERT INTO "SalesOrderPayment" (sale_id, amount, method, notes) VALUES ($1, $2, $3, $4)',
          [sale.id, paidAmount, data.paymentMethod ?? "Cash", "Initial payment at sale"]
        );
      }
      if (dueAmount > 0 && data.customerId) {
        await client.query(
          'UPDATE "Customer" SET outstanding_balance = outstanding_balance + $1, updated_at = NOW() WHERE id = $2',
          [dueAmount, data.customerId]
        );
      }

      await writeAuditLog(client, {
        action: "CREATE",
        entityType: "SalesOrder",
        entityId: sale.id,
        userId: actorUserId,
        details: {
          saleNumber: sale.sale_number,
          customerId: data.customerId ?? null,
          warehouseId: data.warehouseId,
          grandTotal,
          paidAmount,
          dueAmount,
          status: sale.status,
        },
      });

      return { id: sale.id };
    });

    return this.getById(createResult.id);
  },

  async update(id: string, data: any, _items?: any[], actorUserId?: string) {
    // Support legacy call shape update(id, data, actorUserId)
    if (typeof _items === "string" && !actorUserId) {
      actorUserId = _items;
      _items = undefined;
    }
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    if (Array.isArray(_items) && _items.length > 0) {
      throw new DatabaseError("Sale items cannot be edited after stock has been deducted. Create a new sale instead.");
    }

    try {
      return await withTransaction(async (client) => {
        const existing = await client.query('SELECT * FROM "SalesOrder" WHERE id = $1 FOR UPDATE', [id]);
        if (existing.rows.length === 0) return null;
        const current = existing.rows[0];
        const newStatus = data.status ?? current.status;
        const allowed = ["Draft", "Confirmed", "Completed", "Cancelled"];
        if (!allowed.includes(newStatus)) {
          throw new DatabaseError("Invalid status.");
        }

        const isCancelling = current.status !== "Cancelled" && newStatus === "Cancelled";

        if (isCancelling) {
          // Restock every sold item in this transaction
          const itemsResult = await client.query('SELECT product_id, quantity FROM "SalesOrderItem" WHERE sale_id = $1', [id]);
          for (const item of itemsResult.rows) {
            const inn = await upsertStockBalance(client, current.warehouse_id, item.product_id, Number(item.quantity));
            await insertStockMovement(client, {
              productId: item.product_id,
              warehouseId: current.warehouse_id,
              transactionType: "STOCK_IN",
              quantity: Number(item.quantity),
              previousStock: inn.previousStock,
              newStock: inn.newStock,
              referenceId: id,
              referenceType: "SALE_CANCEL",
              userId: actorUserId,
            });
          }
          // Clear the customer's outstanding balance for the cancelled sale
          if (Number(current.due_amount) > 0 && current.customer_id) {
            await client.query(
              'UPDATE "Customer" SET outstanding_balance = GREATEST(outstanding_balance - $1, 0), updated_at = NOW() WHERE id = $2',
              [Number(current.due_amount), current.customer_id]
            );
          }
        }

        await client.query(
          `UPDATE "SalesOrder" SET status = $1::sales_order_status_enum, payment_method = $2, notes = $3, updated_at = NOW()
           WHERE id = $4`,
          [
            newStatus,
            data.paymentMethod ?? current.payment_method,
            data.notes !== undefined ? data.notes : current.notes,
            id,
          ]
        );

        await writeAuditLog(client, {
          action: newStatus === "Cancelled" ? "CANCEL" : "UPDATE",
          entityType: "SalesOrder",
          entityId: id,
          userId: actorUserId,
          details: {
            saleNumber: current.sale_number,
            previousStatus: current.status,
            newStatus,
            restocked: isCancelling,
          },
        });

        return this.getById(id);
      });
    } catch (error: any) {
      throw mapDatabaseError(error);
    }
  },

  async delete(id: string, actorUserId: string): Promise<boolean> {
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    try {
      return await withTransaction(async (client) => {
        const existing = await client.query('SELECT status FROM "SalesOrder" WHERE id = $1 FOR UPDATE', [id]);
        if (existing.rows.length === 0) return false;
        const status = existing.rows[0].status as string;
        if (status !== "Draft" && status !== "Cancelled") {
          throw new DatabaseError(`Only Draft or Cancelled sales can be deleted. This one is ${status}. Cancel it first to restore stock.`);
        }
        const result = await client.query('DELETE FROM "SalesOrder" WHERE id = $1', [id]);
        const deleted = (result.rowCount ?? 0) > 0;
        if (deleted) {
          await writeAuditLog(client, {
            action: "DELETE",
            entityType: "SalesOrder",
            entityId: id,
            userId: actorUserId,
            details: { previousStatus: status },
          });
        }
        return deleted;
      });
    } catch (error: any) {
      throw mapDatabaseError(error);
    }
  },

  /** Record an additional payment against a sale. */
  async recordPayment(id: string, amount: number, method: string, notes?: string | null, actorUserId?: string) {
    // Support legacy call shape recordPayment(id, amount, method, actorUserId)
    if (typeof notes === "string" && !actorUserId && notes.length > 20 && /^[0-9a-f-]{36}$/i.test(notes)) {
      actorUserId = notes;
      notes = null;
    }
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    if (!(amount > 0)) throw new DatabaseError("Payment amount must be positive.");

    try {
      return await withTransaction(async (client) => {
        const existing = await client.query('SELECT * FROM "SalesOrder" WHERE id = $1 FOR UPDATE', [id]);
        if (existing.rows.length === 0) return null;
        const current = existing.rows[0];
        if (current.status === "Cancelled") {
          throw new DatabaseError("This sale is cancelled ΓÇö no payments can be recorded.");
        }
        const due = Number(current.due_amount);
        if (amount > due + 1e-9) {
          throw new DatabaseError(`Payment of ${amount.toFixed(2)} exceeds the due amount of ${due.toFixed(2)}.`);
        }

        await client.query(
          'INSERT INTO "SalesOrderPayment" (sale_id, amount, method, notes) VALUES ($1, $2, $3, $4)',
          [id, amount, method, notes ?? null]
        );

        const newPaid = Number(current.paid_amount) + amount;
        const newDue = Math.max(0, due - amount);
        const newStatus = paymentStatusFor(newPaid, newDue);
        await client.query(
          'UPDATE "SalesOrder" SET paid_amount = $1, due_amount = $2, payment_status = $3, payment_method = $4, updated_at = NOW() WHERE id = $5',
          [newPaid, newDue, newStatus, method, id]
        );
        if (current.customer_id && amount > 0) {
          await client.query(
            'UPDATE "Customer" SET outstanding_balance = GREATEST(outstanding_balance - $1, 0), updated_at = NOW() WHERE id = $2',
            [amount, current.customer_id]
          );
        }

        await writeAuditLog(client, {
          action: "PAYMENT",
          entityType: "SalesOrder",
          entityId: id,
          userId: actorUserId!,
          details: { saleNumber: current.sale_number, amount, method, newPaid, newDue, paymentStatus: newStatus },
        });

        return this.getById(id);
      });
    } catch (error: any) {
      throw mapDatabaseError(error);
    }
  },
};


// ============ SYSTEM SETTINGS SERVICE (key-value) ============
export const systemSettingsService = {
  async ensureTable(): Promise<void> {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS "SystemSettings" (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        key VARCHAR(100) UNIQUE NOT NULL,
        value TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMP DEFAULT NOW(),
        updated_at TIMESTAMP DEFAULT NOW()
      )
    `);
  },

  async getAll(filters?: { key?: string }): Promise<Array<{ id: string; key: string; value: string; createdAt: Date; updatedAt: Date }>> {
    await this.ensureTable();
    let query = 'SELECT id, key, value, created_at, updated_at FROM "SystemSettings"';
    const params: any[] = [];
    if (filters?.key) {
      query += " WHERE key = $1";
      params.push(filters.key);
    }
    query += " ORDER BY key ASC";
    const result = await pool.query(query, params);
    return result.rows.map((row) => ({
      id: row.id,
      key: row.key,
      value: row.value,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
  },

  async create(data: { key: string; value: string }, actorUserId: string): Promise<{ id: string; key: string; value: string; createdAt: Date; updatedAt: Date }> {
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    await this.ensureTable();
    return await withTransaction(async (client) => {
      const existing = await client.query('SELECT id, value FROM "SystemSettings" WHERE key = $1', [data.key]);
      const result = await client.query(
        `INSERT INTO "SystemSettings" (key, value)
         VALUES ($1, $2)
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()
         RETURNING id, key, value, created_at, updated_at`,
        [data.key, data.value]
      );
      const row = result.rows[0];
      await writeAuditLog(client, {
        action: existing.rows.length > 0 ? "UPDATE" : "CREATE",
        entityType: "SystemSettings",
        entityId: row.id,
        userId: actorUserId,
        details: { key: row.key, previousValue: existing.rows[0]?.value ?? null },
      });
      return {
        id: row.id,
        key: row.key,
        value: row.value,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };
    });
  },
};


// ============ PURCHASE RETURN SERVICE ============

export const purchaseReturnService = {
  async getAll(filters?: {
    search?: string;
    supplierId?: string | null;
    warehouseId?: string | null;
    purchaseId?: string | null;
    grnId?: string | null;
    status?: string;
    dateFrom?: Date;
    dateTo?: Date;
  }) {
    let query = `
      SELECT pr.id, pr.return_number, pr.purchase_id, pr.grn_id, pr.supplier_id, pr.warehouse_id,
             pr.status, pr.reason, pr.notes, pr.created_at, pr.updated_at,
             s.name AS supplier_name, w.name AS warehouse_name, p.po_number AS po_number, g.grn_number AS grn_number
      FROM "PurchaseReturn" pr
      LEFT JOIN "Supplier" s ON pr.supplier_id = s.id
      LEFT JOIN "Warehouse" w ON pr.warehouse_id = w.id
      LEFT JOIN "PurchaseOrder" p ON pr.purchase_id = p.id
      LEFT JOIN "GoodsReceivedNote" g ON pr.grn_id = g.id
    `;
    const params: any[] = [];
    let paramCount = 0;
    const addFilter = (clause: string, value: any) => {
      paramCount++;
      query += ` ${paramCount === 1 ? "WHERE" : "AND"} ${clause.replace(/\$N/g, `$${paramCount}`)}`;
      params.push(value);
    };

    if (filters?.search?.trim()) {
      addFilter("(pr.return_number ILIKE $N OR s.name ILIKE $N)", `%${filters.search.trim()}%`);
    }
    if (filters?.supplierId) addFilter("pr.supplier_id = $N", filters.supplierId);
    if (filters?.warehouseId) addFilter("pr.warehouse_id = $N", filters.warehouseId);
    if (filters?.purchaseId) addFilter("pr.purchase_id = $N", filters.purchaseId);
    if (filters?.grnId) addFilter("pr.grn_id = $N", filters.grnId);
    if (filters?.status) addFilter("pr.status = $N", filters.status);
    if (filters?.dateFrom) addFilter("pr.created_at >= $N", filters.dateFrom);
    if (filters?.dateTo) addFilter("pr.created_at <= $N", filters.dateTo);

    query += " ORDER BY pr.created_at DESC";

    const result = await pool.query(query, params);
    return result.rows.map((row) => ({
      id: row.id,
      returnNumber: row.return_number,
      purchaseId: row.purchase_id,
      poNumber: row.po_number,
      grnId: row.grn_id,
      grnNumber: row.grn_number,
      supplierId: row.supplier_id,
      supplierName: row.supplier_name,
      warehouseId: row.warehouse_id,
      warehouseName: row.warehouse_name,
      status: row.status,
      reason: row.reason,
      notes: row.notes,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
  },

  async getById(id: string, client?: import("pg").PoolClient) {
    const db = client ?? pool;
    const retResult = await db.query(
      `SELECT pr.*, s.name AS supplier_name, w.name AS warehouse_name,
              p.po_number AS po_number, g.grn_number AS grn_number
       FROM "PurchaseReturn" pr
       LEFT JOIN "Supplier" s ON pr.supplier_id = s.id
       LEFT JOIN "Warehouse" w ON pr.warehouse_id = w.id
       LEFT JOIN "PurchaseOrder" p ON pr.purchase_id = p.id
       LEFT JOIN "GoodsReceivedNote" g ON pr.grn_id = g.id
       WHERE pr.id = $1`,
      [id]
    );
    if (retResult.rows.length === 0) return null;
    const ret = retResult.rows[0];

    const itemsResult = await db.query(
      `SELECT pri.id, pri.product_id, pri.quantity, pri.unit_price, pri.total_amount,
              p.name AS product_name, p.sku AS product_sku
       FROM "PurchaseReturnItem" pri
       LEFT JOIN "Product" p ON pri.product_id = p.id
       WHERE pri.return_id = $1
       ORDER BY pri.id`,
      [id]
    );

    return {
      id: ret.id,
      returnNumber: ret.return_number,
      purchaseId: ret.purchase_id,
      poNumber: ret.po_number,
      grnId: ret.grn_id,
      grnNumber: ret.grn_number,
      supplierId: ret.supplier_id,
      supplierName: ret.supplier_name,
      warehouseId: ret.warehouse_id,
      warehouseName: ret.warehouse_name,
      status: ret.status,
      reason: ret.reason,
      notes: ret.notes,
      createdAt: ret.created_at,
      updatedAt: ret.updated_at,
      items: itemsResult.rows.map((item) => ({
        id: item.id,
        productId: item.product_id,
        productName: item.product_name,
        productSku: item.product_sku,
        quantity: item.quantity,
        unitPrice: item.unit_price,
        totalAmount: item.total_amount,
      })),
    };
  },

  /** Eligible quantity = received (accepted) - already returned (non-cancelled). */
  async getReturnEligibility(purchaseId: string | null, grnId: string | null, productId: string) {
    let received = 0;
    if (grnId) {
      const r = await pool.query(
        'SELECT COALESCE(SUM(accepted_quantity), 0) AS qty FROM "GoodsReceivedItem" WHERE grn_id = $1 AND product_id = $2',
        [grnId, productId]
      );
      received = Number(r.rows[0]?.qty ?? 0);
    } else if (purchaseId) {
      const r = await pool.query(
        'SELECT COALESCE(SUM(accepted_quantity), 0) AS qty FROM "PurchaseItem" WHERE purchase_order_id = $1 AND product_id = $2',
        [purchaseId, productId]
      );
      received = Number(r.rows[0]?.qty ?? 0);
    }
    const returned = await pool.query(
      `SELECT COALESCE(SUM(pri.quantity), 0) AS qty
       FROM "PurchaseReturnItem" pri
       JOIN "PurchaseReturn" pr ON pr.id = pri.return_id
       WHERE pr.status <> 'Cancelled'
         AND (($1::uuid IS NOT NULL AND pr.grn_id = $1) OR ($2::uuid IS NOT NULL AND pr.purchase_id = $2))
         AND pri.product_id = $3`,
      [grnId, purchaseId, productId]
    );
    return { received, returned: Number(returned.rows[0]?.qty ?? 0), available: Math.max(0, received - Number(returned.rows[0]?.qty ?? 0)) };
  },

  async create(data: any, items: any[], actorUserId: string) {
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    if (!Array.isArray(items) || items.length === 0) {
      throw new DatabaseError("At least one return item is required.");
    }
    for (const item of items) {
      if (!item?.productId) throw new DatabaseError("Every item requires a product.");
      if (!(Number(item.quantity) > 0)) throw new DatabaseError("Return quantity must be positive.");
      if (Number(item.unitPrice ?? 0) < 0) throw new DatabaseError("Unit price cannot be negative.");
    }
    if (!data.supplierId) throw new DatabaseError("Supplier is required.");
    if (!data.warehouseId) throw new DatabaseError("Warehouse is required.");
    if (!data.reason || String(data.reason).trim().length === 0) {
      throw new DatabaseError("Return reason is required.");
    }

    const createResult = await withTransaction(async (client) => {
      // Validate references
      const supplierCheck = await client.query('SELECT id FROM "Supplier" WHERE id = $1', [data.supplierId]);
      if (supplierCheck.rows.length === 0) throw new DatabaseError("Selected supplier does not exist.");
      const warehouseCheck = await client.query('SELECT id FROM "Warehouse" WHERE id = $1', [data.warehouseId]);
      if (warehouseCheck.rows.length === 0) throw new DatabaseError("Selected warehouse does not exist.");

      let grnWarehouse: string | null = null;
      if (data.grnId) {
        const grn = await client.query('SELECT id, warehouse_id, purchase_order_id FROM "GoodsReceivedNote" WHERE id = $1', [data.grnId]);
        if (grn.rows.length === 0) throw new DatabaseError("Selected GRN does not exist.");
        if (data.purchaseId && grn.rows[0].purchase_order_id && grn.rows[0].purchase_order_id !== data.purchaseId) {
          throw new DatabaseError("GRN does not belong to the selected purchase order.");
        }
        grnWarehouse = grn.rows[0].warehouse_id;
        if (grnWarehouse !== data.warehouseId) {
          throw new DatabaseError("Returns must be posted to the warehouse that received the goods.");
        }
      }
      if (data.purchaseId) {
        const po = await client.query('SELECT id FROM "PurchaseOrder" WHERE id = $1', [data.purchaseId]);
        if (po.rows.length === 0) throw new DatabaseError("Selected purchase order does not exist.");
      }

      // Validate product existence + eligibility
      const productIds = [...new Set(items.map((i) => i.productId))];
      const productCheck = await client.query('SELECT id FROM "Product" WHERE id = ANY($1::uuid[])', [productIds]);
      if (productCheck.rows.length !== productIds.length) {
        throw new DatabaseError("One or more selected products do not exist.");
      }

      for (const item of items) {
        // Eligibility (server-side, excludes Cancelled returns)
        let received = 0;
        if (data.grnId) {
          const r = await client.query(
            'SELECT COALESCE(SUM(accepted_quantity), 0) AS qty FROM "GoodsReceivedItem" WHERE grn_id = $1 AND product_id = $2',
            [data.grnId, item.productId]
          );
          received = Number(r.rows[0]?.qty ?? 0);
        } else if (data.purchaseId) {
          const r = await client.query(
            'SELECT COALESCE(SUM(accepted_quantity), 0) AS qty FROM "PurchaseItem" WHERE purchase_order_id = $1 AND product_id = $2',
            [data.purchaseId, item.productId]
          );
          received = Number(r.rows[0]?.qty ?? 0);
        }
        const alreadyReturned = await client.query(
          `SELECT COALESCE(SUM(pri.quantity), 0) AS qty
           FROM "PurchaseReturnItem" pri
           JOIN "PurchaseReturn" pr ON pr.id = pri.return_id
           WHERE pr.status <> 'Cancelled'
             AND (($1::uuid IS NOT NULL AND pr.grn_id = $1) OR ($2::uuid IS NOT NULL AND pr.purchase_id = $2))
             AND pri.product_id = $3`,
          [data.grnId ?? null, data.purchaseId ?? null, item.productId]
        );
        const returnedQty = Number(alreadyReturned.rows[0]?.qty ?? 0);
        const cap = Math.max(0, received - returnedQty);
        if (Number(item.quantity) > cap) {
          throw new DatabaseError(
            `Return quantity exceeds the eligible received quantity for product ${item.productId}. Eligible: ${cap}, requested: ${item.quantity}.`
          );
        }
      }

      const returnNumber = String(data.returnNumber ?? "").trim() || `PR-${Date.now()}`;
      const computedItems = items.map((item) => {
        const qty = Number(item.quantity);
        const unitPrice = Number(item.unitPrice ?? 0);
        return { ...item, quantity: qty, unitPrice, total: qty * unitPrice };
      });

      const created = await client.query(
        `INSERT INTO "PurchaseReturn" (return_number, purchase_id, grn_id, supplier_id, warehouse_id, status, reason, notes)
         VALUES ($1, $2, $3, $4, $5, 'Draft', $6, $7) RETURNING *`,
        [returnNumber, data.purchaseId ?? null, data.grnId ?? null, data.supplierId, data.warehouseId, data.reason, data.notes ?? null]
      );
      const ret = created.rows[0];

      for (const item of computedItems) {
        await client.query(
          `INSERT INTO "PurchaseReturnItem" (return_id, product_id, quantity, unit_price, total_amount)
           VALUES ($1, $2, $3, $4, $5)`,
          [ret.id, item.productId, item.quantity, item.unitPrice, item.total]
        );
      }

      await writeAuditLog(client, {
        action: "CREATE",
        entityType: "PurchaseReturn",
        entityId: ret.id,
        userId: actorUserId,
        details: {
          returnNumber: ret.return_number,
          purchaseId: data.purchaseId ?? null,
          grnId: data.grnId ?? null,
          supplierId: data.supplierId,
          warehouseId: data.warehouseId,
          itemCount: computedItems.length,
        },
      });

      return { id: ret.id };
    });

    return this.getById(createResult.id);
  },

  async update(id: string, data: any, items?: any[], actorUserId?: string) {
    // Support legacy call shapes: update(id, data, actorUserId) and update(id, data, items, actorUserId)
    if (typeof items === "string" && !actorUserId) {
      actorUserId = items;
      items = undefined;
    }
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    return await withTransaction(async (client) => {
      const result = await client.query('SELECT * FROM "PurchaseReturn" WHERE id = $1 FOR UPDATE', [id]);
      if (result.rows.length === 0) return null;
      const current = result.rows[0];
      const newStatus = data.status ?? current.status;
      const allowed = ["Draft", "Approved", "Posted", "Cancelled"];
      if (!allowed.includes(newStatus)) {
        throw new DatabaseError("Invalid status. Use Draft, Approved, Posted or Cancelled.");
      }

      const isEditingDraft = current.status === "Draft" && newStatus === "Draft";
      const isApproving = current.status === "Draft" && newStatus === "Approved";
      const isPosting = current.status === "Approved" && newStatus === "Posted";
      const isCancellingFromDraftOrApproved = (current.status === "Draft" || current.status === "Approved") && newStatus === "Cancelled";
      const isCancellingPosted = current.status === "Posted" && newStatus === "Cancelled";

      // Fully replace items while in Draft
      if (items && Array.isArray(items)) {
        if (current.status !== "Draft") {
          throw new DatabaseError("Items can only be edited while the return is in Draft status.");
        }
        if (items.length === 0) {
          throw new DatabaseError("At least one return item is required.");
        }
        const normalizedItems = items.map((item: any) => {
          if (!item?.productId) throw new DatabaseError("Every item requires a product.");
          const qty = Number(item.quantity);
          if (!Number.isFinite(qty) || qty <= 0) throw new DatabaseError("Return quantity must be positive.");
          const unitPrice = Number(item.unitPrice ?? 0);
          if (!Number.isFinite(unitPrice) || unitPrice < 0) throw new DatabaseError("Unit price cannot be negative.");
          return { productId: String(item.productId), quantity: qty, unitPrice, total: qty * unitPrice };
        });
        const productIds = [...new Set(normalizedItems.map((i: any) => i.productId))];
        const productCheck = await client.query('SELECT id FROM "Product" WHERE id = ANY($1::uuid[])', [productIds]);
        if (productCheck.rows.length !== productIds.length) {
          throw new DatabaseError("One or more selected products do not exist.");
        }
        const qtyByProduct = new Map<string, number>();
        for (const item of normalizedItems) {
          qtyByProduct.set(item.productId, (qtyByProduct.get(item.productId) ?? 0) + item.quantity);
        }
        for (const [productId, requestedQty] of qtyByProduct.entries()) {
          let received = 0;
          if (current.grn_id) {
            const r = await client.query(
              'SELECT COALESCE(SUM(accepted_quantity), 0) AS qty FROM "GoodsReceivedItem" WHERE grn_id = $1 AND product_id = $2',
              [current.grn_id, productId]
            );
            received = Number(r.rows[0]?.qty ?? 0);
          } else if (current.purchase_id) {
            const r = await client.query(
              'SELECT COALESCE(SUM(accepted_quantity), 0) AS qty FROM "PurchaseItem" WHERE purchase_order_id = $1 AND product_id = $2',
              [current.purchase_id, productId]
            );
            received = Number(r.rows[0]?.qty ?? 0);
          }
          const alreadyReturned = await client.query(
            `SELECT COALESCE(SUM(pri.quantity), 0) AS qty
             FROM "PurchaseReturnItem" pri
             JOIN "PurchaseReturn" pr ON pr.id = pri.return_id
             WHERE pr.status <> 'Cancelled'
               AND pr.id <> $4
               AND (($1::uuid IS NOT NULL AND pr.grn_id = $1) OR ($2::uuid IS NOT NULL AND pr.purchase_id = $2))
               AND pri.product_id = $3`,
            [current.grn_id ?? null, current.purchase_id ?? null, productId, id]
          );
          const returnedQty = Number(alreadyReturned.rows[0]?.qty ?? 0);
          const cap = Math.max(0, received - returnedQty);
          if (requestedQty > cap) {
            throw new DatabaseError(
              `Return quantity exceeds the eligible received quantity for product ${productId}. Eligible: ${cap}, requested: ${requestedQty}.`
            );
          }
        }
        await client.query('DELETE FROM "PurchaseReturnItem" WHERE return_id = $1', [id]);
        for (const item of normalizedItems) {
          await client.query(
            'INSERT INTO "PurchaseReturnItem" (return_id, product_id, quantity, unit_price, total_amount) VALUES ($1, $2, $3, $4, $5)',
            [id, item.productId, item.quantity, item.unitPrice, item.total]
          );
        }
      }

      if (isEditingDraft || isApproving) {
        if (isApproving) {
          const itemCount = await client.query('SELECT 1 FROM "PurchaseReturnItem" WHERE return_id = $1 LIMIT 1', [id]);
          if (itemCount.rows.length === 0) {
            throw new DatabaseError("At least one return item is required.");
          }
        }
        await client.query(
          `UPDATE "PurchaseReturn" SET status = $1, reason = $2, notes = $3, updated_at = NOW() WHERE id = $4`,
          [newStatus, data.reason ?? current.reason, data.notes !== undefined ? data.notes : current.notes, id]
        );
        await writeAuditLog(client, {
          action: isApproving ? "APPROVE" : "UPDATE",
          entityType: "PurchaseReturn",
          entityId: id,
          userId: actorUserId,
          details: { previousStatus: current.status, newStatus, reason: data.reason ?? current.reason },
        });
        return this.getById(id, client);
      }

      if (isPosting) {
        const itemsResult = await client.query(
          'SELECT product_id, quantity FROM "PurchaseReturnItem" WHERE return_id = $1',
          [id]
        );
        if (itemsResult.rows.length === 0) {
          throw new DatabaseError("Cannot post an empty return.");
        }
        for (const item of itemsResult.rows) {
          const qty = Number(item.quantity);
          const stock = await client.query(
            'SELECT total_stock FROM "StockBalance" WHERE warehouse_id = $1 AND product_id = $2 FOR UPDATE',
            [current.warehouse_id, item.product_id]
          );
          const currentStock = stock.rows.length > 0 ? Number(stock.rows[0].total_stock) : 0;
          if (currentStock < qty) {
            throw new DatabaseError(
              `Insufficient stock for product ${item.product_id}. Available: ${currentStock}, requested: ${qty}.`
            );
          }
          const out = await upsertStockBalance(client, current.warehouse_id, item.product_id, -qty);
          await insertStockMovement(client, {
            productId: item.product_id,
            warehouseId: current.warehouse_id,
            transactionType: "STOCK_OUT",
            quantity: qty,
            previousStock: out.previousStock,
            newStock: out.newStock,
            referenceId: id,
            referenceType: "PURCHASE_RETURN",
            userId: actorUserId,
          });
        }
        await client.query(
          `UPDATE "PurchaseReturn" SET status = 'Posted', updated_at = NOW() WHERE id = $1`,
          [id]
        );
        await writeAuditLog(client, {
          action: "POST",
          entityType: "PurchaseReturn",
          entityId: id,
          userId: actorUserId,
          details: { previousStatus: current.status, newStatus: "Posted", itemCount: itemsResult.rows.length },
        });
        return this.getById(id, client);
      }

      if (isCancellingPosted) {
        const itemsResult = await client.query(
          'SELECT product_id, quantity FROM "PurchaseReturnItem" WHERE return_id = $1',
          [id]
        );
        for (const item of itemsResult.rows) {
          const qty = Number(item.quantity);
          const inn = await upsertStockBalance(client, current.warehouse_id, item.product_id, qty);
          await insertStockMovement(client, {
            productId: item.product_id,
            warehouseId: current.warehouse_id,
            transactionType: "STOCK_IN",
            quantity: qty,
            previousStock: inn.previousStock,
            newStock: inn.newStock,
            referenceId: id,
            referenceType: "PURCHASE_RETURN_CANCEL",
            userId: actorUserId,
          });
        }
        await client.query(
          `UPDATE "PurchaseReturn" SET status = 'Cancelled', updated_at = NOW() WHERE id = $1`,
          [id]
        );
        await writeAuditLog(client, {
          action: "CANCEL",
          entityType: "PurchaseReturn",
          entityId: id,
          userId: actorUserId,
          details: { previousStatus: current.status, newStatus: "Cancelled", reversalApplied: true },
        });
        return this.getById(id, client);
      }

      if (isCancellingFromDraftOrApproved) {
        await client.query(
          `UPDATE "PurchaseReturn" SET status = 'Cancelled', updated_at = NOW() WHERE id = $1`,
          [id]
        );
        await writeAuditLog(client, {
          action: "CANCEL",
          entityType: "PurchaseReturn",
          entityId: id,
          userId: actorUserId,
          details: { previousStatus: current.status, newStatus: "Cancelled" },
        });
        return this.getById(id, client);
      }

      throw new DatabaseError(`Cannot transition return from ${current.status} to ${newStatus}.`);
    });
  },

  async delete(id: string, actorUserId: string): Promise<boolean> {
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    try {
      return await withTransaction(async (client) => {
        const result = await client.query('SELECT status FROM "PurchaseReturn" WHERE id = $1 FOR UPDATE', [id]);
        if (result.rows.length === 0) return false;
        const status = result.rows[0].status as string;
        if (status !== "Draft" && status !== "Cancelled") {
          throw new DatabaseError("Only Draft or Cancelled returns can be deleted.");
        }
        const del = await client.query('DELETE FROM "PurchaseReturn" WHERE id = $1', [id]);
        const deleted = (del.rowCount ?? 0) > 0;
        if (deleted) {
          await writeAuditLog(client, {
            action: "DELETE",
            entityType: "PurchaseReturn",
            entityId: id,
            userId: actorUserId,
            details: { previousStatus: status },
          });
        }
        return deleted;
      });
    } catch (error: any) {
      throw mapDatabaseError(error);
    }
  },
};

// ============ SALES RETURN SERVICE ============

export const salesReturnService = {
  async getAll(filters?: {
    search?: string;
    customerId?: string | null;
    warehouseId?: string | null;
    saleId?: string | null;
    status?: string;
    dateFrom?: Date;
    dateTo?: Date;
  }) {
    let query = `
      SELECT sr.id, sr.return_number, sr.sale_id, sr.customer_id, sr.customer_name, sr.warehouse_id,
             sr.status, sr.reason, sr.notes, sr.created_at, sr.updated_at,
             s.name AS customer_name_joined, w.name AS warehouse_name, so.sale_number AS sale_number
      FROM "SalesReturn" sr
      LEFT JOIN "Customer" s ON sr.customer_id = s.id
      LEFT JOIN "Warehouse" w ON sr.warehouse_id = w.id
      LEFT JOIN "SalesOrder" so ON sr.sale_id = so.id
    `;
    const params: any[] = [];
    let paramCount = 0;
    const addFilter = (clause: string, value: any) => {
      paramCount++;
      query += ` ${paramCount === 1 ? "WHERE" : "AND"} ${clause.replace(/\$N/g, `$${paramCount}`)}`;
      params.push(value);
    };

    if (filters?.search?.trim()) {
      addFilter("(sr.return_number ILIKE $N OR COALESCE(s.name, sr.customer_name) ILIKE $N)", `%${filters.search.trim()}%`);
    }
    if (filters?.customerId) addFilter("sr.customer_id = $N", filters.customerId);
    if (filters?.warehouseId) addFilter("sr.warehouse_id = $N", filters.warehouseId);
    if (filters?.saleId) addFilter("sr.sale_id = $N", filters.saleId);
    if (filters?.status) addFilter("sr.status = $N", filters.status);
    if (filters?.dateFrom) addFilter("sr.created_at >= $N", filters.dateFrom);
    if (filters?.dateTo) addFilter("sr.created_at <= $N", filters.dateTo);

    query += " ORDER BY sr.created_at DESC";

    const result = await pool.query(query, params);
    return result.rows.map((row) => ({
      id: row.id,
      returnNumber: row.return_number,
      saleId: row.sale_id,
      saleNumber: row.sale_number,
      customerId: row.customer_id,
      customerName: row.customer_name_joined ?? row.customer_name,
      warehouseId: row.warehouse_id,
      warehouseName: row.warehouse_name,
      status: row.status,
      reason: row.reason,
      notes: row.notes,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
  },

  async getById(id: string, client?: import("pg").PoolClient) {
    const db = client ?? pool;
    const retResult = await db.query(
      `SELECT sr.*, COALESCE(s.name, sr.customer_name) AS customer_display, w.name AS warehouse_name,
              so.sale_number AS sale_number
       FROM "SalesReturn" sr
       LEFT JOIN "Customer" s ON sr.customer_id = s.id
       LEFT JOIN "Warehouse" w ON sr.warehouse_id = w.id
       LEFT JOIN "SalesOrder" so ON sr.sale_id = so.id
       WHERE sr.id = $1`,
      [id]
    );
    if (retResult.rows.length === 0) return null;
    const ret = retResult.rows[0];

    const itemsResult = await db.query(
      `SELECT sri.id, sri.product_id, sri.quantity, sri.unit_price, sri.condition, sri.total_amount,
              p.name AS product_name, p.sku AS product_sku
       FROM "SalesReturnItem" sri
       LEFT JOIN "Product" p ON sri.product_id = p.id
       WHERE sri.return_id = $1
       ORDER BY sri.id`,
      [id]
    );

    return {
      id: ret.id,
      returnNumber: ret.return_number,
      saleId: ret.sale_id,
      saleNumber: ret.sale_number,
      customerId: ret.customer_id,
      customerName: ret.customer_display,
      warehouseId: ret.warehouse_id,
      warehouseName: ret.warehouse_name,
      status: ret.status,
      reason: ret.reason,
      notes: ret.notes,
      createdAt: ret.created_at,
      updatedAt: ret.updated_at,
      items: itemsResult.rows.map((item) => ({
        id: item.id,
        productId: item.product_id,
        productName: item.product_name,
        productSku: item.product_sku,
        quantity: item.quantity,
        unitPrice: item.unit_price,
        condition: item.condition,
        totalAmount: item.total_amount,
      })),
    };
  },

  async getReturnEligibility(saleId: string | null, productId: string) {
    let sold = 0;
    if (saleId) {
      const r = await pool.query(
        'SELECT COALESCE(SUM(quantity), 0) AS qty FROM "SalesOrderItem" WHERE sale_id = $1 AND product_id = $2',
        [saleId, productId]
      );
      sold = Number(r.rows[0]?.qty ?? 0);
    }
    const returned = await pool.query(
      `SELECT COALESCE(SUM(sri.quantity), 0) AS qty
       FROM "SalesReturnItem" sri
       JOIN "SalesReturn" sr ON sr.id = sri.return_id
       WHERE sr.status <> 'Cancelled'
         AND ($1::uuid IS NOT NULL AND sr.sale_id = $1)
         AND sri.product_id = $2`,
      [saleId, productId]
    );
    const returnedQty = Number(returned.rows[0]?.qty ?? 0);
    return { sold, returned: returnedQty, available: Math.max(0, sold - returnedQty) };
  },

  async create(data: any, items: any[], actorUserId: string) {
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    if (!Array.isArray(items) || items.length === 0) {
      throw new DatabaseError("At least one return item is required.");
    }
    for (const item of items) {
      if (!item?.productId) throw new DatabaseError("Every item requires a product.");
      if (!(Number(item.quantity) > 0)) throw new DatabaseError("Return quantity must be positive.");
      const cond = item.condition ?? "resellable";
      if (!["resellable", "damaged", "lost"].includes(cond)) {
        throw new DatabaseError("Item condition must be resellable, damaged or lost.");
      }
      if (Number(item.unitPrice ?? 0) < 0) throw new DatabaseError("Unit price cannot be negative.");
    }
    if (!data.warehouseId) throw new DatabaseError("Warehouse is required.");
    if (!data.reason || String(data.reason).trim().length === 0) {
      throw new DatabaseError("Return reason is required.");
    }

    const createResult = await withTransaction(async (client) => {
      // Validate warehouse exists
      const warehouseCheck = await client.query('SELECT id FROM "Warehouse" WHERE id = $1', [data.warehouseId]);
      if (warehouseCheck.rows.length === 0) throw new DatabaseError("Selected warehouse does not exist.");

      // Validate sale (optional) + enforce warehouse match
      let saleWarehouse: string | null = null;
      let saleCustomerId: string | null = null;
      let saleCustomerName: string | null = null;
      if (data.saleId) {
        const sale = await client.query('SELECT id, warehouse_id, customer_id, customer_name FROM "SalesOrder" WHERE id = $1', [data.saleId]);
        if (sale.rows.length === 0) throw new DatabaseError("Selected sale does not exist.");
        saleWarehouse = sale.rows[0].warehouse_id;
        if (saleWarehouse !== data.warehouseId) {
          throw new DatabaseError("Returns must be posted to the warehouse the sale deducted stock from.");
        }
        saleCustomerId = sale.rows[0].customer_id;
        saleCustomerName = sale.rows[0].customer_name;
      }
      if (data.customerId) {
        const customerCheck = await client.query('SELECT id, name FROM "Customer" WHERE id = $1', [data.customerId]);
        if (customerCheck.rows.length === 0) throw new DatabaseError("Selected customer does not exist.");
        if (!saleCustomerName) saleCustomerName = customerCheck.rows[0].name;
      }

      // Validate products + eligibility
      const productIds = [...new Set(items.map((i) => i.productId))];
      const productCheck = await client.query('SELECT id FROM "Product" WHERE id = ANY($1::uuid[])', [productIds]);
      if (productCheck.rows.length !== productIds.length) {
        throw new DatabaseError("One or more selected products do not exist.");
      }

      for (const item of items) {
        let sold = 0;
        if (data.saleId) {
          const r = await client.query(
            'SELECT COALESCE(SUM(quantity), 0) AS qty FROM "SalesOrderItem" WHERE sale_id = $1 AND product_id = $2',
            [data.saleId, item.productId]
          );
          sold = Number(r.rows[0]?.qty ?? 0);
        }
        const alreadyReturned = await client.query(
          `SELECT COALESCE(SUM(sri.quantity), 0) AS qty
           FROM "SalesReturnItem" sri
           JOIN "SalesReturn" sr ON sr.id = sri.return_id
           WHERE sr.status <> 'Cancelled'
             AND ($1::uuid IS NOT NULL AND sr.sale_id = $1)
             AND sri.product_id = $2`,
          [data.saleId ?? null, item.productId]
        );
        const returnedQty = Number(alreadyReturned.rows[0]?.qty ?? 0);
        const cap = Math.max(0, sold - returnedQty);
        if (Number(item.quantity) > cap) {
          throw new DatabaseError(
            `Return quantity exceeds the eligible sold quantity for product ${item.productId}. Eligible: ${cap}, requested: ${item.quantity}.`
          );
        }
      }

      const returnNumber = String(data.returnNumber ?? "").trim() || `SR-${Date.now()}`;
      const computedItems = items.map((item) => {
        const qty = Number(item.quantity);
        const unitPrice = Number(item.unitPrice ?? 0);
        return { ...item, quantity: qty, unitPrice, total: qty * unitPrice, condition: item.condition ?? "resellable" };
      });

      const created = await client.query(
        `INSERT INTO "SalesReturn" (return_number, sale_id, customer_id, customer_name, warehouse_id, status, reason, notes)
         VALUES ($1, $2, $3, $4, $5, 'Draft', $6, $7) RETURNING *`,
        [
          returnNumber,
          data.saleId ?? null,
          data.customerId ?? saleCustomerId ?? null,
          saleCustomerName ?? null,
          data.warehouseId,
          data.reason,
          data.notes ?? null,
        ]
      );
      const ret = created.rows[0];

      for (const item of computedItems) {
        await client.query(
          `INSERT INTO "SalesReturnItem" (return_id, product_id, quantity, unit_price, condition, total_amount)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [ret.id, item.productId, item.quantity, item.unitPrice, item.condition, item.total]
        );
      }

      await writeAuditLog(client, {
        action: "CREATE",
        entityType: "SalesReturn",
        entityId: ret.id,
        userId: actorUserId,
        details: {
          returnNumber: ret.return_number,
          saleId: data.saleId ?? null,
          customerId: data.customerId ?? saleCustomerId ?? null,
          warehouseId: data.warehouseId,
          itemCount: computedItems.length,
        },
      });

      return { id: ret.id };
    });

    return this.getById(createResult.id);
  },

  async update(id: string, data: any, items?: any[], actorUserId?: string) {
    // Support legacy call shapes: update(id, data, actorUserId) and update(id, data, items, actorUserId)
    if (typeof items === "string" && !actorUserId) {
      actorUserId = items;
      items = undefined;
    }
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    return await withTransaction(async (client) => {
      const result = await client.query('SELECT * FROM "SalesReturn" WHERE id = $1 FOR UPDATE', [id]);
      if (result.rows.length === 0) return null;
      const current = result.rows[0];
      const newStatus = data.status ?? current.status;
      const allowed = ["Draft", "Approved", "Posted", "Cancelled"];
      if (!allowed.includes(newStatus)) {
        throw new DatabaseError("Invalid status. Use Draft, Approved, Posted or Cancelled.");
      }

      const isEditingDraft = current.status === "Draft" && newStatus === "Draft";
      const isApproving = current.status === "Draft" && newStatus === "Approved";
      const isPosting = current.status === "Approved" && newStatus === "Posted";
      const isCancellingFromDraftOrApproved = (current.status === "Draft" || current.status === "Approved") && newStatus === "Cancelled";
      const isCancellingPosted = current.status === "Posted" && newStatus === "Cancelled";

      // Fully replace items while in Draft
      if (items && Array.isArray(items)) {
        if (current.status !== "Draft") {
          throw new DatabaseError("Items can only be edited while the return is in Draft status.");
        }
        if (items.length === 0) {
          throw new DatabaseError("At least one return item is required.");
        }
        const normalizedItems = items.map((item: any) => {
          if (!item?.productId) throw new DatabaseError("Every item requires a product.");
          const qty = Number(item.quantity);
          if (!Number.isFinite(qty) || qty <= 0) throw new DatabaseError("Return quantity must be positive.");
          const unitPrice = Number(item.unitPrice ?? 0);
          if (!Number.isFinite(unitPrice) || unitPrice < 0) throw new DatabaseError("Unit price cannot be negative.");
          const cond = item.condition ?? "resellable";
          if (!["resellable", "damaged", "lost"].includes(cond)) {
            throw new DatabaseError("Item condition must be resellable, damaged or lost.");
          }
          return { productId: String(item.productId), quantity: qty, unitPrice, condition: cond, total: qty * unitPrice };
        });
        const productIds = [...new Set(normalizedItems.map((i: any) => i.productId))];
        const productCheck = await client.query('SELECT id FROM "Product" WHERE id = ANY($1::uuid[])', [productIds]);
        if (productCheck.rows.length !== productIds.length) {
          throw new DatabaseError("One or more selected products do not exist.");
        }
        const qtyByProduct = new Map<string, number>();
        for (const item of normalizedItems) {
          qtyByProduct.set(item.productId, (qtyByProduct.get(item.productId) ?? 0) + item.quantity);
        }
        for (const [productId, requestedQty] of qtyByProduct.entries()) {
          let sold = 0;
          if (current.sale_id) {
            const r = await client.query(
              'SELECT COALESCE(SUM(quantity), 0) AS qty FROM "SalesOrderItem" WHERE sale_id = $1 AND product_id = $2',
              [current.sale_id, productId]
            );
            sold = Number(r.rows[0]?.qty ?? 0);
          }
          const alreadyReturned = await client.query(
            `SELECT COALESCE(SUM(sri.quantity), 0) AS qty
             FROM "SalesReturnItem" sri
             JOIN "SalesReturn" sr ON sr.id = sri.return_id
             WHERE sr.status <> 'Cancelled'
               AND sr.id <> $3
               AND ($1::uuid IS NOT NULL AND sr.sale_id = $1)
               AND sri.product_id = $2`,
            [current.sale_id ?? null, productId, id]
          );
          const returnedQty = Number(alreadyReturned.rows[0]?.qty ?? 0);
          const cap = Math.max(0, sold - returnedQty);
          if (requestedQty > cap) {
            throw new DatabaseError(
              `Return quantity exceeds the eligible sold quantity for product ${productId}. Eligible: ${cap}, requested: ${requestedQty}.`
            );
          }
        }
        await client.query('DELETE FROM "SalesReturnItem" WHERE return_id = $1', [id]);
        for (const item of normalizedItems) {
          await client.query(
            'INSERT INTO "SalesReturnItem" (return_id, product_id, quantity, unit_price, condition, total_amount) VALUES ($1, $2, $3, $4, $5, $6)',
            [id, item.productId, item.quantity, item.unitPrice, item.condition, item.total]
          );
        }
      }

      if (isEditingDraft || isApproving) {
        await client.query(
          'UPDATE "SalesReturn" SET status = $1, reason = $2, notes = $3, updated_at = NOW() WHERE id = $4',
          [newStatus, data.reason ?? current.reason, data.notes !== undefined ? data.notes : current.notes, id]
        );
        await writeAuditLog(client, {
          action: isApproving ? "APPROVE" : "UPDATE",
          entityType: "SalesReturn",
          entityId: id,
          userId: actorUserId,
          details: { previousStatus: current.status, newStatus },
        });
        return this.getById(id, client);
      }

      if (isPosting) {
        const itemsResult = await client.query(
          'SELECT product_id, quantity, condition FROM "SalesReturnItem" WHERE return_id = $1',
          [id]
        );
        if (itemsResult.rows.length === 0) {
          throw new DatabaseError("Cannot post an empty return.");
        }
        for (const item of itemsResult.rows) {
          const qty = Number(item.quantity);
          if (item.condition === "resellable") {
            const inn = await upsertStockBalance(client, current.warehouse_id, item.product_id, qty);
            await insertStockMovement(client, {
              productId: item.product_id,
              warehouseId: current.warehouse_id,
              transactionType: "STOCK_IN",
              quantity: qty,
              previousStock: inn.previousStock,
              newStock: inn.newStock,
              referenceId: id,
              referenceType: "SALES_RETURN",
              userId: actorUserId,
            });
          } else if (item.condition === "damaged") {
            // H-02: route damaged bucket mutation through stock engine; available recalculated.
            const before = await getValidatedStockBalance(client, current.warehouse_id, item.product_id);
            await applyStockMutation(
              client,
              {
                warehouseId: current.warehouse_id,
                productId: item.product_id,
                deltaDamagedStock: qty,
              },
              {
                transactionType: "ADJUSTMENT",
                quantity: qty,
                previousStock: before.totalStock,
                newStock: before.totalStock,
                referenceId: id,
                referenceType: "SALES_RETURN_DAMAGED",
                userId: actorUserId,
              }
            );
          } else if (item.condition === "lost") {
            const stockResult = await client.query(
              'SELECT total_stock FROM "StockBalance" WHERE warehouse_id = $1 AND product_id = $2',
              [current.warehouse_id, item.product_id]
            );
            const ts = stockResult.rows.length > 0 ? Number(stockResult.rows[0].total_stock ?? 0) : 0;
            await insertStockMovement(client, {
              productId: item.product_id,
              warehouseId: current.warehouse_id,
              transactionType: "ADJUSTMENT",
              quantity: qty,
              previousStock: ts,
              newStock: ts,
              referenceId: id,
              referenceType: "SALES_RETURN_LOST",
              userId: actorUserId,
            });
          }
        }
        await client.query(
          "UPDATE \"SalesReturn\" SET status = 'Posted', updated_at = NOW() WHERE id = $1",
          [id]
        );
        await writeAuditLog(client, {
          action: "POST",
          entityType: "SalesReturn",
          entityId: id,
          userId: actorUserId,
          details: { previousStatus: current.status, newStatus: "Posted", itemCount: itemsResult.rows.length },
        });
        return this.getById(id, client);
      }

      if (isCancellingPosted) {
        const itemsResult = await client.query(
          'SELECT product_id, quantity, condition FROM "SalesReturnItem" WHERE return_id = $1',
          [id]
        );
        for (const item of itemsResult.rows) {
          const qty = Number(item.quantity);
          if (item.condition === "resellable") {
            const locked = await client.query(
              'SELECT total_stock FROM "StockBalance" WHERE warehouse_id = $1 AND product_id = $2 FOR UPDATE',
              [current.warehouse_id, item.product_id]
            );
            const currentStock = locked.rows.length > 0 ? Number(locked.rows[0].total_stock) : 0;
            if (currentStock < qty) {
              throw new DatabaseError(
                `Cannot cancel a posted return while stock has been consumed. Available: ${currentStock}, required: ${qty}.`
              );
            }
            const out = await upsertStockBalance(client, current.warehouse_id, item.product_id, -qty);
            await insertStockMovement(client, {
              productId: item.product_id,
              warehouseId: current.warehouse_id,
              transactionType: "STOCK_OUT",
              quantity: qty,
              previousStock: out.previousStock,
              newStock: out.newStock,
              referenceId: id,
              referenceType: "SALES_RETURN_CANCEL",
              userId: actorUserId,
            });
          } else if (item.condition === "damaged") {
            // H-02: reverse damaged bucket via stock engine; reject invalid reversal, no silent clamp.
            const before = await getValidatedStockBalance(client, current.warehouse_id, item.product_id);
            if (before.damagedStock < qty - 1e-9) {
              throw new DatabaseError(
                `Insufficient damaged stock for product ${item.product_id}. Available damaged: ${before.damagedStock}, required: ${qty}.`
              );
            }
            await applyStockMutation(
              client,
              {
                warehouseId: current.warehouse_id,
                productId: item.product_id,
                deltaDamagedStock: -qty,
              },
              {
                transactionType: "ADJUSTMENT",
                quantity: qty,
                previousStock: before.totalStock,
                newStock: before.totalStock,
                referenceId: id,
                referenceType: "SALES_RETURN_DAMAGED_CANCEL",
                userId: actorUserId,
              }
            );
          } else if (item.condition === "lost") {
            const stockResult = await client.query(
              'SELECT total_stock FROM "StockBalance" WHERE warehouse_id = $1 AND product_id = $2',
              [current.warehouse_id, item.product_id]
            );
            const ts = stockResult.rows.length > 0 ? Number(stockResult.rows[0].total_stock ?? 0) : 0;
            await insertStockMovement(client, {
              productId: item.product_id,
              warehouseId: current.warehouse_id,
              transactionType: "ADJUSTMENT",
              quantity: qty,
              previousStock: ts,
              newStock: ts,
              referenceId: id,
              referenceType: "SALES_RETURN_LOST_CANCEL",
              userId: actorUserId,
            });
          }
        }
        await client.query(
          "UPDATE \"SalesReturn\" SET status = 'Cancelled', updated_at = NOW() WHERE id = $1",
          [id]
        );
        await writeAuditLog(client, {
          action: "CANCEL",
          entityType: "SalesReturn",
          entityId: id,
          userId: actorUserId,
          details: { previousStatus: current.status, newStatus: "Cancelled", reversalApplied: true },
        });
        return this.getById(id, client);
      }

      if (isCancellingFromDraftOrApproved) {
        await client.query(
          "UPDATE \"SalesReturn\" SET status = 'Cancelled', updated_at = NOW() WHERE id = $1",
          [id]
        );
        await writeAuditLog(client, {
          action: "CANCEL",
          entityType: "SalesReturn",
          entityId: id,
          userId: actorUserId,
          details: { previousStatus: current.status, newStatus: "Cancelled" },
        });
        return this.getById(id, client);
      }

      throw new DatabaseError(`Cannot transition return from ${current.status} to ${newStatus}.`);
    });
  },

  async delete(id: string, actorUserId: string): Promise<boolean> {
    if (!actorUserId) throw new DatabaseError("A valid user is required for this operation.");
    try {
      return await withTransaction(async (client) => {
        const result = await client.query('SELECT status FROM "SalesReturn" WHERE id = $1 FOR UPDATE', [id]);
        if (result.rows.length === 0) return false;
        const status = result.rows[0].status as string;
        if (status !== "Draft" && status !== "Cancelled") {
          throw new DatabaseError("Only Draft or Cancelled returns can be deleted.");
        }
        const del = await client.query('DELETE FROM "SalesReturn" WHERE id = $1', [id]);
        const deleted = (del.rowCount ?? 0) > 0;
        if (deleted) {
          await writeAuditLog(client, {
            action: "DELETE",
            entityType: "SalesReturn",
            entityId: id,
            userId: actorUserId,
            details: { previousStatus: status },
          });
        }
        return deleted;
      });
    } catch (error: any) {
      throw mapDatabaseError(error);
    }
  },
};

// Export all services
export default {
  authService,
  categoryService,
  brandService,
  unitService,
  productService,
  productBulkImportService,
  supplierService,
  customerService,
  warehouseService,
  purchaseOrderService,
  grnService,
  stockTransferService,
  stockAdjustmentService,
  auditLogService,
  paymentService,
  userService,
  userPermissionOverrideService,
  roleService,
  reportService,
  batchExpiryService,
  globalSearchService,
  barcodeQrService,
  deliveryService,
  notificationService,
  purchaseReturnService,
  salesOrderService,
  salesReturnService,
  systemSettingsService,
};
