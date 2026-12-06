/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Product Bulk Import (Phase 1C) isolated lifecycle integration test.
 *
 * Run:
 *   DATABASE_URL=<localhost ims_stock_audit_test> npx tsx tests/product-bulk-import-lifecycle.test.ts
 *
 * Safety:
 * - Verifies current_database() is ims_stock_audit_test before any DB operation.
 * - Uses only test-owned fixture records (unique prefix) and cleans them up.
 * - Does not truncate existing tables.
 */
import crypto from "node:crypto";
import { Pool } from "pg";

const TEST_DB = "ims_stock_audit_test";
const RUN_ID = `bulk_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;
const SKU_PREFIX = `BULKTEST_${RUN_ID}_`;

function mustEnv(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`${name} is required`);
  return v;
}

function safeDbTargetLabel(dbUrl: string): string {
  const u = new URL(dbUrl);
  return `host=${u.hostname} port=${u.port || "(default)"} db=${u.pathname.replace(/^\//, "")}`;
}

async function main() {
  const dbUrl = mustEnv("DATABASE_URL");
  const target = new URL(dbUrl);
  const host = target.hostname;
  const dbName = target.pathname.replace(/^\//, "");
  console.log(`Target (redacted): ${safeDbTargetLabel(dbUrl)}`);
  if (!["localhost", "127.0.0.1"].includes(host)) {
    throw new Error(`Refusing to run: host is not localhost/127.0.0.1 (${host})`);
  }
  if (dbName !== TEST_DB) {
    throw new Error(`Refusing to run: expected ${TEST_DB}, got ${dbName}`);
  }

  const pool = new Pool({ connectionString: dbUrl });
  const results: Array<{ name: string; pass: boolean; detail?: string }> = [];
  const record = (name: string, pass: boolean, detail?: string) => {
    results.push({ name, pass, detail });
    console.log(`${pass ? "PASS" : "FAIL"}  ${name}${detail ? ` - ${detail}` : ""}`);
  };

  const cleanup: { batchIds: string[]; productIds: string[]; warehouseIds: string[]; unitIds: string[]; categoryIds: string[]; brandIds: string[]; userIds: string[] } = {
    batchIds: [],
    productIds: [],
    warehouseIds: [],
    unitIds: [],
    categoryIds: [],
    brandIds: [],
    userIds: [],
  };

  try {
    const dbCheck = await pool.query("SELECT current_database() AS db");
    const actualDb = String(dbCheck.rows[0]?.db ?? "");
    console.log(`CURRENT_DATABASE: ${actualDb}`);
    if (actualDb !== TEST_DB) {
      throw new Error(`Refusing to run: connected to ${actualDb} (expected ${TEST_DB})`);
    }

    // Import service after env/target verification (service creates its own pool at import time).
    const dbMod = await import("../services/database.service");
    const productBulkImportService = dbMod.productBulkImportService as any;
    if (!productBulkImportService?.createPreview || !productBulkImportService?.confirmImport) {
      throw new Error("productBulkImportService.createPreview/confirmImport not available");
    }

    // Schema readiness guard (no migrations).
    const schema = await pool.query(
      `SELECT table_name FROM information_schema.tables
       WHERE table_schema='public' AND table_name IN ('ProductBulkImportBatch','ProductBulkImportRow')
       ORDER BY table_name`
    );
    const tables = schema.rows.map((r: any) => String(r.table_name));
    if (!tables.includes("ProductBulkImportBatch") || !tables.includes("ProductBulkImportRow")) {
      throw new Error(`STOP: isolated test DB schema not ready. Missing bulk import tables. Found: ${tables.join(", ") || "(none)"}`);
    }

    // Test-owned fixtures.
    const unitRes = await pool.query(
      `INSERT INTO "Unit" (name, symbol, is_active) VALUES ($1, $2, TRUE) RETURNING id`,
      [`BULKTEST Unit ${RUN_ID}`, "bt"]
    );
    const unitId = unitRes.rows[0].id as string;
    cleanup.unitIds.push(unitId);

    const whRes = await pool.query(
      `INSERT INTO "Warehouse" (name, code, is_active) VALUES ($1, $2, TRUE) RETURNING id`,
      [`BULKTEST WH ${RUN_ID}`, `BT${RUN_ID.slice(-6).toUpperCase()}`]
    );
    const warehouseId = whRes.rows[0].id as string;
    cleanup.warehouseIds.push(warehouseId);

    const catRes = await pool.query(`INSERT INTO "Category" (name, is_active) VALUES ($1, TRUE) RETURNING id`, [`BULKTEST Cat ${RUN_ID}`]);
    const categoryId = catRes.rows[0].id as string;
    cleanup.categoryIds.push(categoryId);

    const brandRes = await pool.query(`INSERT INTO "Brand" (name, is_active) VALUES ($1, TRUE) RETURNING id`, [`BULKTEST Brand ${RUN_ID}`]);
    const brandId = brandRes.rows[0].id as string;
    cleanup.brandIds.push(brandId);

    // Pick an existing user for actor (do not create a user with unknown password/hash constraints; reuse existing).
    const userRes = await pool.query(`SELECT id FROM "User" ORDER BY created_at ASC LIMIT 1`);
    if (userRes.rows.length === 0) throw new Error("No user found in test DB to act as import actor");
    const actorUserId = userRes.rows[0].id as string;

    const makeCsv = (rows: string[]) => {
      const header = "SKU,Name,Unit,Category,Brand,Purchase Price,Selling Price,Minimum Stock";
      return Buffer.from([header, ...rows].join("\n"), "utf8");
    };

    // Scenario A: valid CSV preview -> confirm creates product ONLY (no stock/movement).
    {
      const sku = `${SKU_PREFIX}A1`;
      const csv = makeCsv([
        `${sku},Bulk Product A1,BULKTEST Unit ${RUN_ID},BULKTEST Cat ${RUN_ID},BULKTEST Brand ${RUN_ID},10,20,1`,
      ]);
      const parsed = await (await import("../lib/product-bulk-import/parser")).parseProductBulkFile(csv, `${RUN_ID}-a.csv`);
      const validated = (await import("../lib/product-bulk-import/validator")).validateProductBulkRows(parsed.rows);
      const preview = await productBulkImportService.createPreview({
        idempotencyKey: `${RUN_ID}-preview-a`,
        fileName: parsed.fileName,
        fileSha256: parsed.sha256,
        fileSizeBytes: parsed.fileSize,
        fileFormat: parsed.format,
        uploadedBy: actorUserId,
        rows: validated.rows.map((row: any) => ({
          rowNumber: row.rowNumber,
          rawData: parsed.rows.find((r: any) => r.rowNumber === row.rowNumber)?.data ?? {},
          normalizedData: row.normalizedData,
          status: row.status,
          errors: row.errors,
          reviewFlags: row.reviewFlags,
        })),
      });
      cleanup.batchIds.push(preview.batch.id);
      record("Preview (valid CSV) creates preview_ready batch", preview.batch.status === "preview_ready" && Number(preview.batch.valid_rows) === 1, `status=${preview.batch.status} valid=${preview.batch.valid_rows}`);

      const confirmed = await productBulkImportService.confirmImport({ batchId: preview.batch.id, actorUserId });
      record("Confirm import completes (product-only)", confirmed.batch.status === "completed" && Number(confirmed.batch.imported_rows) === 1, `status=${confirmed.batch.status} imported=${confirmed.batch.imported_rows}`);

      const productRes = await pool.query(`SELECT id, sku, name FROM "Product" WHERE sku = $1`, [sku]);
      record("Confirm creates expected Product", productRes.rows.length === 1 && productRes.rows[0].name === "Bulk Product A1");
      const productId = productRes.rows[0]?.id;
      if (productId) cleanup.productIds.push(productId);

      const bal = await pool.query(`SELECT COUNT(*)::int AS c FROM "StockBalance" WHERE product_id=$1`, [productId]);
      record("Bulk import does NOT create StockBalance", Number(bal.rows[0]?.c ?? 0) === 0, `stockBalanceRows=${bal.rows[0]?.c}`);

      const mv = await pool.query(`SELECT COUNT(*)::int AS c FROM "StockMovement" WHERE product_id=$1`, [productId]);
      record("Bulk import does NOT create StockMovement", Number(mv.rows[0]?.c ?? 0) === 0, `stockMovementRows=${mv.rows[0]?.c}`);

      // Scenario B: repeated confirmation does not duplicate product or create stock.
      const beforeProducts = (await pool.query(`SELECT COUNT(*)::int AS c FROM "Product" WHERE sku=$1`, [sku])).rows[0].c;
      const reconfirm = await productBulkImportService.confirmImport({ batchId: preview.batch.id, actorUserId });
      const afterProducts = (await pool.query(`SELECT COUNT(*)::int AS c FROM "Product" WHERE sku=$1`, [sku])).rows[0].c;
      const afterMovements = (await pool.query(`SELECT COUNT(*)::int AS c FROM "StockMovement" WHERE product_id=$1`, [productId])).rows[0].c;
      record("Repeated confirmation is idempotent (no duplicate product, no stock)", reconfirm.reused === true && beforeProducts === afterProducts && afterMovements === 0, `products ${beforeProducts}->${afterProducts}, movements=${afterMovements}, reused=${reconfirm.reused}`);
    }

    // Scenario C: expired preview is rejected.
    {
      const sku = `${SKU_PREFIX}EXP1`;
      const csv = makeCsv([`${sku},Expired Product,BULKTEST Unit ${RUN_ID},BULKTEST Cat ${RUN_ID},BULKTEST Brand ${RUN_ID},10,20,0`]);
      const parsed = await (await import("../lib/product-bulk-import/parser")).parseProductBulkFile(csv, `${RUN_ID}-exp.csv`);
      const validated = (await import("../lib/product-bulk-import/validator")).validateProductBulkRows(parsed.rows);
      const preview = await productBulkImportService.createPreview({
        idempotencyKey: `${RUN_ID}-preview-exp`,
        fileName: parsed.fileName,
        fileSha256: parsed.sha256,
        fileSizeBytes: parsed.fileSize,
        fileFormat: parsed.format,
        uploadedBy: actorUserId,
        rows: validated.rows.map((row: any) => ({
          rowNumber: row.rowNumber,
          rawData: parsed.rows.find((r: any) => r.rowNumber === row.rowNumber)?.data ?? {},
          normalizedData: row.normalizedData,
          status: row.status,
          errors: row.errors,
          reviewFlags: row.reviewFlags,
        })),
      });
      cleanup.batchIds.push(preview.batch.id);
      await pool.query(`UPDATE "ProductBulkImportBatch" SET preview_expires_at = NOW() - INTERVAL '1 minute' WHERE id = $1`, [preview.batch.id]);
      let expiredRejected = false;
      let expiredMsg = "";
      try {
        await productBulkImportService.confirmImport({ batchId: preview.batch.id, actorUserId });
      } catch (e: any) {
        expiredRejected = true;
        expiredMsg = String(e?.message || e);
      }
      const batchAfter = (await pool.query(`SELECT status FROM "ProductBulkImportBatch" WHERE id=$1`, [preview.batch.id])).rows[0];
      const productCount = (await pool.query(`SELECT COUNT(*)::int AS c FROM "Product" WHERE sku=$1`, [sku])).rows[0].c;
      record("Expired preview is rejected and no product created", expiredRejected && /expired/i.test(expiredMsg) && batchAfter?.status === "expired" && productCount === 0, `msg=${expiredMsg}; batch=${batchAfter?.status}; products=${productCount}`);
    }

    // Scenario D: invalid/review rows are skipped; valid row imports (product-only).
    {
      const validSku = `${SKU_PREFIX}OK1`;
      const invalidSku = `${SKU_PREFIX}BAD1`;
      // Use XLSX for the "valid XLSX/CSV" coverage of create-preview path.
      const ExcelJS = (await import("exceljs")).default;
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet("Sheet1");
      ws.addRow(["SKU", "Name", "Unit", "Purchase Price", "Selling Price", "Minimum Stock", "Maximum Stock"]);
      ws.addRow([validSku, "Valid Row", `BULKTEST Unit ${RUN_ID}`, 10, 20, 1, 10]);
      ws.addRow([invalidSku, "Invalid Row", `BULKTEST Unit ${RUN_ID}`, 10, 20, 10, 5]); // max < min => invalid
      ws.addRow([`${SKU_PREFIX}REV1`, "Review Row", `BULKTEST Unit ${RUN_ID}`, 10, 20, 0, 0]);
      const xlsxBuf = Buffer.from(await wb.xlsx.writeBuffer() as ArrayBuffer);
      const parsed = await (await import("../lib/product-bulk-import/parser")).parseProductBulkFile(xlsxBuf, `${RUN_ID}-mix.xlsx`);
      const validated = (await import("../lib/product-bulk-import/validator")).validateProductBulkRows(parsed.rows);
      // Force last parsed row to NEEDS_REVIEW to exercise skip path without relying on template columns.
      if (validated.rows[2]) {
        validated.rows[2].status = "NEEDS_REVIEW";
        validated.rows[2].reviewFlags = ["BATCH_EXPIRY_REQUIRES_MANUAL_REVIEW"];
      }
      const preview = await productBulkImportService.createPreview({
        idempotencyKey: `${RUN_ID}-preview-mix`,
        fileName: parsed.fileName,
        fileSha256: parsed.sha256,
        fileSizeBytes: parsed.fileSize,
        fileFormat: parsed.format,
        uploadedBy: actorUserId,
        rows: validated.rows.map((row: any) => ({
          rowNumber: row.rowNumber,
          rawData: parsed.rows.find((r: any) => r.rowNumber === row.rowNumber)?.data ?? {},
          normalizedData: row.normalizedData,
          status: row.status,
          errors: row.errors,
          reviewFlags: row.reviewFlags,
        })),
      });
      cleanup.batchIds.push(preview.batch.id);
      record("Preview captures valid/invalid/review counts", Number(preview.batch.valid_rows) === 1 && Number(preview.batch.invalid_rows) === 1 && Number(preview.batch.review_rows) === 1, `valid=${preview.batch.valid_rows} invalid=${preview.batch.invalid_rows} review=${preview.batch.review_rows}`);

      const confirmed = await productBulkImportService.confirmImport({ batchId: preview.batch.id, actorUserId });
      const rows = (await pool.query(`SELECT row_number, status, imported_product_id, error_message FROM "ProductBulkImportRow" WHERE batch_id=$1 ORDER BY row_number`, [preview.batch.id])).rows;
      const validRow = rows.find((r: any) => Number(r.row_number) === 2);
      const invalidRow = rows.find((r: any) => Number(r.row_number) === 3);
      const reviewRow = rows.find((r: any) => Number(r.row_number) === 4);
      const validProduct = (await pool.query(`SELECT id FROM "Product" WHERE sku=$1`, [validSku])).rows[0];
      const invalidProductCount = (await pool.query(`SELECT COUNT(*)::int AS c FROM "Product" WHERE sku=$1`, [invalidSku])).rows[0].c;
      if (validProduct?.id) cleanup.productIds.push(validProduct.id);
      record("Invalid/review rows skipped; valid row imported", confirmed.batch.status === "completed" && validRow?.status === "imported" && invalidRow?.status === "skipped" && reviewRow?.status === "skipped" && !!validProduct && invalidProductCount === 0, `batch=${confirmed.batch.status} statuses=${rows.map((r:any)=>r.status).join(",")}`);
    }

    // Scenario E: one failed row rolls back its product insert; other valid row succeeds; no stock changes.
    {
      const okSku = `${SKU_PREFIX}PART_OK`;
      const failSku = `${SKU_PREFIX}PART_FAIL`;
      const csv = makeCsv([
        `${okSku},Partial OK,BULKTEST Unit ${RUN_ID},BULKTEST Cat ${RUN_ID},BULKTEST Brand ${RUN_ID},10,20,0`,
        `${failSku},Partial Fail,BULKTEST Unit ${RUN_ID},BULKTEST Cat ${RUN_ID},BULKTEST Brand ${RUN_ID},10,20,0`,
      ]);
      const parsed = await (await import("../lib/product-bulk-import/parser")).parseProductBulkFile(csv, `${RUN_ID}-partial.csv`);
      const validated = (await import("../lib/product-bulk-import/validator")).validateProductBulkRows(parsed.rows);
      const preview = await productBulkImportService.createPreview({
        idempotencyKey: `${RUN_ID}-preview-partial`,
        fileName: parsed.fileName,
        fileSha256: parsed.sha256,
        fileSizeBytes: parsed.fileSize,
        fileFormat: parsed.format,
        uploadedBy: actorUserId,

        rows: validated.rows.map((row: any) => ({
          rowNumber: row.rowNumber,
          rawData: parsed.rows.find((r: any) => r.rowNumber === row.rowNumber)?.data ?? {},
          normalizedData: row.normalizedData,
          status: row.status,
          errors: row.errors,
          reviewFlags: row.reviewFlags,
        })),
      });
      cleanup.batchIds.push(preview.batch.id);

      // Create a conflicting product AFTER preview so confirm hits DB unique constraint for that row only.
      const conflict = await pool.query(
        `INSERT INTO "Product" (sku, name, unit_id, purchase_price, selling_price, is_active)
         VALUES ($1,$2,$3,1,2,TRUE) RETURNING id`,
        [failSku, `Conflict ${RUN_ID}`, unitId]
      );
      const conflictProductId = conflict.rows[0].id as string;
      cleanup.productIds.push(conflictProductId);

      const confirmed = await productBulkImportService.confirmImport({ batchId: preview.batch.id, actorUserId });
      const okProduct = (await pool.query(`SELECT id FROM "Product" WHERE sku=$1`, [okSku])).rows[0];
      if (okProduct?.id) cleanup.productIds.push(okProduct.id);
      const okBalCount = okProduct ? Number((await pool.query(`SELECT COUNT(*)::int AS c FROM "StockBalance" WHERE product_id=$1`, [okProduct.id])).rows[0].c) : -1;
      const okMovCount = okProduct ? Number((await pool.query(`SELECT COUNT(*)::int AS c FROM "StockMovement" WHERE product_id=$1`, [okProduct.id])).rows[0].c) : -1;
      const failProducts = (await pool.query(`SELECT id FROM "Product" WHERE sku=$1 ORDER BY created_at ASC`, [failSku])).rows;
      const failRows = (await pool.query(`SELECT status, error_message, imported_product_id, stock_movement_id FROM "ProductBulkImportRow" WHERE batch_id=$1 ORDER BY row_number`, [preview.batch.id])).rows;
      const failedRow = failRows.find((r: any) => r.status === "failed");
      const importedRow = failRows.find((r: any) => r.status === "imported");

      const conflictMovs = (await pool.query(`SELECT COUNT(*)::int AS c FROM "StockMovement" WHERE product_id=$1`, [conflictProductId])).rows[0].c;
      const conflictBal = (await pool.query(`SELECT COUNT(*)::int AS c FROM "StockBalance" WHERE product_id=$1`, [conflictProductId])).rows[0].c;
      record(
        "Failed row does not create product/stock; valid row imports with no stock side effects",
        confirmed.batch.status === "completed_with_errors" && Number(confirmed.batch.imported_rows) === 1 && Number(confirmed.batch.failed_rows) === 1 && !!okProduct && okBalCount === 0 && okMovCount === 0 && failProducts.length === 1 && String(failProducts[0].id) === String(conflictProductId) && !!failedRow && !!importedRow && conflictMovs === 0 && conflictBal === 0,
        `batch=${confirmed.batch.status} imported=${confirmed.batch.imported_rows} failed=${confirmed.batch.failed_rows} failProducts=${failProducts.length} okBal=${okBalCount} okMov=${okMovCount}`
      );
    }

    // Scenario F: unauthorized user cannot preview or confirm (route-level auth guard).
    {
      const previewRoute = await import("../app/api/products/bulk-upload/preview/route");
      const confirmRoute = await import("../app/api/products/bulk-upload/confirm/route");

      const previewReq = new Request("http://localhost/api/products/bulk-upload/preview", { method: "POST", body: new FormData() });
      const previewRes = await previewRoute.POST(previewReq);
      const previewBody = await previewRes.json().catch(() => ({}));

      const confirmReq = new Request("http://localhost/api/products/bulk-upload/confirm", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ batchId: "00000000-0000-0000-0000-000000000000" }),
      });
      const confirmRes = await confirmRoute.POST(confirmReq);
      const confirmBody = await confirmRes.json().catch(() => ({}));

      record(
        "Unauthorized user cannot preview or confirm",
        previewRes.status === 401 && confirmRes.status === 401,
        `preview=${previewRes.status} confirm=${confirmRes.status} previewErr=${(previewBody as any)?.error} confirmErr=${(confirmBody as any)?.error}`
      );
    }

    const failed = results.filter((r) => !r.pass);
    console.log(`\nSummary: ${results.length - failed.length}/${results.length} passed`);
    if (failed.length > 0) {
      process.exitCode = 1;
    }
  } finally {
    // Cleanup only test-owned records (reverse dependency order).
    try {
      if (cleanup.batchIds.length > 0) {
        await pool.query(`DELETE FROM "ProductBulkImportRow" WHERE batch_id = ANY($1::uuid[])`, [cleanup.batchIds]);
        await pool.query(`DELETE FROM "ProductBulkImportBatch" WHERE id = ANY($1::uuid[])`, [cleanup.batchIds]);
      }
      if (cleanup.productIds.length > 0) {
        await pool.query(`DELETE FROM "StockMovement" WHERE product_id = ANY($1::uuid[])`, [cleanup.productIds]);
        await pool.query(`DELETE FROM "StockBalance" WHERE product_id = ANY($1::uuid[])`, [cleanup.productIds]);
        await pool.query(`DELETE FROM "Product" WHERE id = ANY($1::uuid[])`, [cleanup.productIds]);
      }
      // Also clean any products by SKU prefix that may have been created but not tracked (defensive).
      const strayProducts = await pool.query(`SELECT id FROM "Product" WHERE sku LIKE $1`, [`${SKU_PREFIX}%`]);
      const strayIds = strayProducts.rows.map((r: any) => r.id).filter((id: string) => !cleanup.productIds.includes(id));
      if (strayIds.length > 0) {
        await pool.query(`DELETE FROM "StockMovement" WHERE product_id = ANY($1::uuid[])`, [strayIds]);
        await pool.query(`DELETE FROM "StockBalance" WHERE product_id = ANY($1::uuid[])`, [strayIds]);
        await pool.query(`DELETE FROM "ProductBulkImportRow" WHERE imported_product_id = ANY($1::uuid[]) OR matched_product_id = ANY($1::uuid[])`, [strayIds]);
        await pool.query(`DELETE FROM "Product" WHERE id = ANY($1::uuid[])`, [strayIds]);
      }
      if (cleanup.warehouseIds.length > 0) {
        await pool.query(`DELETE FROM "Warehouse" WHERE id = ANY($1::uuid[])`, [cleanup.warehouseIds]);
      }
      if (cleanup.categoryIds.length > 0) {
        await pool.query(`DELETE FROM "Category" WHERE id = ANY($1::uuid[])`, [cleanup.categoryIds]);
      }
      if (cleanup.brandIds.length > 0) {
        await pool.query(`DELETE FROM "Brand" WHERE id = ANY($1::uuid[])`, [cleanup.brandIds]);
      }
      if (cleanup.unitIds.length > 0) {
        await pool.query(`DELETE FROM "Unit" WHERE id = ANY($1::uuid[])`, [cleanup.unitIds]);
      }
      // Users not created by this test.
    } catch (cleanupErr: any) {
      console.error(`CLEANUP WARNING: ${cleanupErr?.message || String(cleanupErr)}`);
      process.exitCode = 1;
    } finally {
      await pool.end().catch(() => undefined);
    }
  }
}

main().catch((e) => {
  console.error(`FATAL: ${e?.message || String(e)}`);
  process.exit(1);
});
