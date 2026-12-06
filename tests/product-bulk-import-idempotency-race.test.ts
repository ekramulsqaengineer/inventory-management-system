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

test("createPreview uses savepoint around batch insert for idempotency race", () => {
  assert.match(source, /SAVEPOINT product_bulk_import_batch_insert/);
  assert.match(source, /ROLLBACK TO SAVEPOINT product_bulk_import_batch_insert/);
  assert.match(source, /RELEASE SAVEPOINT product_bulk_import_batch_insert/);
});

test("createPreview handles unique idempotency conflict and re-reads batch FOR UPDATE", () => {
  assert.match(source, /ProductBulkImportBatch_idempotency_key_key/);
  assert.match(source, /isIdempotencyConflict/);
  assert.match(source, /SELECT \*[\s\S]*?FROM \"ProductBulkImportBatch\"[\s\S]*?WHERE idempotency_key = \$1[\s\S]*?FOR UPDATE/);
});

test("createPreview keeps same-payload reuse and different-payload conflict", () => {
  assert.match(source, /Idempotency key already belongs to another import request\./);
  // Reuse path returns existing batch/rows after conflict
  assert.match(source, /existingAfterConflict[\s\S]*?reused:\s*true/);
});

test("createPreview still checks existing idempotency key before insert", () => {
  assert.match(source, /WHERE idempotency_key = \$1\s+FOR UPDATE/);
});
