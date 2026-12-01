import assert from "node:assert/strict";
import { mapPoItemsToGrnLines } from "../lib/grn-po";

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

test("maps PO detail items to GRN lines with remaining quantities", () => {
  const lines = mapPoItemsToGrnLines([
    { productId: "p1", quantity: 10, receivedQuantity: 3, unitPrice: 50 },
    { productId: "p2", quantity: 5, receivedQuantity: 0, unitPrice: 20 },
  ]);
  assert.deepEqual(lines, [
    {
      productId: "p1",
      quantity: 7,
      receivedQuantity: 7,
      acceptedQuantity: 7,
      damagedQuantity: 0,
      batchNumber: "",
      expiryDate: "",
      unitPrice: 50,
    },
    {
      productId: "p2",
      quantity: 5,
      receivedQuantity: 5,
      acceptedQuantity: 5,
      damagedQuantity: 0,
      batchNumber: "",
      expiryDate: "",
      unitPrice: 20,
    },
  ]);
});

test("excludes fully received items (remaining <= 0)", () => {
  const lines = mapPoItemsToGrnLines([
    { productId: "p1", quantity: 10, receivedQuantity: 10, unitPrice: 50 },
    { productId: "p2", quantity: 5, receivedQuantity: 7, unitPrice: 20 },
  ]);
  assert.deepEqual(lines, []);
});

test("empty or missing PO items produce empty receivable lines", () => {
  assert.deepEqual(mapPoItemsToGrnLines([]), []);
  assert.deepEqual(mapPoItemsToGrnLines(undefined), []);
  assert.deepEqual(mapPoItemsToGrnLines(null), []);
});

test("filters out items without productId", () => {
  const lines = mapPoItemsToGrnLines([
    { productId: "", quantity: 5, receivedQuantity: 0, unitPrice: 10 },
    { productId: "p1", quantity: 2, receivedQuantity: 0, unitPrice: 10 },
  ]);
  assert.equal(lines.length, 1);
  assert.equal(lines[0].productId, "p1");
});

test("preserves previously received quantity by only using remaining for receivable fields", () => {
  const lines = mapPoItemsToGrnLines([
    { productId: "p1", quantity: 10, receivedQuantity: 4, unitPrice: 99 },
  ]);
  assert.equal(lines[0].quantity, 6); // ordered/receivable default in form
  assert.equal(lines[0].receivedQuantity, 6); // default received input = remaining
  assert.equal(lines[0].acceptedQuantity, 6);
  assert.equal(lines[0].damagedQuantity, 0);
});

console.log("DONE");
