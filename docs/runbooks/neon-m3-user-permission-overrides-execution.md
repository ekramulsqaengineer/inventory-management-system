# Neon M3 Execution Runbook — `user_permission_overrides`

> **PROPOSED RUNBOOK ONLY — NOT APPROVED FOR EXECUTION**

**Status:** Proposed / draft documentation only. This runbook does **not** authorize database access, migration execution, backup creation, ledger mutation, deployment, or any write-capable action.

**Owner confirmation (recorded in request context):** Neon migration execution has **not** occurred.

**Environment state:** Local, staging, and production execution states remain **unknown unless separately verified**. This document must not be read as evidence that any environment has been preflighted, backed up, migrated, verified, or reconciled.

---

## 1) Purpose, Scope, and Explicit Non-Goals

### Purpose

Provide a dedicated, gated, read-first execution proposal for applying the M3 migration `prisma/migrations/20261124_p1_user_permission_overrides.sql` to an approved Neon target using the **Hybrid approach, Option B**: a dedicated documented execution procedure.

### Scope

This runbook covers only:

- The single migration artifact: `prisma/migrations/20261124_p1_user_permission_overrides.sql`
- Read-only preflight and verification requirements for that migration
- A controlled execution procedure that respects the migration’s own `BEGIN;` / `COMMIT;`
- Controlled migration-ledger recording only after successful post-execution verification
- Failure handling, stop conditions, approval gates, and closeout evidence requirements

### Explicit Non-Goals

- **Not** a Neon execution authorization.
- **Not** a backup execution record.
- **Not** a preflight result, migration result, or verification result.
- **Not** an approval to use `scripts/migrate.cjs apply` for this migration.
- **Not** Option A (`scripts/migrate.cjs` transaction-aware redesign). Option A is a separate future task and requires separate review, testing, and approval before use.
- **Not** a runbook for `20261121_p0_purchase_sales_returns.sql`, `20261121_p0_system_settings.sql`, `20261124_p1b_stock_transfer_lifecycle.sql`, or any other migration.
- **Not** a schema redesign, application rollout plan, feature-flag plan, or production deployment authorization.
- **Not** evidence of Neon target identity, connectivity, ledger state, schema state, backup readiness, or restore readiness.

---

## 2) Source-Verified Facts vs Owner-Confirmed Facts vs Unknown Environment State

### Fact classification

| Label | Meaning |
|---|---|
| **Source-verified** | Confirmed from repository/worktree files reviewed in a read-only session. |
| **Owner-confirmed** | Confirmed by owner/request context; not independently verified from source or environment. |
| **Unknown / requires confirmation** | Not verified from source, not verified in this session, and must be confirmed before any execution approval. |

### Source-verified facts

| Fact | Evidence / note |
|---|---|
| Target migration file exists at `prisma/migrations/20261124_p1_user_permission_overrides.sql`. | Local worktree review. |
| Migration is additive and marked “PREPARED ONLY — NOT EXECUTED” in file header comments. | Migration header lines 1-21. |
| Migration contains its own transaction boundaries: `BEGIN;` (line 22) and `COMMIT;` (line 58). | Migration SQL. |
| Migration creates `permission_effect_enum` as `('ALLOW','DENY')` only when absent, guarded by `pg_type`/`pg_namespace` lookup. | SQL DO block. |
| Migration adds `"User".permission_version INTEGER NOT NULL DEFAULT 0` with `IF NOT EXISTS`. | SQL `ALTER TABLE`. |
| Migration creates `"UserPermissionOverride"` with `IF NOT EXISTS`, UUID PK default `gen_random_uuid()`, `user_id` FK to `"User"(id)` `ON DELETE CASCADE`, `permission permission_enum NOT NULL`, `effect permission_effect_enum NOT NULL`, `reason TEXT NOT NULL`, `created_by` FK to `"User"(id)` `ON DELETE SET NULL`, timestamps, unique `(user_id, permission)`, and check `length(btrim(reason)) > 0`. | SQL `CREATE TABLE`. |
| Migration creates indexes `UserPermissionOverride_user_id_idx` and `UserPermissionOverride_created_by_idx` with `IF NOT EXISTS`. | SQL index statements. |
| Migration header states: do not reapply `20261121_p0_purchase_sales_returns.sql`; do not execute `20261121_p0_system_settings.sql` as part of this feature. | Migration header. |
| `scripts/migrate.cjs` is a minimal migration tracker/validator for `prisma/migrations/*.sql`. | Script header/comment. |
| `scripts/migrate.cjs` creates `schema_migrations` if missing with columns `id SERIAL PRIMARY KEY`, `filename TEXT UNIQUE NOT NULL`, `checksum TEXT NOT NULL`, `applied_at TIMESTAMP NOT NULL DEFAULT NOW()`. | Script SQL. |
| `scripts/migrate.cjs` computes checksum as SHA256 hex of file content read with `fs.readFileSync(full, "utf8")`. | Script `sha256()` implementation. |
| `scripts/migrate.cjs` `apply` path does: `BEGIN`; `client.query(sql)`; `INSERT INTO schema_migrations (filename, checksum) VALUES ($1, $2)`; `COMMIT`; on error `ROLLBACK`. | Script lines 59-70. |
| `scripts/migrate.cjs` refuses non-local `DATABASE_URL` unless `ALLOW_REMOTE_MIGRATIONS=1`. | Script lines 21-24. |
| Prisma schema already models `PermissionEffect` mapped to `permission_effect_enum`, `User.permissionVersion` mapped to `permission_version`, and `UserPermissionOverride` mapped to `"UserPermissionOverride"` with matching relations/indexes/uniques. | `prisma/schema.prisma` review. |
| Local, staging, production, and Neon migration application state cannot be established by source inspection. | Source limitation; consistent with existing architecture documentation pattern. |

### Owner-confirmed facts

| Fact | Status |
|---|---|
| Approved Hybrid approach: **Option B** for this M3 migration (dedicated documented execution procedure). | Owner-confirmed |
| **Option A** (`scripts/migrate.cjs` transaction-aware redesign) is a separate future task. | Owner-confirmed |
| Neon migration execution has not occurred. | Owner-confirmed |
| This document is a proposal only and is not approved for execution. | Owner-confirmed by requested document marking |

### Unknown / requires confirmation

| Item | Status |
|---|---|
| Exact Neon target project/branch/environment/database/role. | Unknown / requires confirmation |
| Whether target is dev, staging, preview, or production-equivalent. | Unknown / requires confirmation |
| `schema_migrations` existence and contents on target. | Unknown / requires confirmation |
| Whether `20261124_p1_user_permission_overrides.sql` is already applied/recorded on target. | Unknown / requires confirmation |
| Presence/absence/shape of `permission_effect_enum`, `"User".permission_version`, `"UserPermissionOverride"`, constraints, FKs, and indexes on target. | Unknown / requires confirmation |
| Presence/compatibility of dependencies: `"User"`, `permission_enum`, `gen_random_uuid()`. | Unknown / requires confirmation |
| Backup/restore point existence, verification, restorability, and authority. | Unknown / requires confirmation |
| Authorized operator, reviewer, execution window, and stop authority. | Unknown / requires confirmation |
| Application deployment/readiness/compatibility sequencing for the target environment. | Unknown / requires confirmation |
| Any approval for execution. | Unknown / not obtained |

---

## 3) Exact Migration Artifact and SHA256 Verification Requirements

### Exact migration artifact

| Field | Value | Classification |
|---|---|---|
| Path | `prisma/migrations/20261124_p1_user_permission_overrides.sql` | Source-verified |
| Scope | Additive schema changes for user permission overrides | Source-verified |
| Transaction model | Self-contained explicit `BEGIN; ... COMMIT;` | Source-verified |
| Previously reported local byte size | 2,359 bytes | Previously reported local value; re-verify before execution |
| Previously reported local SHA256 | `fffb09b2d1bbf32a969d92e0b7a5af4843989b192d663b8fe77dbbc39d4935eb` | Previously reported local value; re-verify before execution |

> **SHA256 warning:** The hash above is a **previously reported local value** from a read-only worktree inspection. It is **not** execution evidence and **not** a substitute for runtime artifact verification. Before any execution approval, the exact artifact to be executed must be re-verified.

### SHA256 verification requirements

- [ ] Identify the exact file/artifact to be executed; do not use an edited copy, reformatted copy, pasted fragment, or undocumented artifact.
- [ ] Compute SHA256 over the exact bytes/content using the same canonical method intended for `schema_migrations.checksum` comparison (`crypto.createHash("sha256").update(content).digest("hex")` over the migration file content).
- [ ] Record byte size, SHA256, artifact path, source revision/worktree state, reviewer, and timestamp in the execution package.
- [ ] If the computed SHA256 differs from the previously reported local value, **STOP**. Do not execute until the difference is reviewed and explicitly re-approved.
- [ ] If the artifact changes after approval, **STOP** and restart approval at Gate A.
- [ ] Do not record secrets, connection strings, or credentials in checksum evidence.

---

## 4) Neon Target Confirmation and Read-Only Preflight Checklist

### Neon target confirmation

- [ ] Confirm exact Neon project (redacted identifier in evidence).
- [ ] Confirm exact Neon branch/environment and purpose (dev/staging/preview/production-equivalent).
- [ ] Confirm exact database name and authorized role/account class; do **not** record secrets.
- [ ] Confirm the target matches the separately approved execution scope.
- [ ] Confirm operator has owner authorization for that specific target.
- [ ] Confirm no target ambiguity exists; if ambiguous, **STOP**.

### Read-only migration-ledger preflight

- [ ] Confirm whether `schema_migrations` exists.
- [ ] Confirm whether a row exists for `20261124_p1_user_permission_overrides.sql`.
- [ ] If row exists, compare recorded checksum to the re-verified artifact checksum; mismatch = **STOP**.
- [ ] If row exists and checksum matches, verify whether schema objects also match expected post-state before declaring “already applied.”
- [ ] Review pending/ordering context for migrations before/after this filename; do not batch unrelated migrations under this runbook.
- [ ] Confirm preflight uses read-only inspection only; no ledger mutation.

### Read-only partial-schema preflight

| Object | Expected acceptable pre-state | Drift / stop condition |
|---|---|---|
| `permission_effect_enum` | Absent, or present with exact labels `ALLOW`,`DENY` and compatible semantics | Different labels/semantics/incompatible type = STOP |
| `"User"` table | Present | Missing = STOP (dependency missing) |
| `"User".permission_version` | Absent, or present as integer NOT NULL default `0` compatible with Prisma mapping | Conflicting type/nullability/default = STOP |
| `"UserPermissionOverride"` | Absent, or fully matching expected shape | Partial/drifted table/columns/defaults/nullability = STOP |
| Unique `(user_id, permission)` | Absent with absent table, or exact expected constraint if table exists | Missing/mismatched when table exists = STOP |
| Check `length(btrim(reason)) > 0` | Absent with absent table, or exact expected constraint if table exists | Missing/mismatched when table exists = STOP |
| FK `user_id -> "User"(id) ON DELETE CASCADE` | Expected if table exists | Missing/mismatched = STOP |
| FK `created_by -> "User"(id) ON DELETE SET NULL` | Expected if table exists | Missing/mismatched = STOP |
| Indexes on `user_id`, `created_by` | Expected names/columns if table exists | Missing/mismatched = STOP/review |
| `permission_enum` | Present and compatible | Missing/incompatible = STOP |
| `gen_random_uuid()` | Available | Missing = STOP / separate approved resolution |

**Preflight rule:** `IF NOT EXISTS` / `ADD COLUMN IF NOT EXISTS` do **not** excuse drift. Any unexpected existing object requires stop and review.

---

## 5) Backup and Restore Readiness Requirements

- [ ] Verified backup or Neon restore point/branch snapshot exists for the exact approved target.
- [ ] Backup/restore evidence includes timestamp, target identifier (redacted), scope, verification status, and verifier.
- [ ] Restore authority and procedure are documented and available before execution.
- [ ] RTO/RPO or environment-appropriate recovery expectations are documented.
- [ ] Backup/restore readiness is confirmed after target confirmation and before execution.
- [ ] No unrelated schema changes or deployments occur between backup/restore point and execution without re-approval.
- [ ] If backup/restore readiness cannot be verified, **NO GO**.

**No backup has been created or verified by this document.**

---

## 6) Execution Procedure Respecting the Migration's Own BEGIN/COMMIT

### Mandatory prohibition

**Do not use `scripts/migrate.cjs apply` for this migration until a separately reviewed and approved transaction-aware redesign exists.**

This prohibition applies even if `ALLOW_REMOTE_MIGRATIONS=1` is available. Option A redesign is a separate future task, not an execution shortcut.

### Why the prohibition exists

| Source-verified fact | Impact |
|---|---|
| `scripts/migrate.cjs apply` wraps execution as outer `BEGIN` -> `client.query(sql)` -> ledger `INSERT` -> outer `COMMIT`. | Runner assumes it owns the transaction boundary. |
| The migration file contains its own `BEGIN;` and `COMMIT;`. | Migration controls its own transaction boundary. |
| A migration-issued `COMMIT;` can commit the outer transaction started by `migrate.cjs`. | Breaks atomicity between schema changes and ledger insert. |
| After premature commit, `migrate.cjs` may attempt ledger insert/final commit outside the intended atomic unit. | Creates migration-success/ledger-failure or inconsistent ledger risk. |
| `migrate.cjs` rollback handling assumes its outer transaction is still active. | Error handling can become misleading/unsafe. |

### Proposed gated execution procedure (Option B)

1. **Gate A — Artifact & scope approval:** approve exact migration file, re-verified SHA256, target scope, and this Option B runbook.
2. **Gate B — Target & preflight approval:** complete Section 4 read-only checks on the approved target; resolve any drift as STOP.
3. **Gate C — Backup/restore readiness approval:** confirm verified backup/restore point and restore authority.
4. **Gate D — Execution approval:** name operator, reviewer, window, communication channel, and stop authority.
5. **Execution window control:** confirm no concurrent schema/app changes on the target.
6. **Run as standalone SQL script:** execute the reviewed artifact using an approved PostgreSQL client/session against the confirmed Neon target. Do **not** wrap with external `BEGIN/COMMIT`.
7. **Respect migration transaction:** allow the migration’s own `BEGIN;` / `COMMIT;` to control atomicity. Use client/session behavior that stops on error and reports errors clearly.
8. **Capture outcome:** record success/failure, redacted error details if any, and whether commit completed. Do not retry blindly.
9. **Post-execution verification:** complete Section 7 before any ledger recording or dependent rollout.
10. **Controlled ledger recording:** only after Section 7 passes, perform Section 8.
11. **Closeout:** complete Section 12 record.

**No execution steps in this document have been performed.**

---

## 7) Post-Execution Schema, Constraints, FK and Index Verification

> Read-only verification only. Perform only after an execution attempt outcome is captured.

### Schema/object verification checklist

- [ ] `permission_effect_enum` exists in `public` with labels exactly `ALLOW`, `DENY`.
- [ ] `"User".permission_version` exists as integer, `NOT NULL`, default `0`.
- [ ] `"UserPermissionOverride"` exists with expected columns:
  - `id` UUID PK default `gen_random_uuid()`
  - `user_id` UUID NOT NULL
  - `permission` `permission_enum` NOT NULL
  - `effect` `permission_effect_enum` NOT NULL
  - `reason` TEXT NOT NULL
  - `created_by` UUID NULL
  - `created_at` TIMESTAMPTZ NOT NULL default `NOW()`
  - `updated_at` TIMESTAMPTZ NOT NULL default `NOW()`

### Constraints, FKs, and indexes

- [ ] Unique constraint `UserPermissionOverride_user_permission_key` on `(user_id, permission)`.
- [ ] Check constraint `UserPermissionOverride_reason_not_blank` enforces `length(btrim(reason)) > 0`.
- [ ] FK `user_id` references `"User"(id)` with `ON DELETE CASCADE`.
- [ ] FK `created_by` references `"User"(id)` with `ON DELETE SET NULL`.
- [ ] Index `UserPermissionOverride_user_id_idx` on `(user_id)`.
- [ ] Index `UserPermissionOverride_created_by_idx` on `(created_by)`.

### Verification disposition

- [ ] All checks pass with evidence captured.
- [ ] No unrelated schema drift observed in scoped objects.
- [ ] If any check fails or is ambiguous: **STOP**, do not record ledger success, do not roll out dependent app behavior, escalate per Section 9.

---

## 8) Controlled Ledger Recording Only After Successful Verification

### Ledger contract (source-verified)

| Field | Expected value |
|---|---|
| Table | `schema_migrations` |
| Columns | `id SERIAL PRIMARY KEY`, `filename TEXT UNIQUE NOT NULL`, `checksum TEXT NOT NULL`, `applied_at TIMESTAMP NOT NULL DEFAULT NOW()` |
| Filename | `20261124_p1_user_permission_overrides.sql` |
| Checksum | SHA256 hex of exact executed migration artifact, re-verified before execution/recording |

### Controlled recording procedure

- [ ] **Gate E — Verification approval:** Section 7 completed and passed.
- [ ] Confirm no existing `schema_migrations` row for `20261124_p1_user_permission_overrides.sql`; if present, STOP and reconcile.
- [ ] Re-confirm checksum against the exact executed artifact.
- [ ] Insert ledger row in a separate, minimal, auditable transaction/statement after verification success.
- [ ] Read back inserted row and confirm filename/checksum/applied_at.
- [ ] Capture evidence (operator, time, target redacted, checksum, verification reference).
- [ ] **Gate F — Ledger reconciliation approval:** required for any non-standard reconciliation, including migration-success/ledger-failure.

**Never** insert a ledger row to hide an unverified, failed, or ambiguous migration outcome.

---

## 9) Failure Handling, Especially Migration-Success / Ledger-Failure

### Failure matrix

| Scenario | Required response |
|---|---|
| Preflight failure / drift / missing dependency | STOP. No execution. Escalate for review. |
| Backup/restore not verified | NO GO. |
| Execution error before `COMMIT` | Treat as rolled back unless proven otherwise; capture error; perform read-only verification; no ledger insert. |
| Error at/around `COMMIT` or ambiguous client outcome | STOP. Read-only reconcile schema objects and ledger state before any retry. |
| Execution succeeded but post-verification failed | STOP. No ledger success. No dependent rollout. Escalate for repair-forward or restore decision under separate approval. |
| **Migration success / ledger failure** | **Critical incident.** Do not rerun migration blindly. Freeze further migration applies on target. Read-only verify schema and ledger. If schema is correct and ledger row missing, perform controlled ledger reconciliation under Gate F with evidence. If schema is ambiguous/incorrect, STOP and escalate for repair/restore. |
| Ledger inserted but verification evidence incomplete | Treat as process failure; complete read-only verification immediately; escalate if verification fails. |
| Partial drift detected on retry consideration | STOP. No blind rerun. Compare actual object definitions to expected migration/schema. |
| Connection/session interruption | STOP. Reconcile object state and ledger row with read-only checks. |

### Migration-success / ledger-failure reconciliation checklist

- [ ] Declare incident: “schema committed, ledger unrecorded/mismatched.”
- [ ] Freeze further migration applies on target until reconciled.
- [ ] Read-only verify Section 7 schema/constraint/FK/index expectations.
- [ ] Read-only verify `schema_migrations` row absence/presence/mismatch.
- [ ] If schema correct and ledger missing: obtain Gate F approval; insert controlled ledger row; read back verify.
- [ ] If schema incorrect/partial/ambiguous: no ledger insert; escalate for repair/restore under separate approval.
- [ ] Record timeline, operator, evidence, and final disposition.

---

## 10) Hard Stop Conditions and Separate Approval Gates A–G

### Hard stop conditions

Stop immediately if any of the following is true:

- Exact Neon target is not positively identified.
- Exact migration artifact/SHA256 is not re-verified.
- Artifact differs from approved/reviewed version.
- Backup/restore readiness is not verified.
- Read-only preflight is incomplete or reveals drift/ambiguity.
- Any required dependency is missing/incompatible.
- Any existing object has unexpected shape, type, nullability, default, constraint, FK, index, or enum semantics.
- Unauthorized operator/environment/window.
- Concurrent unrelated schema/app deployment on target.
- Execution output is ambiguous or verification is incomplete.
- Anyone proposes `scripts/migrate.cjs apply` for this migration before separately reviewed and approved transaction-aware redesign.
- Any request to expose secrets, connection strings, tokens, or credential-bearing output.
- Any request to create invented evidence, approvals, or target identifiers.

### Separate approval gates

| Gate | Name | Approval scope | Required before |
|---|---|---|---|
| **A** | Artifact & Scope | Exact migration file, re-verified SHA256/size, Option B scope, non-goals | Any target-touching action |
| **B** | Target & Preflight | Specific redacted Neon target identity and read-only preflight disposition | Backup/execution scheduling |
| **C** | Backup/Restore Readiness | Verified backup/restore point, restore authority, recovery path | Execution |
| **D** | Execution | Named operator/reviewer, window, stop authority, standalone execution procedure | Running migration SQL |
| **E** | Post-Verification | Section 7 schema/constraint/FK/index verification passed | Ledger recording or dependent rollout |
| **F** | Ledger Reconciliation | Controlled ledger insert or incident reconciliation disposition | Writing `schema_migrations` row in non-standard/standard controlled recording |
| **G** | Deployment Compatibility | Application rollout/feature enablement sequencing and compatibility confirmation | Enabling dependent behavior in target environment |

**No gates are approved by this document.**

---

## 11) Application Compatibility and Deployment Boundaries

| Boundary | Guidance | Classification |
|---|---|---|
| Prisma schema alignment | Prisma schema already models `PermissionEffect`, `User.permissionVersion`, and `UserPermissionOverride`. DB post-state must match these mappings. | Source-verified |
| Application behavior | This runbook does not verify permission enforcement, API behavior, UI behavior, or runtime correctness. | Boundary / unknown |
| Deployment sequencing | Do not assume DB migration and app deployment can occur in arbitrary order. Coordinate separately under Gate G. | Proposal requirement |
| Feature enablement | Do not enable or rely on dependent feature behavior until schema verification and compatibility approval are complete. | Proposal requirement |
| Other migrations | This runbook covers only `20261124_p1_user_permission_overrides.sql`; `20261124_p1b_stock_transfer_lifecycle.sql` and others require separate review/gates. | Source-verified context / boundary |
| Runtime tests | No tests were run. Any smoke/write-capable tests require separate authorization and must respect environment safety. | Boundary |
| Rollback | Additive migration; no destructive rollback SQL is proposed. Restore/repair-forward requires separate approved plan. | Proposal boundary |

---

## 12) Closeout Record Template

> Fill in only with verified evidence. Do not invent values. Redact secrets.

```md
## M3 User Permission Overrides — Execution Closeout Record

### Document / Artifact
- Runbook: docs/runbooks/neon-m3-user-permission-overrides-execution.md
- Migration: prisma/migrations/20261124_p1_user_permission_overrides.sql
- Artifact SHA256 (re-verified): <value>
- Artifact byte size (re-verified): <value>
- Artifact source revision/worktree state: <value>

### Final State
- Final disposition: <NOT STARTED / NO GO / EXECUTED-VERIFIED / EXECUTED-VERIFICATION-FAILED / EXECUTED-LEDGER-PENDING / RECONCILED / ROLLED BACK / STOPPED>
- Neon execution occurred: <yes/no; must match owner confirmation and evidence>
- Local execution state: <unknown / verified not executed / verified executed>
- Staging execution state: <unknown / verified not executed / verified executed>
- Production execution state: <unknown / verified not executed / verified executed>
- Target identifier (redacted): <value>
- Target environment purpose: <dev/staging/preview/prod-equivalent/unknown>

### Approvals
- Gate A (Artifact & Scope): <approved/not approved> | approver: <name/role> | timestamp: <ts>
- Gate B (Target & Preflight): <approved/not approved> | approver: <name/role> | timestamp: <ts>
- Gate C (Backup/Restore Readiness): <approved/not approved> | approver: <name/role> | timestamp: <ts>
- Gate D (Execution): <approved/not approved> | approver: <name/role> | timestamp: <ts>
- Gate E (Post-Verification): <approved/not approved> | approver: <name/role> | timestamp: <ts>
- Gate F (Ledger Reconciliation): <approved/not approved/not required> | approver: <name/role> | timestamp: <ts>
- Gate G (Deployment Compatibility): <approved/not approved/not required> | approver: <name/role> | timestamp: <ts>

### Operators / Reviewers
- Operator: <name/role>
- Reviewer: <name/role>
- Stop authority: <name/role>
- Backup/restore authority: <name/role>

### Timestamps
- Preflight started/completed: <ts>
- Backup/restore readiness verified: <ts>
- Execution started/completed: <ts>
- Post-verification started/completed: <ts>
- Ledger recording/reconciliation completed: <ts>
- Closeout completed: <ts>

### Evidence Locations (redacted; no secrets)
- Preflight report: <location>
- Backup/restore evidence: <location>
- Execution log/output: <location>
- Post-verification evidence: <location>
- Ledger read-back evidence: <location>
- Incident/reconciliation record: <location or N/A>

### Verification Summary
- permission_effect_enum: <pass/fail/not checked>
- User.permission_version: <pass/fail/not checked>
- UserPermissionOverride table: <pass/fail/not checked>
- Unique/check constraints: <pass/fail/not checked>
- FKs (CASCADE/SET NULL): <pass/fail/not checked>
- Indexes: <pass/fail/not checked>
- schema_migrations row: <pass/fail/not checked/not applicable>

### Incidents / Deviations
- Incident occurred: <yes/no>
- Type: <none / preflight failure / execution failure / ambiguous commit / verification failure / migration-success-ledger-failure / other>
- Description: <redacted summary>
- Disposition: <resolved / escalated / pending>

### Follow-up Tasks
- [ ] <task> | owner: <name> | due: <date> | status: <open/closed>
- [ ] <task> | owner: <name> | due: <date> | status: <open/closed>
```

---

## Final Disposition

**PROPOSED RUNBOOK ONLY — NOT APPROVED FOR EXECUTION.**

No Neon migration execution has occurred, according to owner confirmation. Local, staging, and production execution states remain unknown unless separately verified. No backup, preflight, migration execution, or verification is implied by this document.