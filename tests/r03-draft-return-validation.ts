import fs from "fs";
import path from "path";
import { Pool } from "pg";

const dbName = fs.readFileSync(path.join(process.cwd(), "_tmp_r03_db.txt"), "utf8").trim();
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
  const { purchaseReturnService, salesReturnService } = svc as any;
  const pool = new Pool({ connectionString: testConn });
  const q = (text: string, params?: any[]) => pool.query(text, params);

  async function cleanup() {
    await q(`DELETE FROM "StockMovement" WHERE reference_type IN ('PURCHASE_RETURN','PURCHASE_RETURN_CANCEL','SALES_RETURN','SALES_RETURN_DAMAGED','SALES_RETURN_CANCEL','SALES_RETURN_DAMAGED_CANCEL') AND reference_id IN (SELECT id FROM "PurchaseReturn" WHERE return_number LIKE 'R03-%' UNION SELECT id FROM "SalesReturn" WHERE return_number LIKE 'R03-%')`);
    await q(`DELETE FROM "AuditLog" WHERE entity_type IN ('PurchaseReturn','SalesReturn') AND (details::text LIKE '%R03-%' OR entity_id IN (SELECT id FROM "PurchaseReturn" WHERE return_number LIKE 'R03-%' UNION SELECT id FROM "SalesReturn" WHERE return_number LIKE 'R03-%'))`);
    await q(`DELETE FROM "PurchaseReturnItem" WHERE return_id IN (SELECT id FROM "PurchaseReturn" WHERE return_number LIKE 'R03-%')`);
    await q(`DELETE FROM "PurchaseReturn" WHERE return_number LIKE 'R03-%'`);
    await q(`DELETE FROM "SalesReturnItem" WHERE return_id IN (SELECT id FROM "SalesReturn" WHERE return_number LIKE 'R03-%')`);
    await q(`DELETE FROM "SalesReturn" WHERE return_number LIKE 'R03-%'`);
    await q(`DELETE FROM "GoodsReceivedItem" WHERE grn_id IN (SELECT id FROM "GoodsReceivedNote" WHERE grn_number LIKE 'R03-%')`);
    await q(`DELETE FROM "GoodsReceivedNote" WHERE grn_number LIKE 'R03-%'`);
    await q(`DELETE FROM "PurchaseItem" WHERE purchase_order_id IN (SELECT id FROM "PurchaseOrder" WHERE po_number LIKE 'R03-%')`);
    await q(`DELETE FROM "PurchaseOrder" WHERE po_number LIKE 'R03-%'`);
    await q(`DELETE FROM "SalesOrderItem" WHERE sale_id IN (SELECT id FROM "SalesOrder" WHERE sale_number LIKE 'R03-%')`);
    await q(`DELETE FROM "SalesOrderPayment" WHERE sale_id IN (SELECT id FROM "SalesOrder" WHERE sale_number LIKE 'R03-%')`);
    await q(`DELETE FROM "SalesOrder" WHERE sale_number LIKE 'R03-%'`);
    await q(`DELETE FROM "StockBalance" WHERE product_id IN (SELECT id FROM "Product" WHERE sku LIKE 'R03-%')`);
    await q(`DELETE FROM "Product" WHERE sku LIKE 'R03-%'`);
    await q(`DELETE FROM "Warehouse" WHERE code LIKE 'R03%'`);
    await q(`DELETE FROM "Supplier" WHERE name LIKE 'R03 %'`);
    await q(`DELETE FROM "Customer" WHERE name LIKE 'R03 %'`);
    await q(`DELETE FROM "User" WHERE email LIKE 'r03-%@test.local'`);
  }

  async function base(tag: string) {
    const actor = (await q(`INSERT INTO "User" (name,email,password,role) VALUES ($1,$2,'x','SUPER_ADMIN') RETURNING id`, [`R03 ${tag}`, `r03-${tag}@test.local`])).rows[0].id as string;
    let unitId = (await q(`SELECT id FROM "Unit" LIMIT 1`)).rows[0]?.id;
    let catId = (await q(`SELECT id FROM "Category" LIMIT 1`)).rows[0]?.id;
    let brandId = (await q(`SELECT id FROM "Brand" LIMIT 1`)).rows[0]?.id;
    if (!unitId) unitId = (await q(`INSERT INTO "Unit" (name,symbol,conversion_factor) VALUES ('U','u',1) RETURNING id`)).rows[0].id;
    if (!catId) catId = (await q(`INSERT INTO "Category" (name) VALUES ('R03Cat') RETURNING id`)).rows[0].id;
    if (!brandId) brandId = (await q(`INSERT INTO "Brand" (name) VALUES ('R03Brand') RETURNING id`)).rows[0].id;
    const wh = (await q(`INSERT INTO "Warehouse" (name,code) VALUES ($1,$2) RETURNING id`, [`R03 WH ${tag}`, `R03${tag}`])).rows[0].id as string;
    const sup = (await q(`INSERT INTO "Supplier" (name,is_active) VALUES ($1,true) RETURNING id`, [`R03 Sup ${tag}`])).rows[0].id as string;
    const cust = (await q(`INSERT INTO "Customer" (name,is_active,outstanding_balance) VALUES ($1,true,0) RETURNING id`, [`R03 Cust ${tag}`])).rows[0].id as string;
    const p1 = (await q(`INSERT INTO "Product" (sku,name,category_id,brand_id,unit_id,purchase_price,selling_price,is_active,minimum_stock) VALUES ($1,$2,$3,$4,$5,10,20,true,0) RETURNING id`, [`R03-${tag}-P1`, `R03 P1 ${tag}`, catId, brandId, unitId])).rows[0].id as string;
    const p2 = (await q(`INSERT INTO "Product" (sku,name,category_id,brand_id,unit_id,purchase_price,selling_price,is_active,minimum_stock) VALUES ($1,$2,$3,$4,$5,10,20,true,0) RETURNING id`, [`R03-${tag}-P2`, `R03 P2 ${tag}`, catId, brandId, unitId])).rows[0].id as string;
    const pOther = (await q(`INSERT INTO "Product" (sku,name,category_id,brand_id,unit_id,purchase_price,selling_price,is_active,minimum_stock) VALUES ($1,$2,$3,$4,$5,10,20,true,0) RETURNING id`, [`R03-${tag}-PX`, `R03 PX ${tag}`, catId, brandId, unitId])).rows[0].id as string;
    return { actor, wh, sup, cust, p1, p2, pOther };
  }

  async function prFixtures(tag: string) {
    const fx = await base(tag);
    const po = (await q(`INSERT INTO "PurchaseOrder" (po_number,supplier_id,status,total_amount,discount,tax,shipping_cost,grand_total,receiving_status) VALUES ($1,$2,'Approved',100,0,0,0,100,'Pending') RETURNING id`, [`R03-PO-${tag}`, fx.sup])).rows[0].id as string;
    await q(`INSERT INTO "PurchaseItem" (purchase_order_id,product_id,quantity,unit_price,discount,tax,total_amount,received_quantity,accepted_quantity) VALUES ($1,$2,10,10,0,0,100,10,10)`, [po, fx.p1]);
    await q(`INSERT INTO "PurchaseItem" (purchase_order_id,product_id,quantity,unit_price,discount,tax,total_amount,received_quantity,accepted_quantity) VALUES ($1,$2,5,10,0,0,50,5,5)`, [po, fx.p2]);
    return { ...fx, po };
  }

  async function srFixtures(tag: string) {
    const fx = await base(tag);
    const so = (await q(`INSERT INTO "SalesOrder" (sale_number,customer_id,customer_name,warehouse_id,status,total_amount,discount,tax,grand_total,paid_amount,due_amount,payment_status) VALUES ($1,$2,$3,$4,'Confirmed',100,0,0,100,100,0,'Paid') RETURNING id`, [`R03-SO-${tag}`, fx.cust, `R03 Cust ${tag}`, fx.wh])).rows[0].id as string;
    await q(`INSERT INTO "SalesOrderItem" (sale_id,product_id,quantity,unit_price,discount,tax,total_amount) VALUES ($1,$2,10,20,0,0,200)`, [so, fx.p1]);
    await q(`INSERT INTO "SalesOrderItem" (sale_id,product_id,quantity,unit_price,discount,tax,total_amount) VALUES ($1,$2,5,20,0,0,100)`, [so, fx.p2]);
    return { ...fx, so };
  }

  async function expectFail(name: string, fn: () => Promise<any>) {
    let threw = false;
    try { await fn(); } catch (e: any) { threw = true; }
    assert(name, threw);
  }

  async function prItems(id: string) {
    const r = await q(`SELECT product_id, quantity, unit_price FROM "PurchaseReturnItem" WHERE return_id=$1 ORDER BY product_id, quantity`, [id]);
    return r.rows.map(x => ({ productId: x.product_id, quantity: Number(x.quantity), unitPrice: Number(x.unit_price) }));
  }
  async function srItems(id: string) {
    const r = await q(`SELECT product_id, quantity, unit_price, condition FROM "SalesReturnItem" WHERE return_id=$1 ORDER BY product_id, quantity`, [id]);
    return r.rows.map(x => ({ productId: x.product_id, quantity: Number(x.quantity), unitPrice: Number(x.unit_price), condition: x.condition }));
  }

  try {
    await cleanup();

    // ===== Purchase Return R-03 =====
    {
      const fx = await prFixtures('P1');
      const pr = await purchaseReturnService.create({ purchaseId: fx.po, supplierId: fx.sup, warehouseId: fx.wh, reason: 'r', returnNumber: 'R03-PR-BASE' }, [{ productId: fx.p1, quantity: 2, unitPrice: 10 }], fx.actor);
      // Valid draft edit
      const updated = await purchaseReturnService.update(pr.id, { reason: 'r2' }, [{ productId: fx.p1, quantity: 3, unitPrice: 10 }], fx.actor);
      assert('PR valid draft edit succeeds', Number(updated.items[0].quantity) === 3);
      const before = await prItems(pr.id);
      // Zero quantity
      await expectFail('PR zero quantity rejected', () => purchaseReturnService.update(pr.id, {}, [{ productId: fx.p1, quantity: 0, unitPrice: 10 }], fx.actor));
      assert('PR zero quantity no change', JSON.stringify(await prItems(pr.id)) === JSON.stringify(before));
      // Negative quantity
      await expectFail('PR negative quantity rejected', () => purchaseReturnService.update(pr.id, {}, [{ productId: fx.p1, quantity: -1, unitPrice: 10 }], fx.actor));
      assert('PR negative quantity no change', JSON.stringify(await prItems(pr.id)) === JSON.stringify(before));
      // Exceed eligible
      await expectFail('PR quantity exceeding eligible rejected', () => purchaseReturnService.update(pr.id, {}, [{ productId: fx.p1, quantity: 11, unitPrice: 10 }], fx.actor));
      assert('PR exceeding no change', JSON.stringify(await prItems(pr.id)) === JSON.stringify(before));
      // Nonexistent product
      await expectFail('PR nonexistent product rejected', () => purchaseReturnService.update(pr.id, {}, [{ productId: '00000000-0000-0000-0000-000000000099', quantity: 1, unitPrice: 10 }], fx.actor));
      assert('PR nonexistent product no change', JSON.stringify(await prItems(pr.id)) === JSON.stringify(before));
      // Product unrelated to original transaction
      await expectFail('PR unrelated product rejected', () => purchaseReturnService.update(pr.id, {}, [{ productId: fx.pOther, quantity: 1, unitPrice: 10 }], fx.actor));
      assert('PR unrelated product no change', JSON.stringify(await prItems(pr.id)) === JSON.stringify(before));
      // Multiple return lines
      const multi = await purchaseReturnService.update(pr.id, {}, [{ productId: fx.p1, quantity: 2, unitPrice: 10 }, { productId: fx.p2, quantity: 1, unitPrice: 10 }], fx.actor);
      assert('PR multiple lines accepted', multi.items.length === 2);
      // Duplicate product lines
      const dupBefore = await prItems(pr.id);
      await expectFail('PR duplicate product lines exceeding cap rejected', () => purchaseReturnService.update(pr.id, {}, [{ productId: fx.p1, quantity: 6, unitPrice: 10 }, { productId: fx.p1, quantity: 5, unitPrice: 10 }], fx.actor));
      assert('PR duplicate lines failure no change', JSON.stringify(await prItems(pr.id)) === JSON.stringify(dupBefore));
      const dupOk = await purchaseReturnService.update(pr.id, {}, [{ productId: fx.p1, quantity: 4, unitPrice: 10 }, { productId: fx.p1, quantity: 4, unitPrice: 10 }], fx.actor);
      const dupRows = dupOk.items.filter((i: any) => i.productId === fx.p1);
      const dupSum = dupRows.reduce((s: number, i: any) => s + Number(i.quantity), 0);
      assert('PR duplicate product lines within cap accepted (aggregate)', dupSum === 8);
    }

    // PR existing eligible returns and draft self-exclusion
    {
      const fx = await prFixtures('P2');
      const prA = await purchaseReturnService.create({ purchaseId: fx.po, supplierId: fx.sup, warehouseId: fx.wh, reason: 'r', returnNumber: 'R03-PR-A' }, [{ productId: fx.p1, quantity: 4, unitPrice: 10 }], fx.actor);
      const prB = await purchaseReturnService.create({ purchaseId: fx.po, supplierId: fx.sup, warehouseId: fx.wh, reason: 'r', returnNumber: 'R03-PR-B' }, [{ productId: fx.p1, quantity: 4, unitPrice: 10 }], fx.actor);
      // prA is Draft, counts in eligibility for prB? Yes, non-cancelled. received 10, A=4 => remaining 6, B has 4, can edit B to 6 but not 7
      await expectFail('PR edit respects existing other draft returns', () => purchaseReturnService.update(prB.id, {}, [{ productId: fx.p1, quantity: 7, unitPrice: 10 }], fx.actor));
      const ok = await purchaseReturnService.update(prB.id, {}, [{ productId: fx.p1, quantity: 6, unitPrice: 10 }], fx.actor);
      assert('PR edit within remaining eligible after other draft succeeds', Number(ok.items[0].quantity) === 6);
      // Self-exclusion: editing prB itself should exclude its old qty (6) and allow up to 6 again (10 - 4 from A = 6)
      const self = await purchaseReturnService.update(prB.id, {}, [{ productId: fx.p1, quantity: 6, unitPrice: 10 }], fx.actor);
      assert('PR draft self-excluded from own eligibility', Number(self.items[0].quantity) === 6);
      await expectFail('PR draft self-exclusion still respects other returns', () => purchaseReturnService.update(prB.id, {}, [{ productId: fx.p1, quantity: 7, unitPrice: 10 }], fx.actor));
    }

    // ===== Sales Return R-03 =====
    {
      const fx = await srFixtures('S1');
      const sr = await salesReturnService.create({ saleId: fx.so, customerId: fx.cust, warehouseId: fx.wh, reason: 'r', returnNumber: 'R03-SR-BASE' }, [{ productId: fx.p1, quantity: 2, unitPrice: 20, condition: 'resellable' }], fx.actor);
      const updated = await salesReturnService.update(sr.id, { reason: 'r2' }, [{ productId: fx.p1, quantity: 3, unitPrice: 20, condition: 'resellable' }], fx.actor);
      assert('SR valid draft edit succeeds', Number(updated.items[0].quantity) === 3);
      const before = await srItems(sr.id);
      await expectFail('SR zero quantity rejected', () => salesReturnService.update(sr.id, {}, [{ productId: fx.p1, quantity: 0, unitPrice: 20, condition: 'resellable' }], fx.actor));
      assert('SR zero quantity no change', JSON.stringify(await srItems(sr.id)) === JSON.stringify(before));
      await expectFail('SR negative quantity rejected', () => salesReturnService.update(sr.id, {}, [{ productId: fx.p1, quantity: -1, unitPrice: 20, condition: 'resellable' }], fx.actor));
      assert('SR negative quantity no change', JSON.stringify(await srItems(sr.id)) === JSON.stringify(before));
      await expectFail('SR quantity exceeding eligible rejected', () => salesReturnService.update(sr.id, {}, [{ productId: fx.p1, quantity: 11, unitPrice: 20, condition: 'resellable' }], fx.actor));
      assert('SR exceeding no change', JSON.stringify(await srItems(sr.id)) === JSON.stringify(before));
      await expectFail('SR nonexistent product rejected', () => salesReturnService.update(sr.id, {}, [{ productId: '00000000-0000-0000-0000-000000000099', quantity: 1, unitPrice: 20, condition: 'resellable' }], fx.actor));
      assert('SR nonexistent product no change', JSON.stringify(await srItems(sr.id)) === JSON.stringify(before));
      await expectFail('SR unrelated product rejected', () => salesReturnService.update(sr.id, {}, [{ productId: fx.pOther, quantity: 1, unitPrice: 20, condition: 'resellable' }], fx.actor));
      assert('SR unrelated product no change', JSON.stringify(await srItems(sr.id)) === JSON.stringify(before));
      const multi = await salesReturnService.update(sr.id, {}, [{ productId: fx.p1, quantity: 2, unitPrice: 20, condition: 'resellable' }, { productId: fx.p2, quantity: 1, unitPrice: 20, condition: 'damaged' }], fx.actor);
      assert('SR multiple lines accepted', multi.items.length === 2);
      const dupBefore = await srItems(sr.id);
      await expectFail('SR duplicate product lines exceeding cap rejected', () => salesReturnService.update(sr.id, {}, [{ productId: fx.p1, quantity: 6, unitPrice: 20, condition: 'resellable' }, { productId: fx.p1, quantity: 5, unitPrice: 20, condition: 'damaged' }], fx.actor));
      assert('SR duplicate lines failure no change', JSON.stringify(await srItems(sr.id)) === JSON.stringify(dupBefore));
      const dupOk = await salesReturnService.update(sr.id, {}, [{ productId: fx.p1, quantity: 4, unitPrice: 20, condition: 'resellable' }, { productId: fx.p1, quantity: 4, unitPrice: 20, condition: 'damaged' }], fx.actor);
      const dupSum = dupOk.items.filter((i: any) => i.productId === fx.p1).reduce((s: number, i: any) => s + Number(i.quantity), 0);
      assert('SR duplicate product lines within cap accepted (aggregate)', dupSum === 8);
    }

    // SR existing eligible returns and draft self-exclusion
    {
      const fx = await srFixtures('S2');
      await salesReturnService.create({ saleId: fx.so, customerId: fx.cust, warehouseId: fx.wh, reason: 'r', returnNumber: 'R03-SR-A' }, [{ productId: fx.p1, quantity: 4, unitPrice: 20, condition: 'resellable' }], fx.actor);
      const srB = await salesReturnService.create({ saleId: fx.so, customerId: fx.cust, warehouseId: fx.wh, reason: 'r', returnNumber: 'R03-SR-B' }, [{ productId: fx.p1, quantity: 4, unitPrice: 20, condition: 'resellable' }], fx.actor);
      await expectFail('SR edit respects existing other draft returns', () => salesReturnService.update(srB.id, {}, [{ productId: fx.p1, quantity: 7, unitPrice: 20, condition: 'resellable' }], fx.actor));
      const ok = await salesReturnService.update(srB.id, {}, [{ productId: fx.p1, quantity: 6, unitPrice: 20, condition: 'resellable' }], fx.actor);
      assert('SR edit within remaining eligible after other draft succeeds', Number(ok.items[0].quantity) === 6);
      const self = await salesReturnService.update(srB.id, {}, [{ productId: fx.p1, quantity: 6, unitPrice: 20, condition: 'resellable' }], fx.actor);
      assert('SR draft self-excluded from own eligibility', Number(self.items[0].quantity) === 6);
      await expectFail('SR draft self-exclusion still respects other returns', () => salesReturnService.update(srB.id, {}, [{ productId: fx.p1, quantity: 7, unitPrice: 20, condition: 'resellable' }], fx.actor));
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