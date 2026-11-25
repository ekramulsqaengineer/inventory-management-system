import fs from "fs";
import path from "path";
import { Pool } from "pg";

const dbName = fs.readFileSync(path.join(process.cwd(), "_tmp_r04_db.txt"), "utf8").trim();
const envPath = path.join(process.cwd(), ".env");
const env = fs.readFileSync(envPath, "utf8");
let raw = "";
for (const line of env.split(/\r?\n/)) {
  const m = line.match(/^DATABASE_URL=(.*)$/);
  if (m) {
    let v = m[1].trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    raw = v;
  }
}
raw = raw.replace(/([?&])schema=[^&]*(&?)/, "$1").replace(/[?&]$/, "");
const u = new URL(raw.replace(/^postgresql:/, "http:"));
u.pathname = "/" + dbName;
const testConn = "postgresql:" + u.toString().slice("http:".length);
process.env.DATABASE_URL = testConn;

type Result = { name: string; pass: boolean; detail?: string };
const results: Result[] = [];
function assert(name: string, ok: boolean, detail?: string) {
  results.push({ name, pass: ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}: ${name}${detail ? ` — ${detail}` : ""}`);
}

async function main() {
  const svc = await import("../services/database.service");
  const { salesReturnService } = svc as any;
  const pool = new Pool({ connectionString: testConn });
  const q = (text: string, params?: any[]) => pool.query(text, params);

  async function cleanup() {
    await q(`DROP TRIGGER IF EXISTS trg_fail_sm ON "StockMovement"`);
    await q(`DROP FUNCTION IF EXISTS fail_sm_test()`);
    await q(`DELETE FROM "StockMovement" WHERE reference_id IN (SELECT id FROM "SalesReturn" WHERE return_number LIKE 'R04-%')`);
    await q(`DELETE FROM "AuditLog" WHERE entity_type='SalesReturn' AND entity_id IN (SELECT id FROM "SalesReturn" WHERE return_number LIKE 'R04-%')`);
    await q(`DELETE FROM "SalesReturnItem" WHERE return_id IN (SELECT id FROM "SalesReturn" WHERE return_number LIKE 'R04-%')`);
    await q(`DELETE FROM "SalesReturn" WHERE return_number LIKE 'R04-%'`);
    await q(`DELETE FROM "SalesOrderItem" WHERE sale_id IN (SELECT id FROM "SalesOrder" WHERE sale_number LIKE 'R04-%') OR product_id IN (SELECT id FROM "Product" WHERE sku LIKE 'R04-%')`);
    await q(`DELETE FROM "SalesOrderPayment" WHERE sale_id IN (SELECT id FROM "SalesOrder" WHERE sale_number LIKE 'R04-%')`);
    await q(`DELETE FROM "SalesOrder" WHERE sale_number LIKE 'R04-%'`);
    await q(`DELETE FROM "StockBalance" WHERE product_id IN (SELECT id FROM "Product" WHERE sku LIKE 'R04-%')`);
    await q(`DELETE FROM "Product" WHERE sku LIKE 'R04-%'`);
    await q(`DELETE FROM "Warehouse" WHERE code LIKE 'R04%'`);
    await q(`DELETE FROM "Customer" WHERE name LIKE 'R04 %'`);
    await q(`DELETE FROM "User" WHERE email LIKE 'r04-%@test.local'`);
  }

  async function fixtures(tag: string) {
    const actor = (await q(`INSERT INTO "User" (name,email,password,role) VALUES ($1,$2,'x','SUPER_ADMIN') RETURNING id`, [`R04 ${tag}`, `r04-${tag}@test.local`])).rows[0].id as string;
    let unitId = (await q(`SELECT id FROM "Unit" LIMIT 1`)).rows[0]?.id;
    let catId = (await q(`SELECT id FROM "Category" LIMIT 1`)).rows[0]?.id;
    let brandId = (await q(`SELECT id FROM "Brand" LIMIT 1`)).rows[0]?.id;
    if (!unitId) unitId = (await q(`INSERT INTO "Unit" (name,symbol,conversion_factor) VALUES ('U','u',1) RETURNING id`)).rows[0].id;
    if (!catId) catId = (await q(`INSERT INTO "Category" (name) VALUES ('R04Cat') RETURNING id`)).rows[0].id;
    if (!brandId) brandId = (await q(`INSERT INTO "Brand" (name) VALUES ('R04Brand') RETURNING id`)).rows[0].id;
    const wh = (await q(`INSERT INTO "Warehouse" (name,code) VALUES ($1,$2) RETURNING id`, [`R04 WH ${tag}`, `R04${tag}`])).rows[0].id as string;
    const whOther = (await q(`INSERT INTO "Warehouse" (name,code) VALUES ($1,$2) RETURNING id`, [`R04 WHO ${tag}`, `R04O${tag}`])).rows[0].id as string;
    const cust = (await q(`INSERT INTO "Customer" (name,is_active,outstanding_balance) VALUES ($1,true,0) RETURNING id`, [`R04 Cust ${tag}`])).rows[0].id as string;
    const prod = (await q(`INSERT INTO "Product" (sku,name,category_id,brand_id,unit_id,purchase_price,selling_price,is_active,minimum_stock) VALUES ($1,$2,$3,$4,$5,10,20,true,0) RETURNING id`, [`R04-${tag}-P`, `R04 P ${tag}`, catId, brandId, unitId])).rows[0].id as string;
    const prodOther = (await q(`INSERT INTO "Product" (sku,name,category_id,brand_id,unit_id,purchase_price,selling_price,is_active,minimum_stock) VALUES ($1,$2,$3,$4,$5,10,20,true,0) RETURNING id`, [`R04-${tag}-Q`, `R04 Q ${tag}`, catId, brandId, unitId])).rows[0].id as string;
    const so = (await q(`INSERT INTO "SalesOrder" (sale_number,customer_id,customer_name,warehouse_id,status,total_amount,discount,tax,grand_total,paid_amount,due_amount,payment_status) VALUES ($1,$2,$3,$4,'Confirmed',100,0,0,100,100,0,'Paid') RETURNING id`, [`R04-SO-${tag}`, cust, `R04 Cust ${tag}`, wh])).rows[0].id as string;
    await q(`INSERT INTO "SalesOrderItem" (sale_id,product_id,quantity,unit_price,discount,tax,total_amount) VALUES ($1,$2,10,20,0,0,200)`, [so, prod]);
    await q(`INSERT INTO "StockBalance" (warehouse_id,product_id,total_stock,available_stock,damaged_stock,expired_stock,last_updated) VALUES ($1,$2,10,10,0,0,NOW()) ON CONFLICT (product_id,warehouse_id) DO UPDATE SET total_stock=10,available_stock=10,damaged_stock=0,expired_stock=0,last_updated=NOW()`, [wh, prod]);
    await q(`INSERT INTO "StockBalance" (warehouse_id,product_id,total_stock,available_stock,damaged_stock,expired_stock,last_updated) VALUES ($1,$2,5,5,0,0,NOW()) ON CONFLICT (product_id,warehouse_id) DO UPDATE SET total_stock=5,available_stock=5,damaged_stock=0,expired_stock=0,last_updated=NOW()`, [whOther, prodOther]);
    return { actor, wh, whOther, cust, prod, prodOther, so };
  }

  async function bal(wh: string, prod: string) {
    const r = await q(`SELECT total_stock, available_stock, damaged_stock FROM "StockBalance" WHERE warehouse_id=$1 AND product_id=$2`, [wh, prod]);
    if (r.rows.length === 0) return null;
    return { total: Number(r.rows[0].total_stock ?? 0), available: Number(r.rows[0].available_stock ?? 0), damaged: Number(r.rows[0].damaged_stock ?? 0) };
  }
  async function mvCount(refId: string, refType: string) {
    const r = await q(`SELECT COUNT(*)::int AS c FROM "StockMovement" WHERE reference_id=$1 AND reference_type=$2`, [refId, refType]);
    return r.rows[0].c as number;
  }
  async function auditCount(entityId: string, action: string) {
    const r = await q(`SELECT COUNT(*)::int AS c FROM "AuditLog" WHERE entity_type='SalesReturn' AND entity_id=$1 AND action=$2`, [entityId, action]);
    return r.rows[0].c as number;
  }

  try {
    await cleanup();

    // 1. Lost POST
    {
      const fx = await fixtures('C1');
      const before = await bal(fx.wh, fx.prod);
      const beforeOther = await bal(fx.whOther, fx.prodOther);
      const sr = await salesReturnService.create({ saleId: fx.so, customerId: fx.cust, warehouseId: fx.wh, reason: 'lost', returnNumber: 'R04-C1' }, [{ productId: fx.prod, quantity: 2, unitPrice: 20, condition: 'lost' }], fx.actor);
      await salesReturnService.update(sr.id, { status: 'Approved' }, undefined, fx.actor);
      await salesReturnService.update(sr.id, { status: 'Posted' }, undefined, fx.actor);
      const after = await bal(fx.wh, fx.prod);
      const afterOther = await bal(fx.whOther, fx.prodOther);
      assert('R04 C1 lost POST succeeds (status Posted)', (await q(`SELECT status FROM "SalesReturn" WHERE id=$1`, [sr.id])).rows[0].status === 'Posted');
      assert('R04 C1 lost POST does not increase sellable/total stock', after?.total === before?.total && after?.available === before?.available, JSON.stringify({ before, after }));
      assert('R04 C1 lost POST does not increase damaged stock', after?.damaged === before?.damaged, JSON.stringify({ before, after }));
      assert('R04 C1 lost POST records auditable movement', (await mvCount(sr.id, 'SALES_RETURN_LOST')) === 1);
      assert('R04 C1 lost POST records audit', (await auditCount(sr.id, 'POST')) === 1);
      assert('R04 C1 unrelated balance unchanged', JSON.stringify(beforeOther) === JSON.stringify(afterOther));
    }

    // 2. Lost CANCEL
    {
      const fx = await fixtures('C2');
      const sr = await salesReturnService.create({ saleId: fx.so, customerId: fx.cust, warehouseId: fx.wh, reason: 'lost', returnNumber: 'R04-C2' }, [{ productId: fx.prod, quantity: 2, unitPrice: 20, condition: 'lost' }], fx.actor);
      await salesReturnService.update(sr.id, { status: 'Approved' }, undefined, fx.actor);
      await salesReturnService.update(sr.id, { status: 'Posted' }, undefined, fx.actor);
      const beforeCancel = await bal(fx.wh, fx.prod);
      await salesReturnService.update(sr.id, { status: 'Cancelled' }, undefined, fx.actor);
      const afterCancel = await bal(fx.wh, fx.prod);
      assert('R04 C2 lost CANCEL status Cancelled', (await q(`SELECT status FROM "SalesReturn" WHERE id=$1`, [sr.id])).rows[0].status === 'Cancelled');
      assert('R04 C2 lost CANCEL does not change stock balances', JSON.stringify(beforeCancel) === JSON.stringify(afterCancel), JSON.stringify({ beforeCancel, afterCancel }));
      assert('R04 C2 lost CANCEL records reversal movement', (await mvCount(sr.id, 'SALES_RETURN_LOST_CANCEL')) === 1);
      assert('R04 C2 lost CANCEL records audit', (await auditCount(sr.id, 'CANCEL')) === 1);
    }

    // 3. POST failure rollback
    {
      const fx = await fixtures('C3');
      await q(`CREATE OR REPLACE FUNCTION fail_sm_test() RETURNS trigger AS $$ BEGIN IF TG_OP='INSERT' AND NEW.reference_type='SALES_RETURN_LOST' THEN RAISE EXCEPTION 'forced lost movement failure'; END IF; RETURN NEW; END; $$ LANGUAGE plpgsql;`);
      await q(`DROP TRIGGER IF EXISTS trg_fail_sm ON "StockMovement"`);
      await q(`CREATE TRIGGER trg_fail_sm BEFORE INSERT ON "StockMovement" FOR EACH ROW EXECUTE FUNCTION fail_sm_test()`);
      const sr = await salesReturnService.create({ saleId: fx.so, customerId: fx.cust, warehouseId: fx.wh, reason: 'lost', returnNumber: 'R04-C3' }, [{ productId: fx.prod, quantity: 2, unitPrice: 20, condition: 'lost' }], fx.actor);
      await salesReturnService.update(sr.id, { status: 'Approved' }, undefined, fx.actor);
      let threw = false;
      try { await salesReturnService.update(sr.id, { status: 'Posted' }, undefined, fx.actor); } catch { threw = true; }
      await q(`DROP TRIGGER IF EXISTS trg_fail_sm ON "StockMovement"`);
      await q(`DROP FUNCTION IF EXISTS fail_sm_test()`);
      const b = await bal(fx.wh, fx.prod);
      assert('R04 C3 POST failure throws', threw === true);
      assert('R04 C3 POST failure status rolled back to Approved', (await q(`SELECT status FROM "SalesReturn" WHERE id=$1`, [sr.id])).rows[0].status === 'Approved');
      assert('R04 C3 POST failure no stock change', b?.total === 10 && b?.available === 10 && b?.damaged === 0, JSON.stringify(b));
      assert('R04 C3 POST failure no movement', (await mvCount(sr.id, 'SALES_RETURN_LOST')) === 0);
      assert('R04 C3 POST failure no POST audit', (await auditCount(sr.id, 'POST')) === 0);
    }

    // 4. CANCEL failure rollback
    {
      const fx = await fixtures('C4');
      const sr = await salesReturnService.create({ saleId: fx.so, customerId: fx.cust, warehouseId: fx.wh, reason: 'lost', returnNumber: 'R04-C4' }, [{ productId: fx.prod, quantity: 2, unitPrice: 20, condition: 'lost' }], fx.actor);
      await salesReturnService.update(sr.id, { status: 'Approved' }, undefined, fx.actor);
      await salesReturnService.update(sr.id, { status: 'Posted' }, undefined, fx.actor);
      await q(`CREATE OR REPLACE FUNCTION fail_sm_test() RETURNS trigger AS $$ BEGIN IF TG_OP='INSERT' AND NEW.reference_type='SALES_RETURN_LOST_CANCEL' THEN RAISE EXCEPTION 'forced lost cancel failure'; END IF; RETURN NEW; END; $$ LANGUAGE plpgsql;`);
      await q(`DROP TRIGGER IF EXISTS trg_fail_sm ON "StockMovement"`);
      await q(`CREATE TRIGGER trg_fail_sm BEFORE INSERT ON "StockMovement" FOR EACH ROW EXECUTE FUNCTION fail_sm_test()`);
      let threw = false;
      try { await salesReturnService.update(sr.id, { status: 'Cancelled' }, undefined, fx.actor); } catch { threw = true; }
      await q(`DROP TRIGGER IF EXISTS trg_fail_sm ON "StockMovement"`);
      await q(`DROP FUNCTION IF EXISTS fail_sm_test()`);
      const b = await bal(fx.wh, fx.prod);
      assert('R04 C4 CANCEL failure throws', threw === true);
      assert('R04 C4 CANCEL failure status remains Posted', (await q(`SELECT status FROM "SalesReturn" WHERE id=$1`, [sr.id])).rows[0].status === 'Posted');
      assert('R04 C4 CANCEL failure no stock change', b?.total === 10 && b?.available === 10 && b?.damaged === 0, JSON.stringify(b));
      assert('R04 C4 CANCEL failure no cancel movement', (await mvCount(sr.id, 'SALES_RETURN_LOST_CANCEL')) === 0);
      assert('R04 C4 CANCEL failure no CANCEL audit', (await auditCount(sr.id, 'CANCEL')) === 0);
    }

    // 5. Duplicate POST/CANCEL rejection
    {
      const fx = await fixtures('C5');
      const sr = await salesReturnService.create({ saleId: fx.so, customerId: fx.cust, warehouseId: fx.wh, reason: 'lost', returnNumber: 'R04-C5' }, [{ productId: fx.prod, quantity: 2, unitPrice: 20, condition: 'lost' }], fx.actor);
      await salesReturnService.update(sr.id, { status: 'Approved' }, undefined, fx.actor);
      await salesReturnService.update(sr.id, { status: 'Posted' }, undefined, fx.actor);
      let threwPost = false;
      try { await salesReturnService.update(sr.id, { status: 'Posted' }, undefined, fx.actor); } catch { threwPost = true; }
      assert('R04 C5 duplicate POST rejected', threwPost === true);
      assert('R04 C5 only one lost movement after duplicate POST attempt', (await mvCount(sr.id, 'SALES_RETURN_LOST')) === 1);
      await salesReturnService.update(sr.id, { status: 'Cancelled' }, undefined, fx.actor);
      let threwCancel = false;
      try { await salesReturnService.update(sr.id, { status: 'Cancelled' }, undefined, fx.actor); } catch { threwCancel = true; }
      assert('R04 C5 duplicate CANCEL rejected', threwCancel === true);
      assert('R04 C5 only one lost cancel movement', (await mvCount(sr.id, 'SALES_RETURN_LOST_CANCEL')) === 1);
    }

    // 6. Regression: resellable and damaged still work
    {
      const fx = await fixtures('C6');
      // resellable
      const srR = await salesReturnService.create({ saleId: fx.so, customerId: fx.cust, warehouseId: fx.wh, reason: 'r', returnNumber: 'R04-C6R' }, [{ productId: fx.prod, quantity: 1, unitPrice: 20, condition: 'resellable' }], fx.actor);
      await salesReturnService.update(srR.id, { status: 'Approved' }, undefined, fx.actor);
      await salesReturnService.update(srR.id, { status: 'Posted' }, undefined, fx.actor);
      const bR = await bal(fx.wh, fx.prod);
      assert('R04 C6 resellable regression increases stock', bR?.total === 11 && bR?.available === 11, JSON.stringify(bR));
      // damaged
      const srD = await salesReturnService.create({ saleId: fx.so, customerId: fx.cust, warehouseId: fx.wh, reason: 'd', returnNumber: 'R04-C6D' }, [{ productId: fx.prod, quantity: 1, unitPrice: 20, condition: 'damaged' }], fx.actor);
      await salesReturnService.update(srD.id, { status: 'Approved' }, undefined, fx.actor);
      await salesReturnService.update(srD.id, { status: 'Posted' }, undefined, fx.actor);
      const bD = await bal(fx.wh, fx.prod);
      assert('R04 C6 damaged regression increments damaged_stock only', bD?.total === 11 && bD?.damaged === 1, JSON.stringify(bD));
    }

    await cleanup();
  } finally {
    await pool.end();
  }

  const failed = results.filter(r => !r.pass);
  console.log(`\nRESULTS: ${results.length - failed.length}/${results.length} PASS`);
  if (failed.length) {
    console.log('FAILURES:');
    for (const f of failed) console.log(` - ${f.name}${f.detail ? ` (${f.detail})` : ''}`);
    process.exit(1);
  }
}

main().catch((e) => { console.error(e); process.exit(1); });