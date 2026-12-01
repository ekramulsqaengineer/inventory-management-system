import assert from "node:assert/strict";
import {
  PurchaseOrderFormSchema,
  PurchaseOrderSearchSchema,
  MANUAL_PURCHASE_ORDER_STATUSES,
  PurchaseItemFormSchema,
} from "../lib/validations";
import { z } from "zod";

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

const baseCreate = {
  poNumber: "PO-TEST-1",
  supplierId: "123e4567-e89b-12d3-a456-426614174000",
  status: "Draft",
  totalAmount: 0,
  discount: 0,
  tax: 0,
  shippingCost: 0,
  grandTotal: 0,
  receivingStatus: "None",
  expectedDeliveryDate: null,
  notes: null,
};

test("MANUAL_PURCHASE_ORDER_STATUSES excludes Received/PartiallyReceived", () => {
  assert.deepEqual([...MANUAL_PURCHASE_ORDER_STATUSES], ["Draft", "Pending", "Approved", "Cancelled"]);
});

test("PO create schema rejects manual Received", () => {
  const r = PurchaseOrderFormSchema.safeParse({ ...baseCreate, status: "Received" });
  assert.equal(r.success, false);
});

test("PO create schema rejects manual PartiallyReceived", () => {
  const r = PurchaseOrderFormSchema.safeParse({ ...baseCreate, status: "PartiallyReceived" });
  assert.equal(r.success, false);
});

for (const status of ["Draft", "Pending", "Approved", "Cancelled"] as const) {
  test(`PO create schema accepts manual status ${status}`, () => {
    const r = PurchaseOrderFormSchema.safeParse({ ...baseCreate, status });
    assert.equal(r.success, true);
  });
}

test("PO search schema still accepts Received filter", () => {
  const r = PurchaseOrderSearchSchema.safeParse({ status: "Received" });
  assert.equal(r.success, true);
});

test("PO search schema still accepts PartiallyReceived filter", () => {
  const r = PurchaseOrderSearchSchema.safeParse({ status: "PartiallyReceived" });
  assert.equal(r.success, true);
});

test("PO create schema default receiving metadata is compatible with server initialization (receivingStatus defaults None)", () => {
  const r = PurchaseOrderFormSchema.safeParse({ ...baseCreate });
  assert.equal(r.success, true);
  if (r.success) {
    assert.equal(r.data.receivingStatus, "None");
  }
});

const PurchaseOrderUpdateSchema = PurchaseOrderFormSchema.partial().extend({
  items: PurchaseItemFormSchema.array().optional(),
});

test("PO update schema rejects manual Received (header-only)", () => {
  const r = PurchaseOrderUpdateSchema.safeParse({ status: "Received" });
  assert.equal(r.success, false);
});

test("PO update schema rejects manual PartiallyReceived (header-only)", () => {
  const r = PurchaseOrderUpdateSchema.safeParse({ status: "PartiallyReceived" });
  assert.equal(r.success, false);
});

test("PO update schema rejects manual Received (items-replacement)", () => {
  const r = PurchaseOrderUpdateSchema.safeParse({
    status: "Received",
    items: [{ productId: "123e4567-e89b-12d3-a456-426614174000", quantity: 1, unitPrice: 10, discount: 0, tax: 0 }],
  });
  assert.equal(r.success, false);
});

test("PO update schema rejects manual PartiallyReceived (items-replacement)", () => {
  const r = PurchaseOrderUpdateSchema.safeParse({
    status: "PartiallyReceived",
    items: [{ productId: "123e4567-e89b-12d3-a456-426614174000", quantity: 1, unitPrice: 10, discount: 0, tax: 0 }],
  });
  assert.equal(r.success, false);
});

for (const status of ["Draft", "Pending", "Approved", "Cancelled"] as const) {
  test(`PO update schema accepts allowed manual status ${status}`, () => {
    const r = PurchaseOrderUpdateSchema.safeParse({ status });
    assert.equal(r.success, true);
  });
}

test("PO update schema allows notes/expectedDeliveryDate without status change", () => {
  const r = PurchaseOrderUpdateSchema.safeParse({ notes: "ok", expectedDeliveryDate: null });
  assert.equal(r.success, true);
});

console.log("DONE");