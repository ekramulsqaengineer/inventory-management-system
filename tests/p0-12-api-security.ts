import { randomUUID } from "crypto";

const { Pool } = require("pg");

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

let passed = 0;
let failed = 0;

function assert(name: string, ok: boolean, detail?: string) {
  if (ok) {
    passed++;
    console.log("PASS: " + name);
  } else {
    failed++;
    console.error("FAIL: " + name + (detail ? " — " + detail : ""));
  }
}

async function q(text: string, params?: any[]) {
  return pool.query(text, params);
}

function jsonReq(url: string, method: string, body?: any, cookie?: string) {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["content-type"] = "application/json";
  if (cookie) headers["cookie"] = cookie;
  return new Request(url, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

type RouteCase = {
  family: string;
  path: string;
  method: "GET" | "POST" | "PUT" | "DELETE";
  mod: string; // module path relative to project root for require()
  needsId?: boolean;
  body?: any;
  spoofBody?: any; // body including client-supplied actor fields
};

async function main() {
  const dbRes = await q("SELECT current_database() as db");
  const dbName = dbRes.rows[0].db;
  console.log("Test DB:", dbName);
  if (dbName !== "ims_stock_audit_test") {
    throw new Error("Refusing to run: expected ims_stock_audit_test, got " + dbName);
  }

  process.env.SESSION_SECRET = process.env.SESSION_SECRET || "p0_12_test_secret_key_123456";

  const { createSessionToken, SESSION_COOKIE } = require("../lib/session");
  const { ALL_PERMISSIONS } = require("../lib/permissions");

  // Authenticated but unauthorized (no permissions, unknown role so baseline empty)
  const unauthzToken = createSessionToken(
    { id: randomUUID(), role: "NO_ROLE", name: "No Perms", email: "noperms@test.local" },
    []
  );
  const unauthzCookie = `${SESSION_COOKIE}=${unauthzToken}`;

  // Authorized (all permissions). Use a random id; for 400/404-path handler behavior FK is not hit.
  const authorizedUserId = randomUUID();
  const authorizedToken = createSessionToken(
    { id: authorizedUserId, role: "SUPER_ADMIN", name: "Auth Tester", email: "authtester@test.local" },
    [...ALL_PERMISSIONS]
  );
  const authorizedCookie = `${SESSION_COOKIE}=${authorizedToken}`;

  const dummyId = randomUUID();

  const cases: RouteCase[] = [
    // Purchase
    { family: "purchase", path: "/api/purchase", method: "GET", mod: "../app/api/purchase/route" },
    { family: "purchase", path: "/api/purchase", method: "POST", mod: "../app/api/purchase/route", body: {}, spoofBody: { userId: randomUUID(), actorId: randomUUID(), role: "SUPER_ADMIN" } },
    { family: "purchase", path: `/api/purchase/${dummyId}`, method: "GET", mod: "../app/api/purchase/[id]/route", needsId: true },
    { family: "purchase", path: `/api/purchase/${dummyId}`, method: "PUT", mod: "../app/api/purchase/[id]/route", needsId: true, body: {}, spoofBody: { userId: randomUUID(), role: "ADMIN" } },
    { family: "purchase", path: `/api/purchase/${dummyId}`, method: "DELETE", mod: "../app/api/purchase/[id]/route", needsId: true },

    // GRN
    { family: "grn", path: "/api/grn", method: "GET", mod: "../app/api/grn/route" },
    { family: "grn", path: "/api/grn", method: "POST", mod: "../app/api/grn/route", body: {}, spoofBody: { userId: randomUUID(), role: "SUPER_ADMIN" } },
    { family: "grn", path: `/api/grn/${dummyId}`, method: "GET", mod: "../app/api/grn/[id]/route", needsId: true },
    { family: "grn", path: `/api/grn/${dummyId}`, method: "PUT", mod: "../app/api/grn/[id]/route", needsId: true, body: {}, spoofBody: { userId: randomUUID(), role: "ADMIN" } },
    { family: "grn", path: `/api/grn/${dummyId}`, method: "DELETE", mod: "../app/api/grn/[id]/route", needsId: true },

    // Sales
    { family: "sales", path: "/api/sales", method: "GET", mod: "../app/api/sales/route" },
    { family: "sales", path: "/api/sales", method: "POST", mod: "../app/api/sales/route", body: {}, spoofBody: { userId: randomUUID(), role: "SUPER_ADMIN" } },
    { family: "sales", path: `/api/sales/${dummyId}`, method: "GET", mod: "../app/api/sales/[id]/route", needsId: true },
    { family: "sales", path: `/api/sales/${dummyId}`, method: "PUT", mod: "../app/api/sales/[id]/route", needsId: true, body: {}, spoofBody: { userId: randomUUID(), role: "ADMIN" } },
    { family: "sales", path: `/api/sales/${dummyId}`, method: "DELETE", mod: "../app/api/sales/[id]/route", needsId: true },
    { family: "sales-payment", path: `/api/sales/${dummyId}/payment`, method: "POST", mod: "../app/api/sales/[id]/payment/route", needsId: true, body: {}, spoofBody: { userId: randomUUID(), role: "ADMIN" } },

    // Payment
    { family: "payment", path: "/api/payment", method: "GET", mod: "../app/api/payment/route" },
    { family: "payment", path: "/api/payment", method: "POST", mod: "../app/api/payment/route", body: {}, spoofBody: { userId: randomUUID(), role: "SUPER_ADMIN" } },
    { family: "payment", path: `/api/payment/${dummyId}`, method: "GET", mod: "../app/api/payment/[id]/route", needsId: true },
    { family: "payment", path: `/api/payment/${dummyId}`, method: "PUT", mod: "../app/api/payment/[id]/route", needsId: true, body: {}, spoofBody: { userId: randomUUID(), role: "ADMIN" } },
    { family: "payment", path: `/api/payment/${dummyId}`, method: "DELETE", mod: "../app/api/payment/[id]/route", needsId: true },

    // Purchase Return
    { family: "purchase-return", path: "/api/purchase-return", method: "GET", mod: "../app/api/purchase-return/route" },
    { family: "purchase-return", path: "/api/purchase-return", method: "POST", mod: "../app/api/purchase-return/route", body: {}, spoofBody: { userId: randomUUID(), role: "SUPER_ADMIN" } },
    { family: "purchase-return", path: `/api/purchase-return/${dummyId}`, method: "GET", mod: "../app/api/purchase-return/[id]/route", needsId: true },
    { family: "purchase-return", path: `/api/purchase-return/${dummyId}`, method: "PUT", mod: "../app/api/purchase-return/[id]/route", needsId: true, body: {}, spoofBody: { userId: randomUUID(), role: "ADMIN" } },
    { family: "purchase-return", path: `/api/purchase-return/${dummyId}`, method: "DELETE", mod: "../app/api/purchase-return/[id]/route", needsId: true },

    // Sales Return
    { family: "sales-return", path: "/api/sales-return", method: "GET", mod: "../app/api/sales-return/route" },
    { family: "sales-return", path: "/api/sales-return", method: "POST", mod: "../app/api/sales-return/route", body: {}, spoofBody: { userId: randomUUID(), role: "SUPER_ADMIN" } },
    { family: "sales-return", path: `/api/sales-return/${dummyId}`, method: "GET", mod: "../app/api/sales-return/[id]/route", needsId: true },
    { family: "sales-return", path: `/api/sales-return/${dummyId}`, method: "PUT", mod: "../app/api/sales-return/[id]/route", needsId: true, body: {}, spoofBody: { userId: randomUUID(), role: "ADMIN" } },
    { family: "sales-return", path: `/api/sales-return/${dummyId}`, method: "DELETE", mod: "../app/api/sales-return/[id]/route", needsId: true },

    // Stock Adjustment
    { family: "stock-adjustment", path: "/api/stock-adjustment", method: "GET", mod: "../app/api/stock-adjustment/route" },
    { family: "stock-adjustment", path: "/api/stock-adjustment", method: "POST", mod: "../app/api/stock-adjustment/route", body: {}, spoofBody: { userId: randomUUID(), role: "SUPER_ADMIN" } },
    { family: "stock-adjustment", path: `/api/stock-adjustment/${dummyId}`, method: "GET", mod: "../app/api/stock-adjustment/[id]/route", needsId: true },
    { family: "stock-adjustment", path: `/api/stock-adjustment/${dummyId}`, method: "PUT", mod: "../app/api/stock-adjustment/[id]/route", needsId: true, body: {}, spoofBody: { userId: randomUUID(), role: "ADMIN" } },
    { family: "stock-adjustment", path: `/api/stock-adjustment/${dummyId}`, method: "DELETE", mod: "../app/api/stock-adjustment/[id]/route", needsId: true },

    // Stock Transfer
    { family: "stock-transfer", path: "/api/stock-transfer", method: "GET", mod: "../app/api/stock-transfer/route" },
    { family: "stock-transfer", path: "/api/stock-transfer", method: "POST", mod: "../app/api/stock-transfer/route", body: {}, spoofBody: { userId: randomUUID(), role: "SUPER_ADMIN" } },
    { family: "stock-transfer", path: `/api/stock-transfer/${dummyId}`, method: "GET", mod: "../app/api/stock-transfer/[id]/route", needsId: true },
    { family: "stock-transfer", path: `/api/stock-transfer/${dummyId}`, method: "DELETE", mod: "../app/api/stock-transfer/[id]/route", needsId: true },
  ];

  for (const c of cases) {
    const route = require(c.mod);
    const handler = route[c.method];
    const ctx = c.needsId ? { params: Promise.resolve({ id: dummyId }) } : undefined;
    const label = `${c.method} ${c.path}`;

    // 1) Unauthenticated -> 401
    try {
      const req = jsonReq("http://localhost" + c.path, c.method, c.body);
      const res = ctx ? await handler(req, ctx) : await handler(req);
      assert(`${label} unauthenticated -> 401`, res.status === 401, `status=${res.status}`);
    } catch (e: any) {
      assert(`${label} unauthenticated -> 401`, false, `ERROR: ${e.message}`);
    }

    // 2) Authenticated but unauthorized -> 403
    try {
      const req = jsonReq("http://localhost" + c.path, c.method, c.body, unauthzCookie);
      const res = ctx ? await handler(req, ctx) : await handler(req);
      assert(`${label} authenticated unauthorized -> 403`, res.status === 403, `status=${res.status}`);
    } catch (e: any) {
      assert(`${label} authenticated unauthorized -> 403`, false, `ERROR: ${e.message}`);
    }

    // 3) Authorized -> existing handler behavior (not blocked by auth/perm)
    // GETs should reach handler (200 or 404 depending on data/id handling); mutations with invalid body/id reach validation/handler (400/404/422), never 401/403.
    try {
      const body = c.method === "GET" ? undefined : (c.body ?? {});
      const req = jsonReq("http://localhost" + c.path, c.method, body, authorizedCookie);
      const res = ctx ? await handler(req, ctx) : await handler(req);
      const okBehavior = res.status !== 401 && res.status !== 403;
      assert(`${label} authorized -> existing handler behavior (not 401/403)`, okBehavior, `status=${res.status}`);
    } catch (e: any) {
      assert(`${label} authorized -> existing handler behavior (not 401/403)`, false, `ERROR: ${e.message}`);
    }

    // 4) Client-supplied actor spoofing rejected/ignored. Routes derive actor from session.sub.
    // Spoof fields must not be accepted as the actor; response must not echo spoofed actor identity.
    if (c.method !== "GET" && c.spoofBody) {
      try {
        const spoofActor = c.spoofBody.userId || c.spoofBody.actorId;
        const req = jsonReq("http://localhost" + c.path, c.method, c.spoofBody, authorizedCookie);
        const res = ctx ? await handler(req, ctx) : await handler(req);
        let bodyText = "";
        try { bodyText = await res.clone().text(); } catch {}
        const echoedSpoof = !!spoofActor && bodyText.includes(spoofActor);
        const ok = res.status !== 401 && res.status !== 403 && !echoedSpoof;
        assert(`${label} client-supplied actor fields rejected/ignored (no auth bypass, no spoof echo)`, ok, `status=${res.status}${echoedSpoof ? " echoed-spoof" : ""}`);
      } catch (e: any) {
        assert(`${label} client-supplied actor fields rejected/ignored (no auth bypass, no spoof echo)`, false, `ERROR: ${e.message}`);
      }
    }
  }

  console.log("\nSUMMARY: " + passed + "/" + (passed + failed) + " passed");
  console.log("ASSERTIONS: " + (passed + failed));
  console.log("CASES: " + cases.length);
  await pool.end();
  process.exit(failed > 0 ? 1 : 0);
}

main().catch(async (e) => {
  console.error(e);
  try { await pool.end(); } catch {}
  process.exit(1);
});
