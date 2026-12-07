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
const confirmStart = source.indexOf("async confirmImport(");
const confirmEnd = source.indexOf("// ============ SUPPLIER SERVICE ============", confirmStart);
assert.ok(confirmStart > 0 && confirmEnd > confirmStart, "confirmImport block not found");
const confirm = source.slice(confirmStart, confirmEnd);

test("confirmImport does not use eager autocommit expiry update before transaction", () => {
  assert.doesNotMatch(confirm, /Eagerly mark expired preview batches \(autocommit\)/);
  assert.doesNotMatch(confirm, /await pool\.query\([\s\S]*?SET status = 'expired'[\s\S]*?preview_expires_at < NOW\(\)/);
});

test("confirmImport locks batch row FOR UPDATE inside transaction", () => {
  assert.match(confirm, /await client\.query\("BEGIN"\)/);
  assert.match(confirm, /SELECT \* FROM "ProductBulkImportBatch" WHERE id = \$1 FOR UPDATE/);
});

test("confirmImport handles expiry inside main transaction and persists before throwing", () => {
  assert.match(confirm, /status = 'expired'[\s\S]*?updated_at = NOW\(\)[\s\S]*?WHERE id = \$1/);
  assert.match(confirm, /await client\.query\("COMMIT"\);\s*committed = true;\s*throw new Error\("Preview has expired\. Please upload the file again\."\);/);
});

test("confirmImport is idempotent for completed batches (replay, no re-import)", () => {
  assert.match(confirm, /if \(batch\.status === "completed" \|\| batch\.status === "completed_with_errors"\)/);
  assert.match(confirm, /reused: true/);
});

test("confirmImport rejects in-flight and non-preview statuses", () => {
  assert.match(confirm, /batch\.status === "processing" \|\| batch\.status === "queued"/);
  assert.match(confirm, /This import is already being processed\./);
  assert.match(confirm, /Batch cannot be confirmed from status/);
});

test("confirmImport keeps row-level savepoint isolation and product-only import", () => {
  assert.match(confirm, /SAVEPOINT product_bulk_import_row/);
  assert.match(confirm, /ROLLBACK TO SAVEPOINT product_bulk_import_row/);
  assert.match(confirm, /Product-only import: never apply stock\/movements here\./);
  assert.match(confirm, /stock_movement_id = NULL/);
});

test("confirmImport commits only once on success path and rolls back on uncommitted errors", () => {
  assert.match(confirm, /await client\.query\("COMMIT"\);\s*committed = true;\s*return \{/);
  assert.match(confirm, /if \(!committed\) \{[\s\S]*?ROLLBACK/);
  assert.match(confirm, /finally \{[\s\S]*?client\.release\(\);/);
});

