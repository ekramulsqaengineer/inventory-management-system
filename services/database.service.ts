import { Pool } from "pg";
import crypto from "crypto";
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

/** Resolve the system/first SUPER_ADMIN user id for audit attribution. */
async function getSystemUserId(client?: import("pg").PoolClient): Promise<string | null> {
  const q = client ?? pool;
  const result = await q.query(
    'SELECT id FROM "User" WHERE role = \'SUPER_ADMIN\' ORDER BY created_at ASC LIMIT 1'
  );
  return result.rows[0]?.id ?? null;
}

/** Upsert a stock balance row for (product, warehouse) and return previous/new totals. */
async function upsertStockBalance(
  client: import("pg").PoolClient,
  warehouseId: string,
  productId: string,
  delta: number
): Promise<{ previousStock: number; newStock: number }> {
  const locked = await client.query(
    'SELECT total_stock FROM "StockBalance" WHERE warehouse_id = $1 AND product_id = $2 FOR UPDATE',
    [warehouseId, productId]
  );
  const previousStock = locked.rows.length > 0 ? Number(locked.rows[0].total_stock) : 0;
  const newStock = previousStock + delta;
  if (newStock < 0) {
    throw new DatabaseError(`Insufficient stock in warehouse ${warehouseId} for product ${productId}.`);
  }
  await client.query(
    `INSERT INTO "StockBalance" (warehouse_id, product_id, total_stock, available_stock, last_updated)
     VALUES ($1, $2, $3, $3, NOW())
     ON CONFLICT (product_id, warehouse_id)
     DO UPDATE SET total_stock = $3, available_stock = $3, last_updated = NOW()`,
    [warehouseId, productId, newStock]
  );
  return { previousStock, newStock };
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
  const userId = params.userId ?? (await getSystemUserId(client));
  if (!userId) {
    throw new DatabaseError("No system user available to attribute the stock movement. Seed demo users first.");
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
      userId,
    ]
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
    const result = await pool.query(
      'SELECT id, name, email, role, is_active, password FROM "User" WHERE email = $1',
      [email]
    );
    if (result.rows.length === 0) {
      throw new Error("Invalid email or password");
    }
    const user = result.rows[0];
    // Verify the scrypt "salt:hash" password. Legacy rows without a salt segment fail verification safely.
    if (!user.is_active) {
      throw new Error("Account is deactivated");
    }
    if (!verifyPassword(password, user.password)) {
      throw new Error("Invalid email or password");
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
async function assertValidParent(categoryId: string | null, parentId: string | null | undefined): Promise<void> {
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
    const result: import("pg").QueryResult<{ parent_id: string | null }> = await pool.query<{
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

  async create(data: CategoryFormValues): Promise<Category> {
    const parentId = data.parentId ?? null;
    await assertValidParent(null, parentId);
    const result = await pool.query(
      "INSERT INTO \"Category\" (name, description, parent_id, image_url, is_active) VALUES ($1, $2, $3, $4, $5) RETURNING *",
      [data.name, data.description ?? null, parentId, data.imageUrl ?? null, data.isActive]
    );
    return {
      id: result.rows[0].id,
      name: result.rows[0].name,
      description: result.rows[0].description,
      parentId: result.rows[0].parent_id,
      parent: null,
      children: [],
      imageUrl: result.rows[0].image_url,
      isActive: result.rows[0].is_active,
      createdAt: result.rows[0].created_at,
      updatedAt: result.rows[0].updated_at,
    };
  },

  async update(id: string, data: CategoryFormValues): Promise<Category | null> {
    const parentId = data.parentId ?? null;
    await assertValidParent(id, parentId);
    const result = await pool.query(
      "UPDATE \"Category\" SET name = $1, description = $2, parent_id = $3, image_url = $4, is_active = $5, updated_at = NOW() WHERE id = $6 RETURNING *",
      [data.name, data.description ?? null, parentId, data.imageUrl ?? null, data.isActive, id]
    );
    if (result.rows.length === 0) return null;
    
    return {
      id: result.rows[0].id,
      name: result.rows[0].name,
      description: result.rows[0].description,
      parentId: result.rows[0].parent_id,
      parent: null,
      children: [],
      imageUrl: result.rows[0].image_url,
      isActive: result.rows[0].is_active,
      createdAt: result.rows[0].created_at,
      updatedAt: result.rows[0].updated_at,
    };
  },

  async delete(id: string): Promise<boolean> {
    // Soft delete - just set is_active to false
    const result = await pool.query(
      "UPDATE \"Category\" SET is_active = false, updated_at = NOW() WHERE id = $1",
      [id]
    );
    return (result.rowCount ?? 0) > 0;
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

  async create(data: BrandFormValues): Promise<Brand> {
    const result = await pool.query(
      "INSERT INTO \"Brand\" (name, description, is_active) VALUES ($1, $2, $3) RETURNING *",
      [data.name, data.description, data.isActive]
    );
    return {
      id: result.rows[0].id,
      name: result.rows[0].name,
      description: result.rows[0].description,
      isActive: result.rows[0].is_active,
      createdAt: result.rows[0].created_at,
      updatedAt: result.rows[0].updated_at,
    };
  },

  async update(id: string, data: BrandFormValues): Promise<Brand | null> {
    const result = await pool.query(
      "UPDATE \"Brand\" SET name = $1, description = $2, is_active = $3, updated_at = NOW() WHERE id = $4 RETURNING *",
      [data.name, data.description, data.isActive, id]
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

  async delete(id: string): Promise<boolean> {
    const result = await pool.query(
      'UPDATE "Brand" SET is_active = false, updated_at = NOW() WHERE id = $1',
      [id]
    );
    return (result.rowCount ?? 0) > 0;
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

  async create(data: UnitFormValues): Promise<Unit> {
    try {
      const result = await pool.query(
        "INSERT INTO \"Unit\" (name, symbol, conversion_factor, is_active) VALUES ($1, $2, $3, $4) RETURNING *",
        [data.name, data.symbol, data.conversionFactor, data.isActive]
      );
      return {
        id: result.rows[0].id,
        name: result.rows[0].name,
        symbol: result.rows[0].symbol,
        conversionFactor: result.rows[0].conversion_factor,
        isActive: result.rows[0].is_active,
        createdAt: result.rows[0].created_at,
        updatedAt: result.rows[0].updated_at,
      };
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

  async update(id: string, data: UnitFormValues): Promise<Unit | null> {
    try {
      const result = await pool.query(
        "UPDATE \"Unit\" SET name = $1, symbol = $2, conversion_factor = $3, is_active = $4, updated_at = NOW() WHERE id = $5 RETURNING *",
        [data.name, data.symbol, data.conversionFactor, data.isActive, id]
      );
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
    } catch (error: any) {
      throw mapDatabaseError(error);
    }
  },

  async delete(id: string): Promise<boolean> {
    const result = await pool.query(
      "UPDATE \"Unit\" SET is_active = false, updated_at = NOW() WHERE id = $1",
      [id]
    );
    return (result.rowCount ?? 0) > 0;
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
      category: row.category_name ? { id: '', name: row.category_name, description: null, parentId: null, parent: null, children: [], imageUrl: null, isActive: true, createdAt: new Date(), updatedAt: new Date() } : null,
      brand: row.brand_name ? { id: '', name: row.brand_name, description: null, isActive: true, createdAt: new Date(), updatedAt: new Date() } : null,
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

  async create(data: ProductFormValues): Promise<Product> {
    const result = await pool.query(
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
      unit: { id: row.unit_id || '', name: row.unit_name || '', symbol: row.symbol, conversionFactor: row.conversion_factor || 1, isActive: true, createdAt: new Date(), updatedAt: new Date() },
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  },

  async update(id: string, data: ProductFormValues): Promise<Product | null> {
    const result = await pool.query(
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
    
    return {
      id: result.rows[0].id,
      sku: result.rows[0].sku,
      barcode: result.rows[0].barcode,
      qrCode: result.rows[0].qr_code,
      name: result.rows[0].name,
      description: result.rows[0].description,
      categoryId: result.rows[0].category_id,
      brandId: result.rows[0].brand_id,
      unitId: result.rows[0].unit_id,
      purchasePrice: result.rows[0].purchase_price,
      sellingPrice: result.rows[0].selling_price,
      minimumStock: result.rows[0].minimum_stock,
      maximumStock: result.rows[0].maximum_stock,
      taxRate: result.rows[0].tax_rate,
      isActive: result.rows[0].is_active,
      trackBatch: result.rows[0].track_batch,
      trackSerial: result.rows[0].track_serial,
      trackExpiry: result.rows[0].track_expiry,
      reorderPoint: result.rows[0].reorder_point,
      category: null,
      brand: null,
      unit: { id: result.rows[0].unit_id || '', name: result.rows[0].unit_name || '', symbol: result.rows[0].symbol, conversionFactor: result.rows[0].conversion_factor || 1, isActive: true, createdAt: new Date(), updatedAt: new Date() },
      createdAt: result.rows[0].created_at,
      updatedAt: result.rows[0].updated_at,
    };
  },

  async delete(id: string): Promise<boolean> {
    // Refuse to delete products referenced by dependent transactions/records
    const references = await pool.query(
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
    const result = await pool.query('DELETE FROM "Product" WHERE id = $1', [id]);
    return (result.rowCount ?? 0) > 0;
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

  async create(data: SupplierFormValues): Promise<Supplier> {
    try {
      const result = await pool.query(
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
    } catch (error: any) {
      throw mapDatabaseError(error);
    }
  },

  async update(id: string, data: SupplierFormValues): Promise<Supplier | null> {
    try {
      const result = await pool.query(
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
    } catch (error: any) {
      throw mapDatabaseError(error);
    }
  },

  async delete(id: string): Promise<boolean> {
    const result = await pool.query(
      'UPDATE "Supplier" SET is_active = false, updated_at = NOW() WHERE id = $1',
      [id]
    );
    return (result.rowCount ?? 0) > 0;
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

  async create(data: CustomerFormValues): Promise<Customer> {
    try {
      const result = await pool.query(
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
    } catch (error: any) {
      throw mapDatabaseError(error);
    }
  },

  async update(id: string, data: CustomerFormValues): Promise<Customer | null> {
    try {
      const result = await pool.query(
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
    } catch (error: any) {
      throw mapDatabaseError(error);
    }
  },

  async delete(id: string): Promise<boolean> {
    const result = await pool.query(
      'UPDATE "Customer" SET is_active = false, updated_at = NOW() WHERE id = $1',
      [id]
    );
    return (result.rowCount ?? 0) > 0;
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

  async create(data: WarehouseFormValues): Promise<Warehouse> {
    try {
      const result = await pool.query(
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
    } catch (error: any) {
      throw mapDatabaseError(error);
    }
  },

  async update(id: string, data: WarehouseFormValues): Promise<Warehouse | null> {
    try {
      const result = await pool.query(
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
    } catch (error: any) {
      throw mapDatabaseError(error);
    }
  },

  async delete(id: string): Promise<boolean> {
    // Refuse if the warehouse still holds stock — never lose track of inventory.
    const stockCheck = await pool.query(
      'SELECT COALESCE(SUM(total_stock), 0) AS stock FROM "StockBalance" WHERE warehouse_id = $1',
      [id]
    );
    if (Number(stockCheck.rows[0]?.stock ?? 0) > 0) {
      throw new DatabaseError("Warehouse still holds stock. Transfer or adjust the stock out first.");
    }
    const result = await pool.query(
      'UPDATE "Warehouse" SET is_active = false, updated_at = NOW() WHERE id = $1',
      [id]
    );
    return (result.rowCount ?? 0) > 0;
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
      "SELECT * FROM \"PurchaseItem\" WHERE purchase_order_id = $1",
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
        product: { id: item.product_id || '', name: '', description: null, categoryId: null, brandId: null, unitId: null, purchasePrice: 0, sellingPrice: 0, minimumStock: 0, maximumStock: null, taxRate: 0, isActive: true, trackBatch: false, trackSerial: false, trackExpiry: false, reorderPoint: 0, category: null, brand: null, unit: { id: '', name: '', symbol: null, conversionFactor: 1, isActive: true, createdAt: new Date(), updatedAt: new Date() } },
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

  async create(data: PurchaseOrderFormValues, items: PurchaseItemFormValues[]) {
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
          `INSERT INTO "PurchaseOrder" (po_number, supplier_id, status, total_amount, discount, tax, shipping_cost, grand_total, receiving_status, expected_delivery_date, notes)
           VALUES ($1, $2, $3::purchase_order_status_enum, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING *`,
          [
            data.poNumber,
            data.supplierId,
            data.status,
            totalAmount,
            discount,
            tax,
            shippingCost,
            grandTotal,
            data.receivingStatus,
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
  async update(id: string, data: Partial<PurchaseOrderFormValues> & { items?: PurchaseItemFormValues[] }) {
    try {
      return await withTransaction(async (client) => {
        const existing = await client.query('SELECT * FROM "PurchaseOrder" WHERE id = $1 FOR UPDATE', [id]);
        if (existing.rows.length === 0) return null;
        const current = existing.rows[0];
        if (current.status === "Received" || current.status === "Cancelled") {
          throw new DatabaseError(`Purchase order is ${current.status} and cannot be edited.`);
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

        return this.getById(id);
      });
    } catch (error: any) {
      throw mapDatabaseError(error);
    }
  },

  async delete(id: string): Promise<boolean> {
    try {
      return await withTransaction(async (client) => {
        const existing = await client.query('SELECT status FROM "PurchaseOrder" WHERE id = $1 FOR UPDATE', [id]);
        if (existing.rows.length === 0) return false;
        const status = existing.rows[0].status as string;
        if (status !== "Draft" && status !== "Cancelled") {
          throw new DatabaseError(`Only Draft or Cancelled purchase orders can be deleted. This one is ${status}.`);
        }
        const result = await client.query('DELETE FROM "PurchaseOrder" WHERE id = $1', [id]);
        return (result.rowCount ?? 0) > 0;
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
      'SELECT * FROM "GoodsReceivedItem" WHERE grn_id = $1',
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
        product: { id: item.product_id || '', name: '', description: null, categoryId: null, brandId: null, unitId: null, purchasePrice: 0, sellingPrice: 0, minimumStock: 0, maximumStock: null, taxRate: 0, isActive: true, trackBatch: false, trackSerial: false, trackExpiry: false, reorderPoint: 0, category: null, brand: null, unit: { id: '', name: '', symbol: null, conversionFactor: 1, isActive: true, createdAt: new Date(), updatedAt: new Date() } },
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
  
  async create(data: GRNFormValues, items: GRNItemFormValues[]) {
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

        // Update stock balance + movements (credit ACCEPTED quantity)
        for (const item of items) {
          const acceptedQty = Number(item.acceptedQuantity || item.receivedQuantity || item.quantity);
          const damagedQty = Number(item.damagedQuantity || 0);
          if (acceptedQty > 0) {
            const { previousStock, newStock } = await upsertStockBalance(
              client,
              data.warehouseId,
              item.productId,
              acceptedQty
            );
            // Keep damaged_stock bucket in sync with damaged quantities
            if (damagedQty > 0) {
              await client.query(
                'UPDATE "StockBalance" SET damaged_stock = COALESCE(damaged_stock, 0) + $1, last_updated = NOW() WHERE warehouse_id = $2 AND product_id = $3',
                [damagedQty, data.warehouseId, item.productId]
              );
            }
            await insertStockMovement(client, {
              productId: item.productId,
              warehouseId: data.warehouseId,
              transactionType: "STOCK_IN",
              quantity: acceptedQty,
              previousStock,
              newStock,
              referenceId: grn.id,
              referenceType: "GRN",
            });
          } else if (damagedQty > 0) {
            await client.query(
              `INSERT INTO "StockBalance" (warehouse_id, product_id, total_stock, available_stock, damaged_stock, last_updated)
               VALUES ($1, $2, 0, 0, $3, NOW())
               ON CONFLICT (product_id, warehouse_id)
               DO UPDATE SET damaged_stock = COALESCE("StockBalance".damaged_stock, 0) + $3, last_updated = NOW()`,
              [data.warehouseId, item.productId, damagedQty]
            );
          }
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

  async updateStockBalance(warehouseId: string, productId: string, quantity: number, type: string) {
    // Kept for backward compatibility; delegates to the transactional-aware logic.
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
        referenceType: "STOCK_IN",
      });
    });
  },
  async delete(id: string): Promise<boolean> {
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
            });
          }
          if (damagedQty > 0) {
            await client.query(
              'UPDATE "StockBalance" SET damaged_stock = GREATEST(COALESCE(damaged_stock, 0) - $1, 0) WHERE warehouse_id = $2 AND product_id = $3',
              [damagedQty, grn.warehouse_id, item.product_id]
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
        return (result.rowCount ?? 0) > 0;
      });
    } catch (error: any) {
      throw mapDatabaseError(error);
    }
  },

  async updateNotes(id: string, notes: string | null) {
    const result = await pool.query(
      'UPDATE "GoodsReceivedNote" SET notes = $1, updated_at = NOW() WHERE id = $2 RETURNING id',
      [notes, id]
    );
    if (result.rows.length === 0) return null;
    return this.getById(id);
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
             sw.name as source_name, dw.name as destination_name
      FROM "StockTransfer" st
      LEFT JOIN "Warehouse" sw ON st.source_warehouse_id = sw.id
      LEFT JOIN "Warehouse" dw ON st.destination_warehouse_id = dw.id
    `;
    const params: any[] = [];
    let paramCount = 0;
    
    if (filters?.status) {
      paramCount++;
      query += ` WHERE st.status = $${paramCount}`;
      params.push(filters.status);
    }
    
    if (filters?.sourceWarehouseId) {
      if (paramCount === 0) {
        query += " WHERE";
        paramCount++;
      } else {
        query += " AND";
        paramCount++;
      }
      query += ` st.source_warehouse_id = $${paramCount}`;
      params.push(filters.sourceWarehouseId);
    }
    
    if (filters?.destinationWarehouseId) {
      if (paramCount === 0) {
        query += " WHERE";
        paramCount++;
      } else {
        query += " AND";
        paramCount++;
      }
      query += ` st.destination_warehouse_id = $${paramCount}`;
      params.push(filters.destinationWarehouseId);
    }
    
    query += " ORDER BY st.transfer_date DESC";
    
    const result = await pool.query(query, params);
    return result.rows.map(row => ({
      id: row.id,
      transferNumber: row.transfer_number,
      sourceWarehouseId: row.source_warehouse_id,
      destinationWarehouseId: row.destination_warehouse_id,
      status: row.status as TransferStatus,
      transferDate: row.transfer_date,
      expectedDeliveryDate: row.expected_delivery_date,
      actualDeliveryDate: row.actual_delivery_date,
      notes: row.notes,
      sourceWarehouse: { id: row.source_warehouse_id || '', name: row.source_name || '', code: null, address: null, contactPerson: null, phone: null, capacity: null, isActive: true, createdAt: new Date(), updatedAt: new Date() },
      destinationWarehouse: { id: row.destination_warehouse_id || '', name: row.destination_name || '', code: null, address: null, contactPerson: null, phone: null, capacity: null, isActive: true, createdAt: new Date(), updatedAt: new Date() },
      items: [], // Will be fetched separately
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
  },
  
  async create(data: StockTransferFormValues, items: StockTransferItemFormValues[]) {
    if (!Array.isArray(items) || items.length === 0) {
      throw new DatabaseError("At least one transfer item is required.");
    }
    if (data.sourceWarehouseId === data.destinationWarehouseId) {
      throw new DatabaseError("Source and destination warehouse must be different.");
    }

    try {
      return await withTransaction(async (client) => {
        // Validate warehouses
        const whCheck = await client.query('SELECT id FROM "Warehouse" WHERE id = ANY($1::uuid[])', [
          [data.sourceWarehouseId, data.destinationWarehouseId],
        ]);
        if (whCheck.rows.length !== 2) {
          throw new DatabaseError("Source or destination warehouse does not exist.");
        }

        // Validate products
        const productIds = [...new Set(items.map((i) => i.productId))];
        const productCheck = await client.query('SELECT id, selling_price FROM "Product" WHERE id = ANY($1::uuid[])', [productIds]);
        if (productCheck.rows.length !== productIds.length) {
          throw new DatabaseError("One or more selected products do not exist.");
        }

        // Availability check with row lock (prevents negative stock)
        for (const item of items) {
          if (!(Number(item.quantity) > 0)) throw new DatabaseError("Transfer quantity must be positive.");
          const stockResult = await client.query(
            'SELECT available_stock FROM "StockBalance" WHERE warehouse_id = $1 AND product_id = $2 FOR UPDATE',
            [data.sourceWarehouseId, item.productId]
          );
          const available = stockResult.rows.length > 0 ? Number(stockResult.rows[0].available_stock) : 0;
          if (available < item.quantity) {
            throw new DatabaseError(`Insufficient stock for product ${item.productId}. Available: ${available}, Requested: ${item.quantity}.`);
          }
        }

        const unitPriceByProduct = new Map<string, number>(
          productCheck.rows.map((r) => [r.id, Number(r.selling_price)])
        );

        const result = await client.query(
          `INSERT INTO "StockTransfer" (transfer_number, source_warehouse_id, destination_warehouse_id, status, transfer_date, expected_delivery_date, actual_delivery_date, notes)
           VALUES ($1, $2, $3, $4::transfer_status_enum, NOW(), $5, NULL, $6) RETURNING *`,
          [
            data.transferNumber,
            data.sourceWarehouseId,
            data.destinationWarehouseId,
            data.status,
            data.expectedDeliveryDate,
            data.notes,
          ]
        );
        const transfer = result.rows[0];

        // Insert items + move stock
        for (const item of items) {
          const unitPrice = unitPriceByProduct.get(item.productId) ?? Number(item.unitPrice || 0);
          await client.query(
            `INSERT INTO "StockTransferItem" (transfer_id, product_id, quantity, quantity_transferred, unit_price, total_amount) VALUES ($1, $2, $3, $3, $4, $5)`,
            [transfer.id, item.productId, item.quantity, unitPrice, item.quantity * unitPrice]
          );

          const out = await upsertStockBalance(client, data.sourceWarehouseId, item.productId, -item.quantity);
          await insertStockMovement(client, {
            productId: item.productId,
            warehouseId: data.sourceWarehouseId,
            transactionType: "TRANSFER_OUT",
            quantity: item.quantity,
            previousStock: out.previousStock,
            newStock: out.newStock,
            referenceId: transfer.id,
            referenceType: "STOCK_TRANSFER",
          });

          const inn = await upsertStockBalance(client, data.destinationWarehouseId, item.productId, item.quantity);
          await insertStockMovement(client, {
            productId: item.productId,
            warehouseId: data.destinationWarehouseId,
            transactionType: "TRANSFER_IN",
            quantity: item.quantity,
            previousStock: inn.previousStock,
            newStock: inn.newStock,
            referenceId: transfer.id,
            referenceType: "STOCK_TRANSFER",
          });
        }

        return {
          id: transfer.id,
          transferNumber: transfer.transfer_number,
          sourceWarehouseId: transfer.source_warehouse_id,
          destinationWarehouseId: transfer.destination_warehouse_id,
          status: transfer.status as TransferStatus,
          transferDate: transfer.transfer_date,
          expectedDeliveryDate: transfer.expected_delivery_date,
          actualDeliveryDate: transfer.actual_delivery_date,
          notes: transfer.notes,
          sourceWarehouse: { id: transfer.source_warehouse_id || '', name: '', code: null, address: null, contactPerson: null, phone: null, capacity: null, isActive: true, createdAt: new Date(), updatedAt: new Date() },
          destinationWarehouse: { id: transfer.destination_warehouse_id || '', name: '', code: null, address: null, contactPerson: null, phone: null, capacity: null, isActive: true, createdAt: new Date(), updatedAt: new Date() },
          items: items.map(item => ({
            id: '',
            transferId: transfer.id,
            productId: item.productId,
            product: { id: item.productId || '', name: '', description: null, categoryId: null, brandId: null, unitId: null, purchasePrice: 0, sellingPrice: unitPriceByProduct.get(item.productId) ?? 0, minimumStock: 0, maximumStock: null, taxRate: 0, isActive: true, trackBatch: false, trackSerial: false, trackExpiry: false, reorderPoint: 0, category: null, brand: null, unit: { id: '', name: '', symbol: null, conversionFactor: 1, isActive: true, createdAt: new Date(), updatedAt: new Date() } },
            quantity: item.quantity,
            quantityTransferred: item.quantity,
            unitPrice: unitPriceByProduct.get(item.productId) ?? 0,
            totalAmount: item.quantity * (unitPriceByProduct.get(item.productId) ?? 0),
          })),
          createdAt: transfer.created_at,
          updatedAt: transfer.updated_at,
        };
      });
    } catch (error: any) {
      throw mapDatabaseError(error);
    }
  },
  
  async getById(id: string) {
    const result = await pool.query(
      `SELECT st.id, st.transfer_number, st.source_warehouse_id, st.destination_warehouse_id,
              st.status, st.transfer_date, st.expected_delivery_date, st.actual_delivery_date, st.notes,
              sw.name as source_name, dw.name as destination_name
       FROM "StockTransfer" st
       LEFT JOIN "Warehouse" sw ON st.source_warehouse_id = sw.id
       LEFT JOIN "Warehouse" dw ON st.destination_warehouse_id = dw.id
       WHERE st.id = $1`,
      [id]
    );
    if (result.rows.length === 0) return null;
    const itemsResult = await pool.query(
      `SELECT ti.id, ti.transfer_id, ti.product_id, ti.quantity, ti.quantity_transferred, ti.unit_price, ti.total_amount,
              p.name as product_name, p.sku as product_sku
       FROM "StockTransferItem" ti
       LEFT JOIN "Product" p ON p.id = ti.product_id
       WHERE ti.transfer_id = $1
       ORDER BY p.name`,
      [id]
    );
    const rowsMap = itemsResult.rows.map((item) => ({
      id: item.id,
      transferId: item.transfer_id,
      productId: item.product_id,
      quantity: item.quantity,
      quantityTransferred: item.quantity_transferred,
      unitPrice: item.unit_price,
      totalAmount: item.total_amount,
      product: {
        id: item.product_id || '',
        name: item.product_name || '',
        sku: item.product_sku || '',
        description: null, categoryId: null, brandId: null, unitId: null,
        purchasePrice: 0, sellingPrice: item.unit_price || 0,
        minimumStock: 0, maximumStock: null, taxRate: 0,
        isActive: true, trackBatch: false, trackSerial: false, trackExpiry: false,
        reorderPoint: 0, category: null, brand: null,
        unit: { id: '', name: '', symbol: null, conversionFactor: 1, isActive: true, createdAt: new Date(), updatedAt: new Date() },
      },
    }));
    const row = result.rows[0];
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
      sourceWarehouse: { id: row.source_warehouse_id || '', name: row.source_name || '', code: null, address: null, contactPerson: null, phone: null, capacity: null, isActive: true, createdAt: new Date(), updatedAt: new Date() },
      destinationWarehouse: { id: row.destination_warehouse_id || '', name: row.destination_name || '', code: null, address: null, contactPerson: null, phone: null, capacity: null, isActive: true, createdAt: new Date(), updatedAt: new Date() },
      items: rowsMap,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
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
  async delete(id: string): Promise<boolean> {
    try {
      return await withTransaction(async (client) => {
        const transferResult = await client.query('SELECT * FROM "StockTransfer" WHERE id = $1 FOR UPDATE', [id]);
        if (transferResult.rows.length === 0) return false;
        const transfer = transferResult.rows[0];

        if (!["Draft", "Pending", "Rejected", "Cancelled"].includes(transfer.status)) {
          throw new DatabaseError(
            `Cannot delete a transfer with status ${transfer.status}. Only Draft, Pending, Rejected or Cancelled transfers can be deleted.`
          );
        }

        const itemsResult = await client.query(
          'SELECT product_id, quantity FROM "StockTransferItem" WHERE transfer_id = $1',
          [id]
        );

        for (const item of itemsResult.rows) {
          const qty = Number(item.quantity);
          // Reverse the destination credit first
          const inn = await upsertStockBalance(client, transfer.destination_warehouse_id, item.product_id, -qty);
          await insertStockMovement(client, {
            productId: item.product_id,
            warehouseId: transfer.destination_warehouse_id,
            transactionType: "TRANSFER_OUT",
            quantity: qty,
            previousStock: inn.previousStock,
            newStock: inn.newStock,
            referenceId: transfer.id,
            referenceType: "STOCK_TRANSFER_DELETE",
          });
          // Then restore the source
          const out = await upsertStockBalance(client, transfer.source_warehouse_id, item.product_id, qty);
          await insertStockMovement(client, {
            productId: item.product_id,
            warehouseId: transfer.source_warehouse_id,
            transactionType: "TRANSFER_IN",
            quantity: qty,
            previousStock: out.previousStock,
            newStock: out.newStock,
            referenceId: transfer.id,
            referenceType: "STOCK_TRANSFER_DELETE",
          });
        }

        const result = await client.query('DELETE FROM "StockTransfer" WHERE id = $1', [id]);
        return (result.rowCount ?? 0) > 0;
      });
    } catch (error: any) {
      throw mapDatabaseError(error);
    }
  },
};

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
  
  async create(data: StockAdjustmentFormValues) {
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

        // Lock the balance row, compute new stock
        const locked = await client.query(
          'SELECT total_stock FROM "StockBalance" WHERE warehouse_id = $1 AND product_id = $2 FOR UPDATE',
          [warehouseId, data.productId]
        );
        const previousStock = locked.rows.length > 0 ? Number(locked.rows[0].total_stock) : 0;

        let newStock: number;
        switch (data.adjustmentType) {
          case "INCREASE":
            newStock = previousStock + data.quantity;
            break;
          case "DECREASE":
          case "DAMAGED":
          case "LOST":
          case "EXPIRED":
            newStock = previousStock - data.quantity;
            break;
          default:
            newStock = previousStock;
        }
        if (newStock < 0) {
          throw new DatabaseError(
            `Insufficient stock for ${data.adjustmentType} adjustment. Available: ${previousStock}, requested: ${data.quantity}.`
          );
        }

        // Upsert balance (delta against previous stock)
        const { newStock: actualNew } = await upsertStockBalance(
          client,
          warehouseId,
          data.productId,
          newStock - previousStock
        );

        // Track damaged / expired buckets
        if (data.adjustmentType === "DAMAGED") {
          await client.query(
            'UPDATE "StockBalance" SET damaged_stock = COALESCE(damaged_stock, 0) + $1 WHERE warehouse_id = $2 AND product_id = $3',
            [data.quantity, warehouseId, data.productId]
          );
        } else if (data.adjustmentType === "EXPIRED") {
          await client.query(
            'UPDATE "StockBalance" SET expired_stock = COALESCE(expired_stock, 0) + $1 WHERE warehouse_id = $2 AND product_id = $3',
            [data.quantity, warehouseId, data.productId]
          );
        }

        // Insert the adjustment record FIRST so we can link the movement's reference
        const adjustmentNumber = data.adjustmentNumber && String(data.adjustmentNumber).trim().length > 0
          ? String(data.adjustmentNumber).trim()
          : `ADJ-${Date.now()}`;

        const result = await client.query(
          `INSERT INTO "StockAdjustment" (adjustment_number, product_id, warehouse_id, adjustment_type, quantity, previous_stock, new_stock, reason, approved_by, approved_at, status)
           VALUES ($1, $2, $3, $4::adjustment_type_enum, $5, $6, $7, $8, $9, $10, $11) RETURNING *`,
          [
            adjustmentNumber,
            data.productId,
            warehouseId,
            data.adjustmentType,
            data.quantity,
            previousStock,
            actualNew,
            data.reason,
            data.approvedBy ?? null,
            data.approvedAt ?? null,
            data.status || "Pending",
          ]
        );

        // Movement audit trail
        await insertStockMovement(client, {
          productId: data.productId,
          warehouseId,
          transactionType: "ADJUSTMENT",
          quantity: data.quantity,
          previousStock,
          newStock: actualNew,
          referenceId: result.rows[0].id,
          referenceType: "STOCK_ADJUSTMENT",
          userId: data.approvedBy ?? null,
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
          warehouse: { id: warehouseId!, name: '', code: null, address: null, contactPerson: null, phone: null, capacity: null, isActive: true, createdAt: new Date(), updatedAt: new Date() },
          createdAt: result.rows[0].created_at,
          updatedAt: result.rows[0].updated_at,
        };
      });
    } catch (error: any) {
      throw mapDatabaseError(error);
    }
  },
  
  async getById(id: string) {
    const result = await pool.query(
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
  async delete(id: string): Promise<boolean> {
    try {
      return await withTransaction(async (client) => {
        const result = await client.query('SELECT * FROM "StockAdjustment" WHERE id = $1 FOR UPDATE', [id]);
        if (result.rows.length === 0) return false;
        const adj = result.rows[0];

        if (adj.status !== "Pending") {
          throw new DatabaseError(
            `Cannot delete an adjustment with status ${adj.status}. Only Pending adjustments can be deleted.`
          );
        }

        // Reverse the effect of the adjustment
        const delta = adj.adjustment_type === "INCREASE" ? -Number(adj.quantity) : Number(adj.quantity);
        const rev = await upsertStockBalance(client, adj.warehouse_id, adj.product_id, delta);
        if (adj.adjustment_type === "DAMAGED") {
          await client.query(
            'UPDATE "StockBalance" SET damaged_stock = GREATEST(COALESCE(damaged_stock, 0) - $1, 0) WHERE warehouse_id = $2 AND product_id = $3',
            [adj.quantity, adj.warehouse_id, adj.product_id]
          );
        } else if (adj.adjustment_type === "EXPIRED") {
          await client.query(
            'UPDATE "StockBalance" SET expired_stock = GREATEST(COALESCE(expired_stock, 0) - $1, 0) WHERE warehouse_id = $2 AND product_id = $3',
            [adj.quantity, adj.warehouse_id, adj.product_id]
          );
        }
        await insertStockMovement(client, {
          productId: adj.product_id,
          warehouseId: adj.warehouse_id,
          transactionType: "ADJUSTMENT",
          quantity: Number(adj.quantity),
          previousStock: rev.previousStock,
          newStock: rev.newStock,
          referenceId: adj.id,
          referenceType: "STOCK_ADJUSTMENT_DELETE",
          userId: adj.approved_by ?? null,
        });

        const del = await client.query('DELETE FROM "StockAdjustment" WHERE id = $1', [id]);
        return (del.rowCount ?? 0) > 0;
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

  async create(data: AuditLogFormValues): Promise<AuditLog> {
    const result = await pool.query(
      `INSERT INTO "AuditLog" (action, entity_type, entity_id, user_id, details)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [data.action, data.entityType, data.entityId, data.userId, data.details ? JSON.stringify(data.details) : null]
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

  async create(data: PaymentFormValues): Promise<Payment> {
    try {
      if (!data.supplierId) {
        throw new DatabaseError(
          'Customer payments are not supported yet: the "PaymentHistory" table has no customer_id column. Provide supplierId, or ask your DBA to add customer_id to PaymentHistory.'
        );
      }
      const result = await pool.query(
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
    } catch (error: any) {
      throw mapDatabaseError(error);
    }
  },

  async update(id: string, data: Partial<PaymentFormValues>): Promise<Payment | null> {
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

    const result = await pool.query(
      `UPDATE "PaymentHistory" SET ${updates.join(", ")} WHERE id = $${paramCount} RETURNING *`,
      params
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
    };
  },

  async delete(id: string): Promise<boolean> {
    const result = await pool.query(
      `DELETE FROM "PaymentHistory" WHERE id = $1`,
      [id]
    );
    return (result.rowCount ?? 0) > 0;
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

  async create(data: UserFormValues, password: string): Promise<User> {
    // Check if email already exists
    const existing = await pool.query("SELECT id FROM \"User\" WHERE email = $1", [data.email]);
    if (existing.rows.length > 0) {
      throw new Error("Email already registered");
    }

    // Hash password securely — store "salt:hash" so verification can re-derive it.
    const { hash, salt } = hashPassword(password);

    const result = await pool.query(
      `INSERT INTO "User" (name, email, password, role, is_active)
       VALUES ($1, $2, $3, $4, $5) RETURNING id, name, email, role, is_active, last_login, created_at, updated_at`,
      [data.name || null, data.email, `${salt}:${hash}`, data.role, data.isActive !== undefined ? data.isActive : true]
    );
    const row = result.rows[0];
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
  },

  async update(id: string, data: Partial<UserFormValues>): Promise<User | null> {
    const existing = await pool.query('SELECT * FROM "User" WHERE id = $1', [id]);
    if (existing.rows.length === 0) return null;

    const current = existing.rows[0];
    const email = data.email ?? current.email;
    if (email !== current.email) {
      const dup = await pool.query('SELECT id FROM "User" WHERE email = $1 AND id <> $2', [email, id]);
      if (dup.rows.length > 0) {
        throw new DatabaseError("Email already registered to another user.", "23505");
      }
    }

    const result = await pool.query(
      `UPDATE "User" SET name = $1, email = $2, role = $3::role_enum, is_active = $4, updated_at = NOW()
       WHERE id = $5 RETURNING id, name, email, role, is_active, last_login, created_at, updated_at`,
      [
        data.name !== undefined ? data.name : current.name,
        email,
        data.role !== undefined ? data.role : current.role,
        data.isActive !== undefined ? data.isActive : current.is_active,
        id,
      ]
    );
    const row = result.rows[0];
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
  },

  async delete(id: string): Promise<boolean> {
    // Never deactivate the last active SUPER_ADMIN — that would lock everyone out.
    const target = await pool.query('SELECT role, is_active FROM "User" WHERE id = $1', [id]);
    if (target.rows.length === 0) return false;
    if (target.rows[0].role === "SUPER_ADMIN" && target.rows[0].is_active) {
      const count = await pool.query(
        'SELECT COUNT(*) AS count FROM "User" WHERE role = \'SUPER_ADMIN\' AND is_active = true AND id <> $1',
        [id]
      );
      if (Number(count.rows[0]?.count ?? 0) === 0) {
        throw new DatabaseError("Cannot deactivate the last active SUPER_ADMIN account.");
      }
    }
    const result = await pool.query(
      'UPDATE "User" SET is_active = false, updated_at = NOW() WHERE id = $1',
      [id]
    );
    return (result.rowCount ?? 0) > 0;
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
      query += ` name ILIKE $${paramCount} OR description ILIKE $${paramCount}`;
      params.push(`%${filters.search}%`);
    }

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

  async create(data: RoleFormValues): Promise<RoleItem> {
    // Check if role name already exists
    const existing = await pool.query("SELECT id FROM \"Role\" WHERE name = $1", [data.name]);
    if (existing.rows.length > 0) {
      throw new DatabaseError("Role already exists.", "23505");
    }

    const result = await pool.query(
      `INSERT INTO "Role" (name, description)
       VALUES ($1, $2) RETURNING id, name, description, created_at, updated_at`,
      [data.name, data.description || null]
    );
    const row = result.rows[0];
    return {
      id: row.id,
      name: row.name as Role,
      description: row.description,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  },

  async update(id: string, data: Partial<RoleFormValues>): Promise<RoleItem | null> {
    const existing = await pool.query('SELECT * FROM "Role" WHERE id = $1', [id]);
    if (existing.rows.length === 0) return null;
    const current = existing.rows[0];

    const nextName = data.name ?? current.name;
    if (nextName !== current.name) {
      const dup = await pool.query('SELECT id FROM "Role" WHERE name = $1 AND id <> $2', [nextName, id]);
      if (dup.rows.length > 0) {
        throw new DatabaseError("Role already exists.", "23505");
      }
    }

    const result = await pool.query(
      'UPDATE "Role" SET name = $1, description = $2, updated_at = NOW() WHERE id = $3 RETURNING id, name, description, created_at, updated_at',
      [nextName, data.description !== undefined ? data.description : current.description, id]
    );
    const row = result.rows[0];
    return {
      id: row.id,
      name: row.name as Role,
      description: row.description,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  },

  async delete(id: string): Promise<boolean> {
    const role = await pool.query('SELECT name FROM "Role" WHERE id = $1', [id]);
    if (role.rows.length === 0) return false;
    const inUse = await pool.query('SELECT COUNT(*) AS count FROM "User" WHERE role = $1::role_enum', [role.rows[0].name]);
    if (Number(inUse.rows[0]?.count ?? 0) > 0) {
      throw new DatabaseError("Role is assigned to existing users and cannot be deleted.");
    }
    const result = await pool.query('DELETE FROM "Role" WHERE id = $1', [id]);
    return (result.rowCount ?? 0) > 0;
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
    
    // Total Sales (last month)
    const totalSalesResult = await pool.query(`
      SELECT COALESCE(SUM(grand_total), 0) as total FROM "PurchaseOrder" 
      WHERE status = 'Received' AND created_at >= NOW() - INTERVAL '30 days'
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
      SELECT TO_CHAR(created_at, 'YYYY-MM') as month, SUM(grand_total) as purchaseAmount
      FROM "PurchaseOrder"
      WHERE status = 'Received'
      GROUP BY TO_CHAR(created_at, 'YYYY-MM')
      ORDER BY month DESC
      LIMIT 12
    `);
    return result.rows.map(row => ({
      month: row.month,
      purchaseAmount: parseFloat(row.purchase_amount || "0"),
    }));
  },
  
  async getMonthlySalesChart(): Promise<MonthlySalesChartData[]> {
    const result = await pool.query(`
      SELECT TO_CHAR(created_at, 'YYYY-MM') as month, SUM(grand_total) as salesAmount
      FROM "PurchaseOrder"
      WHERE status = 'Received'
      GROUP BY TO_CHAR(created_at, 'YYYY-MM')
      ORDER BY month DESC
      LIMIT 12
    `);
    return result.rows.map(row => ({
      month: row.month,
      salesAmount: parseFloat(row.sales_amount || "0"),
    }));
  },
  
  async getStockMovementChart(filters?: { warehouseId?: string; dateFrom?: Date; dateTo?: Date }): Promise<StockMovementChartData[]> {
    let query = `
      SELECT created_at, 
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
        paramCount++;
      } else {
        query += " AND";
        paramCount++;
      }
      query += ` created_at >= $${paramCount}`;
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
      query += ` created_at <= $${paramCount}`;
      params.push(filters.dateTo);
    }
    
    query += " GROUP BY created_at ORDER BY created_at";
    
    const result = await pool.query(query, params);
    return result.rows.map(row => ({
      date: row.created_at.toISOString().split('T')[0],
      openingStock: 0, // Will be calculated based on previous data
      closingStock: 0,
      inflow: parseFloat(row.inflow || "0"),
      outflow: parseFloat(row.outflow || "0"),
    }));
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
      SELECT sm.id, sm.transaction_type, sm.quantity, sm.previous_stock, sm.new_stock,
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
};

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
      conditions.push(`pb.product_id = ${paramCount}`);
      params.push(filters.productId);
    }
    if (filters?.search) {
      paramCount++;
      conditions.push(`(pb.batch_number ILIKE ${paramCount} OR p.name ILIKE ${paramCount} OR p.sku ILIKE ${paramCount})`);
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

  async create(data: import('../lib/validations').BatchExpiryFormValues): Promise<any> {
    try {
      const result = await pool.query(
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
      return {
        id: result.rows[0].id,
        productId: result.rows[0].product_id,
        batchNumber: result.rows[0].batch_number,
        expiryDate: result.rows[0].expiry_date,
        quantity: result.rows[0].quantity,
        currentStock: result.rows[0].current_stock,
        isActive: result.rows[0].is_active,
      };
    } catch (error: any) {
      throw mapDatabaseError(error);
    }
  },

  async update(id: string, data: Partial<import('../lib/validations').BatchExpiryFormValues>): Promise<any | null> {
    try {
      // Only safe metadata fields are updatable — quantity changes require stock transactions
      const result = await pool.query(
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
      return {
        id: row.id,
        productId: row.product_id,
        batchNumber: row.batch_number,
        expiryDate: row.expiry_date,
        quantity: row.quantity,
        currentStock: row.current_stock,
        isActive: row.is_active,
      };
    } catch (error: any) {
      throw mapDatabaseError(error);
    }
  },

  async delete(id: string): Promise<boolean> {
    const result = await pool.query(
      'UPDATE "ProductBatch" SET is_active = false WHERE id = $1',
      [id]
    );
    return (result.rowCount ?? 0) > 0;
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
      conditions.push(`id = ${paramCount}`);
      params.push(filters.productId);
    }
    if (filters?.search) {
      paramCount++;
      conditions.push(`(name ILIKE ${paramCount} OR sku ILIKE ${paramCount} OR barcode ILIKE ${paramCount} OR qr_code ILIKE ${paramCount})`);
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

  async create(data: import('../lib/validations').BarcodeQRFormValues): Promise<any> {
    throw new DatabaseError(
      'Barcode/QR module requires a dedicated BarcodeQR table. Product barcode/qr_code columns are read-only via this endpoint. Please ask your DBA to provision the BarcodeQR table.'
    );
  },

  async update(id: string, data: Partial<import('../lib/validations').BarcodeQRFormValues>): Promise<any | null> {
    throw new DatabaseError(
      'Barcode/QR module requires a dedicated BarcodeQR table. Product barcode/qr_code columns are read-only via this endpoint. Please ask your DBA to provision the BarcodeQR table.'
    );
  },

  async delete(id: string): Promise<boolean> {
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

// ============ PURCHASE RETURN SERVICE (stub — requires schema) ============
export const purchaseReturnService = {
  async getAll(..._args: any[]): Promise<any[]> {
    throw new DatabaseError(
      'Purchase Return module is not available. It requires a PurchaseReturn table which does not exist in this database.'
    );
  },
  async getById(..._args: any[]): Promise<any> {
    throw new DatabaseError(
      'Purchase Return module is not available. It requires a PurchaseReturn table which does not exist in this database.'
    );
  },
  async create(..._args: any[]): Promise<any> {
    throw new DatabaseError(
      'Purchase Return module is not available. It requires a PurchaseReturn table which does not exist in this database.'
    );
  },
  async update(..._args: any[]): Promise<any> {
    throw new DatabaseError(
      'Purchase Return module is not available. It requires a PurchaseReturn table which does not exist in this database.'
    );
  },
  async delete(..._args: any[]): Promise<boolean> {
    throw new DatabaseError(
      'Purchase Return module is not available. It requires a PurchaseReturn table which does not exist in this database.'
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

  async create(data: any, items: any[]) {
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

    return await withTransaction(async (client) => {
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

      // Insert items, deduct stock, write movements — all inside the transaction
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

      return this.getById(sale.id);
    });
  },

  async update(id: string, data: any, _items?: any[]) {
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

        return this.getById(id);
      });
    } catch (error: any) {
      throw mapDatabaseError(error);
    }
  },

  async delete(id: string): Promise<boolean> {
    try {
      return await withTransaction(async (client) => {
        const existing = await client.query('SELECT status FROM "SalesOrder" WHERE id = $1 FOR UPDATE', [id]);
        if (existing.rows.length === 0) return false;
        const status = existing.rows[0].status as string;
        if (status !== "Draft" && status !== "Cancelled") {
          throw new DatabaseError(`Only Draft or Cancelled sales can be deleted. This one is ${status}. Cancel it first to restore stock.`);
        }
        const result = await client.query('DELETE FROM "SalesOrder" WHERE id = $1', [id]);
        return (result.rowCount ?? 0) > 0;
      });
    } catch (error: any) {
      throw mapDatabaseError(error);
    }
  },

  /** Record an additional payment against a sale. */
  async recordPayment(id: string, amount: number, method: string, notes?: string | null) {
    if (!(amount > 0)) throw new DatabaseError("Payment amount must be positive.");

    try {
      return await withTransaction(async (client) => {
        const existing = await client.query('SELECT * FROM "SalesOrder" WHERE id = $1 FOR UPDATE', [id]);
        if (existing.rows.length === 0) return null;
        const current = existing.rows[0];
        if (current.status === "Cancelled") {
          throw new DatabaseError("This sale is cancelled — no payments can be recorded.");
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

        return this.getById(id);
      });
    } catch (error: any) {
      throw mapDatabaseError(error);
    }
  },
};

// ============ SALES RETURN SERVICE (stub — requires schema) ============
export const salesReturnService = {
  async getAll(..._args: any[]): Promise<any[]> {
    throw new DatabaseError(
      'Sales Return module is not available. It requires a SalesReturn table which does not exist in this database.'
    );
  },
  async getById(..._args: any[]): Promise<any> {
    throw new DatabaseError(
      'Sales Return module is not available. It requires a SalesReturn table which does not exist in this database.'
    );
  },
  async create(..._args: any[]): Promise<any> {
    throw new DatabaseError(
      'Sales Return module is not available. It requires a SalesReturn table which does not exist in this database.'
    );
  },
  async update(..._args: any[]): Promise<any> {
    throw new DatabaseError(
      'Sales Return module is not available. It requires a SalesReturn table which does not exist in this database.'
    );
  },
  async delete(..._args: any[]): Promise<boolean> {
    throw new DatabaseError(
      'Sales Return module is not available. It requires a SalesReturn table which does not exist in this database.'
    );
  },
};

// ============ SYSTEM SETTINGS SERVICE (stub — requires schema) ============
export const systemSettingsService = {
  async getAll(..._args: any[]): Promise<any[]> {
    throw new DatabaseError(
      'System Settings module is not available. It requires a SystemSettings (key-value) table which does not exist in this database. Use GET/PUT /api/settings for Company Settings instead.'
    );
  },
  async create(..._args: any[]): Promise<any> {
    throw new DatabaseError(
      'System Settings module is not available. It requires a SystemSettings (key-value) table which does not exist in this database. Use GET/PUT /api/settings for Company Settings instead.'
    );
  },
};

// Export all services
export default {
  authService,
  categoryService,
  brandService,
  unitService,
  productService,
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