import assert from "node:assert/strict";
import { validateProductBulkRows } from "../lib/product-bulk-import/validator";

function test(name: string, fn: () => void) {
  try {
    fn();
    console.log(`PASS: ${name}`);
  } catch (err: unknown) {
    console.error(`FAIL: ${name}`);
    const msg = err instanceof Error ? (err.stack || err.message) : String(err);
    console.error(msg);
    process.exitCode = 1;
  }
}

test("valid row passes with required product fields only (no opening stock/tax/reorder)", () => {
  const result = validateProductBulkRows([
    {
      rowNumber: 2,
      data: {
        sku: "SKU-1",
        name: "Product 1",
        unit: "Piece",
        purchasePrice: 10,
        sellingPrice: 20,
      },
    },
  ]);
  assert.equal(result.totalRows, 1);
  assert.equal(result.validRows, 1);
  assert.equal(result.invalidRows, 0);
  assert.equal(result.reviewRows, 0);
  assert.equal(result.rows[0].status, "VALID");
  assert.equal(result.rows[0].normalizedData.sku, "SKU-1");
  assert.equal("openingStock" in result.rows[0].normalizedData, false);
  assert.equal("taxRate" in result.rows[0].normalizedData, false);
  assert.equal("reorderPoint" in result.rows[0].normalizedData, false);
});

test("missing required fields are invalid (opening stock not required)", () => {
  const result = validateProductBulkRows([
    { rowNumber: 2, data: { sku: "", name: "", unit: "", purchasePrice: "", sellingPrice: "" } },
  ]);
  assert.equal(result.invalidRows, 1);
  const fields = result.rows[0].errors.map((e) => e.field);
  assert.deepEqual(fields.sort(), ["name", "purchasePrice", "sellingPrice", "sku", "unit"].sort());
  assert.ok(!fields.includes("openingStock"));
});

test("unit longer than 50 characters is invalid", () => {
  const result = validateProductBulkRows([
    { rowNumber: 2, data: { sku: "S1", name: "A", unit: "x".repeat(51), purchasePrice: 1, sellingPrice: 2 } },
  ]);
  assert.equal(result.invalidRows, 1);
  assert.ok(result.rows[0].errors.some((e) => e.field === "unit" && /50/.test(e.message)));
});

test("duplicate SKU in file is invalid", () => {
  const result = validateProductBulkRows([
    { rowNumber: 2, data: { sku: "DUP", name: "A", unit: "Pc", purchasePrice: 1, sellingPrice: 2 } },
    { rowNumber: 3, data: { sku: "DUP", name: "B", unit: "Pc", purchasePrice: 1, sellingPrice: 2 } },
  ]);
  assert.equal(result.invalidRows, 2);
  assert.ok(result.rows[0].errors.some((e) => e.field === "sku" && e.message.includes("Duplicate SKU")));
  assert.ok(result.rows[1].errors.some((e) => e.field === "sku" && e.message.includes("Duplicate SKU")));
});

test("duplicate barcode in file is invalid (when provided)", () => {
  const result = validateProductBulkRows([
    { rowNumber: 2, data: { sku: "S1", barcode: "BC1", name: "A", unit: "Pc", purchasePrice: 1, sellingPrice: 2 } },
    { rowNumber: 3, data: { sku: "S2", barcode: "BC1", name: "B", unit: "Pc", purchasePrice: 1, sellingPrice: 2 } },
  ]);
  assert.equal(result.invalidRows, 2);
  assert.ok(result.rows.every((r) => r.errors.some((e) => e.field === "barcode")));
});

test("negative and non-numeric values are rejected", () => {
  const result = validateProductBulkRows([
    { rowNumber: 2, data: { sku: "S1", name: "A", unit: "Pc", purchasePrice: -1, sellingPrice: "x" } },
  ]);
  assert.equal(result.invalidRows, 1);
  const fields = result.rows[0].errors.map((e) => e.field);
  assert.ok(fields.includes("purchasePrice"));
  assert.ok(fields.includes("sellingPrice"));
});

test("maximumStock less than minimumStock is invalid", () => {
  const result = validateProductBulkRows([
    { rowNumber: 2, data: { sku: "S1", name: "A", unit: "Pc", purchasePrice: 1, sellingPrice: 2, minimumStock: 10, maximumStock: 5 } },
  ]);
  assert.equal(result.invalidRows, 1);
  assert.ok(result.rows[0].errors.some((e) => e.field === "maximumStock"));
});

test("review flag is set when batch/expiry columns are present", () => {
  const result = validateProductBulkRows([
    { rowNumber: 2, data: { sku: "S1", name: "A", unit: "Pc", purchasePrice: 1, sellingPrice: 2, batchNumber: "B1" } },
  ]);
  assert.equal(result.reviewRows, 1);
  assert.equal(result.rows[0].status, "NEEDS_REVIEW");
  assert.ok(result.rows[0].reviewFlags.includes("BATCH_EXPIRY_REQUIRES_MANUAL_REVIEW"));
});

test("empty optional fields normalize to null/zero defaults (no openingStock/tax/reorder applied)", () => {
  const result = validateProductBulkRows([
    { rowNumber: 2, data: { sku: "S1", name: "A", unit: "Pc", purchasePrice: 1, sellingPrice: 2, barcode: "", description: "", category: "", brand: "", warehouseCode: "" } },
  ]);
  assert.equal(result.validRows, 1);
  const nd = result.rows[0].normalizedData;
  assert.equal(nd.barcode, null);
  assert.equal(nd.description, null);
  assert.equal(nd.category, null);
  assert.equal(nd.brand, null);
  assert.equal(nd.warehouseCode, null);
  assert.equal(nd.minimumStock, 0);
  assert.equal("taxRate" in nd, false);
  assert.equal("reorderPoint" in nd, false);
  assert.equal("openingStock" in nd, false);
});
