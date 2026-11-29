/** 
 * P0 Stock Lifecycle Integration Tests - run against the isolated test database.
 * Usage:  DATABASE_URL=<testdb> npx tsx tests/p0-stock-lifecycle.ts 
 */ 
import { Pool } from "pg";
import {
  stockAdjustmentService,
  stockTransferService,
  purchaseReturnService,
  salesOrderService,
  salesReturnService,
  reportService,
} from "../services/database.service";

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

const results: { name: string; pass: boolean; detail?: string }[] = [];
const assert = (name: string, condition: boolean, detail?: string) => {
  results.push({ name, pass: condition, detail });
  console.log(`${condition ? String.fromCharCode(80,65,83,83) : String.fromCharCode(70,65,73,76)}  ${name}${detail ? ` - ${detail}` : ``}`);
};
const must = <T,>(v: T | null | undefined): T => {
  if (v === null || v === undefined) throw new Error("unexpected null from service");
  return v;
};

const balanceOf = async (warehouseId: string, productId: string): Promise<number> => {
  const r = await pool.query(
    'SELECT total_stock FROM "StockBalance" WHERE warehouse_id = $1 AND product_id = $2',
    [warehouseId, productId]
  );
  return r.rows.length ? Number(r.rows[0].total_stock) : 0;
};
const damagedOf = async (warehouseId: string, productId: string): Promise<number> => {
  const r = await pool.query(
    'SELECT damaged_stock FROM "StockBalance" WHERE warehouse_id = $1 AND product_id = $2',
    [warehouseId, productId]
  );
  return r.rows.length ? Number(r.rows[0].damaged_stock ?? 0) : 0;
};
const movementCount = async (referenceId: string, referenceType: string): Promise<number> => {
  const r = await pool.query(
    'SELECT COUNT(*) FROM "StockMovement" WHERE reference_id = $1 AND reference_type = $2',
    [referenceId, referenceType]
  );
  return Number(r.rows[0].count);
};

(async () => {
  console.log("DATABASE:", process.env.DATABASE_URL ? "ims_stock_audit_test (local test database)" : "unset");

  // Verify database identity
  const dbId = await pool.query('SELECT current_database()');
  const dbUser = await pool.query('SELECT current_user');
  console.log("CURRENT_DATABASE:", dbId.rows[0].current_database);
  console.log("CURRENT_USER:", dbUser.rows[0].current_user);
  if (dbId.rows[0].current_database !== 'ims_stock_audit_test') {
    console.error("FATAL: Wrong database! Expected ims_stock_audit_test, got " + dbId.rows[0].current_database);
    process.exit(1);
  }

  // === P0-1: Adjustment lifecycle ===
  await truncateAll();

  await pool.query("INSERT INTO \"Role\" (name, description) VALUES ('SUPER_ADMIN', 'test admin')");
  const r1userId = (await pool.query("INSERT INTO \"User\" (name, email, password, role) VALUES ('Test Admin', 'admin@test.local', 'x', 'SUPER_ADMIN') RETURNING id")).rows[0].id as string;
  await pool.query("INSERT INTO \"Unit\" (name, symbol, conversion_factor) VALUES ('Pieces', 'pcs', 1)");
  const r1cat = await pool.query("INSERT INTO \"Category\" (name) VALUES ('General') RETURNING id");
  const r1brand = await pool.query("INSERT INTO \"Brand\" (name) VALUES ('Generic') RETURNING id");
  const r1unitResult = await pool.query("SELECT id FROM \"Unit\" LIMIT 1");
  const r1whA = await pool.query("INSERT INTO \"Warehouse\" (name, code) VALUES ('Main Warehouse', 'MAIN') RETURNING id");
  await pool.query("INSERT INTO \"Customer\" (name, is_active) VALUES ('Test Customer', true) RETURNING id");
  await pool.query("INSERT INTO \"Supplier\" (name, is_active) VALUES ('Test Supplier', true) RETURNING id");

  const r1p1id = (await pool.query(
    "INSERT INTO \"Product\" (id, sku, name, category_id, brand_id, unit_id, purchase_price, selling_price, is_active) VALUES (gen_random_uuid(), 'WGT-100', 'Widget', $1, $2, $3, 50, 100, true) RETURNING id",
    [r1cat.rows[0].id, r1brand.rows[0].id, r1unitResult.rows[0].id]
  )).rows[0].id;
  const r1p2id = (await pool.query(
    "INSERT INTO \"Product\" (id, sku, name, category_id, brand_id, unit_id, purchase_price, selling_price, minimum_stock, is_active) VALUES (gen_random_uuid(), 'GDG-200', 'Gadget', $1, $2, $3, 120, 200, 5, true) RETURNING id",
    [r1cat.rows[0].id, r1brand.rows[0].id, r1unitResult.rows[0].id]
  )).rows[0].id;

  await pool.query(
    'INSERT INTO "StockBalance" (warehouse_id, product_id, total_stock, available_stock) VALUES ($1, $2, 60, 60), ($1, $3, 20, 20)',
    [r1whA.rows[0].id, r1p1id, r1p2id]
  );

  // P0-1: Adjustment lifecycle
  const r1pendingAdj = await stockAdjustmentService.create({
    adjustmentNumber: "ADJ-TEST-1",
    productId: r1p1id,
    warehouseId: r1whA.rows[0].id,
    adjustmentType: "INCREASE",
    quantity: 5,
    reason: "P0 test increase",
    status: "Pending",
  }, r1userId);
  assert("P0-1 Pending adjustment: no stock change", (await balanceOf(r1whA.rows[0].id, r1p1id)) === 60);

  await stockAdjustmentService.update(r1pendingAdj.id, { status: "Approved" }, r1userId);
  assert("P0-1 Approved INCREASE: stock 60 -> 65", (await balanceOf(r1whA.rows[0].id, r1p1id)) === 65);
  assert("P0-1 Approved adjustment records movement", (await movementCount(r1pendingAdj.id, "STOCK_ADJUSTMENT")) === 1);

  await stockAdjustmentService.update(r1pendingAdj.id, { status: "Approved" }, r1userId);
  assert("P0-1 Re-approval idempotent: stock still 65", (await balanceOf(r1whA.rows[0].id, r1p1id)) === 65);
  assert("P0-1 Re-approval: exactly 1 ledger movement", (await movementCount(r1pendingAdj.id, "STOCK_ADJUSTMENT")) === 1);

  const r1decAdj = await stockAdjustmentService.create({
    adjustmentNumber: "ADJ-TEST-2",
    productId: r1p1id,
    warehouseId: r1whA.rows[0].id,
    adjustmentType: "DECREASE",
    quantity: 7,
    reason: "P0 test decrease",
    status: "Pending",
  }, r1userId);
  await stockAdjustmentService.update(r1decAdj.id, { status: "Approved" }, r1userId);
  assert("P0-1 Approved DECREASE: stock 65 -> 58", (await balanceOf(r1whA.rows[0].id, r1p1id)) === 58);

  const r1rejAdj = await stockAdjustmentService.create({
    adjustmentNumber: "ADJ-TEST-3",
    productId: r1p1id,
    warehouseId: r1whA.rows[0].id,
    adjustmentType: "INCREASE",
    quantity: 100,
    reason: "will reject",
    status: "Pending",
  }, r1userId);
  await stockAdjustmentService.update(r1rejAdj.id, { status: "Rejected" }, r1userId);
  assert("P0-1 Rejected adjustment: no stock change", (await balanceOf(r1whA.rows[0].id, r1p1id)) === 58);

  let r1threw = false;
  try {
    await stockAdjustmentService.update(r1rejAdj.id, { status: "Approved" }, r1userId);
  } catch {
    r1threw = true;
  }
  assert("P0-1 Rejected -> Approved transition rejected", r1threw);

  const r1pendingDel = await stockAdjustmentService.create({
    adjustmentNumber: "ADJ-TEST-4",
    productId: r1p1id,
    warehouseId: r1whA.rows[0].id,
    adjustmentType: "INCREASE",
    quantity: 999,
    reason: "will delete",
    status: "Pending",
  }, r1userId);
  const r1delOk = await stockAdjustmentService.delete(r1pendingDel.id, r1userId);
  assert("P0-1 Delete Pending: row gone, stock unchanged", r1delOk && (await balanceOf(r1whA.rows[0].id, r1p1id)) === 58);

  const r1revAdj = await stockAdjustmentService.create({
    adjustmentNumber: "ADJ-TEST-5",
    productId: r1p1id,
    warehouseId: r1whA.rows[0].id,
    adjustmentType: "INCREASE",
    quantity: 10,
    reason: "approve then delete",
    status: "Pending",
  }, r1userId);
  await stockAdjustmentService.update(r1revAdj.id, { status: "Approved" }, r1userId);
  assert("P0-1 Approved for-delete: stock 58 -> 68", (await balanceOf(r1whA.rows[0].id, r1p1id)) === 68);
  const r1revDeleted = await stockAdjustmentService.delete(r1revAdj.id, r1userId);
  assert("P0-1 Delete Approved: stock reversed to 58", r1revDeleted && (await balanceOf(r1whA.rows[0].id, r1p1id)) === 58);
  assert("P0-1 Delete Approved: reversal movement logged", (await movementCount(r1revAdj.id, "STOCK_ADJUSTMENT_DELETE")) === 1);

  // === P0-2: Purchase Return ===
  await truncateAll();

  await pool.query("INSERT INTO \"Role\" (name, description) VALUES ('SUPER_ADMIN', 'test admin')");
  const r2userId = (await pool.query("INSERT INTO \"User\" (name, email, password, role) VALUES ('Test Admin', 'admin@test.local', 'x', 'SUPER_ADMIN') RETURNING id")).rows[0].id as string;
  await pool.query("INSERT INTO \"Unit\" (name, symbol, conversion_factor) VALUES ('Pieces', 'pcs', 1)");
  const r2cat = await pool.query("INSERT INTO \"Category\" (name) VALUES ('General') RETURNING id");
  const r2brand = await pool.query("INSERT INTO \"Brand\" (name) VALUES ('Generic') RETURNING id");
  const r2sup = await pool.query("INSERT INTO \"Supplier\" (name, is_active) VALUES ('Test Supplier', true) RETURNING id");
  await pool.query("INSERT INTO \"Customer\" (name, is_active) VALUES ('Test Customer', true) RETURNING id");
  const r2unitResult = await pool.query("SELECT id FROM \"Unit\" LIMIT 1");
  const r2whA = await pool.query("INSERT INTO \"Warehouse\" (name, code) VALUES ('Main Warehouse', 'MAIN') RETURNING id");
  const r2p1id = (await pool.query(
    "INSERT INTO \"Product\" (id, sku, name, category_id, brand_id, unit_id, purchase_price, selling_price, is_active) VALUES (gen_random_uuid(), 'WGT-100', 'Widget', $1, $2, $3, 50, 100, true) RETURNING id",
    [r2cat.rows[0].id, r2brand.rows[0].id, r2unitResult.rows[0].id]
  )).rows[0].id;
  await pool.query(
    'INSERT INTO "StockBalance" (warehouse_id, product_id, total_stock, available_stock) VALUES ($1, $2, 58, 58)',
    [r2whA.rows[0].id, r2p1id]
  );

  const r2po = await pool.query(
    "INSERT INTO \"PurchaseOrder\" (po_number, supplier_id, status, total_amount, grand_total) VALUES ('PO-TEST-1', $1, 'Received', 1000, 1000) RETURNING id",
    [r2sup.rows[0].id]
  );
  await pool.query(
    'INSERT INTO "PurchaseItem" (purchase_order_id, product_id, quantity, unit_price, total_amount, received_quantity, accepted_quantity) VALUES ($1, $2, 10, 50, 500, 10, 10)',
    [r2po.rows[0].id, r2p1id]
  );
  const r2pr = must(await purchaseReturnService.create(
    {
      returnNumber: "PR-TEST-1",
      purchaseId: r2po.rows[0].id,
      supplierId: r2sup.rows[0].id,
      warehouseId: r2whA.rows[0].id,
      reason: "defective batch",
      notes: null,
    },
    [{ productId: r2p1id, quantity: 4, unitPrice: 50 }],
    r2userId
  ));
  assert("P0-2 Return created (Draft), stock unchanged", (await balanceOf(r2whA.rows[0].id, r2p1id)) === 58);

  await purchaseReturnService.update(r2pr.id, { status: "Approved" }, undefined, r2userId);
  assert("P0-2 Approved return: no stock change yet", (await balanceOf(r2whA.rows[0].id, r2p1id)) === 58);

  await purchaseReturnService.update(r2pr.id, { status: "Posted" }, undefined, r2userId);
  assert("P0-2 Posted return: stock 58 -> 54", (await balanceOf(r2whA.rows[0].id, r2p1id)) === 54);
  assert("P0-2 Posted return movement logged", (await movementCount(r2pr.id, "PURCHASE_RETURN")) === 1);

  let r2dupThrew = false;
  try {
    await purchaseReturnService.update(r2pr.id, { status: "Posted" }, undefined, r2userId);
  } catch {
    r2dupThrew = true;
  }
  assert("P0-2 Duplicate posting prevented", r2dupThrew && (await balanceOf(r2whA.rows[0].id, r2p1id)) === 54 && (await movementCount(r2pr.id, "PURCHASE_RETURN")) === 1);

  let r2capThrew = false;
  try {
    await purchaseReturnService.create(
      { returnNumber: "PR-TEST-2", purchaseId: r2po.rows[0].id, supplierId: r2sup.rows[0].id, warehouseId: r2whA.rows[0].id, reason: "exceeds", notes: null },
      [{ productId: r2p1id, quantity: 7, unitPrice: 50 }],
      r2userId
    );
  } catch {
    r2capThrew = true;
  }
  assert("P0-2 Return exceeding eligible received qty rejected", r2capThrew);

  await purchaseReturnService.update(r2pr.id, { status: "Cancelled" }, undefined, r2userId);
  assert("P0-2 Cancel posted return: stock 54 -> 58", (await balanceOf(r2whA.rows[0].id, r2p1id)) === 58);
  assert("P0-2 Cancel movement logged", (await movementCount(r2pr.id, "PURCHASE_RETURN_CANCEL")) === 1);

  // === P0-3: Sales Return ===
  await truncateAll();

  await pool.query("INSERT INTO \"Role\" (name, description) VALUES ('SUPER_ADMIN', 'test admin')");
  const r3userId = (await pool.query("INSERT INTO \"User\" (name, email, password, role) VALUES ('Test Admin', 'admin@test.local', 'x', 'SUPER_ADMIN') RETURNING id")).rows[0].id as string;
  await pool.query("INSERT INTO \"Unit\" (name, symbol, conversion_factor) VALUES ('Pieces', 'pcs', 1)");
  const r3cat = await pool.query("INSERT INTO \"Category\" (name) VALUES ('General') RETURNING id");
  const r3brand = await pool.query("INSERT INTO \"Brand\" (name) VALUES ('Generic') RETURNING id");
  await pool.query("INSERT INTO \"Supplier\" (name, is_active) VALUES ('Test Supplier', true) RETURNING id");
  const r3cust = await pool.query("INSERT INTO \"Customer\" (name, is_active) VALUES ('Test Customer', true) RETURNING id");
  const r3whA = await pool.query("INSERT INTO \"Warehouse\" (name, code) VALUES ('Main Warehouse', 'MAIN') RETURNING id");
  const r3unitResult = await pool.query("SELECT id FROM \"Unit\" LIMIT 1");
  const r3p1id = (await pool.query(
    "INSERT INTO \"Product\" (id, sku, name, category_id, brand_id, unit_id, purchase_price, selling_price, is_active) VALUES (gen_random_uuid(), 'WGT-100', 'Widget', $1, $2, $3, 50, 100, true) RETURNING id",
    [r3cat.rows[0].id, r3brand.rows[0].id, r3unitResult.rows[0].id]
  )).rows[0].id;
  const r3p2id = (await pool.query(
    "INSERT INTO \"Product\" (id, sku, name, category_id, brand_id, unit_id, purchase_price, selling_price, minimum_stock, is_active) VALUES (gen_random_uuid(), 'GDG-200', 'Gadget', $1, $2, $3, 120, 200, 5, true) RETURNING id",
    [r3cat.rows[0].id, r3brand.rows[0].id, r3unitResult.rows[0].id]
  )).rows[0].id;
  await pool.query(
    'INSERT INTO "StockBalance" (warehouse_id, product_id, total_stock, available_stock) VALUES ($1, $2, 58, 58), ($1, $3, 20, 20)',
    [r3whA.rows[0].id, r3p1id, r3p2id]
  );

  const r3sale = must(await salesOrderService.create(
    {
      saleNumber: "SALE-TEST-1",
      warehouseId: r3whA.rows[0].id,
      customerId: r3cust.rows[0].id,
      status: "Completed",
      totalAmount: 700,
      grandTotal: 700,
      paidAmount: 0,
      paymentMethod: "Cash",
      notes: null,
    },
    [
      { productId: r3p1id, quantity: 5, unitPrice: 100, discount: 0, tax: 0 },
      { productId: r3p2id, quantity: 2, unitPrice: 100, discount: 0, tax: 0 },
    ],
    r3userId
  ));
  assert("P0-3 Sale deducts widget stock 58 -> 53", (await balanceOf(r3whA.rows[0].id, r3p1id)) === 53);
  assert("P0-3 Sale deducts gadget stock 20 -> 18", (await balanceOf(r3whA.rows[0].id, r3p2id)) === 18);

  const r3sr = must(await salesReturnService.create(
    { returnNumber: "SR-TEST-1", saleId: r3sale.id, customerId: r3cust.rows[0].id, warehouseId: r3whA.rows[0].id, reason: "changed mind", notes: null },
    [{ productId: r3p1id, quantity: 2, unitPrice: 100, condition: "resellable" }],
    r3userId
  ));
  assert("P0-3 Draft return: no stock change", (await balanceOf(r3whA.rows[0].id, r3p1id)) === 53);

  await salesReturnService.update(r3sr.id, { status: "Approved" }, undefined, r3userId);
  assert("P0-3 Approved return: no stock change", (await balanceOf(r3whA.rows[0].id, r3p1id)) === 53);

  await salesReturnService.update(r3sr.id, { status: "Posted" }, undefined, r3userId);
  assert("P0-3 Posted resellable return: stock 53 -> 55", (await balanceOf(r3whA.rows[0].id, r3p1id)) === 55);
  assert("P0-3 Posted return restocks with SALES_RETURN movement", (await movementCount(r3sr.id, "SALES_RETURN")) === 1);

  const r3gBefore = await balanceOf(r3whA.rows[0].id, r3p2id);
  const r3dBefore = await damagedOf(r3whA.rows[0].id, r3p2id);
  const r3srdam = must(await salesReturnService.create(
    { returnNumber: "SR-TEST-2", saleId: r3sale.id, customerId: r3cust.rows[0].id, warehouseId: r3whA.rows[0].id, reason: "damaged goods", notes: null },
    [{ productId: r3p2id, quantity: 1, unitPrice: 100, condition: "damaged" }],
    r3userId
  ));
  await salesReturnService.update(r3srdam.id, { status: "Approved" }, undefined, r3userId);
  await salesReturnService.update(r3srdam.id, { status: "Posted" }, undefined, r3userId);
  const r3gAfter = await balanceOf(r3whA.rows[0].id, r3p2id);
  const r3dAfter = await damagedOf(r3whA.rows[0].id, r3p2id);
  assert("P0-3 Damaged return: total stock NOT increased", r3gAfter === r3gBefore);
  assert("P0-3 Damaged return: damaged bucket increased", r3dAfter === r3dBefore + 1);

  let r3srCapThrew = false;
  try {
    await salesReturnService.create(
      { returnNumber: "SR-TEST-3", saleId: r3sale.id, customerId: r3cust.rows[0].id, warehouseId: r3whA.rows[0].id, reason: "too much", notes: null },
      [{ productId: r3p1id, quantity: 4, unitPrice: 100 }],
      r3userId
    );
  } catch {
    r3srCapThrew = true;
  }
  assert("P0-3 Return exceeding eligible sold qty rejected", r3srCapThrew);

  const r3srToCancel = must(await salesReturnService.create(
    { returnNumber: "SR-TEST-4", saleId: r3sale.id, customerId: r3cust.rows[0].id, warehouseId: r3whA.rows[0].id, reason: "cancel me", notes: null },
    [{ productId: r3p1id, quantity: 1, unitPrice: 100, condition: "resellable" }],
    r3userId
  ));
  await salesReturnService.update(r3srToCancel.id, { status: "Approved" }, undefined, r3userId);
  await salesReturnService.update(r3srToCancel.id, { status: "Posted" }, undefined, r3userId);
  const r3wBeforeCancel = await balanceOf(r3whA.rows[0].id, r3p1id);
  await salesReturnService.update(r3srToCancel.id, { status: "Cancelled" }, undefined, r3userId);
  const r3wAfterCancel = await balanceOf(r3whA.rows[0].id, r3p1id);
  assert("P0-3 Cancel posted return: stock reversed", r3wAfterCancel === r3wBeforeCancel - 1, `before=${r3wBeforeCancel} after=${r3wAfterCancel}`);
  assert("P0-3 Cancel movement logged", (await movementCount(r3srToCancel.id, "SALES_RETURN_CANCEL")) === 1);

  // === P0-4: Transfer reversal ===
  await truncateAll();

  await pool.query("INSERT INTO \"Role\" (name, description) VALUES ('SUPER_ADMIN', 'test admin')");
  const r4userId = (await pool.query("INSERT INTO \"User\" (name, email, password, role) VALUES ('Test Admin', 'admin@test.local', 'x', 'SUPER_ADMIN') RETURNING id")).rows[0].id as string;
  await pool.query("INSERT INTO \"Unit\" (name, symbol, conversion_factor) VALUES ('Pieces', 'pcs', 1)");
  const r4cat = await pool.query("INSERT INTO \"Category\" (name) VALUES ('General') RETURNING id");
  const r4brand = await pool.query("INSERT INTO \"Brand\" (name) VALUES ('Generic') RETURNING id");
  const r4whA = await pool.query("INSERT INTO \"Warehouse\" (name, code) VALUES ('Main Warehouse', 'MAIN') RETURNING id");
  const r4whB = await pool.query("INSERT INTO \"Warehouse\" (name, code) VALUES ('East Warehouse', 'EAST') RETURNING id");
  await pool.query("INSERT INTO \"Supplier\" (name, is_active) VALUES ('Test Supplier', true) RETURNING id");
  await pool.query("INSERT INTO \"Customer\" (name, is_active) VALUES ('Test Customer', true) RETURNING id");
  const r4unitResult = await pool.query("SELECT id FROM \"Unit\" LIMIT 1");
  const r4p1id = (await pool.query(
    "INSERT INTO \"Product\" (id, sku, name, category_id, brand_id, unit_id, purchase_price, selling_price, is_active) VALUES (gen_random_uuid(), 'WGT-100', 'Widget', $1, $2, $3, 50, 100, true) RETURNING id",
    [r4cat.rows[0].id, r4brand.rows[0].id, r4unitResult.rows[0].id]
  )).rows[0].id;
  const r4p2id = (await pool.query(
    "INSERT INTO \"Product\" (id, sku, name, category_id, brand_id, unit_id, purchase_price, selling_price, minimum_stock, is_active) VALUES (gen_random_uuid(), 'GDG-200', 'Gadget', $1, $2, $3, 120, 200, 5, true) RETURNING id",
    [r4cat.rows[0].id, r4brand.rows[0].id, r4unitResult.rows[0].id]
  )).rows[0].id;
  await pool.query(
    'INSERT INTO "StockBalance" (warehouse_id, product_id, total_stock, available_stock) VALUES ($1, $2, 58, 58), ($1, $3, 20, 20)',
    [r4whA.rows[0].id, r4p1id, r4p2id]
  );

  const r4srcBefore = await balanceOf(r4whA.rows[0].id, r4p1id);
  const r4dstBefore = await balanceOf(r4whB.rows[0].id, r4p1id);
  const r4tr = await stockTransferService.create(
    {
      transferNumber: "TR-TEST-1",
      sourceWarehouseId: r4whA.rows[0].id,
      destinationWarehouseId: r4whB.rows[0].id,
      status: "Pending",
      expectedDeliveryDate: null,
      notes: null,
    },
    [{ productId: r4p1id, quantity: 3, unitPrice: 100 }],
    r4userId
  );
  if (!r4tr) throw new Error("Setup failed: stockTransferService.create returned null for TR-TEST-1");
  assert(
    "P0-4 Pending transfer creation does not move stock",
    (await balanceOf(r4whA.rows[0].id, r4p1id)) === r4srcBefore &&
    (await balanceOf(r4whB.rows[0].id, r4p1id)) === r4dstBefore
  );

  await stockTransferService.approve(r4tr.id, r4userId);

  assert(
    "P0-4 Approval does not move stock",
    (await balanceOf(r4whA.rows[0].id, r4p1id)) === r4srcBefore &&
    (await balanceOf(r4whB.rows[0].id, r4p1id)) === r4dstBefore
  );

  await stockTransferService.dispatch(
    r4tr.id,
    [{ productId: r4p1id, quantity: 3 }],
    r4userId
  );

  assert(
    "P0-4 Dispatch reduces source stock by 3",
    (await balanceOf(r4whA.rows[0].id, r4p1id)) === r4srcBefore - 3 &&
    (await balanceOf(r4whB.rows[0].id, r4p1id)) === r4dstBefore
  );

  await stockTransferService.receive(
    r4tr.id,
    [{ productId: r4p1id, quantity: 3 }],
    r4userId
  );

  assert(
    "P0-4 Receive increases destination stock by 3",
    (await balanceOf(r4whA.rows[0].id, r4p1id)) === r4srcBefore - 3 &&
    (await balanceOf(r4whB.rows[0].id, r4p1id)) === r4dstBefore + 3
  );
  const r4movements = (await stockTransferService.getMovements(r4tr.id)) as Array<{
  movementType: string;
  quantity: number;
 }>;

  assert(
    "P0-4 Dispatch and receive movements recorded",
 r4movements.some((m) => m.movementType === "DISPATCH" && m.quantity === 3) &&
 r4movements.some((m) => m.movementType === "RECEIVE" && m.quantity === 3)
  );

  let r4deleteBlocked = false;
  try {
    await stockTransferService.delete(r4tr.id, r4userId);
  } catch {
    r4deleteBlocked = true;
  }

  assert("P0-4 Received transfer deletion blocked", r4deleteBlocked);

  assert(
    "P0-4 Blocked deletion leaves stock unchanged",
    (await balanceOf(r4whA.rows[0].id, r4p1id)) === r4srcBefore - 3 &&
    (await balanceOf(r4whB.rows[0].id, r4p1id)) === r4dstBefore + 3
  );

  const r4pendingDelete = await stockTransferService.create(
    {
      transferNumber: "TR-TEST-DELETE",
      sourceWarehouseId: r4whA.rows[0].id,
      destinationWarehouseId: r4whB.rows[0].id,
      status: "Pending",
      expectedDeliveryDate: null,
      notes: null,
    },
    [{ productId: r4p1id, quantity: 1, unitPrice: 100 }],
    r4userId
  );

  if (!r4pendingDelete) {
    throw new Error("Setup failed: pending transfer for delete test");
  }

  const r4pendingDeleted = await stockTransferService.delete(
    r4pendingDelete.id,
    r4userId
  );

  assert(
    "P0-4 Pending transfer without movement can be deleted",
    r4pendingDeleted === true
  );

  assert(
    "P0-4 Pending deletion leaves stock unchanged",
    (await balanceOf(r4whA.rows[0].id, r4p1id)) === r4srcBefore - 3 &&
    (await balanceOf(r4whB.rows[0].id, r4p1id)) === r4dstBefore + 3
  );

  // === P0-5: Safety assertions for adjustment reversal ===
  await truncateAll();

  await pool.query("INSERT INTO \"Role\" (name, description) VALUES ('SUPER_ADMIN', 'test admin')");
  const r5userId = (await pool.query("INSERT INTO \"User\" (name, email, password, role) VALUES ('Test Admin', 'admin@test.local', 'x', 'SUPER_ADMIN') RETURNING id")).rows[0].id as string;
  await pool.query("INSERT INTO \"Unit\" (name, symbol, conversion_factor) VALUES ('Pieces', 'pcs', 1)");
  const r5cat = await pool.query("INSERT INTO \"Category\" (name) VALUES ('General') RETURNING id");
  const r5brand = await pool.query("INSERT INTO \"Brand\" (name) VALUES ('Generic') RETURNING id");
  const r5unitResult = await pool.query("SELECT id FROM \"Unit\" LIMIT 1");
  const r5whA = await pool.query("INSERT INTO \"Warehouse\" (name, code) VALUES ('Main Warehouse', 'MAIN') RETURNING id");
  const r5p1id = (await pool.query(
    "INSERT INTO \"Product\" (id, sku, name, category_id, brand_id, unit_id, purchase_price, selling_price, is_active) VALUES (gen_random_uuid(), 'WGT-100', 'Widget', $1, $2, $3, 55, 100, true) RETURNING id",
    [r5cat.rows[0].id, r5brand.rows[0].id, r5unitResult.rows[0].id]
  )).rows[0].id;
  await pool.query(
    'INSERT INTO "StockBalance" (warehouse_id, product_id, total_stock, available_stock) VALUES ($1, $2, 55, 55)',
    [r5whA.rows[0].id, r5p1id]
  );

  // Test 1: Approved adjustment reversal must be attributed to the acting user (never a silent SUPER_ADMIN fallback)
  const r5safetyAdj = await stockAdjustmentService.create({
    adjustmentNumber: "ADJ-TEST-SAFETY-1",
    productId: r5p1id,
    warehouseId: r5whA.rows[0].id,
    adjustmentType: "INCREASE",
    quantity: 3,
    reason: "safety: explicit actor attribution test",
    status: "Pending",
  }, r5userId);
  await stockAdjustmentService.update(r5safetyAdj.id, { status: "Approved" }, r5userId);

  let deletionThrew = false;
  try {
    await stockAdjustmentService.delete(r5safetyAdj.id, r5userId);
  } catch {
    deletionThrew = true;
  }
  assert("P0-5a Reversal with explicit actor: deletion succeeds", !deletionThrew);

  const stockAfterDelete = await balanceOf(r5whA.rows[0].id, r5p1id);
  assert("P0-5a Reversal with explicit actor: stock returns to baseline", stockAfterDelete === 55, `stock after deletion=${stockAfterDelete}, expected=55`);

  const reversalMovements = await pool.query(
    "SELECT id, user_id, reference_type, reference_id, quantity FROM \"StockMovement\" WHERE reference_type = 'STOCK_ADJUSTMENT_DELETE' AND reference_id = $1",
    [r5safetyAdj.id]
  );
  const reversalMovement = reversalMovements.rows[0];
  assert("P0-5a Reversal movement exists after deletion", reversalMovement !== undefined, "No STOCK_ADJUSTMENT_DELETE movement found for adjustment " + r5safetyAdj.id);
  assert("P0-5a StockMovement.user_id is NOT NULL", !!reversalMovement?.user_id, "StockMovement.user_id is NULL for reversal movement");
  assert("P0-5a StockMovement.user_id matches acting user", reversalMovement?.user_id === r5userId, "StockMovement.user_id=" + reversalMovement?.user_id + ", actor user ID=" + r5userId);

  const duplicateCount = await pool.query(
    "SELECT COUNT(*) FROM \"StockMovement\" WHERE reference_type = 'STOCK_ADJUSTMENT_DELETE' AND reference_id = $1",
    [r5safetyAdj.id]
  );
  assert("P0-5a No duplicate reversal movement exists", Number(duplicateCount.rows[0].count) === 1, "Found " + duplicateCount.rows[0].count + " reversal movements for adjustment " + r5safetyAdj.id);

  console.log("P0-5a verification summary:");
  console.log("  - Delete completed without throwing: " + (!deletionThrew));
  console.log("  - Stock returned to baseline (55): " + (stockAfterDelete === 55));
  console.log("  - Reversal movement exists: " + (reversalMovement !== undefined));
  console.log("  - StockMovement.user_id is NOT NULL: " + (reversalMovement?.user_id != null));
  console.log("  - user_id matches acting user (" + r5userId + "): " + (reversalMovement?.user_id === r5userId));
  console.log("  - No duplicate reversal movement: " + (Number(duplicateCount.rows[0].count) === 1));

  // Test 2: Warehouse requirement validation (create-time check)
  r1threw = false;
  try {
    await stockAdjustmentService.create({
      adjustmentNumber: "ADJ-TEST-SAFETY-2",
      productId: r5p1id,
 // warehouseId: omitted - test that create-time validation catches it
      adjustmentType: "INCREASE",
      quantity: 2,
      reason: "safety: warehouse requirement test",
      status: "Pending",
  } as unknown as Parameters<typeof stockAdjustmentService.create>[0], r5userId);
    r1threw = false;
    assert(
      "P0-5b Create-time: warehouse requirement enforced",
      false,
      "Create should have rejected adjustment without warehouse_id"
    );
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    assert(
      "P0-5b Create-time: warehouse requirement enforced",
      msg.includes("Warehouse is required for stock adjustments"),
      "error message: " + msg
    );
  }

  // Test 3: Duplicate reversal
  const r5stockBeforeApproval = await balanceOf(r5whA.rows[0].id, r5p1id);
  const r5dupAdj = await stockAdjustmentService.create({
    adjustmentNumber: "ADJ-TEST-SAFETY-3",
    productId: r5p1id,
    warehouseId: r5whA.rows[0].id,
    adjustmentType: "DECREASE",
    quantity: 4,
    reason: "safety: duplicate reversal test",
    status: "Pending",
  }, r5userId);
  await stockAdjustmentService.update(r5dupAdj.id, { status: "Approved" }, r5userId);
  const r5stockAfterApproval = await balanceOf(r5whA.rows[0].id, r5p1id);
  await stockAdjustmentService.delete(r5dupAdj.id, r5userId);
  const r5stockAfterDelete = await balanceOf(r5whA.rows[0].id, r5p1id);
  assert(
    "P0-5c Approval applied adjustment: stock decreased by delta",
    r5stockAfterApproval < r5stockBeforeApproval,
    "stock before approval=" + r5stockBeforeApproval + ", after approval=" + r5stockAfterApproval
  );
  assert(
    "P0-5c Deletion returns to pre-approval baseline",
    r5stockAfterDelete === r5stockBeforeApproval,
    "stock after delete=" + r5stockAfterDelete + ", baseline=" + r5stockBeforeApproval
  );
  const r5secondDelete = await stockAdjustmentService.delete(r5dupAdj.id, r5userId);
  assert("P0-5c Duplicate reversal: second delete prevented", !r5secondDelete);
  const r5stockAfterSecondAttempt = await balanceOf(r5whA.rows[0].id, r5p1id);
  assert(
    "P0-5c No additional stock change from duplicate attempt",
    r5stockAfterSecondAttempt === r5stockAfterDelete,
    "stock after duplicate attempt=" + r5stockAfterSecondAttempt + ", after delete=" + r5stockAfterDelete
  );

  // Test 4: Stock balance consistency between StockBalance and StockMovement
  const r5afterDeleteStock = await balanceOf(r5whA.rows[0].id, r5p1id);
  const r5moveCount = await movementCount(r5dupAdj.id, "STOCK_ADJUSTMENT_DELETE");
  assert(
    "P0-5d StockMovement count: 1 deletion movement logged",
    r5moveCount === 1,
    "movement count=" + r5moveCount
  );
  assert(
    "P0-5d StockBalance consistency: stock is positive",
    r5afterDeleteStock > 0,
    "actual stock=" + r5afterDeleteStock
  );

  // ---------- Dashboard consistency ----------
  const kpis = await reportService.getKPIs();
  const sum = await pool.query('SELECT COALESCE(SUM(total_stock), 0) AS total FROM "StockBalance"');
  assert("Dashboard total stock == SUM(StockBalance)", Number(kpis.totalStock) === Number(sum.rows[0].total));

  const fails = results.filter((r) => !r.pass);
  console.log("\nSUMMARY: " + (results.length - fails.length) + "/" + results.length + " passed");
  if (fails.length) {
    process.exit(1);
  }
})();

async function truncateAll(): Promise<void> {
  await pool.query(`TRUNCATE "StockMovement", "StockAdjustment",
    "StockTransferItem", "StockTransfer",
    "PurchaseReturnItem", "PurchaseReturn",
    "SalesReturnItem", "SalesReturn",
    "SalesOrderItem", "SalesOrderPayment", "SalesOrder",
    "GoodsReceivedItem", "GoodsReceivedNote",
    "PurchaseItem", "PurchaseOrder",
    "StockBalance", "ProductBatch",
    "Product", "Category", "Brand", "Unit",
    "Warehouse", "Supplier", "Customer",
    "User", "Role", "RolePermission", "AuditLog" CASCADE`);
}
