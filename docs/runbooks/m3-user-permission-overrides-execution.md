# M3 Execution Runbook — `20261124_p1_user_permission_overrides.sql`

> **PROPOSED RUNBOOK ONLY — NOT APPROVED FOR EXECUTION**
> 
> **REQUIRES SEPARATE EXPLICIT APPROVAL** before any execution, ledger-write, backup, restore, or environment-changing action.

**Status:** Draft execution runbook (Option B, dedicated procedure). This document does **not** authorize migration execution, database writes, backup/restore operations, ledger mutation, deployment, or Neon/Production access.

**Owner/request context:** M3/M4 Option B execution runbooks were requested. Migration execution has **not** occurred on Neon or Production (no claim of execution is made). Environment state is **unknown unless separately verified**.

**Scope:** Only M3 migration `prisma/migrations/20261124_p1_user_permission_overrides.sql`. Not for M4, not for any other migration, not for `scripts/migrate.cjs` redesign.

---

## 1. Source-Verified Facts

| Fact | Evidence (repo source) | Classification |
|---|---|---|
| Migration file: `prisma/migrations/20261124_p1_user_permission_overrides.sql` | File present in repo | Source-verified |
| M3 is additive and marked PREPARED ONLY / NOT EXECUTED in header | M3 lines 1-21 | Source-verified |
| M3 contains own transaction: `BEGIN;` line 22, `COMMIT;` line 58 | M3 SQL | Source-verified |
| M3 creates `permission_effect_enum` as `('ALLOW','DENY')` if absent via `pg_type/pg_namespace` guard | M3 lines 24-34 | Source-verified |
| M3 adds `"User".permission_version INTEGER NOT NULL DEFAULT 0` with `IF NOT EXISTS` | M3 lines 36-37 | Source-verified |
| M3 creates `"UserPermissionOverride"` if not exists with columns: `id UUID PK DEFAULT gen_random_uuid()`, `user_id UUID NOT NULL REFERENCES "User"(id) ON DELETE CASCADE`, `permission permission_enum NOT NULL`, `effect permission_effect_enum NOT NULL`, `reason TEXT NOT NULL`, `created_by UUID NULL REFERENCES "User"(id) ON DELETE SET NULL`, `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`, `updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()` | M3 lines 39-50 | Source-verified |
| M3 constraints: `UNIQUE (user_id, permission)` named `UserPermissionOverride_user_permission_key`; `CHECK (length(btrim(reason)) > 0)` named `UserPermissionOverride_reason_not_blank` | M3 lines 48-49 | Source-verified |
| M3 indexes: `UserPermissionOverride_user_id_idx` on `(user_id)`, `UserPermissionOverride_created_by_idx` on `(created_by)`, both `IF NOT EXISTS` | M3 lines 52-56 | Source-verified |
| `scripts/migrate.cjs` applies pending files in lex order; creates `schema_migrations` if missing (`filename TEXT UNIQUE`, `checksum TEXT`, `applied_at TIMESTAMP DEFAULT NOW()`) | `scripts/migrate.cjs:36-49` | Source-verified |
| `scripts/migrate.cjs` checksum is SHA256 hex of raw file content (`fs.readFileSync(full,"utf8")`) | `scripts/migrate.cjs:28-30,55-56` | Source-verified |
| `scripts/migrate.cjs apply` wraps each file in outer `BEGIN`; executes `client.query(sql)`; inserts `schema_migrations`; `COMMIT`; on error `ROLLBACK` | `scripts/migrate.cjs:59-70` | Source-verified |
| `scripts/migrate.cjs` refuses non-local DB unless `ALLOW_REMOTE_MIGRATIONS=1` | `scripts/migrate.cjs:21-24` | Source-verified |
| Prisma schema models `PermissionEffect` -> `permission_effect_enum`, `User.permissionVersion` -> `permission_version`, `UserPermissionOverride` -> `"UserPermissionOverride"` | `prisma/schema.prisma:107-175` | Source-verified |
| Previously reported local M3 artifact: 2359 bytes, SHA256 `fffb09b2d1bbf32a969d92e0b7a5af4843989b192d663b8fe77dbbc39d4935eb` | Prior read-only worktree inspection | Previously reported local value; **re-verify before execution** |

## 2. Explicit Prohibitions / Stop Conditions

- **MUST NOT** use `scripts/migrate.cjs apply` for M3 in its current form. The runner wraps files in an outer transaction and conflicts with M3’s own `BEGIN/COMMIT`, creating atomicity/ledger consistency risk.
- **MUST NOT** wrap M3 in an additional outer `BEGIN/COMMIT`.
- **MUST NOT** execute on Neon/Production without separate explicit approval, verified target identity, backup/restore readiness, and authorized operator.
- **MUST NOT** record a `schema_migrations` row until post-execution verification passes.
- **MUST NOT** blindly rerun after ambiguous failure.
- **STOP** if checksum differs from approved artifact, target is unclear, backup/restore is unverified, schema pre-checks show unexpected conflicting state, M3 is already ledgered/applied unexpectedly, or any verification query fails.
- **STOP** if any command output indicates partial/unknown outcome; escalate to reconciliation.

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
- [ ] Backup/restore evidence contains **no secrets/credentials/connection strings**.

**Stop condition:** No verified backup/restore/PITR readiness path = no execution.

## 4A. Production Pre-Check Evidence Register (REQUIRED BEFORE ANY EXECUTION)

Record all fields before any execution/ledger-write approval decision. Do not include secrets.

| Evidence item | Required value/evidence | Recorded by | Reviewed by | Status |
|---|---|---|---|---|
| Target identity fingerprint (non-secret) | Project/branch/db/role/host fingerprint matching change record |  |  |  |
| Timestamp (UTC) and operator |  |  |  |  |
| Independent reviewer |  |  |  |  |
| `schema_migrations` structure and filename state | Columns/uniqueness + M3 filename row state |  |  |  |
| Schema/object dependency checks | User, permission_enum, permission_effect_enum/UserPermissionOverride state, etc. |  |  |  |
| M3 `gen_random_uuid()` catalog result | pg_proc/catalog check result (no function execution) |  |  |  |
| Exact artifact SHA256 and file size | Canonical migrate.cjs method; reviewed == execution artifact |  |  |  |
| Backup/PITR/restore readiness evidence | PITR window, restore point, method, owner, RTO/RPO |  |  |  |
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
| Escalation/contact path | On-call/escalation contacts recorded in approved change record (no secrets) | Unknown / must confirm |
| Post-execution verification and closeout sign-off | Required after verification/ledger reconciliation | Unknown / must confirm |

## 4C. Connection Safety (MANDATORY)

- Credentials must only be obtained and handled by an **authorized operator** through approved secure channels.
- **Never paste** connection strings, passwords, tokens, or secrets into ChatGPT, tickets, logs, screenshots, or reports.
- Verify the endpoint/target identity against the approved Neon Production target **before any future execution**.
- Use least-privilege authorized role only; do not use unapproved admin/shared credentials.
- Record only non-secret target fingerprints in evidence.

## 5. SHA256 Checksum Verification (REQUIRES SEPARATE EXPLICIT APPROVAL for execution package)

### Read-only checks
- Confirm exact artifact: `prisma/migrations/20261124_p1_user_permission_overrides.sql`.
- Compute SHA256 using the **same canonical method as `scripts/migrate.cjs`**:
  - Read file content exactly as `fs.readFileSync(full, 'utf8')` (`scripts/migrate.cjs:55`).
  - Compute SHA256 hex digest of that UTF-8 content: `crypto.createHash('sha256').update(content).digest('hex')` (`scripts/migrate.cjs:28-30`).
- **Do not introduce newline/encoding normalization** (no CRLF/LF conversion, no BOM removal/change, no reformatting, no copy/paste transform). The execution artifact must be byte-for-byte/content-identical to the reviewed artifact as read by the canonical method.
- Record: artifact path, file size (bytes), SHA256, git commit/worktree state, reviewer, UTC timestamp.
- Compare against previously reported local value: `fffb09b2d1bbf32a969d92e0b7a5af4843989b192d663b8fe77dbbc39d4935eb` (2359 bytes). **Previously reported local value only; re-verify.**

**Stop condition:** Any checksum/size mismatch, artifact ambiguity, or difference between reviewed artifact and execution artifact. Re-approval required before any execution.

## 6. Existing Schema and Ledger Pre-checks (READ-ONLY)

> Run only in approved read-only/preflight session. Do not modify data.

### 6.1 Ledger pre-checks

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
-- READ-ONLY: verify filename uniqueness via indexes (supplemental)
SELECT indexname, indexdef
FROM pg_indexes
WHERE schemaname = 'public' AND tablename = 'schema_migrations'
ORDER BY indexname;
```

```sql
-- READ-ONLY: check whether M3 is already recorded
SELECT id, filename, checksum, applied_at
FROM schema_migrations
WHERE filename = '20261124_p1_user_permission_overrides.sql';
```

```sql
-- READ-ONLY: inspect recent/related migration ledger state (optional context)
SELECT filename, checksum, applied_at
FROM schema_migrations
ORDER BY applied_at DESC, id DESC
LIMIT 50;
```

**Expected before first M3 apply:** no M3 row, or explicit approved reconciliation decision if row exists. **STOP on mismatch:** if `schema_migrations` structure/uniqueness differs from `scripts/migrate.cjs` assumptions, do not alter the ledger schema and do not write ledger rows; escalate for separate review.

### 6.2 Schema/object pre-checks

```sql
-- READ-ONLY: User table and permission_version column
SELECT column_name, data_type, is_nullable, column_default
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'User' AND column_name = 'permission_version';
```

```sql
-- READ-ONLY: permission_effect_enum existence
SELECT n.nspname, t.typname
FROM pg_type t
JOIN pg_namespace n ON n.oid = t.typnamespace
WHERE n.nspname = 'public' AND t.typname = 'permission_effect_enum';
```

```sql
-- READ-ONLY: permission_effect_enum values
SELECT e.enumlabel
FROM pg_enum e
JOIN pg_type t ON t.oid = e.enumtypid
JOIN pg_namespace n ON n.oid = t.typnamespace
WHERE n.nspname = 'public' AND t.typname = 'permission_effect_enum'
ORDER BY e.enumsortorder;
```

```sql
-- READ-ONLY: UserPermissionOverride table existence
SELECT to_regclass('public."UserPermissionOverride"') AS user_permission_override_regclass;
```

```sql
-- READ-ONLY: UserPermissionOverride columns
SELECT column_name, data_type, is_nullable, column_default
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'UserPermissionOverride'
ORDER BY ordinal_position;
```

```sql
-- READ-ONLY: constraints/indexes
SELECT conname, contype, pg_get_constraintdef(c.oid) AS definition
FROM pg_constraint c
JOIN pg_class t ON t.oid = c.conrelid
JOIN pg_namespace n ON n.oid = t.relnamespace
WHERE n.nspname = 'public' AND t.relname = 'UserPermissionOverride'
ORDER BY conname;
```

```sql
-- READ-ONLY: indexes
SELECT indexname, indexdef
FROM pg_indexes
WHERE schemaname = 'public' AND tablename = 'UserPermissionOverride'
ORDER BY indexname;
```

```sql
-- READ-ONLY: dependency checks
SELECT to_regclass('public."User"') AS user_table;
SELECT n.nspname, t.typname
FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace
WHERE n.nspname='public' AND t.typname='permission_enum';
```

```sql
-- READ-ONLY: gen_random_uuid() availability (catalog check only; do NOT execute function as test)
SELECT p.proname, n.nspname AS schema_name, pg_get_function_identity_arguments(p.oid) AS args
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE p.proname = 'gen_random_uuid';
```

**Stop conditions:** M3 already ledgered with matching/different checksum (reconcile before action); unexpected existing conflicting object/shape; missing dependencies (`"User"`, `permission_enum`, or `gen_random_uuid()` availability not confirmed by catalog); target not confirmed. Function availability must be confirmed before execution; do not execute `gen_random_uuid()` as a test step if that could be interpreted as execution/modification.

## 7. Standalone Execution Procedure (REQUIRES SEPARATE EXPLICIT APPROVAL)

> **EXECUTION COMMAND — REQUIRES SEPARATE EXPLICIT APPROVAL. DO NOT RUN WITHOUT APPROVAL.**

### Rules
- Execute M3 **standalone**, as-is, allowing its own `BEGIN;`/`COMMIT;` to control the transaction.
- Do **not** prepend/append outer `BEGIN/COMMIT`.
- Do **not** use `scripts/migrate.cjs apply`.
- Use an approved PostgreSQL client/operator procedure that runs the SQL file content unchanged. The exact client command is environment-specific; document the actual command used in the execution record.

### Execution command template (placeholder — fill only in approved run record)

```text
# EXECUTION — REQUIRES SEPARATE EXPLICIT APPROVAL
# Run M3 SQL file as-is with an approved PostgreSQL client.
# Do NOT wrap with outer BEGIN/COMMIT. Do NOT use scripts/migrate.cjs apply.
# Replace placeholders only in an approved, controlled execution environment.
# Example shape only; verify exact client/tooling approved for target:
psql "<APPROVED_TARGET_CONNECTION>" -v ON_ERROR_STOP=1 -f prisma/migrations/20261124_p1_user_permission_overrides.sql
```

**Operator requirements:**
- Capture full stdout/stderr to an approved evidence log.
- Record start/end UTC timestamps, operator, reviewer, target identifier (non-secret), artifact checksum.
- If client reports error, timeout, disconnect, or ambiguous status: **STOP** and go to Section 10.

## 8. Post-Execution Schema Verification (READ-ONLY)

> Run after execution, before ledger write.

```sql
-- READ-ONLY: permission_version column
SELECT column_name, data_type, is_nullable, column_default
FROM information_schema.columns
WHERE table_schema='public' AND table_name='User' AND column_name='permission_version';
```
Expected: `permission_version`, integer, `NO`, default includes `0`.

```sql
-- READ-ONLY: permission_effect_enum values
SELECT e.enumlabel
FROM pg_enum e
JOIN pg_type t ON t.oid = e.enumtypid
JOIN pg_namespace n ON n.oid = t.typnamespace
WHERE n.nspname='public' AND t.typname='permission_effect_enum'
ORDER BY e.enumsortorder;
```
Expected: `ALLOW`, `DENY`.

```sql
-- READ-ONLY: table columns
SELECT column_name, data_type, is_nullable, column_default
FROM information_schema.columns
WHERE table_schema='public' AND table_name='UserPermissionOverride'
ORDER BY ordinal_position;
```
Expected columns present: `id`, `user_id`, `permission`, `effect`, `reason`, `created_by`, `created_at`, `updated_at` with expected types/nullability/defaults.

```sql
-- READ-ONLY: constraints
SELECT conname, contype, pg_get_constraintdef(c.oid) AS definition
FROM pg_constraint c
JOIN pg_class t ON t.oid = c.conrelid
JOIN pg_namespace n ON n.oid = t.relnamespace
WHERE n.nspname='public' AND t.relname='UserPermissionOverride'
ORDER BY conname;
```
Expected includes unique `(user_id, permission)`, check `length(btrim(reason)) > 0`, FKs to `"User"(id)` with `ON DELETE CASCADE` for `user_id` and `ON DELETE SET NULL` for `created_by`, PK on `id`.

```sql
-- READ-ONLY: indexes
SELECT indexname, indexdef
FROM pg_indexes
WHERE schemaname='public' AND tablename='UserPermissionOverride'
ORDER BY indexname;
```
Expected includes `UserPermissionOverride_user_id_idx`, `UserPermissionOverride_created_by_idx`.

**Stop condition:** Any missing/mismatched object => do not ledger; escalate.

## 9. Controlled `schema_migrations` Ledger Reconciliation (REQUIRES SEPARATE EXPLICIT APPROVAL)

> **LEDGER WRITE — REQUIRES SEPARATE EXPLICIT APPROVAL. DO NOT RUN WITHOUT APPROVAL.**
> 
> Ledger row may be written only after Sections 5, 6, 7, and 8 pass with recorded evidence.

### 9.1 Read-only ledger pre-check (required before insert)

```sql
-- READ-ONLY: confirm M3 ledger state before any write
SELECT id, filename, checksum, applied_at
FROM schema_migrations
WHERE filename = '20261124_p1_user_permission_overrides.sql';
```

Decision:
- **No row + schema verified + checksum approved:** proceed to controlled fail-hard insert (separate explicit approval required).
- **Row exists with same filename and same approved checksum:** no insert; treat as already reconciled only if schema verification also passes.
- **Row exists with same filename but different checksum:** **STOP**. Checksum mismatch incident; no write. Never auto-repair/update.
- **Any ambiguity (multiple rows, unexpected state, schema mismatch, partial apply):** **STOP**. Manual reconciliation required.

### 9.2 Ledger insert (fail-hard; REQUIRES SEPARATE EXPLICIT APPROVAL)

```sql
-- LEDGER WRITE — REQUIRES SEPARATE EXPLICIT APPROVAL
-- Preconditions: Section 9.1 confirmed NO existing row for this filename;
-- Sections 5,6,7,8 passed; approved SHA256 is <SHA256_HEX>.
-- Do NOT use ON CONFLICT DO NOTHING. Do NOT auto-update/replace existing checksum.
INSERT INTO schema_migrations (filename, checksum)
VALUES ('20261124_p1_user_permission_overrides.sql', '<SHA256_HEX>')
RETURNING id, filename, checksum, applied_at;
```

**Rules:**
- Run only as an isolated, approved statement after evidence review.
- If the pre-check found any existing row, **do not run** this insert.
- If INSERT returns no row, raises unique conflict/error, or any error occurs: **STOP**. Do not retry blindly; perform read-only reconciliation.
- Never automatically update or replace an existing checksum.

### 9.3 Post-ledger verification (READ-ONLY)

```sql
-- READ-ONLY: verify ledger row has exact filename AND approved checksum
SELECT id, filename, checksum, applied_at
FROM schema_migrations
WHERE filename = '20261124_p1_user_permission_overrides.sql';
```

**Pass criteria:** exactly one row exists; `filename` equals `20261124_p1_user_permission_overrides.sql`; `checksum` equals the approved SHA256 for the exact executed artifact.  
**Stop condition:** missing row, checksum mismatch, multiple/unexpected rows, or any insert error. Treat as reconciliation incident; **never auto-repair or update existing ledger row**.

## 10. Failure and Ambiguous-Outcome Recovery

| Scenario | Required action |
|---|---|
| Checksum mismatch before execution | STOP. No execution. Re-approve artifact. |
| Pre-check shows M3 already applied/ledgered | STOP. Reconcile ledger vs schema; no rerun. |
| Execution command fails with clear error before commit | M3’s own transaction should roll back. Verify schema unchanged for M3 objects; no ledger write; fix cause only under separate approval. |
| Execution success but post-check fails | STOP. No ledger write. Treat as incident; reconcile actual DB state. |
| Execution ambiguous (timeout/disconnect/unknown) | **STOP. No blind rerun.** Run read-only pre/post checks, inspect logs, determine whether M3 objects/columns exist and whether ledger row exists. Reconcile only with evidence. |
| Ledger insert fails after verified schema success | Do not rerun M3. Treat as applied-but-unledgered; reconcile ledger separately under approval. |
| Any unexpected schema drift | STOP; escalate to DB owner/reviewer. |

## 11. Change Control, Approvals, and Sign-offs (REQUIRES SEPARATE EXPLICIT APPROVAL)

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
| Post-execution schema verification sign-off | Section 8 passed | Unknown / must confirm |
| Post-execution verification and closeout sign-off | Final evidence package complete | Unknown / must confirm |

## 12. Final Statement

This runbook is **PROPOSED ONLY — NOT APPROVED FOR EXECUTION**. M3 has **not** been executed on Neon or Production by this document. Neon Production readiness is **not claimed** until all required evidence, identity gates, backup/PITR readiness, pre-check evidence, approvals, and sign-offs are complete. All execution and ledger-write actions require separate explicit approval. `scripts/migrate.cjs apply` must **not** be used for M3 in its current form. No automatic checksum replacement, no ledger repair, and no blind rerun after partial/ambiguous execution.