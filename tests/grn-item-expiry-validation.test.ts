import assert from "node:assert/strict";
import { GRNItemFormSchema } from "../lib/validations";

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

const baseItem = {
  productId: "123e4567-e89b-12d3-a456-426614174000",
  quantity: 5,
  receivedQuantity: 5,
  acceptedQuantity: 5,
  batchNumber: "BATCH-1",
  unitPrice: 10,
  totalAmount: 50,
  damagedQuantity: 0,
};

test("accepts valid ISO expiry date string", () => {
  const r = GRNItemFormSchema.safeParse({ ...baseItem, expiryDate: "2026-12-31T00:00:00.000Z" });
  assert.equal(r.success, true);
  if (r.success) {
    assert.ok(r.data.expiryDate instanceof Date);
    assert.equal(r.data.expiryDate?.toISOString(), "2026-12-31T00:00:00.000Z");
  }
});

test("accepts valid date-only ISO string (coerced)", () => {
  const r = GRNItemFormSchema.safeParse({ ...baseItem, expiryDate: "2026-12-31" });
  assert.equal(r.success, true);
  if (r.success) {
    assert.ok(r.data.expiryDate instanceof Date);
    assert.equal(Number.isNaN(r.data.expiryDate!.getTime()), false);
  }
});

test("accepts null expiry date", () => {
  const r = GRNItemFormSchema.safeParse({ ...baseItem, expiryDate: null });
  assert.equal(r.success, true);
  if (r.success) {
    assert.equal(r.data.expiryDate, null);
  }
});

test("accepts missing optional expiry date", () => {
  const { expiryDate: _omit, ...withoutExpiry } = { ...baseItem, expiryDate: undefined };
  const r = GRNItemFormSchema.safeParse(withoutExpiry);
  assert.equal(r.success, true);
});

test("accepts empty string expiry date as null", () => {
  const r = GRNItemFormSchema.safeParse({ ...baseItem, expiryDate: "" });
  assert.equal(r.success, true);
  if (r.success) {
    assert.equal(r.data.expiryDate, null);
  }
});

test("rejects invalid expiry date string", () => {
  const r = GRNItemFormSchema.safeParse({ ...baseItem, expiryDate: "not-a-date" });
  assert.equal(r.success, false);
});

test("rejects impossible expiry date string", () => {
  const r = GRNItemFormSchema.safeParse({ ...baseItem, expiryDate: "2026-99-99" });
  assert.equal(r.success, false);
});

test("preserves required quantity validation", () => {
  const r = GRNItemFormSchema.safeParse({ ...baseItem, quantity: 0, expiryDate: "2026-12-31T00:00:00.000Z" });
  assert.equal(r.success, false);
});

test("preserves required productId validation", () => {
  const r = GRNItemFormSchema.safeParse({ ...baseItem, productId: "not-a-uuid", expiryDate: null });
  assert.equal(r.success, false);
});

test("preserves unitPrice positive validation", () => {
  const r = GRNItemFormSchema.safeParse({ ...baseItem, unitPrice: 0, expiryDate: null });
  assert.equal(r.success, false);
});

console.log("DONE");
