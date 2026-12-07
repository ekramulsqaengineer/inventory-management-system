import assert from "node:assert/strict";
import crypto from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";

import {
  auditEntityId,
  deterministicUuid,
  getOrCreateCompanySettingsRow,
  getCompanySettingsRowId,
  isUuid,
} from "../lib/company-settings-server";
import { generateLogoKey, logoKeyFromPath } from "../lib/company-logo";
import { putCompanyLogoBlob, getCompanyLogoBlob, deleteCompanyLogoBlob } from "../lib/company-logo-store";

type QueryCall = { text: string; params?: unknown[] };

function test(name: string, fn: () => Promise<void> | void) {
  return { name, fn };
}

const tests: Array<{ name: string; fn: () => Promise<void> | void }> = [];
function add(name: string, fn: () => Promise<void> | void) {
  tests.push(test(name, fn));
}

function makeFakeDb(handlers: Array<(call: QueryCall) => { rows: Record<string, unknown>[]; rowCount: number }>) {
  const calls: QueryCall[] = [];
  const db = {
    calls,
    async query(text: string, params?: unknown[]) {
      calls.push({ text, params });
      const handler = handlers.shift();
      if (!handler) throw new Error(`Unexpected query: ${text}`);
      return handler({ text, params });
    },
  };
  return db;
}

add("getOrCreateCompanySettingsRow returns existing singleton row without insert", async () => {
  const row = { id: "11111111-1111-1111-1111-111111111111", company_name: "Acme" };
  const db = makeFakeDb([
    ({ text }) => {
      assert.match(text, /SELECT \* FROM "CompanySettings"/);
      assert.doesNotMatch(text, /WHERE id = \$1/);
      return { rows: [row], rowCount: 1 };
    },
  ]);

  const result = await getOrCreateCompanySettingsRow(db);
  assert.deepEqual(result, row);
  assert.equal(db.calls.length, 1);
});

add("getOrCreateCompanySettingsRow creates singleton via DEFAULT VALUES when missing", async () => {
  const created = { id: "22222222-2222-2222-2222-222222222222", company_name: "Inventory Management System" };
  const db = makeFakeDb([
    () => ({ rows: [], rowCount: 0 }),
    ({ text }) => {
      assert.match(text, /INSERT INTO "CompanySettings" DEFAULT VALUES RETURNING \*/);
      assert.doesNotMatch(text, /'default'/);
      return { rows: [created], rowCount: 1 };
    },
  ]);

  const result = await getOrCreateCompanySettingsRow(db);
  assert.deepEqual(result, created);
  assert.equal(db.calls.length, 2);
});

add("getOrCreateCompanySettingsRow re-reads after insert race/error", async () => {
  const raced = { id: "33333333-3333-3333-3333-333333333333", company_name: "Raced" };
  const db = makeFakeDb([
    () => ({ rows: [], rowCount: 0 }),
    ({ text }) => {
      assert.match(text, /INSERT INTO "CompanySettings" DEFAULT VALUES/);
      throw new Error("duplicate key value violates unique constraint");
    },
    ({ text }) => {
      assert.match(text, /SELECT \* FROM "CompanySettings"/);
      return { rows: [raced], rowCount: 1 };
    },
  ]);

  const result = await getOrCreateCompanySettingsRow(db);
  assert.deepEqual(result, raced);
  assert.equal(db.calls.length, 3);
});

add("getOrCreateCompanySettingsRow never passes the literal 'default' as id", async () => {
  const db = makeFakeDb([
    ({ text, params }) => {
      assert.equal(params, undefined);
      assert.doesNotMatch(text, /\$1/);
      return { rows: [], rowCount: 0 };
    },
    ({ text, params }) => {
      assert.equal(params, undefined);
      assert.doesNotMatch(text, /'default'/);
      assert.match(text, /DEFAULT VALUES/);
      return { rows: [{ id: "44444444-4444-4444-4444-444444444444" }], rowCount: 1 };
    },
  ]);

  await getOrCreateCompanySettingsRow(db);
});

add("getCompanySettingsRowId returns null when no row exists", async () => {
  const db = makeFakeDb([() => ({ rows: [], rowCount: 0 })]);
  const id = await getCompanySettingsRowId(db);
  assert.equal(id, null);
});

add("getCompanySettingsRowId returns existing id without creating a row", async () => {
  const db = makeFakeDb([
    ({ text }) => {
      assert.match(text, /SELECT id FROM "CompanySettings"/);
      assert.doesNotMatch(text, /INSERT/);
      return { rows: [{ id: "55555555-5555-5555-5555-555555555555" }], rowCount: 1 };
    },
  ]);
  const id = await getCompanySettingsRowId(db);
  assert.equal(id, "55555555-5555-5555-5555-555555555555");
  assert.equal(db.calls.length, 1);
});

add("logo key helpers generate and validate expected key shape", async () => {
  const key = generateLogoKey("abcdef123456", 1710000000000);
  assert.equal(key, "company-logo-1710000000000-abcdef123456");
  assert.equal(logoKeyFromPath(`/api/settings/logo/${key}`), key);
  assert.equal(logoKeyFromPath("/api/settings/logo/not-a-real-key"), null);
  assert.equal(logoKeyFromPath(null), null);
});

add("auditEntityId maps non-UUID singleton id to deterministic UUID (never passes 'default')", async () => {
  assert.equal(isUuid("default"), false);
  const mapped = auditEntityId("CompanySettings", "default");
  assert.equal(isUuid(mapped), true);
  assert.notEqual(mapped, "default");
  assert.equal(mapped, deterministicUuid("CompanySettings:default"));
  assert.equal(auditEntityId("CompanySettings", "default"), mapped); // stable
});

add("auditEntityId preserves real UUID entity ids", async () => {
  const id = "11111111-1111-4111-8111-111111111111";
  assert.equal(auditEntityId("CompanySettings", id), id);
});

add("local logo store fallback persists, retrieves, and deletes blobs (no Netlify Blobs config)", async () => {
  // In this environment Netlify Blobs is not configured, so the store must fall back to local disk.
  const key = generateLogoKey(crypto.randomBytes(6).toString("hex"), Date.now());
  const payload = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]); // PNG signature prefix bytes
  const metadata = { contentType: "image/png", originalFileName: "logo.png" };

  const put = await putCompanyLogoBlob(key, payload, metadata);
  assert.equal(put.backend, "local");

  const got = await getCompanyLogoBlob(key);
  assert.ok(got);
  assert.equal(got?.metadata.contentType, "image/png");
  assert.deepEqual(Buffer.from(got!.data), payload);

  await deleteCompanyLogoBlob(key);
  const afterDelete = await getCompanyLogoBlob(key);
  assert.equal(afterDelete, null);

  // Cleanup sidecar safety (should not throw if already missing)
  await deleteCompanyLogoBlob(key);
});

add("local logo store does not traverse outside data dir when key is valid", async () => {
  const key = generateLogoKey("001122334455", 1710000000001);
  const dataDir = path.join(process.cwd(), ".data", "company-logos");
  const filePath = path.join(dataDir, key);
  await putCompanyLogoBlob(key, Buffer.from("hello"), { contentType: "image/png" });
  const resolved = path.resolve(filePath);
  assert.ok(resolved.startsWith(path.resolve(dataDir)));
  const stat = await fs.stat(resolved);
  assert.ok(stat.isFile());
  await deleteCompanyLogoBlob(key);
});

async function main() {
  let passed = 0;
  for (const t of tests) {
    try {
      await t.fn();
      console.log(`ok - ${t.name}`);
      passed++;
    } catch (err) {
      console.error(`FAIL - ${t.name}`);
      console.error(err);
      process.exitCode = 1;
    }
  }
  console.log(`\n${passed}/${tests.length} passed`);
  if (passed !== tests.length) process.exitCode = 1;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
