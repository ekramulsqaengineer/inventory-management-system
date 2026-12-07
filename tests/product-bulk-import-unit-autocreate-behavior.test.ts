/* eslint-disable @typescript-eslint/no-explicit-any */
import assert from "node:assert/strict";
import { mock, test } from "node:test";
import path from "node:path";
import { pathToFileURL } from "node:url";

type Q = { text: string; params?: any[] };

function norm(s: string) { return s.replace(/\s+/g, " ").trim().toLowerCase(); }

function makeClient(handler: (q: Q, calls: Q[]) => any) {
  const calls: Q[] = [];
  const client: any = {
    calls,
    query: mock.fn(async (text: string, params?: any[]) => {
      const q = { text: String(text), params };
      calls.push(q);
      return handler(q, calls);
    }),
    release: mock.fn(() => {}),
  };
  return client;
}

const serviceUrl = pathToFileURL(path.join(process.cwd(), "services", "database.service.ts")).href;

test("confirmImport behavioral (mocked pg, no real DB)", async (t) => {
  let activeClient: any;
  mock.module("pg", {
    namedExports: {
      Pool: class {
        connect() { return Promise.resolve(activeClient); }
        query() { return Promise.resolve({ rows: [] }); }
      },
    },
  });

  const mod: any = await import(serviceUrl);
  const svc = mod.productBulkImportService;

  const baseBatch = (over: any = {}) => ({ id: "batch-1", status: "preview_ready", valid_rows: 0, preview_expires_at: new Date(Date.now() + 600000).toISOString(), ...over });
  const baseRow = (over: any = {}) => ({
    id: "row-1", row_number: 1, status: "needs_review",
    normalized_data: { sku: "SKU1", name: "Prod 1", unit: "20gm", unitId: null, categoryId: null, brandId: null, purchasePrice: 10, sellingPrice: 20, minimumStock: 0, maximumStock: null, description: null, barcode: null },
    review_flags: ["UNIT_MISSING_CREATE_ON_CONFIRM"], validation_errors: [], error_message: null, ...over,
  });

  function setup(opts: { batch?: any; rows?: any[]; activeLookups?: any[][]; insertUnit?: any; nameLookup?: any[]; postInsertLookups?: any[][]; productInsert?: any; auditFail?: boolean; productFail?: boolean; unitInsertFail?: any; }) {
    let activeLookupIdx = 0;
    let postInsertLookupIdx = 0;
    const batch = opts.batch ?? baseBatch();
    const rows = opts.rows ?? [baseRow()];
    activeClient = makeClient((q, calls) => {
      const s = norm(q.text);
      if (s === "begin" || s === "commit" || s === "rollback" || s.startsWith("savepoint") || s.startsWith("release savepoint") || s.startsWith("rollback to savepoint")) return { rows: [] };
      if (s.startsWith("select * from \"productbulkimportbatch\" where id = $1 for update")) return { rows: [batch] };
      if (s.startsWith("select * from \"productbulkimportrow\" where batch_id = $1 order by row_number for update")) return { rows };
      if (s.startsWith("update \"productbulkimportbatch\" set status = 'processing'")) return { rows: [] };
      if (s.startsWith("select pg_advisory_xact_lock")) return { rows: [{ pg_advisory_xact_lock: "" }] };
      if (s.startsWith("select id from \"unit\" where (name = $1 or symbol = $1) and is_active = true limit 2")) {
        // distinguish pre-insert vs post-insert/conflict rechecks by position relative to insert
        const insertIdx = calls.findIndex(c => norm(c.text).startsWith("insert into \"unit\""));
        if (insertIdx >= 0 && calls.length - 1 > insertIdx) {
          const arr = opts.postInsertLookups ?? [[{ id: "unit-new" }]];
          return { rows: arr[Math.min(postInsertLookupIdx++, arr.length - 1)] };
        }
        const arr = opts.activeLookups ?? [[]];
        return { rows: arr[Math.min(activeLookupIdx++, arr.length - 1)] };
      }
      if (s.startsWith("insert into \"unit\"")) {
        if (opts.unitInsertFail) throw opts.unitInsertFail;
        return { rows: opts.insertUnit === undefined ? [{ id: "unit-new", name: "20gm", symbol: null, is_active: true }] : opts.insertUnit };
      }
      if (s.startsWith("select id, is_active from \"unit\" where name = $1 limit 2")) return { rows: opts.nameLookup ?? [] };
      if (s.startsWith("insert into \"product\"")) {
        if (opts.productFail) throw new Error("product insert failed");
        return { rows: [opts.productInsert ?? { id: "prod-1" }] };
      }
      if (s.startsWith("insert into \"auditlog\"")) {
        if (opts.auditFail) throw new Error("audit failed");
        return { rows: [{ id: "audit-1" }] };
      }
      if (s.startsWith("update \"productbulkimportrow\" set status = 'imported'")) return { rows: [] };
      if (s.startsWith("update \"productbulkimportrow\" set status = 'failed'")) return { rows: [] };
      if (s.startsWith("update \"productbulkimportrow\" set status = 'skipped'")) return { rows: [] };
      if (s.startsWith("update \"productbulkimportbatch\" set status = $2")) return { rows: [{ ...batch, status: q.params?.[1], imported_rows: q.params?.[2], failed_rows: q.params?.[3] }] };
      if (s.startsWith("select * from \"productbulkimportrow\" where batch_id = $1 order by row_number") && !s.includes("for update")) return { rows: [{ ...rows[0], status: "imported" }] };
      return { rows: [] };
    });
    return activeClient;
  }

  function hasCall(calls: Q[], pred: (s: string, q: Q) => boolean) {
    return calls.some((q: Q) => pred(norm(q.text), q));
  }
  function findCalls(calls: Q[], pred: (s: string, q: Q) => boolean) {
    return calls.filter((q: Q) => pred(norm(q.text), q));
  }

  await t.test("pending-create row creates Unit + Product in same tx; no stock writes", async () => {
    const client = setup({});
    const res = await svc.confirmImport({ batchId: "batch-1", actorUserId: "user-1" });
    assert.equal(res.batch.status, "completed");
    assert.equal(res.summary.importedRows, 1);
    assert.equal(hasCall(client.calls, s => s.startsWith("select pg_advisory_xact_lock")), true);
    assert.equal(hasCall(client.calls, s => s.startsWith("insert into \"unit\"")), true);
    const auditCalls = findCalls(client.calls, s => s.startsWith("insert into \"auditlog\""));
    assert.ok(auditCalls.some(c => JSON.stringify(c.params).includes("Unit") && JSON.stringify(c.params).includes("PRODUCT_BULK_IMPORT_CONFIRM")));
    assert.ok(auditCalls.some(c => JSON.stringify(c.params).includes("Product")));
    assert.equal(hasCall(client.calls, s => s.startsWith("insert into \"product\"")), true);
    assert.equal(hasCall(client.calls, s => s.includes("stockmovement") || s.includes("stockbalance") || s.includes("stock_ledger")), false);
    const productRowUpdate = findCalls(client.calls, s => s.startsWith("update \"productbulkimportrow\" set status = 'imported'"));
    assert.equal(productRowUpdate.length, 1);
    assert.equal(productRowUpdate[0].params?.[2], JSON.stringify({ productId: "prod-1", stockApplied: false }));
    // order: unit insert before unit audit before product insert
    const idxUnit = client.calls.findIndex((q: Q) => norm(q.text).startsWith("insert into \"unit\""));
    const idxUnitAudit = client.calls.findIndex((q: Q) => norm(q.text).startsWith("insert into \"auditlog\"") && JSON.stringify(q.params).includes("PRODUCT_BULK_IMPORT_CONFIRM"));
    const idxProd = client.calls.findIndex((q: Q) => norm(q.text).startsWith("insert into \"product\""));
    assert.ok(idxUnit < idxUnitAudit && idxUnitAudit < idxProd);
  });

  await t.test("existing unambiguous active Unit is reused (no Unit insert, no Unit audit)", async () => {
    const client = setup({ activeLookups: [[{ id: "unit-existing" }]] });
    const res = await svc.confirmImport({ batchId: "batch-1", actorUserId: "user-1" });
    assert.equal(res.batch.status, "completed");
    assert.equal(hasCall(client.calls, s => s.startsWith("insert into \"unit\"")), false);
    const auditCalls = findCalls(client.calls, s => s.startsWith("insert into \"auditlog\""));
    assert.equal(auditCalls.some(c => JSON.stringify(c.params).includes("\"Unit\"")), false);
    const prod = findCalls(client.calls, s => s.startsWith("insert into \"product\""));
    assert.equal(prod[0].params?.[7], "unit-existing");
  });

  await t.test("ambiguous Unit is not imported and no Unit is created", async () => {
    const client = setup({ activeLookups: [[{ id: "u1" }, { id: "u2" }]] });
    const res = await svc.confirmImport({ batchId: "batch-1", actorUserId: "user-1" });
    assert.equal(res.batch.status, "failed");
    assert.equal(res.summary.failedRows, 1);
    assert.equal(hasCall(client.calls, s => s.startsWith("insert into \"unit\"")), false);
    assert.equal(hasCall(client.calls, s => s.startsWith("insert into \"product\"")), false);
    const failed = findCalls(client.calls, s => s.startsWith("update \"productbulkimportrow\" set status = 'failed'"));
    assert.equal(failed.length, 1);
    assert.match(String(failed[0].params?.[1]), /ambiguous/);
  });

  await t.test("inactive same-name Unit is not reactivated or reused", async () => {
    const client = setup({ activeLookups: [[]], insertUnit: [], nameLookup: [{ id: "unit-old", is_active: false }] });
    const res = await svc.confirmImport({ batchId: "batch-1", actorUserId: "user-1" });
    assert.equal(res.batch.status, "failed");
    assert.equal(hasCall(client.calls, s => s.startsWith("update \"unit\"")), false);
    assert.equal(hasCall(client.calls, s => s.startsWith("insert into \"product\"")), false);
    const failed = findCalls(client.calls, s => s.startsWith("update \"productbulkimportrow\" set status = 'failed'"));
    assert.match(String(failed[0].params?.[1]), /inactive/);
  });

  await t.test("product insert failure rolls back row savepoint (no partial commit)", async () => {
    const client = setup({ productFail: true });
    const res = await svc.confirmImport({ batchId: "batch-1", actorUserId: "user-1" });
    assert.equal(res.batch.status, "failed");
    assert.equal(res.summary.failedRows, 1);
    assert.equal(hasCall(client.calls, s => s.startsWith("rollback to savepoint")), true);
    // batch still committed as failed (transaction committed, row rolled back)
    assert.equal(hasCall(client.calls, s => s === "commit"), true);
  });

  await t.test("M4: post-insert ambiguity (concurrent symbol collision) fails row and rolls back savepoint", async () => {
    // precheck 0, insert succeeds, post-insert sees 2 active matches => must fail
    const client = setup({ activeLookups: [[]], postInsertLookups: [[{ id: "unit-new" }, { id: "unit-other" }]] });
    const res = await svc.confirmImport({ batchId: "batch-1", actorUserId: "user-1" });
    assert.equal(res.batch.status, "failed");
    assert.equal(res.summary.failedRows, 1);
    assert.equal(hasCall(client.calls, s => s.startsWith("insert into \"product\"")), false);
    assert.equal(hasCall(client.calls, s => s.startsWith("rollback to savepoint")), true);
    const failed = findCalls(client.calls, s => s.startsWith("update \"productbulkimportrow\" set status = 'failed'"));
    assert.match(String(failed[0].params?.[1]), /ambiguous/);
  });
});
