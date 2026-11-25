import { randomUUID } from "crypto";

const { Pool } = require("pg");

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

let passed = 0;
let failed = 0;

function assert(name: string, ok: boolean, detail?: string) {
  if (ok) {
    passed++;
    console.log("PASS: " + name);
  } else {
    failed++;
    console.error("FAIL: " + name + (detail ? " — " + detail : ""));
  }
}

async function q(text: string, params?: any[]) {
  return pool.query(text, params);
}

async function getActorUserId(): Promise<string> {
  const r = await q('SELECT id FROM "User" ORDER BY created_at ASC LIMIT 1');
  if (r.rows.length === 0) throw new Error("No user found in test DB");
  return r.rows[0].id;
}

async function main() {
  const dbRes = await q("SELECT current_database() as db");
  const dbName = dbRes.rows[0].db;
  console.log("Test DB:", dbName);
  if (dbName !== "ims_stock_audit_test") {
    throw new Error("Refusing to run: expected ims_stock_audit_test, got " + dbName);
  }

  // Ensure deterministic session secret for route-level token verification in this process.
  process.env.SESSION_SECRET = process.env.SESSION_SECRET || "p0_10_test_secret_key_123456";

  const {
    categoryService,
    brandService,
    auditLogService,
    stockAdjustmentService,
  } = require("../services/database.service");

  const actorId = await getActorUserId();
  console.log("Actor:", actorId);

  // 1) Authenticated mutation records correct actor (Category CREATE)
  const catName = "P010_CAT_" + Date.now();
  const cat = await categoryService.create(
    { name: catName, description: "t", parentId: null, imageUrl: null, isActive: true },
    actorId
  );
  const catAudit = await q(
    'SELECT user_id, action, entity_type, entity_id FROM "AuditLog" WHERE entity_type=\'Category\' AND entity_id=$1 AND action=\'CREATE\' ORDER BY created_at DESC LIMIT 5',
    [cat.id]
  );
  assert(
    "Authenticated mutation records correct actor (Category CREATE)",
    catAudit.rows.length === 1 && catAudit.rows[0].user_id === actorId,
    JSON.stringify(catAudit.rows)
  );

  // 2) Client cannot spoof actor ID in auditLogService.create (explicit actor wins)
  const spoofId = randomUUID();
  try {
    await auditLogService.create(
      { action: "CREATE", entityType: "SpoofTest", entityId: randomUUID(), userId: spoofId, details: { x: 1 } } as any,
      actorId
    );
    const spoofAudit = await q(
      'SELECT user_id FROM "AuditLog" WHERE entity_type=\'SpoofTest\' ORDER BY created_at DESC LIMIT 1'
    );
    assert(
      "Client cannot spoof actor ID in auditLogService.create (explicit actor wins)",
      spoofAudit.rows.length === 1 && spoofAudit.rows[0].user_id === actorId,
      JSON.stringify(spoofAudit.rows[0] || null)
    );
  } catch (e: any) {
    const spoofAudit = await q('SELECT user_id FROM "AuditLog" WHERE entity_type=\'SpoofTest\' AND user_id=$1', [spoofId]);
    assert(
      "Client cannot spoof actor ID in auditLogService.create (explicit actor wins)",
      spoofAudit.rows.length === 0,
      e.message
    );
  }

  // 3) Business mutation rolls back if audit insertion fails (Brand CREATE with invalid actor FK)
  const badActor = randomUUID();
  const brandName = "P010_BRAND_" + Date.now();
  let rollbackError: any = null;
  try {
    await brandService.create({ name: brandName, description: "x", isActive: true } as any, badActor);
  } catch (e) {
    rollbackError = e;
  }
  const brandRows = await q('SELECT id FROM "Brand" WHERE name=$1', [brandName]);
  assert(
    "Business mutation rolls back if audit insertion fails (Brand CREATE, invalid actor FK)",
    !!rollbackError && brandRows.rows.length === 0,
    (rollbackError?.message || "no error") + " rows=" + brandRows.rows.length
  );

  // 4) Stock movement records the actual acting user
  const wh = await q('SELECT id FROM "Warehouse" ORDER BY created_at ASC LIMIT 1');
  const prod = await q('SELECT id FROM "Product" ORDER BY created_at ASC LIMIT 1');
  if (wh.rows.length && prod.rows.length) {
    const warehouseId = wh.rows[0].id;
    const productId = prod.rows[0].id;
    await q(
      'INSERT INTO "StockBalance" (warehouse_id, product_id, total_stock, available_stock, damaged_stock, expired_stock) VALUES ($1,$2,COALESCE((SELECT total_stock FROM "StockBalance" WHERE warehouse_id=$1 AND product_id=$2),0),COALESCE((SELECT available_stock FROM "StockBalance" WHERE warehouse_id=$1 AND product_id=$2),0),0,0) ON CONFLICT (warehouse_id, product_id) DO NOTHING',
      [warehouseId, productId]
    );
    const before = await q('SELECT total_stock FROM "StockBalance" WHERE warehouse_id=$1 AND product_id=$2', [warehouseId, productId]);
    const base = Number(before.rows[0]?.total_stock || 0);
    const adj = await stockAdjustmentService.create(
      { productId, warehouseId, adjustmentType: "INCREASE", quantity: 1, reason: "p010 test", referenceId: null, status: "Pending" } as any,
      actorId
    );
    await stockAdjustmentService.update(
      adj.id,
      { productId, warehouseId, adjustmentType: "INCREASE", quantity: 1, reason: "p010 test", referenceId: null, status: "Approved" } as any,
      actorId
    );
    const mv = await q(
      'SELECT user_id FROM "StockMovement" WHERE reference_id=$1 AND transaction_type=\'ADJUSTMENT\' ORDER BY created_at DESC LIMIT 1',
      [adj.id]
    );
    assert(
      "Stock movement records the actual acting user",
      mv.rows.length === 1 && mv.rows[0].user_id === actorId,
      JSON.stringify(mv.rows[0] || null)
    );
    try { await stockAdjustmentService.delete(adj.id, actorId); } catch {}
    const after = await q('SELECT total_stock FROM "StockBalance" WHERE warehouse_id=$1 AND product_id=$2', [warehouseId, productId]);
    assert(
      "Cleanup: stock returned to baseline after delete/reversal",
      Number(after.rows[0]?.total_stock || 0) === base,
      `base=${base} after=${after.rows[0]?.total_stock}`
    );
  } else {
    assert("Stock movement records the actual acting user", false, "No warehouse/product fixture found");
    assert("Cleanup: stock returned to baseline after delete/reversal", false, "No warehouse/product fixture found");
  }

  // 5) No duplicate stock movement on repeated approval request (idempotent)
  if (wh.rows.length && prod.rows.length) {
    const warehouseId = wh.rows[0].id;
    const productId = prod.rows[0].id;
    const before = await q('SELECT total_stock FROM "StockBalance" WHERE warehouse_id=$1 AND product_id=$2', [warehouseId, productId]);
    const base = Number(before.rows[0]?.total_stock || 0);
    const adj2 = await stockAdjustmentService.create(
      { productId, warehouseId, adjustmentType: "INCREASE", quantity: 1, reason: "p010 idem", referenceId: null, status: "Pending" } as any,
      actorId
    );
    await stockAdjustmentService.update(
      adj2.id,
      { productId, warehouseId, adjustmentType: "INCREASE", quantity: 1, reason: "p010 idem", referenceId: null, status: "Approved" } as any,
      actorId
    );
    try {
      await stockAdjustmentService.update(
        adj2.id,
        { productId, warehouseId, adjustmentType: "INCREASE", quantity: 1, reason: "p010 idem", referenceId: null, status: "Approved" } as any,
        actorId
      );
    } catch {}
    const mvCount = await q(
      'SELECT COUNT(*)::int as c FROM "StockMovement" WHERE reference_id=$1 AND transaction_type=\'ADJUSTMENT\'',
      [adj2.id]
    );
    assert(
      "No duplicate stock movement on repeated approval request",
      mvCount.rows[0].c === 1,
      "count=" + mvCount.rows[0].c
    );
    try { await stockAdjustmentService.delete(adj2.id, actorId); } catch {}
    const after = await q('SELECT total_stock FROM "StockBalance" WHERE warehouse_id=$1 AND product_id=$2', [warehouseId, productId]);
    assert(
      "No duplicate audit/movement side effects: stock baseline restored",
      Number(after.rows[0]?.total_stock || 0) === base,
      `base=${base} after=${after.rows[0]?.total_stock}`
    );
  } else {
    assert("No duplicate stock movement on repeated approval request", false, "No warehouse/product fixture found");
    assert("No duplicate audit/movement side effects: stock baseline restored", false, "No warehouse/product fixture found");
  }

  // 6) Route-level 401/403 tests
  try {
    const catRoute = require("../app/api/categories/route");
    const req401 = new Request("http://localhost/api/categories", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "P010_UNAUTH_" + Date.now(), isActive: true }),
    });
    const res401 = await catRoute.POST(req401);
    assert("Unauthenticated mutation returns 401 (route-level)", res401.status === 401, "status=" + res401.status);
  } catch (e: any) {
    assert("Unauthenticated mutation returns 401 (route-level)", false, "ERROR: " + e.message);
  }

  try {
    const { createSessionToken, SESSION_COOKIE } = require("../lib/session");
    const { effectivePermissions } = require("../lib/permissions");
    // STAFF baseline has no CATEGORY_CREATE permission.
    const staffToken = createSessionToken(
      { id: "00000000-0000-0000-0000-000000000099", role: "STAFF", name: "Staff Test", email: "staff@test.local" },
      effectivePermissions("STAFF", [])
    );
    const catRoute = require("../app/api/categories/route");
    const req403 = new Request("http://localhost/api/categories", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: `${SESSION_COOKIE}=${staffToken}`,
      },
      body: JSON.stringify({ name: "P010_FORBIDDEN_" + Date.now(), isActive: true }),
    });
    const res403 = await catRoute.POST(req403);
    assert("Unauthorized mutation returns 403 (route-level)", res403.status === 403, "status=" + res403.status);
  } catch (e: any) {
    assert("Unauthorized mutation returns 403 (route-level)", false, "ERROR: " + e.message);
  }

  console.log("\nSUMMARY: " + passed + "/" + (passed + failed) + " passed");
  console.log("ASSERTIONS: " + (passed + failed));
  await pool.end();
  process.exit(failed > 0 ? 1 : 0);
}

main().catch(async (e) => {
  console.error(e);
  try { await pool.end(); } catch {}
  process.exit(1);
});
