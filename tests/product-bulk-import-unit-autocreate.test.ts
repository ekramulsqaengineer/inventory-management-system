import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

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

const source = fs.readFileSync(path.resolve("services/database.service.ts"), "utf8");
const previewStart = source.indexOf("async createPreview(");
const previewEnd = source.indexOf("async getBatch(", previewStart);
const confirmStart = source.indexOf("async confirmImport(");
const confirmEnd = source.indexOf("// ============ SUPPLIER SERVICE ============", confirmStart);
assert.ok(previewStart > 0 && previewEnd > previewStart, "createPreview block not found");
assert.ok(confirmStart > 0 && confirmEnd > confirmStart, "confirmImport block not found");
const preview = source.slice(previewStart, previewEnd);
const confirm = source.slice(confirmStart, confirmEnd);

test("preview: zero active unit match becomes NEEDS_REVIEW pending-create (no hard error)", () => {
  assert.match(preview, /reference\.type === "unit"/);
  assert.match(preview, /UNIT_MISSING_CREATE_ON_CONFIRM/);
  assert.match(preview, /normalizedData\[reference\.idField\] = null/);
  // should not push 'No active unit found matching' for unit zero-match path
  assert.match(preview, /Missing Unit: mark for confirm-time auto-creation \(no Unit writes in preview\)\./);
});

test("preview: ambiguous match still flagged and not resolved", () => {
  assert.match(preview, /_AMBIGUOUS_MATCH/);
  assert.match(preview, /normalizedData\[reference\.idField\] = null;/);
});

test("preview: does not insert/update Unit table", () => {
  assert.doesNotMatch(preview, /INSERT INTO "Unit"/);
  assert.doesNotMatch(preview, /UPDATE "Unit"/);
  assert.doesNotMatch(preview, /writeAuditLog\(/);
});

test("confirm: allows only valid rows or sole UNIT_MISSING_CREATE_ON_CONFIRM needs_review rows", () => {
  assert.match(confirm, /isPendingUnitCreateRow/);
  assert.match(confirm, /row\.status !== "needs_review"/);
  assert.match(confirm, /flags\[0\] === "UNIT_MISSING_CREATE_ON_CONFIRM"/);
  assert.match(confirm, /errs\.length === 0 && flags\.length === 1/);
  assert.match(confirm, /row\.status !== "valid" && !pendingUnitCreate/);
});

test("confirm: batch eligibility allows pending-create rows (not only valid_rows counter)", () => {
  assert.match(confirm, /const eligibleCount = rowsResult\.rows\.filter\(isConfirmEligible\)\.length/);
  assert.match(confirm, /There are no valid rows to import\./);
  assert.doesNotMatch(confirm, /if \(Number\(batch\.valid_rows\) <= 0\)/);
});

test("confirm: rechecks active unit matches inside transaction before create", () => {
  assert.match(confirm, /SELECT id FROM "Unit" WHERE \(name = \$1 OR symbol = \$1\) AND is_active = TRUE LIMIT 2/);
  assert.match(confirm, /Unit "\$\{unitName\}" is ambiguous; cannot auto-create\./);
});

test("confirm: creates unit with safe defaults and ON CONFLICT(name) DO NOTHING in same transaction", () => {
  assert.match(confirm, /INSERT INTO "Unit" \(name, symbol, conversion_factor, is_active\)/);
  assert.match(confirm, /VALUES \(\$1, NULL, 1, TRUE\)/);
  assert.match(confirm, /ON CONFLICT \(name\) DO NOTHING/);
  assert.match(confirm, /RETURNING id, name, symbol, is_active/);
});

test("confirm: never reactivates inactive same-name unit", () => {
  assert.match(confirm, /SELECT id, is_active FROM "Unit" WHERE name = \$1 LIMIT 2/);
  assert.match(confirm, /Unit "\$\{unitName\}" exists but is inactive; cannot auto-create or reactivate\./);
  assert.doesNotMatch(confirm, /UPDATE "Unit" SET is_active = TRUE/);
});

test("confirm: writes Unit CREATE audit log with source/batch/row details in same tx", () => {
  assert.match(confirm, /entityType: "Unit"/);
  assert.match(confirm, /action: "CREATE",/);
  assert.match(confirm, /source: "PRODUCT_BULK_IMPORT_CONFIRM"/);
  assert.match(confirm, /batchId,/);
  assert.match(confirm, /rowNumber: row\.row_number/);
});

test("confirm: does not call unitService.create() and keeps row savepoint", () => {
  assert.doesNotMatch(confirm, /unitService\.create\(/);
  assert.match(confirm, /SAVEPOINT product_bulk_import_row/);
  assert.match(confirm, /ROLLBACK TO SAVEPOINT product_bulk_import_row/);
});

test("confirm: product-only semantics preserved (no stock writes)", () => {
  assert.match(confirm, /Product-only import: never apply stock\/movements here\./);
  assert.match(confirm, /stock_movement_id = NULL/);
  assert.match(confirm, /stockApplied: false/);
  assert.doesNotMatch(confirm, /INSERT INTO "StockMovement"/);
  assert.doesNotMatch(confirm, /INSERT INTO "StockBalance"/);
  assert.doesNotMatch(confirm, /UPDATE "StockBalance"/);
});
