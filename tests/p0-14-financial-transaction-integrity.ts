import { randomUUID } from "crypto";
import { Pool } from "pg";
import {
  purchaseOrderService,
  grnService,
  salesOrderService,
  paymentService,
  purchaseReturnService,
  salesReturnService,
  stockAdjustmentService,
  stockTransferService,
} from "../services/database.service";

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

const results: { name: string; pass: boolean; detail?: string }[] = [];
function assert(name: string, ok: boolean, detail?: string) {
  results.push({ name, pass: ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}: ${name}${detail ? ` — ${detail}` : ""}`);
}
async function q(text: string, params?: any[]) {
  return pool.query(text, params);
}

async function truncateAll() {
  await q(`TRUNCATE "StockMovement", "StockAdjustment",
    "StockTransferItem", "StockTransfer",
    "PurchaseReturnItem", "PurchaseReturn",
    "SalesReturnItem", "SalesReturn",
    "SalesOrderItem", "SalesOrderPayment", "SalesOrder",
    "GoodsReceivedItem", "GoodsReceivedNote",
    "PurchaseItem", "PurchaseOrder",
    "PaymentHistory",
    "StockBalance", "ProductBatch",
    "Product", "Category", "Brand", "Unit",
    "Warehouse", "Supplier", "Customer",
    "AuditLog", "User", "Role", "RolePermission" CASCADE`);
}

async function baseFixtures(suffix = "") {
  await q("INSERT INTO \"Role\" (name, description) VALUES ('SUPER_ADMIN','admin') ON CONFLICT DO NOTHING");
  const actor = await q(
    "INSERT INTO \"User\" (name, email, password, role) VALUES ('Actor', 'actor' || $1 || '@test.local', 'x', 'SUPER_ADMIN') RETURNING id",
    [suffix]
  );
  const actor2 = await q(
    "INSERT INTO \"User\" (name, email, password, role) VALUES ('Actor2', 'actor2' || $1 || '@test.local', 'x', 'SUPER_ADMIN') RETURNING id",
    [suffix]
  );
  const unit = await q("INSERT INTO \"Unit\" (name, symbol, conversion_factor) VALUES ('Pieces','pcs',1) RETURNING id");
  const cat = await q("INSERT INTO \"Category\" (name) VALUES ('Cat' || $1) RETURNING id", [suffix]);
  const brand = await q("INSERT INTO \"Brand\" (name) VALUES ('Brand' || $1) RETURNING id", [suffix]);
  const whA = await q("INSERT INTO \"Warehouse\" (name, code) VALUES ('Main' || $1, 'MAIN' || $1) RETURNING id", [suffix]);
  const whB = await q("INSERT INTO \"Warehouse\" (name, code) VALUES ('East' || $1, 'EAST' || $1) RETURNING id", [suffix]);
  const sup = await q("INSERT INTO \"Supplier\" (name, is_active) VALUES ('Supplier' || $1, true) RETURNING id", [suffix]);
  const cust = await q("INSERT INTO \"Customer\" (name, is_active, outstanding_balance) VALUES ('Customer' || $1, true, 0) RETURNING id", [suffix]);
  const prod = await q(
    `INSERT INTO "Product" (sku,name,category_id,brand_id,unit_id,purchase_price,selling_price,is_active,minimum_stock)
     VALUES ($1, 'Widget' || $2, $3, $4, $5, 50, 100, true, 0) RETURNING id`,
    ["SKU-" + (suffix || "1"), suffix, cat.rows[0].id, brand.rows[0].id, unit.rows[0].id]
  );
  return {
    actorId: actor.rows[0].id as string,
    actor2Id: actor2.rows[0].id as string,
    whA: whA.rows[0].id as string,
    whB: whB.rows[0].id as string,
    supId: sup.rows[0].id as string,
    custId: cust.rows[0].id as string,
    prodId: prod.rows[0].id as string,
  };
}

async function setStock(wh: string, prod: string, qty: number) {
  await q(
    `INSERT INTO "StockBalance" (warehouse_id, product_id, total_stock, available_stock, damaged_stock, expired_stock, last_updated)
     VALUES ($1,$2,$3,$3,0,0,NOW())
     ON CONFLICT (product_id, warehouse_id)
     DO UPDATE SET total_stock=$3, available_stock=$3, damaged_stock=0, expired_stock=0, last_updated=NOW()`,
    [wh, prod, qty]
  );
}
async function balanceOf(wh: string, prod: string) {
  const r = await q('SELECT COALESCE(total_stock,0) as t FROM "StockBalance" WHERE warehouse_id=$1 AND product_id=$2', [wh, prod]);
  return r.rows.length ? Number(r.rows[0].t) : 0;
}
async function movementCount(refId: string, refType?: string) {
  if (refType) {
    const r = await q('SELECT COUNT(*)::int as c FROM "StockMovement" WHERE reference_id=$1 AND reference_type=$2', [refId, refType]);
    return r.rows[0].c as number;
  }
  const r = await q('SELECT COUNT(*)::int as c FROM "StockMovement" WHERE reference_id=$1', [refId]);
  return r.rows[0].c as number;
}
async function auditCount(entityType: string, entityId: string, action?: string) {
  if (action) {
    const r = await q('SELECT COUNT(*)::int as c FROM "AuditLog" WHERE entity_type=$1 AND entity_id=$2 AND action=$3', [entityType, entityId, action]);
    return r.rows[0].c as number;
  }
  const r = await q('SELECT COUNT(*)::int as c FROM "AuditLog" WHERE entity_type=$1 AND entity_id=$2', [entityType, entityId]);
  return r.rows[0].c as number;
}
async function lastAuditUser(entityType: string, entityId: string, action: string) {
  const r = await q('SELECT user_id FROM "AuditLog" WHERE entity_type=$1 AND entity_id=$2 AND action=$3 ORDER BY created_at DESC LIMIT 1', [entityType, entityId, action]);
  return r.rows[0]?.user_id ?? null;
}
async function lastMovementUser(refId: string, refType?: string) {
  const r = refType
    ? await q('SELECT user_id FROM "StockMovement" WHERE reference_id=$1 AND reference_type=$2 ORDER BY created_at DESC LIMIT 1', [refId, refType])
    : await q('SELECT user_id FROM "StockMovement" WHERE reference_id=$1 ORDER BY created_at DESC LIMIT 1', [refId]);
  return r.rows[0]?.user_id ?? null;
}

async function expectRollback(name: string, op: () => Promise<any>, check: () => Promise<boolean>, detail?: string) {
  let err: any = null;
  try { await op(); } catch (e) { err = e; }
  const okCheck = await check();
  assert(name, !!err && okCheck, (err?.message || "no error") + (detail ? ` | ${detail}` : ""));
}

(async () => {
  const dbId = await q("SELECT current_database() as db, current_user as usr");
  console.log("DB:", dbId.rows[0].db, "USER:", dbId.rows[0].usr);
  if (dbId.rows[0].db !== "ims_stock_audit_test") {
    throw new Error("Refusing to run: expected ims_stock_audit_test");
  }

  const badActor = randomUUID(); // valid UUID format but not in User table -> FK failure on audit/movement insert

  // ===================== 1. PURCHASE ORDER =====================
  console.log("\n--- FLOW: Purchase Order (create/update/delete) ---");
  await truncateAll();
  let fx = await baseFixtures("po");
  // create: actor attribution + audit
  const po = await purchaseOrderService.create(
    { poNumber: "PO-INT-1", supplierId: fx.supId, status: "Draft", discount: 0, tax: 0, shippingCost: 0, receivingStatus: "None", expectedDeliveryDate: null, notes: "t" } as any,
    [{ productId: fx.prodId, quantity: 5, unitPrice: 10, discount: 0, tax: 0 }],
    fx.actorId
  );
  assert("Purchase.create: audit row created", (await auditCount("PurchaseOrder", po.id, "CREATE")) === 1);
  assert("Purchase.create: correct actor attribution", (await lastAuditUser("PurchaseOrder", po.id, "CREATE")) === fx.actorId);
  assert("Purchase.create: no duplicate audit on single create", (await auditCount("PurchaseOrder", po.id)) === 1);
  // update
  await purchaseOrderService.update(po.id, { status: "Pending", notes: "u" } as any, fx.actor2Id);
  const poUpdRow = await q('SELECT status, notes FROM "PurchaseOrder" WHERE id=$1', [po.id]);
  assert("Purchase.update: audit row created with correct actor", (await auditCount("PurchaseOrder", po.id, "UPDATE")) === 1 && (await lastAuditUser("PurchaseOrder", po.id, "UPDATE")) === fx.actor2Id);
  assert("Purchase.update: status updated (invariant)", poUpdRow.rows[0]?.status === "Pending", `status=${poUpdRow.rows[0]?.status}`);
  // delete
  // make deletable
  await purchaseOrderService.update(po.id, { status: "Cancelled" } as any, fx.actorId);
  const poDel = await purchaseOrderService.delete(po.id, fx.actorId);
  assert("Purchase.delete: returns true and audit DELETE recorded", poDel === true && (await auditCount("PurchaseOrder", po.id, "DELETE")) === 1);
  assert("Purchase.delete: correct actor attribution on delete audit", (await lastAuditUser("PurchaseOrder", po.id, "DELETE")) === fx.actorId);
  // rollback on audit failure (create)
  const poName = "PO-INT-RB";
  await expectRollback(
    "Purchase.create: rollback if audit insertion fails (invalid actor FK)",
    () => purchaseOrderService.create(
      { poNumber: poName, supplierId: fx.supId, status: "Draft", discount: 0, tax: 0, shippingCost: 0, receivingStatus: "None", expectedDeliveryDate: null, notes: "rb" } as any,
      [{ productId: fx.prodId, quantity: 1, unitPrice: 10, discount: 0, tax: 0 }],
      badActor
    ),
    async () => (await q('SELECT COUNT(*)::int as c FROM "PurchaseOrder" WHERE po_number=$1', [poName])).rows[0].c === 0
  );
  // invariant: cannot delete non-draft/cancelled
  const po2 = await purchaseOrderService.create(
    { poNumber: "PO-INT-2", supplierId: fx.supId, status: "Pending", discount: 0, tax: 0, shippingCost: 0, receivingStatus: "None", expectedDeliveryDate: null, notes: null } as any,
    [{ productId: fx.prodId, quantity: 1, unitPrice: 10, discount: 0, tax: 0 }],
    fx.actorId
  );
  let poInv = false;
  try { await purchaseOrderService.delete(po2.id, fx.actorId); } catch { poInv = true; }
  assert("Purchase.delete: invariant - only Draft/Cancelled deletable", poInv);

  // ===================== 2. GRN =====================
  console.log("\n--- FLOW: GRN (create/update/delete) ---");
  await truncateAll();
  fx = await baseFixtures("grn");
  await setStock(fx.whA, fx.prodId, 0);
  const grnPo = await purchaseOrderService.create(
    { poNumber: "PO-GRN-1", supplierId: fx.supId, status: "Approved", discount: 0, tax: 0, shippingCost: 0, receivingStatus: "None", expectedDeliveryDate: null, notes: null } as any,
    [{ productId: fx.prodId, quantity: 10, unitPrice: 10, discount: 0, tax: 0 }],
    fx.actorId
  );
  const grn = await grnService.create(
    { grnNumber: "GRN-INT-1", purchaseOrderId: grnPo.id, supplierId: fx.supId, warehouseId: fx.whA, status: "Complete", notes: "n" } as any,
    [{ productId: fx.prodId, quantity: 4, receivedQuantity: 4, acceptedQuantity: 4, unitPrice: 10, damagedQuantity: 0, totalAmount: 40, batchNumber: null, expiryDate: null }],
    fx.actorId
  );
  assert("GRN.create: audit row created with correct actor", (await auditCount("GoodsReceivedNote", grn.id, "CREATE")) === 1 && (await lastAuditUser("GoodsReceivedNote", grn.id, "CREATE")) === fx.actorId);
  assert("GRN.create: stock credited (accepted qty)", (await balanceOf(fx.whA, fx.prodId)) === 4);
  assert("GRN.create: stock movement recorded with correct actor", (await movementCount(grn.id, "GRN")) === 1 && (await lastMovementUser(grn.id)) === fx.actorId);
  assert("GRN.create: no duplicate audit/movement on single create", (await auditCount("GoodsReceivedNote", grn.id)) === 1 && (await movementCount(grn.id)) === 1);
  // update notes
  await grnService.updateNotes(grn.id, "updated", fx.actor2Id);
  const grnNotesRow = await q('SELECT notes FROM "GoodsReceivedNote" WHERE id=$1', [grn.id]);
  assert("GRN.updateNotes: audit UPDATE with correct actor", (await auditCount("GoodsReceivedNote", grn.id, "UPDATE")) === 1 && (await lastAuditUser("GoodsReceivedNote", grn.id, "UPDATE")) === fx.actor2Id && grnNotesRow.rows[0]?.notes === "updated");
  const grnDel = await grnService.delete(grn.id, fx.actorId);
  assert("GRN.delete: returns true, stock reversed, delete audit recorded", grnDel === true && (await balanceOf(fx.whA, fx.prodId)) === 0 && (await auditCount("GoodsReceivedNote", grn.id, "DELETE")) === 1);
  assert("GRN.delete: reversal movement recorded (GRN_DELETE) with correct actor", (await movementCount(grn.id, "GRN_DELETE")) === 1 && (await lastMovementUser(grn.id, "GRN_DELETE")) === fx.actorId);
  await expectRollback(
    "GRN.create: rollback if audit/movement attribution fails (invalid actor FK)",
    () => grnService.create(
      { grnNumber: "GRN-RB-1", supplierId: fx.supId, warehouseId: fx.whA, status: "Complete", notes: null } as any,
      [{ productId: fx.prodId, quantity: 2, receivedQuantity: 2, acceptedQuantity: 2, unitPrice: 10, damagedQuantity: 0, totalAmount: 20, batchNumber: null, expiryDate: null }],
      badActor
    ),
    async () => (await q('SELECT COUNT(*)::int as c FROM "GoodsReceivedNote" WHERE grn_number=$1', ["GRN-RB-1"])).rows[0].c === 0 && (await balanceOf(fx.whA, fx.prodId)) === 0
  );
  // duplicate create (same grn number) should not create duplicate business/stock records
  const grnDupBase = await grnService.create(
    { grnNumber: "GRN-DUP-1", supplierId: fx.supId, warehouseId: fx.whA, status: "Complete", notes: null } as any,
    [{ productId: fx.prodId, quantity: 1, receivedQuantity: 1, acceptedQuantity: 1, unitPrice: 10, damagedQuantity: 0, totalAmount: 10, batchNumber: null, expiryDate: null }],
    fx.actorId
  );
  const balAfterDupBase = await balanceOf(fx.whA, fx.prodId);
  let grnDupErr = false;
  try {
    await grnService.create(
      { grnNumber: "GRN-DUP-1", supplierId: fx.supId, warehouseId: fx.whA, status: "Complete", notes: null } as any,
      [{ productId: fx.prodId, quantity: 1, receivedQuantity: 1, acceptedQuantity: 1, unitPrice: 10, damagedQuantity: 0, totalAmount: 10, batchNumber: null, expiryDate: null }],
      fx.actorId
    );
  } catch { grnDupErr = true; }
  assert("GRN.create: duplicate grn_number rejected, no duplicate stock movement/financial posting", grnDupErr && (await balanceOf(fx.whA, fx.prodId)) === balAfterDupBase && (await movementCount(grnDupBase.id)) === 1);

  // ===================== 3. SALES ORDER =====================
  console.log("\n--- FLOW: Sales Order (create/update/delete) ---");
  await truncateAll();
  fx = await baseFixtures("so");
  await setStock(fx.whA, fx.prodId, 20);
  const so = await salesOrderService.create(
    { saleNumber: "SALE-INT-1", warehouseId: fx.whA, customerId: fx.custId, status: "Completed", discount: 0, tax: 0, paidAmount: 200, paymentMethod: "Cash", notes: null } as any,
    [{ productId: fx.prodId, quantity: 3, unitPrice: 100, discount: 0, tax: 0 }],
    fx.actorId
  );
  if (!so) throw new Error("Sales.create returned null");
  assert("Sales.create: audit row created with correct actor", (await auditCount("SalesOrder", so.id, "CREATE")) === 1 && (await lastAuditUser("SalesOrder", so.id, "CREATE")) === fx.actorId);
  assert("Sales.create: stock deducted correctly", (await balanceOf(fx.whA, fx.prodId)) === 17);
  assert("Sales.create: STOCK_OUT movement recorded with correct actor", (await movementCount(so.id, "SALE")) === 1 && (await lastMovementUser(so.id)) === fx.actorId);
  assert("Sales.create: no duplicate audit/movement on single create", (await auditCount("SalesOrder", so.id)) === 1 && (await movementCount(so.id)) === 1);
  // invariant: totals/payment status
  assert("Sales.create: business invariants (paid/due/grand) preserved", Number(so.grandTotal) === 300 && Number(so.paidAmount) === 200 && Number(so.dueAmount) === 100 && so.paymentStatus === "Partial");
  // update cancel -> restock
  const soCancel = await salesOrderService.update(so.id, { status: "Cancelled" } as any, undefined, fx.actor2Id);
  assert("Sales.update(cancel): CANCEL audit with correct actor, stock restored", (await auditCount("SalesOrder", so.id, "CANCEL")) === 1 && (await lastAuditUser("SalesOrder", so.id, "CANCEL")) === fx.actor2Id && (await balanceOf(fx.whA, fx.prodId)) === 20);
  assert("Sales.update(cancel): reversal movement recorded (SALE_CANCEL)", (await movementCount(so.id, "SALE_CANCEL")) === 1);
  // delete after cancel
  const soDel = await salesOrderService.delete(so.id, fx.actorId);
  assert("Sales.delete: allowed after cancel, DELETE audit recorded", soDel === true && (await auditCount("SalesOrder", so.id, "DELETE")) === 1);
  // rollback on audit/movement failure (create)
  await setStock(fx.whA, fx.prodId, 5);
  await expectRollback(
    "Sales.create: rollback if audit/stock-movement attribution fails (invalid actor FK)",
    () => salesOrderService.create(
      { saleNumber: "SALE-RB-1", warehouseId: fx.whA, customerId: fx.custId, status: "Completed", discount: 0, tax: 0, paidAmount: 0, paymentMethod: "Cash", notes: null } as any,
      [{ productId: fx.prodId, quantity: 2, unitPrice: 100, discount: 0, tax: 0 }],
      badActor
    ),
    async () => (await q('SELECT COUNT(*)::int as c FROM "SalesOrder" WHERE sale_number=$1', ["SALE-RB-1"])).rows[0].c === 0 && (await balanceOf(fx.whA, fx.prodId)) === 5
  );
  // cannot delete completed sale (invariant)
  const so2 = await salesOrderService.create(
    { saleNumber: "SALE-INT-2", warehouseId: fx.whA, customerId: fx.custId, status: "Completed", discount: 0, tax: 0, paidAmount: 0, paymentMethod: "Cash", notes: null } as any,
    [{ productId: fx.prodId, quantity: 1, unitPrice: 100, discount: 0, tax: 0 }],
    fx.actorId
  );
  if (!so2) throw new Error("Sales.create returned null (so2)");
  let soInv = false;
  try { await salesOrderService.delete(so2.id, fx.actorId); } catch { soInv = true; }
  assert("Sales.delete: invariant - only Draft/Cancelled deletable", soInv && (await balanceOf(fx.whA, fx.prodId)) === 4);

  // ===================== 4. SALES PAYMENT (recordPayment) =====================
  console.log("\n--- FLOW: Sales Payment (recordPayment) ---");
  await truncateAll();
  fx = await baseFixtures("sp");
  await setStock(fx.whA, fx.prodId, 10);
  const spSale = await salesOrderService.create(
    { saleNumber: "SALE-PAY-1", warehouseId: fx.whA, customerId: fx.custId, status: "Completed", discount: 0, tax: 0, paidAmount: 0, paymentMethod: "Cash", notes: null } as any,
    [{ productId: fx.prodId, quantity: 2, unitPrice: 100, discount: 0, tax: 0 }],
    fx.actorId
  );
  if (!spSale) throw new Error("Sales.create returned null (spSale)");
  await salesOrderService.recordPayment(spSale.id, 50, "Cash", "part", fx.actor2Id);
  const spPaidRow = await q('SELECT paid_amount, due_amount, payment_status FROM "SalesOrder" WHERE id=$1', [spSale.id]);
  assert("Sales.recordPayment: PAYMENT audit with correct actor", (await auditCount("SalesOrder", spSale.id, "PAYMENT")) === 1 && (await lastAuditUser("SalesOrder", spSale.id, "PAYMENT")) === fx.actor2Id);
  assert("Sales.recordPayment: amounts/status updated correctly (invariant)", Number(spPaidRow.rows[0]?.paid_amount) === 50 && Number(spPaidRow.rows[0]?.due_amount) === 150 && spPaidRow.rows[0]?.payment_status === "Partial");
  assert("Sales.recordPayment: no duplicate audit on single payment", (await auditCount("SalesOrder", spSale.id, "PAYMENT")) === 1);
  // rollback if audit fails
  await expectRollback(
    "Sales.recordPayment: rollback if audit insertion fails (invalid actor FK)",
    () => salesOrderService.recordPayment(spSale.id, 10, "Cash", "rb", badActor),
    async () => {
      const s = await q('SELECT paid_amount, due_amount FROM "SalesOrder" WHERE id=$1', [spSale.id]);
      return Number(s.rows[0].paid_amount) === 50 && Number(s.rows[0].due_amount) === 150;
    }
  );
  // no duplicate financial posting on overpay rejection (invariant prevents duplicate/invalid posting)
  let overpay = false;
  try { await salesOrderService.recordPayment(spSale.id, 999, "Cash", "x", fx.actorId); } catch { overpay = true; }
  const afterOver = await q('SELECT paid_amount FROM "SalesOrder" WHERE id=$1', [spSale.id]);
  assert("Sales.recordPayment: overpay rejected, no duplicate/invalid posting", overpay && Number(afterOver.rows[0].paid_amount) === 50);

  // ===================== 5. PAYMENT (PaymentHistory) =====================
  console.log("\n--- FLOW: Payment (PaymentHistory create/update/delete) ---");
  await truncateAll();
  fx = await baseFixtures("pay");
  const pay = await paymentService.create(
    { supplierId: fx.supId, amount: 100, date: new Date(), type: "Payment", referenceNumber: "REF1", notes: "n" } as any,
    fx.actorId
  );
  assert("Payment.create: audit row with correct actor", (await auditCount("PaymentHistory", pay.id, "CREATE")) === 1 && (await lastAuditUser("PaymentHistory", pay.id, "CREATE")) === fx.actorId);
  try {
    await paymentService.update(pay.id, { amount: 150, notes: "u" } as any, fx.actor2Id);
    const payUpdRow = await q('SELECT amount, notes FROM "PaymentHistory" WHERE id=$1', [pay.id]);
    assert("Payment.update: audit row with correct actor, value updated", (await auditCount("PaymentHistory", pay.id, "UPDATE")) === 1 && (await lastAuditUser("PaymentHistory", pay.id, "UPDATE")) === fx.actor2Id && Number(payUpdRow.rows[0]?.amount) === 150);
  } catch (e: any) {
    // Real schema/code mismatch observed in local test DB: PaymentHistory has no updated_at column, but service sets it.
    const rowAfter = await q('SELECT amount FROM "PaymentHistory" WHERE id=$1', [pay.id]);
    assert("Payment.update: executes with audit+value update (FINDING if schema mismatch)", false, `ERROR: ${e.message} | amount=${rowAfter.rows[0]?.amount}`);
  }
  const payDel = await paymentService.delete(pay.id, fx.actorId);
  assert("Payment.delete: row removed and DELETE audit recorded", payDel === true && (await auditCount("PaymentHistory", pay.id, "DELETE")) === 1);
  // rollback on audit failure
  await expectRollback(
    "Payment.create: rollback if audit insertion fails (invalid actor FK)",
    () => paymentService.create(
      { supplierId: fx.supId, amount: 77, date: new Date(), type: "Payment", referenceNumber: "RB", notes: null } as any,
      badActor
    ),
    async () => (await q('SELECT COUNT(*)::int as c FROM "PaymentHistory" WHERE reference_number=$1', ["RB"])).rows[0].c === 0
  );
  // no duplicate audit on single create
  const pay2 = await paymentService.create({ supplierId: fx.supId, amount: 10, date: new Date(), type: "Payment" } as any, fx.actorId);
  assert("Payment.create: no duplicate audit records on single create", (await auditCount("PaymentHistory", pay2.id)) === 1);

  // ===================== 6. PURCHASE RETURN =====================
  console.log("\n--- FLOW: Purchase Return (create/update/delete + post/cancel) ---");
  await truncateAll();
  fx = await baseFixtures("pr");
  await setStock(fx.whA, fx.prodId, 10);
  // seed PO/received context for eligibility (use PurchaseItem accepted/received as received basis)
  const prPo = await q(
    `INSERT INTO "PurchaseOrder" (po_number,supplier_id,status,total_amount,grand_total,receiving_status) VALUES ('PO-PR-1',$1,'Received',100,100,'Complete') RETURNING id`,
    [fx.supId]
  );
  await q(
    `INSERT INTO "PurchaseItem" (purchase_order_id,product_id,quantity,unit_price,total_amount,received_quantity,accepted_quantity)
     VALUES ($1,$2,10,10,100,10,10)`,
    [prPo.rows[0].id, fx.prodId]
  );
  const pr = await purchaseReturnService.create(
    { returnNumber: "PR-INT-1", purchaseId: prPo.rows[0].id, supplierId: fx.supId, warehouseId: fx.whA, reason: "defect", notes: null } as any,
    [{ productId: fx.prodId, quantity: 3, unitPrice: 10 }],
    fx.actorId
  );
  if (!pr) throw new Error("PurchaseReturn.create returned null");
  assert("PurchaseReturn.create: audit with correct actor", (await auditCount("PurchaseReturn", pr.id, "CREATE")) === 1 && (await lastAuditUser("PurchaseReturn", pr.id, "CREATE")) === fx.actorId);
  assert("PurchaseReturn.create (Draft): stock unchanged", (await balanceOf(fx.whA, fx.prodId)) === 10);
  await purchaseReturnService.update(pr.id, { status: "Approved" } as any, undefined, fx.actorId);
  assert("PurchaseReturn.approve: audit APPROVE recorded", (await auditCount("PurchaseReturn", pr.id, "APPROVE")) === 1);
  await purchaseReturnService.update(pr.id, { status: "Posted" } as any, undefined, fx.actor2Id);
  assert("PurchaseReturn.post: stock deducted, POST audit with correct actor, movement recorded", (await balanceOf(fx.whA, fx.prodId)) === 7 && (await auditCount("PurchaseReturn", pr.id, "POST")) === 1 && (await lastAuditUser("PurchaseReturn", pr.id, "POST")) === fx.actor2Id && (await movementCount(pr.id, "PURCHASE_RETURN")) === 1);
  // duplicate post rejected
  let prDupPost = false;
  try { await purchaseReturnService.update(pr.id, { status: "Posted" } as any, undefined, fx.actorId); } catch { prDupPost = true; }
  assert("PurchaseReturn.post: duplicate posting rejected, no duplicate movement", prDupPost && (await balanceOf(fx.whA, fx.prodId)) === 7 && (await movementCount(pr.id, "PURCHASE_RETURN")) === 1);
  // cancel posted -> reversal
  await purchaseReturnService.update(pr.id, { status: "Cancelled" } as any, undefined, fx.actorId);
  assert("PurchaseReturn.cancel(posted): stock restored, reversal movement recorded, CANCEL audit", (await balanceOf(fx.whA, fx.prodId)) === 10 && (await movementCount(pr.id, "PURCHASE_RETURN_CANCEL")) === 1 && (await auditCount("PurchaseReturn", pr.id, "CANCEL")) >= 1);
  // delete cancelled
  const prDel = await purchaseReturnService.delete(pr.id, fx.actorId);
  assert("PurchaseReturn.delete: cancelled deletable, DELETE audit recorded", prDel === true && (await auditCount("PurchaseReturn", pr.id, "DELETE")) === 1);
  // rollback on audit failure (create)
  await expectRollback(
    "PurchaseReturn.create: rollback if audit insertion fails (invalid actor FK)",
    () => purchaseReturnService.create(
      { returnNumber: "PR-RB-1", purchaseId: prPo.rows[0].id, supplierId: fx.supId, warehouseId: fx.whA, reason: "x", notes: null } as any,
      [{ productId: fx.prodId, quantity: 1, unitPrice: 10 }],
      badActor
    ),
    async () => (await q('SELECT COUNT(*)::int as c FROM "PurchaseReturn" WHERE return_number=$1', ["PR-RB-1"])).rows[0].c === 0
  );
  // invariant: exceeding eligible qty rejected
  let prCap = false;
  try {
    await purchaseReturnService.create(
      { returnNumber: "PR-CAP-1", purchaseId: prPo.rows[0].id, supplierId: fx.supId, warehouseId: fx.whA, reason: "x", notes: null } as any,
      [{ productId: fx.prodId, quantity: 999, unitPrice: 10 }],
      fx.actorId
    );
  } catch { prCap = true; }
  assert("PurchaseReturn.create: eligibility cap invariant preserved", prCap);

  // ===================== 7. SALES RETURN =====================
  console.log("\n--- FLOW: Sales Return (create/update/delete + post/cancel) ---");
  await truncateAll();
  fx = await baseFixtures("sr");
  await setStock(fx.whA, fx.prodId, 10);
  const srSale = await salesOrderService.create(
    { saleNumber: "SALE-SR-1", warehouseId: fx.whA, customerId: fx.custId, status: "Completed", discount: 0, tax: 0, paidAmount: 0, paymentMethod: "Cash", notes: null } as any,
    [{ productId: fx.prodId, quantity: 5, unitPrice: 100, discount: 0, tax: 0 }],
    fx.actorId
  );
  if (!srSale) throw new Error("Sales.create returned null (srSale)"); // stock now 5
  const sr = await salesReturnService.create(
    { returnNumber: "SR-INT-1", saleId: srSale!.id, customerId: fx.custId, warehouseId: fx.whA, reason: "r", notes: null } as any,
    [{ productId: fx.prodId, quantity: 2, unitPrice: 100, condition: "resellable" }],
    fx.actorId
  );
  if (!sr) throw new Error("SalesReturn.create returned null");
  assert("SalesReturn.create: audit with correct actor", (await auditCount("SalesReturn", sr.id, "CREATE")) === 1 && (await lastAuditUser("SalesReturn", sr.id, "CREATE")) === fx.actorId);
  assert("SalesReturn.create (Draft): stock unchanged", (await balanceOf(fx.whA, fx.prodId)) === 5);
  await salesReturnService.update(sr.id, { status: "Approved" } as any, undefined, fx.actorId);
  assert("SalesReturn.approve: audit APPROVE recorded", (await auditCount("SalesReturn", sr.id, "APPROVE")) === 1);
  await salesReturnService.update(sr.id, { status: "Posted" } as any, undefined, fx.actor2Id);
  assert("SalesReturn.post: resellable stock restored, POST audit with correct actor, movement recorded", (await balanceOf(fx.whA, fx.prodId)) === 7 && (await auditCount("SalesReturn", sr.id, "POST")) === 1 && (await lastAuditUser("SalesReturn", sr.id, "POST")) === fx.actor2Id && (await movementCount(sr.id, "SALES_RETURN")) === 1);
  let srDupPost = false;
  try { await salesReturnService.update(sr.id, { status: "Posted" } as any, undefined, fx.actorId); } catch { srDupPost = true; }
  assert("SalesReturn.post: duplicate posting rejected, no duplicate movement", srDupPost && (await balanceOf(fx.whA, fx.prodId)) === 7 && (await movementCount(sr.id, "SALES_RETURN")) === 1);
  await salesReturnService.update(sr.id, { status: "Cancelled" } as any, undefined, fx.actorId);
  assert("SalesReturn.cancel(posted): stock reversed, reversal movement, CANCEL audit", (await balanceOf(fx.whA, fx.prodId)) === 5 && (await movementCount(sr.id, "SALES_RETURN_CANCEL")) === 1 && (await auditCount("SalesReturn", sr.id, "CANCEL")) >= 1);
  const srDel = await salesReturnService.delete(sr.id, fx.actorId);
  assert("SalesReturn.delete: cancelled deletable, DELETE audit recorded", srDel === true && (await auditCount("SalesReturn", sr.id, "DELETE")) === 1);
  await expectRollback(
    "SalesReturn.create: rollback if audit insertion fails (invalid actor FK)",
    () => salesReturnService.create(
      { returnNumber: "SR-RB-1", saleId: srSale.id, customerId: fx.custId, warehouseId: fx.whA, reason: "x", notes: null } as any,
      [{ productId: fx.prodId, quantity: 1, unitPrice: 100, condition: "resellable" }],
      badActor
    ),
    async () => (await q('SELECT COUNT(*)::int as c FROM "SalesReturn" WHERE return_number=$1', ["SR-RB-1"])).rows[0].c === 0
  );
  let srCap = false;
  try {
    await salesReturnService.create(
      { returnNumber: "SR-CAP-1", saleId: srSale.id, customerId: fx.custId, warehouseId: fx.whA, reason: "x", notes: null } as any,
      [{ productId: fx.prodId, quantity: 999, unitPrice: 100, condition: "resellable" }],
      fx.actorId
    );
  } catch { srCap = true; }
  assert("SalesReturn.create: eligibility cap invariant preserved", srCap);

  // ===================== 8. STOCK ADJUSTMENT =====================
  console.log("\n--- FLOW: Stock Adjustment (create/approve/reject/delete) ---");
  await truncateAll();
  fx = await baseFixtures("adj");
  await setStock(fx.whA, fx.prodId, 10);
  const adj = await stockAdjustmentService.create(
    { adjustmentNumber: "ADJ-INT-1", productId: fx.prodId, warehouseId: fx.whA, adjustmentType: "INCREASE", quantity: 5, reason: "count", status: "Pending" } as any,
    fx.actorId
  );
  assert("Adjustment.create: audit with correct actor, no stock change while Pending", (await auditCount("StockAdjustment", adj.id, "CREATE")) === 1 && (await lastAuditUser("StockAdjustment", adj.id, "CREATE")) === fx.actorId && (await balanceOf(fx.whA, fx.prodId)) === 10);
  await stockAdjustmentService.update(adj.id, { status: "Approved" } as any, fx.actor2Id);
  assert("Adjustment.approve: stock applied once, APPROVE audit with correct actor, movement recorded", (await balanceOf(fx.whA, fx.prodId)) === 15 && (await auditCount("StockAdjustment", adj.id, "APPROVE")) === 1 && (await lastAuditUser("StockAdjustment", adj.id, "APPROVE")) === fx.actor2Id && (await movementCount(adj.id, "STOCK_ADJUSTMENT")) === 1);
  assert("Adjustment.approve: movement attributed to acting user", (await lastMovementUser(adj.id)) === fx.actor2Id);
  // duplicate approval
  let adjDupErr = false;
  try { await stockAdjustmentService.update(adj.id, { status: "Approved" } as any, fx.actorId); } catch { adjDupErr = true; }
  const adjAfterDup = await q('SELECT status FROM "StockAdjustment" WHERE id=$1', [adj.id]);
  assert("Adjustment.approve: duplicate approval does not create duplicate movement/stock change", !adjDupErr && (await balanceOf(fx.whA, fx.prodId)) === 15 && (await movementCount(adj.id, "STOCK_ADJUSTMENT")) === 1 && (await auditCount("StockAdjustment", adj.id, "APPROVE")) === 1 && adjAfterDup.rows[0]?.status === "Approved");
  // delete approved -> reversal
  const adjDel = await stockAdjustmentService.delete(adj.id, fx.actorId);
  assert("Adjustment.delete(approved): stock reversed, reversal movement, DELETE audit", adjDel === true && (await balanceOf(fx.whA, fx.prodId)) === 10 && (await movementCount(adj.id, "STOCK_ADJUSTMENT_DELETE")) === 1 && (await auditCount("StockAdjustment", adj.id, "DELETE")) === 1);
  // rollback on audit failure (create)
  await expectRollback(
    "Adjustment.create: rollback if audit insertion fails (invalid actor FK)",
    () => stockAdjustmentService.create(
      { adjustmentNumber: "ADJ-RB-1", productId: fx.prodId, warehouseId: fx.whA, adjustmentType: "INCREASE", quantity: 1, reason: "x", status: "Pending" } as any,
      badActor
    ),
    async () => (await q('SELECT COUNT(*)::int as c FROM "StockAdjustment" WHERE adjustment_number=$1', ["ADJ-RB-1"])).rows[0].c === 0
  );
  // reject flow invariant
  const adjR = await stockAdjustmentService.create(
    { adjustmentNumber: "ADJ-REJ-1", productId: fx.prodId, warehouseId: fx.whA, adjustmentType: "INCREASE", quantity: 3, reason: "x", status: "Pending" } as any,
    fx.actorId
  );
  await stockAdjustmentService.update(adjR.id, { status: "Rejected" } as any, fx.actorId);
  assert("Adjustment.reject: no stock change, REJECT audit", (await balanceOf(fx.whA, fx.prodId)) === 10 && (await auditCount("StockAdjustment", adjR.id, "REJECT")) === 1);

  // ===================== 9. STOCK TRANSFER =====================
  console.log("\n--- FLOW: Stock Transfer (create/delete) ---");
  await truncateAll();
  fx = await baseFixtures("st");
  await setStock(fx.whA, fx.prodId, 10);
  await setStock(fx.whB, fx.prodId, 0);
  const st = await stockTransferService.create(
    { transferNumber: "TR-INT-1", sourceWarehouseId: fx.whA, destinationWarehouseId: fx.whB, status: "Pending", expectedDeliveryDate: null, notes: null } as any,
    [{ productId: fx.prodId, quantity: 4, unitPrice: 0 }],
    fx.actorId
  );
  if (!st) throw new Error("Setup failed: stockTransferService.create returned null for TR-INT-1");
  assert("Transfer.create: audit with correct actor", (await auditCount("StockTransfer", st.id, "CREATE")) === 1 && (await lastAuditUser("StockTransfer", st.id, "CREATE")) === fx.actorId);
  assert("Transfer.create: source/destination balances updated correctly", (await balanceOf(fx.whA, fx.prodId)) === 6 && (await balanceOf(fx.whB, fx.prodId)) === 4);
  assert("Transfer.create: movements recorded (OUT+IN) with correct actor", (await movementCount(st.id)) === 2 && (await lastMovementUser(st.id)) === fx.actorId);
  assert("Transfer.create: no duplicate audit/movements on single create", (await auditCount("StockTransfer", st.id)) === 1 && (await movementCount(st.id)) === 2);
  // delete reversal (allowed statuses include Draft/Pending/Rejected/Cancelled in implementation; Completed may be disallowed - test actual invariant)
  let stDelErr = false;
  try { await stockTransferService.delete(st.id, fx.actorId); } catch { stDelErr = true; }
  // Depending on status rules, deletion of Completed may be rejected; verify invariant is enforced and balances consistent
  if (stDelErr) {
    assert("Transfer.delete: invariant enforced for status; balances consistent (no partial reversal)", (await balanceOf(fx.whA, fx.prodId)) === 6 && (await balanceOf(fx.whB, fx.prodId)) === 4);
    // create a deletable transfer to verify reversal path
    const st2 = await stockTransferService.create(
      { transferNumber: "TR-INT-2", sourceWarehouseId: fx.whA, destinationWarehouseId: fx.whB, status: "Pending", expectedDeliveryDate: null, notes: null } as any,
      [{ productId: fx.prodId, quantity: 2, unitPrice: 0 }],
      fx.actorId
    );
    if (!st2) throw new Error("Setup failed: stockTransferService.create returned null for TR-INT-2");
    const st2Del = await stockTransferService.delete(st2.id, fx.actor2Id);
    assert("Transfer.delete(Pending): reversal restores balances, DELETE audit with correct actor, reversal movements recorded", st2Del === true && (await balanceOf(fx.whA, fx.prodId)) === 6 && (await balanceOf(fx.whB, fx.prodId)) === 4 && (await auditCount("StockTransfer", st2.id, "DELETE")) === 1 && (await lastAuditUser("StockTransfer", st2.id, "DELETE")) === fx.actor2Id && (await movementCount(st2.id)) === 4);
  } else {
    assert("Transfer.delete(Completed): reversal restores balances, DELETE audit recorded", (await balanceOf(fx.whA, fx.prodId)) === 10 && (await balanceOf(fx.whB, fx.prodId)) === 0 && (await auditCount("StockTransfer", st.id, "DELETE")) === 1);
  }
  // rollback on audit/movement failure (create)
  await setStock(fx.whA, fx.prodId, 5);
  await setStock(fx.whB, fx.prodId, 0);
  await expectRollback(
    "Transfer.create: rollback if audit/movement attribution fails (invalid actor FK)",
    () => stockTransferService.create(
      { transferNumber: "TR-RB-1", sourceWarehouseId: fx.whA, destinationWarehouseId: fx.whB, status: "Pending", expectedDeliveryDate: null, notes: null } as any,
      [{ productId: fx.prodId, quantity: 1, unitPrice: 0 }],
      badActor
    ),
    async () => (await q('SELECT COUNT(*)::int as c FROM "StockTransfer" WHERE transfer_number=$1', ["TR-RB-1"])).rows[0].c === 0 && (await balanceOf(fx.whA, fx.prodId)) === 5 && (await balanceOf(fx.whB, fx.prodId)) === 0
  );
  // insufficient stock invariant
  let stIns = false;
  try {
    await stockTransferService.create(
      { transferNumber: "TR-INS-1", sourceWarehouseId: fx.whA, destinationWarehouseId: fx.whB, status: "Pending", expectedDeliveryDate: null, notes: null } as any,
      [{ productId: fx.prodId, quantity: 999, unitPrice: 0 }],
      fx.actorId
    );
  } catch { stIns = true; }
  assert("Transfer.create: insufficient stock invariant preserved, no partial movement", stIns && (await balanceOf(fx.whA, fx.prodId)) === 5 && (await balanceOf(fx.whB, fx.prodId)) === 0);

  // ---------- Summary ----------
  const passed = results.filter(r => r.pass).length;
  const failed = results.filter(r => !r.pass).length;
  console.log("\n=== P0-14 SUMMARY ===");
  console.log(`TOTAL: ${results.length}`);
  console.log(`PASSED: ${passed}`);
  console.log(`FAILED: ${failed}`);
  if (failed > 0) {
    console.log("\nFailed assertions:");
    for (const r of results.filter(x => !x.pass)) console.log(` - ${r.name}${r.detail ? ` (${r.detail})` : ""}`);
  }

  await pool.end();
  if (failed > 0) process.exit(1);
})().catch(async (e) => {
  console.error("FATAL:", e);
  try { await pool.end(); } catch {}
  process.exit(1);
});
