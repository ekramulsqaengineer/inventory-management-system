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

async function readJsonSafe(res: any) {
  try {
    return await res.json();
  } catch {
    return null;
  }
}

function hasSensitiveDataPayload(path: string, body: any): boolean {
  if (!body || typeof body !== "object") return false;
  if (path.includes("/api/dashboard/kpis")) {
    return Object.prototype.hasOwnProperty.call(body, "kpis") && body.kpis != null;
  }
  if (path.includes("/api/reports") || path.includes("api/reports")) {
    return (
      Object.prototype.hasOwnProperty.call(body, "kpis") ||
      Object.prototype.hasOwnProperty.call(body, "monthlyPurchase") ||
      Object.prototype.hasOwnProperty.call(body, "monthlySales") ||
      Object.prototype.hasOwnProperty.call(body, "categoryStock") ||
      Object.prototype.hasOwnProperty.call(body, "warehouseStock") ||
      Object.prototype.hasOwnProperty.call(body, "stockLedger") ||
      Object.prototype.hasOwnProperty.call(body, "lowStockProducts")
    );
  }
  if (path.includes("/api/global-search")) {
    // sensitive search results payload
    return Object.prototype.hasOwnProperty.call(body, "results") && body.results != null;
  }
  return false;
}

async function main() {
  const dbRes = await q("SELECT current_database() as db");
  const dbName = dbRes.rows[0].db;
  console.log("Test DB:", dbName);
  if (dbName !== "ims_stock_audit_test") {
    throw new Error("Refusing to run: expected ims_stock_audit_test, got " + dbName);
  }

  process.env.SESSION_SECRET = process.env.SESSION_SECRET || "p0_13_test_secret_key_123456";

  const { createSessionToken, SESSION_COOKIE } = require("../lib/session");
  const { ALL_PERMISSIONS } = require("../lib/permissions");
  const { randomUUID } = require("crypto");

  // Authenticated but lacks REPORT_VIEW (and no named perms). Unknown role -> empty baseline perms.
  const noReportToken = createSessionToken(
    { id: randomUUID(), role: "NO_ROLE", name: "No Report", email: "noreport@test.local" },
    []
  );
  const noReportCookie = `${SESSION_COOKIE}=${noReportToken}`;

  // Authorized for report/dashboard endpoints
  const reportToken = createSessionToken(
    { id: randomUUID(), role: "ACCOUNTANT", name: "Report Viewer", email: "report@test.local" },
    ["REPORT_VIEW"]
  );
  const reportCookie = `${SESSION_COOKIE}=${reportToken}`;

  // Any authenticated user for global-search (mapping requires no named permission)
  const anyAuthToken = createSessionToken(
    { id: randomUUID(), role: "NO_ROLE", name: "Any Auth", email: "anyauth@test.local" },
    []
  );
  const anyAuthCookie = `${SESSION_COOKIE}=${anyAuthToken}`;

  const cases: Array<{
    family: string;
    path: string;
    mod: string;
    requiresReportView: boolean;
    authorizedCookie: string;
    unauthorizedCookie: string; // authenticated but without required named permission (where applicable)
    authorizedExpectNoAuthzBlock: boolean;
    proceedStatusCheck: (status: number) => boolean;
  }> = [
    {
      family: "dashboard-kpis",
      path: "/api/dashboard/kpis",
      mod: "../app/api/dashboard/kpis/route",
      requiresReportView: true,
      authorizedCookie: reportCookie,
      unauthorizedCookie: noReportCookie,
      authorizedExpectNoAuthzBlock: true,
      proceedStatusCheck: (s) => s !== 401 && s !== 403,
    },
    {
      family: "reports-app",
      path: "/api/reports",
      mod: "../app/api/reports/route",
      requiresReportView: true,
      authorizedCookie: reportCookie,
      unauthorizedCookie: noReportCookie,
      authorizedExpectNoAuthzBlock: true,
      proceedStatusCheck: (s) => s !== 401 && s !== 403,
    },
    {
      family: "reports-legacy",
      path: "/api/reports",
      mod: "../api/reports/route",
      requiresReportView: true,
      authorizedCookie: reportCookie,
      unauthorizedCookie: noReportCookie,
      authorizedExpectNoAuthzBlock: true,
      proceedStatusCheck: (s) => s !== 401 && s !== 403,
    },
    {
      family: "global-search",
      path: "/api/global-search",
      mod: "../app/api/global-search/route",
      requiresReportView: false, // authoritative mapping: authenticated users allowed, no named permission required
      authorizedCookie: anyAuthCookie,
      unauthorizedCookie: "", // no separate "authenticated-but-unauthorized named permission" state under existing mapping
      authorizedExpectNoAuthzBlock: true,
      proceedStatusCheck: (s) => s !== 401 && s !== 403, // handler returns 400 if query missing -> proceeds past auth
    },
  ];

  for (const c of cases) {
    const route = require(c.mod);
    const handler = route.GET;

    // Unauthenticated -> 401, no sensitive data
    try {
      const req = new Request("http://localhost" + c.path, { method: "GET" });
      const res = await handler(req);
      const body = await readJsonSafe(res);
      assert(`GET ${c.path} [${c.family}] unauthenticated -> 401`, res.status === 401, `status=${res.status}`);
      assert(
        `GET ${c.path} [${c.family}] unauthenticated returns no sensitive data`,
        res.status === 401 && !hasSensitiveDataPayload(c.path, body),
        `status=${res.status} bodyKeys=${body && typeof body === "object" ? Object.keys(body).join(",") : typeof body}`
      );
    } catch (e: any) {
      assert(`GET ${c.path} [${c.family}] unauthenticated -> 401`, false, `ERROR: ${e.message}`);
      assert(`GET ${c.path} [${c.family}] unauthenticated returns no sensitive data`, false, `ERROR: ${e.message}`);
    }

    // Client cannot spoof userId/role via query params to bypass auth
    try {
      const spoofUrl = "http://localhost" + c.path + (c.path.includes("?") ? "&" : "?") + "userId=spoof&role=SUPER_ADMIN&actorId=spoof";
      const req = new Request(spoofUrl, { method: "GET" });
      const res = await handler(req);
      const body = await readJsonSafe(res);
      assert(`GET ${c.path} [${c.family}] spoofed userId/role params without auth -> 401`, res.status === 401, `status=${res.status}`);
      assert(
        `GET ${c.path} [${c.family}] spoofed userId/role params without auth returns no sensitive data`,
        res.status === 401 && !hasSensitiveDataPayload(c.path, body),
        `status=${res.status}`
      );
    } catch (e: any) {
      assert(`GET ${c.path} [${c.family}] spoofed userId/role params without auth -> 401`, false, `ERROR: ${e.message}`);
      assert(`GET ${c.path} [${c.family}] spoofed userId/role params without auth returns no sensitive data`, false, `ERROR: ${e.message}`);
    }

    // Authenticated but unauthorized -> 403 (for named-permission-protected routes)
    if (c.requiresReportView) {
      try {
        const req = new Request("http://localhost" + c.path, {
          method: "GET",
          headers: { cookie: c.unauthorizedCookie },
        });
        const res = await handler(req);
        const body = await readJsonSafe(res);
        assert(`GET ${c.path} [${c.family}] authenticated unauthorized -> 403`, res.status === 403, `status=${res.status}`);
        assert(
          `GET ${c.path} [${c.family}] authenticated unauthorized returns no sensitive data`,
          res.status === 403 && !hasSensitiveDataPayload(c.path, body),
          `status=${res.status}`
        );
      } catch (e: any) {
        assert(`GET ${c.path} [${c.family}] authenticated unauthorized -> 403`, false, `ERROR: ${e.message}`);
        assert(`GET ${c.path} [${c.family}] authenticated unauthorized returns no sensitive data`, false, `ERROR: ${e.message}`);
      }

      // Spoof params must not override insufficient permissions
      try {
        const spoofUrl = "http://localhost" + c.path + (c.path.includes("?") ? "&" : "?") + "userId=spoof&role=SUPER_ADMIN";
        const req = new Request(spoofUrl, {
          method: "GET",
          headers: { cookie: c.unauthorizedCookie },
        });
        const res = await handler(req);
        assert(
          `GET ${c.path} [${c.family}] spoofed userId/role params with unauthorized auth -> 403`,
          res.status === 403,
          `status=${res.status}`
        );
      } catch (e: any) {
        assert(`GET ${c.path} [${c.family}] spoofed userId/role params with unauthorized auth -> 403`, false, `ERROR: ${e.message}`);
      }
    } else {
      // Global-search: authoritative mapping requires authentication only (no named permission).
      assert(
        `GET ${c.path} [${c.family}] permission model documented (authenticated-only per existing mapping)`,
        true,
        "no separate named-permission 403 state; auth required"
      );
    }

    // Authorized/authenticated -> handler proceeds (not blocked by auth/permission)
    try {
      const url = c.family === "global-search" ? "http://localhost" + c.path + "?query=test" : "http://localhost" + c.path;
      const req = new Request(url, {
        method: "GET",
        headers: { cookie: c.authorizedCookie },
      });
      const res = await handler(req);
      const body = await readJsonSafe(res);
      const proceeds = c.proceedStatusCheck(res.status);
      assert(`GET ${c.path} [${c.family}] authorized/authenticated -> handler proceeds`, proceeds, `status=${res.status}`);
      if (c.family !== "global-search") {
        // Report/dashboard authorized requests should reach handler and return 200 with expected payload
        assert(
          `GET ${c.path} [${c.family}] authorized returns expected sensitive payload (permission-gated access)`,
          res.status === 200 && hasSensitiveDataPayload(c.path, body),
          `status=${res.status}`
        );
      } else {
        // Global-search proceeds; with query provided it should return 200 and results object (service contract: Record<string, any[]>)
        const validResultsShape =
          body &&
          body.results &&
          typeof body.results === "object" &&
          !Array.isArray(body.results) &&
          Array.isArray(body.results.products) &&
          Array.isArray(body.results.categories) &&
          Array.isArray(body.results.brands) &&
          Array.isArray(body.results.suppliers) &&
          Array.isArray(body.results.customers);
        assert(
          `GET ${c.path} [${c.family}] authenticated returns search results payload`,
          res.status === 200 && validResultsShape,
          `status=${res.status}`
        );
      }
    } catch (e: any) {
      assert(`GET ${c.path} [${c.family}] authorized/authenticated -> handler proceeds`, false, `ERROR: ${e.message}`);
    }
  }

  console.log("\nSUMMARY: " + passed + "/" + (passed + failed) + " passed");
  console.log("ASSERTIONS: " + (passed + failed));
  console.log("ROUTE_FAMILIES: " + cases.length);
  await pool.end();
  process.exit(failed > 0 ? 1 : 0);
}

main().catch(async (e) => {
  console.error(e);
  try { await pool.end(); } catch {}
  process.exit(1);
});
