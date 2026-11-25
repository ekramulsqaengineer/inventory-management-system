import { randomUUID } from "crypto";
import fs from "fs";
import path from "path";
import { Pool } from "pg";

const dbName = fs.readFileSync(path.join(process.cwd(), "_tmp_r01r02_db.txt"), "utf8").trim();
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

  const poisonProductId = randomUUID();
  const poisonProductId2 = randomUUID();

  async function cleanup() {
    await q(`DROP TRIGGER IF EXISTS trg_fail_damaged_update ON "StockBalance"`);
    await q(`DROP FUNCTION IF EXISTS fail_damaged_update_test()`);
    // clean test data by known prefixes/ids
    await q(`DELETE FROM "StockMovement" WHERE reference_type IN ('SALES_RETURN','SALES_RETURN_DAMAGED','SALES_RETURN_CANCEL','SALES_RETURN_DAMAGED_CANCEL') AND reference_id IN (SELECT id FROM "SalesReturn" WHERE return_number LIKE 'R01R02-%')`);
    await q(`DELETE FROM "AuditLog" WHERE entity_type='SalesReturn' AND entity_id IN (SELECT id FROM "SalesReturn" WHERE return_number LIKE 'R01R02-%')`);
    await q(`DELETE FROM "SalesReturnItem" WHERE return_id IN (SELECT id FROM "SalesReturn" WHERE return_number LIKE 'R01R02-%')`);
    await q(`DELETE FROM "SalesReturn" WHERE return_number LIKE 'R01R02-%'`);
    await q(`DELETE FROM "SalesOrderItem" WHERE sale_id IN (SELECT id FROM "SalesOrder" WHERE sale_number LIKE 'R01R02-%') OR product_id IN (SELECT id FROM "Product" WHERE sku LIKE 'R01R02-%')`);
    await q(`DELETE FROM "SalesOrderPayment" WHERE sale_id IN (SELECT id FROM "SalesOrder" WHERE sale_number LIKE 'R01R02-%')`);
    await q(`DELETE FROM "SalesOrder" WHERE sale_number LIKE 'R01R02-%'`);
    await q(`DELETE FROM "StockBalance" WHERE product_id IN (SELECT id FROM "Product" WHERE sku LIKE 'R01R02-%')`);
    await q(`DELETE FROM "Product" WHERE sku LIKE 'R01R02-%'`);
    await q(`DELETE FROM "Warehouse" WHERE code LIKE 'R01R02%'`);
    await q(`DELETE FROM "Customer" WHERE name LIKE 'R01R02%'`);
    await q(`DELETE FROM "User" WHERE email LIKE 'r01r02-%@test.local'`);
  }

  async function fixtures(tag: string) {
    const actor = (await q(`INSERT INTO "User" (name,email,password,role) VALUES ($1,$2,'x','SUPER_ADMIN') RETURNING id`, [`Actor ${tag}`, `r01r02-${tag}@test.local`])).rows[0].id as string;
    const wh = (await q(`INSERT INTO "Warehouse" (name,code) VALUES ($1,$2) RETURNING id`, [`WH ${tag}`, `R01R02${tag}`])).rows[0].id as string;
    const whOther = (await q(`INSERT INTO "Warehouse" (name,code) VALUES ($1,$2) RETURNING id`, [`WH Other ${tag}`, `R01R02O${tag}`])).rows[0].id as string;
    const cust = (await q(`INSERT INTO "Customer" (name,is_active,outstanding_balance) VALUES ($1,true,0) RETURNING id`, [`R01R02 Cust ${tag}`])).rows[0].id as string;
    const unit = (await q(`SELECT id FROM "Unit" LIMIT 1`)).rows[0]?.id;
    const cat = (await q(`SELECT id FROM "Category" LIMIT 1`)).rows[0]?.id;
    const brand = (await q(`SELECT id FROM "Brand" LIMIT 1`)).rows[0]?.id;
    let unitId = unit, catId = cat, brandId = brand;
    if (!unitId) unitId = (await q(`INSERT INTO "Unit" (name,symbol,conversion_factor) VALUES ('Pcs','pcs',1) RETURNING id`)).rows[0].id;
    if (!catId) catId = (await q(`INSERT INTO "Category" (name) VALUES ('R01R02Cat') RETURNING id`)).rows[0].id;
    if (!brandId) brandId = (await q(`INSERT INTO "Brand" (name) VALUES ('R01R02Brand') RETURNING id`)).rows[0].id;
    const prod = (await q(`INSERT INTO "Product" (sku,name,category_id,brand_id,unit_id,purchase_price,selling_price,is_active,minimum_stock) VALUES ($1,$2,$3,$4,$5,10,20,true,0) RETURNING id`, [`R01R02-${tag}-P`, `Prod ${tag}`, catId, brandId, unitId])).rows[0].id as string;
    const prodOther = (await q(`INSERT INTO "Product" (sku,name,category_id,brand_id,unit_id,purchase_price,selling_price,is_active,minimum_stock) VALUES ($1,$2,$3,$4,$5,10,20,true,0) RETURNING id`, [`R01R02-${tag}-Q`, `ProdQ ${tag}`, catId, brandId, unitId])).rows[0].id as string;
    const so = (await q(`INSERT INTO "SalesOrder" (sale_number, customer_id, customer_name, warehouse_id, status, total_amount, discount, tax, grand_total, paid_amount, due_amount, payment_status) VALUES ($1,$2,$3,$4,'Confirmed',100,0,0,100,100,0,'Paid') RETURNING id`, [`R01R02-SO-${tag}`, cust, `R01R02 Cust ${tag}`, wh])).rows[0].id as string;
    await q(`INSERT INTO "SalesOrderItem" (sale_id,product_id,quantity,unit_price,discount,tax,total_amount) VALUES ($1,$2,10,20,0,0,200)`, [so, prod]);
    return { actor, wh, whOther, cust, prod, prodOther, so };
  }

  async function balance(wh: string, prod: string) {
    const r = await q(`SELECT total_stock, available_stock, damaged_stock FROM "StockBalance" WHERE warehouse_id=$1 AND product_id=$2`, [wh, prod]);
    if (r.rows.length === 0) return null;
    return { total: Number(r.rows[0].total_stock ?? 0), available: Number(r.rows[0].available_stock ?? 0), damaged: Number(r.rows[0].damaged_stock ?? 0) };
  }
  async function countMovements(refId: string, refType: string) {
    const r = await q(`SELECT COUNT(*)::int AS c FROM "StockMovement" WHERE reference_id=$1 AND reference_type=$2`, [refId, refType]);
    return r.rows[0].c as number;
  }
  async function countAudit(entityId: string, action: string) {
    const r = await q(`SELECT COUNT(*)::int AS c FROM "AuditLog" WHERE entity_type='SalesReturn' AND entity_id=$1 AND action=$2`, [entityId, action]);
    return r.rows[0].c as number;
  }

  async function createPostedDamagedReturn(tag: string, fx: any, opts?: { missingBalance?: boolean; qty?: number }) {
    const qty = opts?.qty ?? 2;
    if (!opts?.missingBalance) {
      await q(`INSERT INTO "StockBalance" (warehouse_id,product_id,total_stock,available_stock,damaged_stock,expired_stock,last_updated) VALUES ($1,$2,10,10,0,0,NOW()) ON CONFLICT (product_id,warehouse_id) DO UPDATE SET total_stock=10,available_stock=10,damaged_stock=0,expired_stock=0,last_updated=NOW()`, [fx.wh, fx.prod]);
    } else {
      await q(`DELETE FROM "StockBalance" WHERE warehouse_id=$1 AND product_id=$2`, [fx.wh, fx.prod]);
    }
    const sr = await salesReturnService.create({ saleId: fx.so, customerId: fx.cust, warehouseId: fx.wh, reason: 'damaged', notes: tag, returnNumber: `R01R02-${tag}` }, [{ productId: fx.prod, quantity: qty, unitPrice: 20, condition: 'damaged' }], fx.actor);
    await salesReturnService.update(sr.id, { status: 'Approved' }, undefined, fx.actor);
    await salesReturnService.update(sr.id, { status: 'Posted' }, undefined, fx.actor);
    return sr.id as string;
  }

  try {
    await cleanup();

    // Case 1: POST with existing StockBalance row
    {
      const fx = await fixtures('c1');
      await q(`INSERT INTO "StockBalance" (warehouse_id,product_id,total_stock,available_stock,damaged_stock,expired_stock,last_updated) VALUES ($1,$2,10,10,1,0,NOW())`, [fx.wh, fx.prod]);
      await q(`INSERT INTO "StockBalance" (warehouse_id,product_id,total_stock,available_stock,damaged_stock,expired_stock,last_updated) VALUES ($1,$2,5,5,0,0,NOW())`, [fx.whOther, fx.prodOther]);
      const sr = await salesReturnService.create({ saleId: fx.so, customerId: fx.cust, warehouseId: fx.wh, reason: 'damaged', returnNumber: 'R01R02-C1' }, [{ productId: fx.prod, quantity: 2, unitPrice: 20, condition: 'damaged' }], fx.actor);
      await salesReturnService.update(sr.id, { status: 'Approved' }, undefined, fx.actor);
      await salesReturnService.update(sr.id, { status: 'Posted' }, undefined, fx.actor);
      const b = await balance(fx.wh, fx.prod);
      const other = await balance(fx.whOther, fx.prodOther);
      assert('R-01 C1 POST existing StockBalance row updates damaged_stock', b?.damaged === 3 && b?.total === 10, JSON.stringify(b));
      assert('R-01 C1 unrelated warehouse/product unchanged', other?.damaged === 0 && other?.total === 5, JSON.stringify(other));
      assert('R-01 C1 StockMovement recorded', (await countMovements(sr.id, 'SALES_RETURN_DAMAGED')) === 1);
      assert('R-01 C1 AuditLog POST recorded', (await countAudit(sr.id, 'POST')) === 1);
    }

    // Case 2: POST when StockBalance row missing
    {
      const fx = await fixtures('c2');
      await q(`DELETE FROM "StockBalance" WHERE warehouse_id=$1 AND product_id=$2`, [fx.wh, fx.prod]);
      const sr = await salesReturnService.create({ saleId: fx.so, customerId: fx.cust, warehouseId: fx.wh, reason: 'damaged', returnNumber: 'R01R02-C2' }, [{ productId: fx.prod, quantity: 2, unitPrice: 20, condition: 'damaged' }], fx.actor);
      await salesReturnService.update(sr.id, { status: 'Approved' }, undefined, fx.actor);
      await salesReturnService.update(sr.id, { status: 'Posted' }, undefined, fx.actor);
      const b = await balance(fx.wh, fx.prod);
      assert('R-01 C2 POST missing StockBalance row creates/updates correctly', b?.damaged === 2 && b?.total === 0, JSON.stringify(b));
      assert('R-01 C2 movement recorded', (await countMovements(sr.id, 'SALES_RETURN_DAMAGED')) === 1);
    }

    // Case 3: POST when stock update fails -> rollback
    {
      const fx = await fixtures('c3');
      await q(`INSERT INTO "StockBalance" (warehouse_id,product_id,total_stock,available_stock,damaged_stock,expired_stock,last_updated) VALUES ($1,$2,10,10,0,0,NOW())`, [fx.wh, fx.prod]);
      await q(`CREATE OR REPLACE FUNCTION fail_damaged_update_test() RETURNS trigger AS $$ BEGIN IF TG_OP='UPDATE' AND NEW.damaged_stock IS DISTINCT FROM OLD.damaged_stock AND NEW.product_id = '${fx.prod}'::uuid THEN RAISE EXCEPTION 'forced damaged update failure'; END IF; RETURN NEW; END; $$ LANGUAGE plpgsql;`);
      await q(`DROP TRIGGER IF EXISTS trg_fail_damaged_update ON "StockBalance"`);
      await q(`CREATE TRIGGER trg_fail_damaged_update BEFORE UPDATE ON "StockBalance" FOR EACH ROW EXECUTE FUNCTION fail_damaged_update_test()`);
      const sr = await salesReturnService.create({ saleId: fx.so, customerId: fx.cust, warehouseId: fx.wh, reason: 'damaged', returnNumber: 'R01R02-C3' }, [{ productId: fx.prod, quantity: 2, unitPrice: 20, condition: 'damaged' }], fx.actor);
      await salesReturnService.update(sr.id, { status: 'Approved' }, undefined, fx.actor);
      let threw = false;
      try { await salesReturnService.update(sr.id, { status: 'Posted' }, undefined, fx.actor); } catch (e: any) { threw = true; }
      await q(`DROP TRIGGER IF EXISTS trg_fail_damaged_update ON "StockBalance"`);
      await q(`DROP FUNCTION IF EXISTS fail_damaged_update_test()`);
      const b = await balance(fx.wh, fx.prod);
      const status = (await q(`SELECT status FROM "SalesReturn" WHERE id=$1`, [sr.id])).rows[0]?.status;
      assert('R-01 C3 POST failed update throws', threw === true);
      assert('R-01 C3 status rolled back (not Posted)', status === 'Approved', status);
      assert('R-01 C3 damaged_stock unchanged', b?.damaged === 0, JSON.stringify(b));
      assert('R-01 C3 no StockMovement recorded', (await countMovements(sr.id, 'SALES_RETURN_DAMAGED')) === 0);
      assert('R-01 C3 no POST audit recorded', (await countAudit(sr.id, 'POST')) === 0);
    }

    // Case 4: CANCEL with existing StockBalance row
    {
      const fx = await fixtures('c4');
      const srId = await createPostedDamagedReturn('C4', fx, { qty: 2 });
      await q(`INSERT INTO "StockBalance" (warehouse_id,product_id,total_stock,available_stock,damaged_stock,expired_stock,last_updated) VALUES ($1,$2,5,5,0,0,NOW()) ON CONFLICT (product_id,warehouse_id) DO NOTHING`, [fx.whOther, fx.prodOther]);
      const beforeOther = await balance(fx.whOther, fx.prodOther);
      await salesReturnService.update(srId, { status: 'Cancelled' }, undefined, fx.actor);
      const b = await balance(fx.wh, fx.prod);
      const other = await balance(fx.whOther, fx.prodOther);
      const status = (await q(`SELECT status FROM "SalesReturn" WHERE id=$1`, [srId])).rows[0]?.status;
      assert('R-02 C4 CANCEL existing StockBalance row reverses damaged_stock', b?.damaged === 0, JSON.stringify(b));
      assert('R-02 C4 status Cancelled', status === 'Cancelled', status);
      assert('R-02 C4 unrelated balance unchanged', JSON.stringify(other) === JSON.stringify(beforeOther), JSON.stringify({ beforeOther, other }));
      assert('R-02 C4 cancel movement recorded', (await countMovements(srId, 'SALES_RETURN_DAMAGED_CANCEL')) === 1);
      assert('R-02 C4 cancel audit recorded', (await countAudit(srId, 'CANCEL')) === 1);
    }

    // Case 5: CANCEL when StockBalance row missing
    {
      const fx = await fixtures('c5');
      const srId = await createPostedDamagedReturn('C5', fx, { qty: 2 });
      await q(`DELETE FROM "StockBalance" WHERE warehouse_id=$1 AND product_id=$2`, [fx.wh, fx.prod]);
      let threw = false;
      try { await salesReturnService.update(srId, { status: 'Cancelled' }, undefined, fx.actor); } catch { threw = true; }
      const status = (await q(`SELECT status FROM "SalesReturn" WHERE id=$1`, [srId])).rows[0]?.status;
      assert('R-02 C5 CANCEL missing StockBalance row throws', threw === true);
      assert('R-02 C5 status remains Posted on failure', status === 'Posted', status);
      assert('R-02 C5 no cancel movement recorded', (await countMovements(srId, 'SALES_RETURN_DAMAGED_CANCEL')) === 0);
      assert('R-02 C5 no CANCEL audit recorded', (await countAudit(srId, 'CANCEL')) === 0);
    }

    // Case 6: CANCEL when stock reversal fails
    {
      const fx = await fixtures('c6');
      const srId = await createPostedDamagedReturn('C6', fx, { qty: 2 });
      await q(`CREATE OR REPLACE FUNCTION fail_damaged_update_test() RETURNS trigger AS $$ BEGIN IF TG_OP='UPDATE' AND NEW.damaged_stock IS DISTINCT FROM OLD.damaged_stock AND NEW.product_id = '${fx.prod}'::uuid THEN RAISE EXCEPTION 'forced damaged reversal failure'; END IF; RETURN NEW; END; $$ LANGUAGE plpgsql;`);
      await q(`DROP TRIGGER IF EXISTS trg_fail_damaged_update ON "StockBalance"`);
      await q(`CREATE TRIGGER trg_fail_damaged_update BEFORE UPDATE ON "StockBalance" FOR EACH ROW EXECUTE FUNCTION fail_damaged_update_test()`);
      let threw = false;
      try { await salesReturnService.update(srId, { status: 'Cancelled' }, undefined, fx.actor); } catch { threw = true; }
      await q(`DROP TRIGGER IF EXISTS trg_fail_damaged_update ON "StockBalance"`);
      await q(`DROP FUNCTION IF EXISTS fail_damaged_update_test()`);
      const b = await balance(fx.wh, fx.prod);
      const status = (await q(`SELECT status FROM "SalesReturn" WHERE id=$1`, [srId])).rows[0]?.status;
      assert('R-02 C6 CANCEL reversal failure throws', threw === true);
      assert('R-02 C6 status remains Posted', status === 'Posted', status);
      assert('R-02 C6 damaged_stock unchanged', b?.damaged === 2, JSON.stringify(b));
      assert('R-02 C6 no cancel movement recorded', (await countMovements(srId, 'SALES_RETURN_DAMAGED_CANCEL')) === 0);
      assert('R-02 C6 no CANCEL audit recorded', (await countAudit(srId, 'CANCEL')) === 0);
    }

    // Case 7: repeated/invalid lifecycle transitions do not corrupt stock
    {
      const fx = await fixtures('c7');
      const srId = await createPostedDamagedReturn('C7', fx, { qty: 2 });
      let threw = false;
      try { await salesReturnService.update(srId, { status: 'Posted' }, undefined, fx.actor); } catch { threw = true; }
      const b1 = await balance(fx.wh, fx.prod);
      assert('R-01/R-02 C7 duplicate post rejected', threw === true);
      assert('R-01/R-02 C7 damaged_stock unchanged after duplicate post', b1?.damaged === 2, JSON.stringify(b1));
      await salesReturnService.update(srId, { status: 'Cancelled' }, undefined, fx.actor);
      let threw2 = false;
      try { await salesReturnService.update(srId, { status: 'Cancelled' }, undefined, fx.actor); } catch { threw2 = true; }
      const b2 = await balance(fx.wh, fx.prod);
      assert('R-01/R-02 C7 duplicate cancel rejected', threw2 === true);
      assert('R-01/R-02 C7 damaged_stock unchanged after duplicate cancel', b2?.damaged === 0, JSON.stringify(b2));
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