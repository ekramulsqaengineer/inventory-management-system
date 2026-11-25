# M4 Execution Runbook — `20261124_p1b_stock_transfer_lifecycle.sql`

> **PROPOSED RUNBOOK ONLY — NOT APPROVED FOR EXECUTION**
> 
> **REQUIRES SEPARATE EXPLICIT APPROVAL** before any execution, ledger-write, backup, restore, or environment-changing action.

**Status:** Draft execution runbook (Option B, dedicated procedure). This document does **not** authorize migration execution, database writes, backup/restore operations, ledger mutation, deployment, or Neon/Production access.

**Owner/request context:** M4 Option B execution runbook requested. Migration execution has **not** occurred on Neon or Production (no claim of execution is made). Environment state is **unknown unless separately verified**.

**Scope:** Only M4 migration `prisma/migrations/20261124_p1b_stock_transfer_lifecycle.sql`. Not for M3, not for other migrations, not for `scripts/migrate.cjs` redesign.

---

## 1. Source-Verified Facts

| Fact | Evidence (repo source) | Classification |
|---|---|---|
| Migration file: `prisma/migrations/20261124_p1b_stock_transfer_lifecycle.sql` | File present in repo | Source-verified |
| M4 is additive, forward-only, marked PREPARED ONLY / NOT EXECUTED | M4 lines 1-29 | Source-verified |
| M4 has pre-transaction enum additions before `BEGIN`: `ALTER TYPE permission_enum ADD VALUE IF NOT EXISTS 'STOCK_TRANSFER_DISPATCH';`, `... 'STOCK_TRANSFER_RETURN';`, `ALTER TYPE transfer_status_enum ADD VALUE IF NOT EXISTS 'PartiallyReceived';` | M4 lines 30-33 | Source-verified |
| M4 comment states enum ADD VALUE cannot run inside transaction block on some PG versions/configurations; IF NOT EXISTS for ADD VALUE requires PostgreSQL 12+ | M4 lines 25-28 | Source-verified |
| M4 transactional body: `BEGIN;` line 35, `COMMIT;` line 355 | M4 lines 35,355 | Source-verified |
| M4 adds `StockTransferItem` columns: `dispatched_quantity DOUBLE PRECISION NOT NULL DEFAULT 0`, `received_quantity ... DEFAULT 0`, `returned_quantity ... DEFAULT 0` (IF NOT EXISTS) | M4 lines 38-41 | Source-verified |
| M4 adds `StockTransfer` metadata columns: `approved_at/by`, `dispatched_at/by`, `received_completed_at/by`, `cancelled_at/by`, `rejected_at/by`, `legacy_reconciliation_required BOOLEAN NOT NULL DEFAULT FALSE`, `legacy_reconciliation_note TEXT NULL` (IF NOT EXISTS) | M4 lines 44-56 | Source-verified |
| M4 creates `StockTransferMovement` table if not exists with columns: `id UUID PK default gen_random_uuid()`, `transfer_id`, `transfer_item_id`, `product_id`, `source_warehouse_id`, `destination_warehouse_id`, `movement_type VARCHAR(30) CHECK IN ('DISPATCH','RECEIVE','RETURN')`, `quantity DOUBLE PRECISION CHECK (quantity > 0)`, `reason`, `reference_id`, `reference_type`, `actor_user_id`, `occurred_at TIMESTAMPTZ DEFAULT NOW()`, `created_at TIMESTAMPTZ DEFAULT NOW()`; FKs to StockTransfer/StockTransferItem/Product/Warehouse/User with ON DELETE RESTRICT | M4 lines 59-74 | Source-verified |
| M4 creates indexes for StockTransferMovement: `transfer_id, transfer_item_id, product_id, actor_user_id, occurred_at` (IF NOT EXISTS) | M4 lines 76-80 | Source-verified |
| M4 performs evidence-gated legacy backfill updates on `StockTransferItem` and `StockTransfer`, sets `legacy_reconciliation_required`/note for ambiguous/inconsistent legacy rows; includes no StockBalance mutation | M4 lines 82-355, esp. 126-349 | Source-verified |
| `scripts/migrate.cjs apply` wraps each file in outer `BEGIN`; `client.query(sql)`; insert `schema_migrations`; `COMMIT`; on error `ROLLBACK` | `scripts/migrate.cjs:59-70` | Source-verified |
| `scripts/migrate.cjs` checksum is SHA256 hex of raw UTF-8 file content | `scripts/migrate.cjs:28-30,55-56` | Source-verified |
| M4 depends on existing enums/tables: `permission_enum`, `transfer_status_enum`, `StockTransfer`, `StockTransferItem`, `Product`, `Warehouse`, `User` | M4 SQL references | Source-verified |
| Initial migration shows `transfer_status_enum` includes Draft/Pending/Approved/InTransit/Received/Rejected/Cancelled (no `PartiallyReceived`) | `prisma/migrations/20240101_initial.sql` context (previously reviewed) | Source-verified |

## 2. Explicit Prohibitions / Stop Conditions

- **MUST NOT** use `scripts/migrate.cjs apply` for M4 in its current form. Runner outer `BEGIN` conflicts with M4 pre-transaction `ALTER TYPE ... ADD VALUE` and with M4’s own `BEGIN/COMMIT`, creating failure/atomicity/ledger risk.
- **MUST NOT** wrap the entire M4 file in an outer transaction.
- **MUST NOT** split/edit the M4 SQL file without separate review/approval (this runbook assumes file executed as-is).
- **MUST NOT** execute on Neon/Production without separate explicit approval.
- **MUST NOT** write `schema_migrations` ledger row until post-execution verification passes.
- **MUST NOT** blindly rerun M4 after ambiguous or partial failure. M4 has non-transactional preamble enum additions.
- **STOP** on checksum mismatch, unknown target, missing backup/restore verification, PG incompatibility, unexpected pre-state, ambiguous execution outcome, or failed verification.

## 3. Neon Production Target Identity Gate (REQUIRES SEPARATE EXPLICIT APPROVAL)

> **MANDATORY for any Neon Production execution.** No execution may proceed until all identity fields are verified and matched to the approved change record.

| Identity field | Required evidence | Verified by operator | Independently reviewed | Status |
|---|---|---|---|---|
| Neon Project name and ID | Neon Console + approved change record | [ ] | [ ] | Unknown / must confirm |
| Production Branch name and ID | Neon Console + approved change record | [ ] | [ ] | Unknown / must confirm |
| Branch type confirmation (Production; not dev/preview/ephemeral) | Neon Console branch details | [ ] | [ ] | Unknown / must confirm |
| Database name | Neon Console / approved change record | [ ] | [ ] | Unknown / must confirm |
| Authorized role name | Approved change record / Neon Console | [ ] | [ ] | Unknown / must confirm |
| Non-secret endpoint/host fingerprint (redacted identifier only; no secret) | Approved change record | [ ] | [ ] | Unknown / must confirm |
| All details match approved change record | Change record cross-check | [ ] | [ ] | Unknown / must confirm |
| M3/M4 sequencing decision confirmed | Approved change record | [ ] | [ ] | Unknown / must confirm |

**Controls:**
- Require **independent reviewer confirmation** before any future execution.
- Perform a **read-only target identity verification** in the approved session before execution (record non-secret evidence only).
- **STOP** if any identity field is missing, ambiguous, mismatched, or unverified.

## 3A. Branch Misdirection Protection (MANDATORY)

- **Explicitly prohibit** Development, Preview, ephemeral, or unapproved branches as execution targets.
- Confirm the target is the intended **Neon Production** branch only; never infer from connection string name alone.
- Require read-only target identity verification before any future execution and record non-secret fingerprint in the evidence register.
- **STOP** on uncertainty, mismatch, missing evidence, or inability to prove Production branch identity.
- Do not reuse credentials/endpoints from prior sessions without re-verification against the approved change record.

## 4. Neon PITR / Backup / Restore Readiness (REQUIRES SEPARATE EXPLICIT APPROVAL)

Before any execution, collect and record evidence:

- [ ] **PITR availability and retention window** confirmed in Neon Console for the approved Production project/branch.
- [ ] **Restore point timestamp** identified and recorded (UTC).
- [ ] **Selected Neon restore method** documented (e.g., Neon branch-from-point-in-time/restore workflow approved for Production; exact method as approved by owner).
- [ ] **Restore-readiness evidence** captured (procedure reviewed, access/permissions confirmed, restore path validated as available). **No claim of backup or restorability without evidence.**
- [ ] **Restore owner and authority** identified.
- [ ] **Approved RTO/RPO** recorded.
- [ ] **Post-restore validation plan** documented (what schema/data/ledger/app checks will confirm restoration).
- [ ] M4 data-backfill risk acknowledged: legacy StockTransfer/StockTransferItem updates occur inside M4 transaction, but enum preamble is non-transactional.
- [ ] Backup/restore evidence contains **no secrets/credentials/connection strings**.

**Stop condition:** No verified backup/restore/PITR readiness path = no execution.

## 4A. Production Pre-Check Evidence Register (REQUIRED BEFORE ANY EXECUTION)

Record all fields before any execution/ledger-write approval decision. Do not include secrets.

| Evidence item | Required value/evidence | Recorded by | Reviewed by | Status |
|---|---|---|---|---|
| Target identity fingerprint (non-secret) | Project/branch/db/role/host fingerprint matching change record |  |  |  |
| Timestamp (UTC) and operator |  |  |  |  |
| Independent reviewer |  |  |  |  |
| `schema_migrations` structure and filename state | Columns/uniqueness + M4 filename row state |  |  |  |
| Schema/object dependency checks | StockTransfer/Item/Product/Warehouse/User/StockMovement/StockTransferMovement state |  |  |  |
| Actual Neon Production PostgreSQL version | `SHOW server_version` / `server_version_num`; recorded and approved |  |  |  |
| Enum state baseline | `permission_enum`, `transfer_status_enum` current labels; M4-required additions absent/present as expected |  |  |  |
| StockMovement dependency baseline | Table exists; M4-referenced columns present |  |  |  |
| Legacy transfer/backfill baseline | Status distribution, candidate counts, reconciliation-risk baseline, impact assessment |  |  |  |
| Approved reconciliation plan for legacy backfill | Owner-approved plan for flagged/reconciled transfers |  |  |  |
| Exact artifact SHA256 and file size | Canonical migrate.cjs method; reviewed == execution artifact |  |  |  |
| Backup/PITR/restore readiness evidence | PITR window, restore point, method, owner, RTO/RPO |  |  |  |
| Non-transactional enum preamble partial-failure risk acceptance | Explicit approval recorded |  |  |  |
| Stop-condition review | Any mismatch/ambiguity recorded |  |  |  |

## 4B. Change Control and Approvals (REQUIRES SEPARATE EXPLICIT APPROVAL)

| Control | Required | Status |
|---|---|---|
| Change ticket/reference | Approved ticket/record ID | Unknown / must confirm |
| Approved execution window | Date/time/timezone + maintenance window | Unknown / must confirm |
| Authorized operator | Named individual | Unknown / must confirm |
| Independent reviewer | Named individual | Unknown / must confirm |
| Execution approver | Named approver | Unknown / must confirm |
| Separate ledger INSERT approver | Named approver (separate from execution approval) | Unknown / must confirm |
| Restore/incident decision authority | Named authority | Unknown / must confirm |
| Escalation/contact path | Approved on-call/escalation contacts recorded in approved change record (no secrets) | Unknown / must confirm |
| Post-execution verification and closeout sign-off | Required after verification/ledger reconciliation | Unknown / must confirm |

## 4C. Connection Safety (MANDATORY)

- Credentials must only be obtained and handled by an **authorized operator** through approved secure channels.
- **Never paste** connection strings, passwords, tokens, or secrets into ChatGPT, tickets, logs, screenshots, or reports.
- Verify the endpoint/target identity against the approved Neon Production target **before any future execution**.
- Use least-privilege authorized role only; do not use unapproved admin/shared credentials.
- Record only non-secret target fingerprints in evidence.

## 5. SHA256 Checksum Verification (REQUIRES SEPARATE EXPLICIT APPROVAL for execution package)

### Read-only checks
- Confirm exact artifact: `prisma/migrations/20261124_p1b_stock_transfer_lifecycle.sql`.
- Compute SHA256 using the **same canonical method as `scripts/migrate.cjs`**:
  - Read file content exactly as `fs.readFileSync(full, 'utf8')` (`scripts/migrate.cjs:55`).
  - Compute SHA256 hex digest of that UTF-8 content: `crypto.createHash('sha256').update(content).digest('hex')` (`scripts/migrate.cjs:28-30`).
- **Do not introduce newline/encoding normalization** (no CRLF/LF conversion, no BOM removal/change, no reformatting, no copy/paste transform). The execution artifact must be byte-for-byte/content-identical to the reviewed artifact as read by the canonical method.
- Record: artifact path, file size (bytes), SHA256, git commit/worktree state, reviewer, UTC timestamp.
- **STOP** if checksum/size mismatch, artifact ambiguity, or any difference between reviewed artifact and execution artifact. Re-approval required before any execution.

## 6. PostgreSQL Version / Compatibility Pre-checks (READ-ONLY)

> M4 uses `ALTER TYPE ... ADD VALUE IF NOT EXISTS` before `BEGIN`. PostgreSQL restricts `ALTER TYPE ... ADD VALUE` inside a transaction block; `IF NOT EXISTS` for ADD VALUE requires PostgreSQL 12+.

**Neon Production requirement:** Record the **actual Neon Production PostgreSQL version** (`server_version` and `server_version_num`) in the pre-check evidence register and obtain compatibility sign-off. **STOP** if the version does not satisfy the documented migration compatibility requirement or if ADD VALUE transaction-block behavior is uncertain for the target.

```sql
-- READ-ONLY: PostgreSQL version (record actual Neon Production version)
SHOW server_version;
SELECT current_setting('server_version_num')::int AS server_version_num;
```

```sql
-- READ-ONLY: confirm enum types exist (baseline evidence)
SELECT n.nspname, t.typname
FROM pg_type t
JOIN pg_namespace n ON n.oid = t.typnamespace
WHERE n.nspname='public' AND t.typname IN ('permission_enum','transfer_status_enum')
ORDER BY t.typname;
```

```sql
-- READ-ONLY: current enum labels (baseline evidence)
SELECT t.typname, e.enumlabel
FROM pg_enum e
JOIN pg_type t ON t.oid = e.enumtypid
JOIN pg_namespace n ON n.oid = t.typnamespace
WHERE n.nspname='public' AND t.typname IN ('permission_enum','transfer_status_enum')
ORDER BY t.typname, e.enumsortorder;
```

**Required baseline evidence:** capture and review current `permission_enum` and `transfer_status_enum` labels before execution; confirm whether `STOCK_TRANSFER_DISPATCH`, `STOCK_TRANSFER_RETURN`, and `PartiallyReceived` are already present/absent as expected.  
**Stop conditions:** actual Neon Production PG version incompatible/uncertain; missing `permission_enum`/`transfer_status_enum`; unexpected enum type shape; uncertainty about ADD VALUE behavior on target.

## 7. Existing Schema and Ledger Pre-checks (READ-ONLY)

### 7.1 Ledger pre-check

```sql
-- READ-ONLY: verify schema_migrations table exists
SELECT to_regclass('public.schema_migrations') AS schema_migrations_regclass;
```

```sql
-- READ-ONLY: verify schema_migrations required columns match scripts/migrate.cjs assumptions
SELECT column_name, data_type, is_nullable, column_default
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'schema_migrations'
ORDER BY ordinal_position;
```
Expected columns (per `scripts/migrate.cjs:36-43`): `id` (integer/serial, NOT NULL), `filename` (text, NOT NULL), `checksum` (text, NOT NULL), `applied_at` (timestamp without time zone/timestamp, NOT NULL, default NOW()).

```sql
-- READ-ONLY: verify unique constraint/index on filename
SELECT conname, contype, pg_get_constraintdef(c.oid) AS definition
FROM pg_constraint c
JOIN pg_class t ON t.oid = c.conrelid
JOIN pg_namespace n ON n.oid = t.relnamespace
WHERE n.nspname = 'public' AND t.relname = 'schema_migrations'
ORDER BY conname;
```

```sql
-- READ-ONLY: supplemental index check
SELECT indexname, indexdef
FROM pg_indexes
WHERE schemaname = 'public' AND tablename = 'schema_migrations'
ORDER BY indexname;
```

```sql
-- READ-ONLY: check whether M4 is already recorded
SELECT id, filename, checksum, applied_at
FROM schema_migrations
WHERE filename = '20261124_p1b_stock_transfer_lifecycle.sql';
```

**STOP on mismatch:** if `schema_migrations` structure/uniqueness differs from `scripts/migrate.cjs` assumptions, do not alter the ledger schema and do not write ledger rows; escalate for separate review.

### 7.2 Dependency/object pre-checks

```sql
-- READ-ONLY: core tables
SELECT to_regclass('public."StockTransfer"') AS stock_transfer,
       to_regclass('public."StockTransferItem"') AS stock_transfer_item,
       to_regclass('public."Product"') AS product,
       to_regclass('public."Warehouse"') AS warehouse,
       to_regclass('public."User"') AS user_table,
       to_regclass('public."StockTransferMovement"') AS stock_transfer_movement,
       to_regclass('public."StockMovement"') AS stock_movement;
```

```sql
-- READ-ONLY: StockMovement dependency check (columns actually referenced by M4 source)
-- M4 backfill references: reference_id, reference_type, product_id, warehouse_id, transaction_type, quantity
-- (evidence: prisma/migrations/20261124_p1b_stock_transfer_lifecycle.sql lines ~141-320)
SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'StockMovement'
  AND column_name IN ('reference_id','reference_type','product_id','warehouse_id','transaction_type','quantity')
ORDER BY column_name;
```
**Stop condition:** `StockMovement` missing or any M4-referenced column missing/unexpected; do not invent columns or assumptions.

```sql
-- READ-ONLY: StockTransferItem columns
SELECT column_name, data_type, is_nullable, column_default
FROM information_schema.columns
WHERE table_schema='public' AND table_name='StockTransferItem'
ORDER BY ordinal_position;
```

```sql
-- READ-ONLY: StockTransfer columns
SELECT column_name, data_type, is_nullable, column_default
FROM information_schema.columns
WHERE table_schema='public' AND table_name='StockTransfer'
ORDER BY ordinal_position;
```

```sql
-- READ-ONLY: existing StockTransfer status distribution (legacy backfill context)
SELECT status, COUNT(*)::bigint AS cnt
FROM "StockTransfer"
GROUP BY status
ORDER BY cnt DESC, status;
```

```sql
-- READ-ONLY: StockTransferMovement pre-existence check
SELECT column_name, data_type, is_nullable, column_default
FROM information_schema.columns
WHERE table_schema='public' AND table_name='StockTransferMovement'
ORDER BY ordinal_position;
```

**Stop conditions:** M4 already ledgered unexpectedly; missing dependencies; unexpected conflicting table/column shapes; target not confirmed.

## 8. Standalone Execution Procedure (REQUIRES SEPARATE EXPLICIT APPROVAL)

> **EXECUTION COMMAND — REQUIRES SEPARATE EXPLICIT APPROVAL. DO NOT RUN WITHOUT APPROVAL.**

### Rules
- Execute M4 **as-is**, standalone. Do **not** wrap the whole file in an outer transaction.
- M4 preamble enum ADD VALUE statements (lines 31-33) must run **outside** a transaction block.
- M4 transactional body (lines 35-355) must run as M4’s own transaction.
- Do **not** use `scripts/migrate.cjs apply`.
- Do **not** split file into ad-hoc fragments unless a separately reviewed/approved procedure explicitly requires it; default is execute the unchanged file as a script.

### Execution command template (placeholder — approved run record only)

```text
# EXECUTION — REQUIRES SEPARATE EXPLICIT APPROVAL
# Run M4 SQL file as-is with an approved PostgreSQL client that honors script boundaries.
# Do NOT wrap with outer BEGIN/COMMIT. Do NOT use scripts/migrate.cjs apply.
# Example shape only; verify exact client/tooling approved for target:
psql "<APPROVED_TARGET_CONNECTION>" -v ON_ERROR_STOP=1 -f prisma/migrations/20261124_p1b_stock_transfer_lifecycle.sql
```

**Operator requirements:**
- Capture full stdout/stderr and exit status.
- Record start/end UTC timestamps, operator, reviewer, target identifier (non-secret), artifact checksum.
- Any error/timeout/disconnect/ambiguity = **STOP** and go to Section 11.

## 9. Post-Execution Verification (READ-ONLY)

> Run before ledger write. All checks must pass.

### 9.1 Enum verification

```sql
-- READ-ONLY: permission_enum additions
SELECT e.enumlabel
FROM pg_enum e JOIN pg_type t ON t.oid=e.enumtypid JOIN pg_namespace n ON n.oid=t.typnamespace
WHERE n.nspname='public' AND t.typname='permission_enum'
ORDER BY e.enumsortorder;
```
Expected includes: `STOCK_TRANSFER_DISPATCH`, `STOCK_TRANSFER_RETURN`.

```sql
-- READ-ONLY: transfer_status_enum addition
SELECT e.enumlabel
FROM pg_enum e JOIN pg_type t ON t.oid=e.enumtypid JOIN pg_namespace n ON n.oid=t.typnamespace
WHERE n.nspname='public' AND t.typname='transfer_status_enum'
ORDER BY e.enumsortorder;
```
Expected includes: `PartiallyReceived` (and existing statuses retained).

### 9.2 StockTransferItem/StockTransfer column verification

```sql
-- READ-ONLY
SELECT column_name, data_type, is_nullable, column_default
FROM information_schema.columns
WHERE table_schema='public' AND table_name='StockTransferItem'
  AND column_name IN ('dispatched_quantity','received_quantity','returned_quantity')
ORDER BY column_name;
```

```sql
-- READ-ONLY
SELECT column_name, data_type, is_nullable, column_default
FROM information_schema.columns
WHERE table_schema='public' AND table_name='StockTransfer'
  AND column_name IN (
    'approved_at','approved_by','dispatched_at','dispatched_by',
    'received_completed_at','received_completed_by','cancelled_at','cancelled_by',
    'rejected_at','rejected_by','legacy_reconciliation_required','legacy_reconciliation_note'
  )
ORDER BY column_name;
```

### 9.3 StockTransferMovement table/constraint/index verification

```sql
-- READ-ONLY: table exists and columns
SELECT column_name, data_type, is_nullable, column_default
FROM information_schema.columns
WHERE table_schema='public' AND table_name='StockTransferMovement'
ORDER BY ordinal_position;
```

```sql
-- READ-ONLY: constraints (verify by definition; unnamed CHECK/FK/PK names may vary)
SELECT conname, contype, pg_get_constraintdef(c.oid) AS definition
FROM pg_constraint c
JOIN pg_class t ON t.oid = c.conrelid
JOIN pg_namespace n ON n.oid = t.relnamespace
WHERE n.nspname='public' AND t.relname='StockTransferMovement'
ORDER BY conname;
```
Expected by definition (per M4 source, lines 59-74): PK on `id`; FK `transfer_id -> "StockTransfer"(id) ON DELETE RESTRICT`; FK `transfer_item_id -> "StockTransferItem"(id) ON DELETE RESTRICT`; FK `product_id -> "Product"(id) ON DELETE RESTRICT`; FK `source_warehouse_id -> "Warehouse"(id) ON DELETE RESTRICT`; FK `destination_warehouse_id -> "Warehouse"(id) ON DELETE RESTRICT`; FK `actor_user_id -> "User"(id) ON DELETE RESTRICT`; CHECK `movement_type IN ('DISPATCH','RECEIVE','RETURN')`; CHECK `quantity > 0`. Do not invent constraint names; accept DB-generated names if definitions match.

```sql
-- READ-ONLY: indexes (exact names from M4 migration source)
SELECT indexname, indexdef
FROM pg_indexes
WHERE schemaname='public' AND tablename='StockTransferMovement'
ORDER BY indexname;
```
Expected exact index names (per M4 lines 76-81): `StockTransferMovement_transfer_id_idx`, `StockTransferMovement_transfer_item_id_idx`, `StockTransferMovement_product_id_idx`, `StockTransferMovement_actor_user_id_idx`, `StockTransferMovement_occurred_at_idx`, `StockTransferMovement_type_idx`.

### 9.4 Legacy backfill / reconciliation verification

> **Required before execution approval:** complete legacy transfer/backfill impact assessment and obtain an **approved reconciliation plan** for flagged/reconciled transfers. Record baseline evidence in the Production Pre-Check Evidence Register.

```sql
-- READ-ONLY: reconciliation flags summary
SELECT legacy_reconciliation_required, COUNT(*)::bigint AS cnt
FROM "StockTransfer"
GROUP BY legacy_reconciliation_required
ORDER BY legacy_reconciliation_required;
```

```sql
-- READ-ONLY: sample flagged transfers for review
SELECT id, transfer_number, status, legacy_reconciliation_required, legacy_reconciliation_note
FROM "StockTransfer"
WHERE legacy_reconciliation_required = TRUE
ORDER BY created_at DESC NULLS LAST
LIMIT 100;
```

```sql
-- READ-ONLY: counter sanity checks
SELECT sti.id, sti.transfer_id, sti.quantity, sti.dispatched_quantity, sti.received_quantity, sti.returned_quantity
FROM "StockTransferItem" sti
WHERE sti.dispatched_quantity < 0
   OR sti.received_quantity < 0
   OR sti.returned_quantity < 0
   OR (sti.received_quantity + sti.returned_quantity) > sti.dispatched_quantity
   OR sti.dispatched_quantity > sti.quantity
LIMIT 100;
```

```sql
-- READ-ONLY: movement row count sanity
SELECT movement_type, COUNT(*)::bigint AS cnt, COALESCE(SUM(quantity),0) AS total_qty
FROM "StockTransferMovement"
GROUP BY movement_type
ORDER BY movement_type;
```

**Stop condition:** missing enum/table/column/constraint/index; counter sanity failures; unexpected reconciliation state; inability to explain results; missing legacy backfill impact assessment; or missing approved reconciliation plan.

## 10. Controlled `schema_migrations` Ledger Reconciliation (REQUIRES SEPARATE EXPLICIT APPROVAL)

> **LEDGER WRITE — REQUIRES SEPARATE EXPLICIT APPROVAL. DO NOT RUN WITHOUT APPROVAL.**
> 
> Write ledger row only after Sections 5-9 pass with recorded evidence.

### 10.1 Read-only ledger pre-check (required before insert)

```sql
-- READ-ONLY: confirm M4 ledger state before any write
SELECT id, filename, checksum, applied_at
FROM schema_migrations
WHERE filename = '20261124_p1b_stock_transfer_lifecycle.sql';
```

Decision:
- **No row + schema/data verification passed + checksum approved:** proceed to controlled fail-hard insert (separate explicit approval required).
- **Row exists with same filename and same approved checksum:** no insert; treat as already reconciled only if schema/data verification also passes.
- **Row exists with same filename but different checksum:** **STOP**. Checksum mismatch incident; no write. Never auto-repair/update.
- **Any ambiguity:** **STOP**. Manual reconciliation required.

### 10.2 Ledger insert (fail-hard; REQUIRES SEPARATE EXPLICIT APPROVAL)

```sql
-- LEDGER WRITE — REQUIRES SEPARATE EXPLICIT APPROVAL
-- Preconditions: Section 10.1 confirmed NO existing row for this filename;
-- Sections 5-9 passed; approved SHA256 is <SHA256_HEX>.
-- Do NOT use ON CONFLICT DO NOTHING. Do NOT auto-update/replace existing checksum.
INSERT INTO schema_migrations (filename, checksum)
VALUES ('20261124_p1b_stock_transfer_lifecycle.sql', '<SHA256_HEX>')
RETURNING id, filename, checksum, applied_at;
```

**Rules:**
- Run only as an isolated, approved statement after evidence review.
- If pre-check found any existing row, **do not run** this insert.
- If INSERT returns no row, raises unique conflict/error, or any error occurs: **STOP**. Do not retry blindly; perform read-only reconciliation.
- Never automatically update or replace an existing checksum.

### 10.3 Post-ledger verification (READ-ONLY)

```sql
-- READ-ONLY: verify ledger row has exact filename AND approved checksum
SELECT id, filename, checksum, applied_at
FROM schema_migrations
WHERE filename = '20261124_p1b_stock_transfer_lifecycle.sql';
```

**Pass criteria:** exactly one row exists; `filename` equals `20261124_p1b_stock_transfer_lifecycle.sql`; `checksum` equals the approved SHA256 for the exact executed artifact.  
**Stop condition:** missing row, checksum mismatch, multiple/unexpected rows, or any insert error. Treat as reconciliation incident; **never auto-repair or update existing ledger row**.

## 11. Failure and Ambiguous-Outcome Recovery

| Scenario | Required action |
|---|---|
| Preamble enum ADD VALUE fails (before BEGIN) | STOP. No ledger write. Verify which enum labels exist. Enum additions may be absent/partial depending on failure point; reconcile before retry. |
| Preamble succeeds, transactional body fails/rolls back | STOP. No ledger write. Enum additions may already persist (non-transactional). Transactional DDL/backfill rolled back. Requires reconciliation before any rerun. |
| Body commits but post-check fails | STOP. No ledger write. Incident/reconciliation required. |
| Ambiguous outcome (timeout/disconnect/crash/unknown) | **STOP. No blind rerun.** Perform read-only checks: enum labels, table/columns, indexes/constraints, movement rows, reconciliation flags, ledger row. Build evidence package before any decision. |
| Applied but unledgered | Do not rerun M4. Reconcile ledger only after full verification and approval. |
| Ledger row exists with checksum mismatch | STOP. Incident; do not overwrite silently. Never auto-repair/update existing ledger row. |

### 11.1 M4 Enum/Body Partial-Failure Recovery Matrix (required before any rerun decision)

> **No rerun until this matrix is reviewed and separately approved.**  
> **Explicit acceptance required before execution:** The M4 enum preamble (lines 31-33) is non-transactional; partial-failure risk must be explicitly accepted in the approved change record. Preserve the no-blind-rerun rule.

| Check item | Evidence query/result (read-only) | Present/Absent/Unclear | Notes / decision |
|---|---|---:|---|
| `permission_enum` contains `STOCK_TRANSFER_DISPATCH` | pg_enum check |  |  |
| `permission_enum` contains `STOCK_TRANSFER_RETURN` | pg_enum check |  |  |
| `transfer_status_enum` contains `PartiallyReceived` | pg_enum check |  |  |
| `StockTransferItem` lifecycle columns exist (`dispatched_quantity`, `received_quantity`, `returned_quantity`) | information_schema.columns |  |  |
| `StockTransfer` lifecycle/reconciliation columns exist (all M4-added columns) | information_schema.columns |  |  |
| `StockTransferMovement` table exists with expected columns/constraints/indexes | to_regclass/columns/constraints/indexes |  |  |
| `StockMovement` dependency present and M4-referenced columns intact | to_regclass/columns |  |  |
| Legacy backfill/counter state consistent (no sanity-check violations) | Section 9.4 queries |  |  |
| `legacy_reconciliation_required`/note state reviewed | Section 9.4 queries |  |  |
| `schema_migrations` row for M4 exists | schema_migrations select |  |  |
| Ledger checksum equals approved SHA256 (if row exists) | schema_migrations select + checksum compare |  |  |
| Operator decision (no rerun / reconcile ledger / other approved action) | Approved incident record |  |  |

**Rule:** Any `Unclear` or conflicting state = STOP. No rerun/blind retry until matrix is complete, reviewed, and separately approved.

**M4-specific warning:** Because lines 31-33 run outside M4’s transaction, partial completion is possible. Blind rerun can compound ambiguity.

## 12. Change Control, Approvals, and Sign-offs (REQUIRES SEPARATE EXPLICIT APPROVAL)

| Control / Sign-off | Required | Status |
|---|---|---|
| Change ticket/reference | Approved change record ID | Unknown / must confirm |
| Approved execution window | Date/time/timezone + maintenance window | Unknown / must confirm |
| Authorized operator | Named individual; secure-channel credential handling only | Unknown / must confirm |
| Independent reviewer | Named individual; confirms identity/prechecks/evidence | Unknown / must confirm |
| Execution approver | Named approver; separate explicit execution approval | Unknown / must confirm |
| Separate ledger INSERT approver | Named approver; separate explicit ledger-write approval | Unknown / must confirm |
| Restore/incident decision authority | Named authority for PITR/restore/abort decisions | Unknown / must confirm |
| Escalation/contact path | Approved on-call/escalation contacts (no secrets) | Unknown / must confirm |
| Neon Production target identity gate sign-off | Project/branch/db/role/fingerprint verified and matched | Unknown / must confirm |
| Backup/PITR/restore readiness sign-off | Evidence complete; no claim without evidence | Unknown / must confirm |
| Artifact checksum/size sign-off | Canonical migrate.cjs method; reviewed == execution artifact | Unknown / must confirm |
| PostgreSQL compatibility sign-off | Actual Neon Production PG version recorded; compatible | Unknown / must confirm |
| M4 enum/StockMovement/backfill baseline sign-off | Baseline evidence + impact assessment + reconciliation plan approved | Unknown / must confirm |
| Non-transactional enum preamble risk acceptance | Explicit acceptance of partial-failure risk | Unknown / must confirm |
| Post-execution schema/data/backfill verification sign-off | Section 9 passed | Unknown / must confirm |
| Post-execution verification and closeout sign-off | Final evidence package complete | Unknown / must confirm |

## 13. Final Statement

This runbook is **PROPOSED ONLY — NOT APPROVED FOR EXECUTION**. M4 has **not** been executed on Neon or Production by this document. Neon Production readiness is **not claimed** until all required evidence, identity gates, backup/PITR readiness, pre-check evidence, approvals, and sign-offs are complete. All execution and ledger-write actions require separate explicit approval. `scripts/migrate.cjs apply` must **not** be used for M4 in its current form. No automatic checksum replacement, no ledger repair, and no blind rerun after partial/ambiguous execution. The M4 non-transactional enum preamble partial-failure risk must be explicitly accepted before execution.