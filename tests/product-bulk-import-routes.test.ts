/* eslint-disable @typescript-eslint/no-explicit-any */
import assert from "node:assert/strict";
import { mock, test } from "node:test";
import path from "node:path";
import { pathToFileURL } from "node:url";

const root = process.cwd();
const apiHelpersUrl = pathToFileURL(path.join(root, "lib", "api-helpers.ts")).href;
const dbServiceUrl = pathToFileURL(path.join(root, "services", "database.service.ts")).href;

function jsonRequest(url: string, method: string, body?: unknown, headers?: Record<string, string>) {
  return new Request(url, {
    method,
    headers: { "content-type": "application/json", ...(headers ?? {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

test("Product Bulk Upload route auth/validation (HTTP-level, no DB)", async (t) => {
  // Mock auth helper before importing routes.
  const requireAuthAndPermission = mock.fn(async (_request: Request, permission?: string) => {
    const mode = (globalThis as any).__BULK_AUTH_MODE__ ?? "ok";
    if (mode === "unauthorized") {
      return { ok: false, response: Response.json({ error: "Unauthorized" }, { status: 401 }) };
    }
    if (mode === "forbidden") {
      return { ok: false, response: Response.json({ error: "Forbidden" }, { status: 403 }) };
    }
    return {
      ok: true,
      session: { sub: "user-1", role: "ADMIN", pv: 1, perms: [permission] },
      actorUserId: "user-1",
      permissionVersion: 1,
      effectivePerms: new Set([permission]),
      overrides: [],
    };
  });

  const createPreview = mock.fn(async () => {
    throw new Error("DB should not be called in this test");
  });
  const confirmImport = mock.fn(async () => {
    throw new Error("DB should not be called in this test");
  });

  mock.module(apiHelpersUrl, {
    namedExports: {
      requireAuthAndPermission,
      jsonError: (error: any) => Response.json({ error: error?.message || "Internal server error" }, { status: 500 }),
      parseId: (id: string | undefined) => (id && /^[0-9a-f-]{36}$/i.test(id) ? id : null),
    },
  });

  mock.module(dbServiceUrl, {
    defaultExport: {
      productBulkImportService: { createPreview, confirmImport },
    },
    namedExports: {
      productBulkImportService: { createPreview, confirmImport },
      default: { productBulkImportService: { createPreview, confirmImport } },
    },
  });

  const previewRoute = await import("../app/api/products/bulk-upload/preview/route");
  const confirmRoute = await import("../app/api/products/bulk-upload/confirm/route");

  await t.test("preview returns 401 when unauthorized", async () => {
    (globalThis as any).__BULK_AUTH_MODE__ = "unauthorized";
    const req = new Request("http://localhost/api/products/bulk-upload/preview", { method: "POST", body: new FormData() });
    const res = await previewRoute.POST(req);
    const body = await res.json() as any;
    assert.equal(res.status, 401);
    assert.equal(body.error, "Unauthorized");
  });

  await t.test("confirm returns 401 when unauthorized", async () => {
    (globalThis as any).__BULK_AUTH_MODE__ = "unauthorized";
    const req = jsonRequest("http://localhost/api/products/bulk-upload/confirm", "POST", { batchId: "00000000-0000-0000-0000-000000000000" });
    const res = await confirmRoute.POST(req);
    const body = await res.json() as any;
    assert.equal(res.status, 401);
    assert.equal(body.error, "Unauthorized");
  });

  await t.test("preview returns 403 when authenticated but missing PRODUCT_CREATE", async () => {
    (globalThis as any).__BULK_AUTH_MODE__ = "forbidden";
    const req = new Request("http://localhost/api/products/bulk-upload/preview", { method: "POST", body: new FormData() });
    const res = await previewRoute.POST(req);
    const body = await res.json() as any;
    assert.equal(res.status, 403);
    assert.equal(body.error, "Forbidden");
  });

  await t.test("confirm returns 403 when authenticated but missing PRODUCT_CREATE", async () => {
    (globalThis as any).__BULK_AUTH_MODE__ = "forbidden";
    const req = jsonRequest("http://localhost/api/products/bulk-upload/confirm", "POST", { batchId: "00000000-0000-0000-0000-000000000000" });
    const res = await confirmRoute.POST(req);
    const body = await res.json() as any;
    assert.equal(res.status, 403);
    assert.equal(body.error, "Forbidden");
  });

  await t.test("preview enforces Idempotency-Key header (auth ok, no DB)", async () => {
    (globalThis as any).__BULK_AUTH_MODE__ = "ok";
    const req = new Request("http://localhost/api/products/bulk-upload/preview", { method: "POST", body: new FormData() });
    const res = await previewRoute.POST(req);
    const body = await res.json() as any;
    assert.equal(res.status, 400);
    assert.match(String(body.error), /Idempotency-Key/i);
    assert.equal(createPreview.mock.calls.length, 0);
  });

  await t.test("preview rejects missing file (auth ok, no DB)", async () => {
    (globalThis as any).__BULK_AUTH_MODE__ = "ok";
    const req = new Request("http://localhost/api/products/bulk-upload/preview", {
      method: "POST",
      headers: { "Idempotency-Key": "test-key-1" },
      body: new FormData(),
    });
    const res = await previewRoute.POST(req);
    const body = await res.json() as any;
    assert.equal(res.status, 400);
    assert.match(String(body.error), /XLSX or CSV/i);
    assert.equal(createPreview.mock.calls.length, 0);
  });

  await t.test("preview ignores legacy defaultWarehouseId and validates file content (auth ok, no DB)", async () => {
    (globalThis as any).__BULK_AUTH_MODE__ = "ok";
    const form = new FormData();
    form.append("defaultWarehouseId", "not-a-uuid"); // legacy field ignored by product-only import
    form.append("file", new File(["sku,name\nA,Prod\n"], "products.csv", { type: "text/csv" }));
    const req = new Request("http://localhost/api/products/bulk-upload/preview", {
      method: "POST",
      headers: { "Idempotency-Key": "test-key-2" },
      body: form,
    });
    const res = await previewRoute.POST(req);
    const body = await res.json() as any;
    assert.equal(res.status, 400);
    // Fails on missing required product columns, not on warehouse/opening-stock fields.
    assert.match(String(body.error), /Missing required columns/i);
    assert.doesNotMatch(String(body.error), /opening stock|warehouse/i);
    assert.equal(createPreview.mock.calls.length, 0);
  });

  await t.test("confirm rejects missing batchId (auth ok, no DB)", async () => {
    (globalThis as any).__BULK_AUTH_MODE__ = "ok";
    const req = jsonRequest("http://localhost/api/products/bulk-upload/confirm", "POST", {});
    const res = await confirmRoute.POST(req);
    const body = await res.json() as any;
    assert.equal(res.status, 400);
    assert.match(String(body.error), /batchId is required/i);
    assert.equal(confirmImport.mock.calls.length, 0);
  });

  await t.test("confirm rejects invalid JSON body with 400 (auth ok, no DB)", async () => {
    (globalThis as any).__BULK_AUTH_MODE__ = "ok";
    const req = new Request("http://localhost/api/products/bulk-upload/confirm", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{not-json",
    });
    const res = await confirmRoute.POST(req);
    const body = await res.json() as any;
    assert.equal(res.status, 400);
    assert.match(String(body.error), /batchId is required/i);
    assert.equal(confirmImport.mock.calls.length, 0);
  });

  await t.test("confirm maps not-found/conflict errors from service", async () => {
    (globalThis as any).__BULK_AUTH_MODE__ = "ok";
    confirmImport.mock.mockImplementationOnce(async () => { throw new Error("Import batch not found."); });
    let res = await confirmRoute.POST(jsonRequest("http://localhost/api/products/bulk-upload/confirm", "POST", { batchId: "11111111-1111-1111-1111-111111111111" }));
    let body = await res.json() as any;
    assert.equal(res.status, 404);
    assert.match(String(body.error), /not found/i);

    confirmImport.mock.mockImplementationOnce(async () => { throw new Error("Preview has expired. Please upload the file again."); });
    res = await confirmRoute.POST(jsonRequest("http://localhost/api/products/bulk-upload/confirm", "POST", { batchId: "11111111-1111-1111-1111-111111111111" }));
    body = await res.json() as any;
    assert.equal(res.status, 409);
    assert.match(String(body.error), /expired/i);
  });
});
