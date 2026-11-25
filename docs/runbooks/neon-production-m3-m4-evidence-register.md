# Neon Production M3/M4 Pre-Execution Evidence & Approval Register

> **DOCUMENTATION ONLY — NOT EXECUTION APPROVAL**  
> **M3/M4 Neon Production execution is NOT APPROVED.**  
> This register tracks required evidence and approvals only. It does **not** authorize Neon connection, database query, SQL execution, migration execution, ledger writes, backup/restore, credential access, or production changes.

## Scope

- **M3:** `prisma/migrations/20261124_p1_user_permission_overrides.sql`
- **M4:** `prisma/migrations/20261124_p1b_stock_transfer_lifecycle.sql`
- **Related runbooks:** `docs/runbooks/m3-user-permission-overrides-execution.md`, `docs/runbooks/m4-stock-transfer-lifecycle-execution.md`
- **Runner constraint:** `scripts/migrate.cjs apply` must **NOT** be used for M3/M4 in its current form.

## Status Legend

| Status | Meaning |
|---|---|
| `PENDING` | Evidence/approval not yet collected or not yet verified. |
| `VERIFIED` | Evidence collected and technically verified by owner/reviewer; not final execution approval. |
| `APPROVED` | Explicit approval recorded by authorized approver. |
| `REJECTED` | Evidence/approval rejected; STOP and remediate before proceeding. |

## Local Artifact Evidence (LOCAL ONLY — NOT Neon Production verification/approval)

| Artifact | Local SHA256 (migrate.cjs method: `readFileSync(...,'utf8')` + SHA256 hex) | Local Status | Notes |
|---|---|---|---|
| M3 `prisma/migrations/20261124_p1_user_permission_overrides.sql` | `fffb09b2d1bbf32a969d92e0b7a5af4843989b192d663b8fe77dbbc39d4935eb` | LOCAL evidence only | Not Neon Production verification, not approval, not execution evidence. |
| M4 `prisma/migrations/20261124_p1b_stock_transfer_lifecycle.sql` | `3e5bff402570de4fd418c52455834b2854d7a8ac23f3f37d799bdebb98fb3f6e` | LOCAL evidence only | Not Neon Production verification, not approval, not execution evidence. |

## Evidence & Approval Register

| Evidence ID | Required evidence / verification item | M3/M4 applicability | Evidence source/location | Verification owner | Independent reviewer | Status (PENDING/VERIFIED/APPROVED/REJECTED) | Evidence reference / timestamp | Notes / stop condition |
|---|---|---|---|---|---|---|---|---|
| E-001 | Neon Production project identity verified (project name + ID) and matched to approved change record | M3, M4 | Neon Console / approved change record | TBD | TBD | PENDING |  | STOP if missing, ambiguous, or mismatched. No Dev/Preview/ephemeral project. |
| E-002 | Neon Production branch identity verified (branch name + ID + branch type = Production) | M3, M4 | Neon Console / approved change record | TBD | TBD | PENDING |  | STOP if branch is Development/Preview/ephemeral/unapproved or identity mismatched. |
| E-003 | Target database name verified against approved Neon Production change record | M3, M4 | Neon Console / approved change record | TBD | TBD | PENDING |  | STOP if database name missing or mismatched. |
| E-004 | Authorized role name verified (least privilege, approved role only) | M3, M4 | Neon Console / approved change record | TBD | TBD | PENDING |  | STOP if role unapproved/shared/over-privileged or mismatched. |
| E-005 | Non-secret endpoint/host fingerprint verified against approved Production target | M3, M4 | Approved change record / operator evidence (non-secret only) | TBD | TBD | PENDING |  | Never record secrets/connection strings/passwords/tokens. STOP on mismatch. |
| E-006 | Read-only target identity pre-check evidence captured before any future execution | M3, M4 | Approved execution evidence package | TBD | TBD | PENDING |  | STOP on uncertainty or mismatch. No execution authorized. |
| E-007 | `schema_migrations` table existence and structure verified (`id, filename, checksum, applied_at`, filename uniqueness) | M3, M4 | Read-only pre-check output (target Production) | TBD | TBD | PENDING |  | STOP if structure mismatches `scripts/migrate.cjs` assumptions; do not alter ledger schema. |
| E-008 | Existing `schema_migrations` ledger rows reviewed for M3 filename | M3 | Read-only pre-check output (target Production) | TBD | TBD | PENDING |  | STOP if M3 already ledgered unexpectedly, checksum mismatch, or ambiguous state. |
| E-009 | Existing `schema_migrations` ledger rows reviewed for M4 filename | M4 | Read-only pre-check output (target Production) | TBD | TBD | PENDING |  | STOP if M4 already ledgered unexpectedly, checksum mismatch, or ambiguous state. |
| E-010 | Exact migration filename identity verified for M3 | M3 | Repo artifact + approved change record | TBD | TBD | PENDING |  | Filename must be `20261124_p1_user_permission_overrides.sql`. STOP on artifact ambiguity. |
| E-011 | Exact migration filename identity verified for M4 | M4 | Repo artifact + approved change record | TBD | TBD | PENDING |  | Filename must be `20261124_p1b_stock_transfer_lifecycle.sql`. STOP on artifact ambiguity. |
| E-012 | Exact M3 SHA256 + file size verified by canonical migrate.cjs method (reviewed == execution artifact) | M3 | Local/approved artifact evidence + execution package | TBD | TBD | PENDING |  | LOCAL known: `fffb09b2d1bbf32a969d92e0b7a5af4843989b192d663b8fe77dbbc39d4935eb` (2359 bytes). LOCAL ONLY; not Neon Production verification/approval. Re-verify before execution. |
| E-013 | Exact M4 SHA256 + file size verified by canonical migrate.cjs method (reviewed == execution artifact) | M4 | Local/approved artifact evidence + execution package | TBD | TBD | PENDING |  | LOCAL known: `3e5bff402570de4fd418c52455834b2854d7a8ac23f3f37d799bdebb98fb3f6e` (19330 bytes). LOCAL ONLY; not Neon Production verification/approval. Re-verify before execution. |
| E-014 | M3 `gen_random_uuid()` availability confirmed via read-only catalog check | M3 | Read-only pre-check output (target Production) | TBD | TBD | PENDING |  | Catalog check only; do not execute function as test. STOP if unavailable/unconfirmed. |
| E-015 | M4 actual Neon Production PostgreSQL version recorded and compatibility confirmed | M4 | Read-only pre-check output / Neon Console | TBD | TBD | PENDING |  | Record `server_version` and `server_version_num`. STOP if incompatible with M4 ADD VALUE/transaction requirements. |
| E-016 | M4 `permission_enum` and `transfer_status_enum` baseline labels captured and reviewed | M4 | Read-only pre-check output (target Production) | TBD | TBD | PENDING |  | Confirm expected current labels; confirm M4 additions absent/present as expected. STOP on unexpected state. |
| E-017 | M4 `StockMovement` dependency exists and M4-referenced columns verified | M4 | Read-only pre-check output (target Production) | TBD | TBD | PENDING |  | Verify only M4-referenced columns: `reference_id, reference_type, product_id, warehouse_id, transaction_type, quantity`. STOP if missing/unexpected. |
| E-018 | M4 legacy transfer/backfill impact assessment completed | M4 | Read-only baseline queries + business/technical review | TBD | TBD | PENDING |  | Include reconciliation flag/counter sanity baseline. STOP if impact unexplained or unacceptable. |
| E-019 | M4 approved reconciliation plan for legacy/backfill flagged transfers | M4 | Approved change/operations record | TBD | TBD | PENDING |  | No execution without approved reconciliation plan. |
| E-020 | M4 non-transactional enum preamble partial-failure risk explicitly accepted | M4 | Approved change record | TBD | TBD | PENDING |  | Preamble lines 31-33 are non-transactional; no blind rerun. STOP if risk not explicitly accepted. |
| E-021 | Neon PITR availability and retention window verified | M3, M4 | Neon Console / backup evidence | TBD | TBD | PENDING |  | No claim of restorability without evidence. |
| E-022 | Restore point timestamp and selected Neon restore method recorded | M3, M4 | Neon Console / approved restore plan | TBD | TBD | PENDING |  | Include UTC timestamp and approved restore method. |
| E-023 | Restore-readiness evidence, owner/authority, and approved RTO/RPO recorded | M3, M4 | Approved restore/readiness record | TBD | TBD | PENDING |  | STOP if restore owner/authority/RTO/RPO missing. |
| E-024 | Post-restore validation plan documented | M3, M4 | Approved restore/readiness record | TBD | TBD | PENDING |  | Must define schema/data/ledger/app validation checks. |
| E-025 | Change ticket/reference approved | M3, M4 | Change management system | TBD | TBD | PENDING |  | No execution without approved change ticket. |
| E-026 | Approved execution window recorded | M3, M4 | Change management system | TBD | TBD | PENDING |  | Include date/time/timezone/maintenance window. |
| E-027 | Authorized operator assigned | M3, M4 | Change management system | TBD | TBD | PENDING |  | Credentials handled only by authorized operator through approved secure channels. |
| E-028 | Independent reviewer assigned | M3, M4 | Change management system | TBD | TBD | PENDING |  | Reviewer confirms identity/prechecks/evidence. |
| E-029 | Execution approver assigned (separate explicit execution approval) | M3, M4 | Change management system | TBD | TBD | PENDING |  | This register is NOT execution approval. |
| E-030 | Separate ledger INSERT approver assigned | M3, M4 | Change management system | TBD | TBD | PENDING |  | Ledger INSERT requires separate explicit approval after post-execution verification. Never auto-repair/update checksum. |
| E-031 | Restore/incident decision authority and escalation/contact path recorded | M3, M4 | Change management system | TBD | TBD | PENDING |  | No secrets in contact/escalation records. |
| E-032 | Post-execution schema/data verification completed | M3, M4 | Execution evidence package | TBD | TBD | PENDING |  | Required before any ledger INSERT. STOP on mismatch/failure. |
| E-033 | Post-execution ledger verification completed (exact filename + checksum match) | M3, M4 | Execution evidence package | TBD | TBD | PENDING |  | Missing row/checksum mismatch/multiple rows/error => STOP and manual reconciliation. |
| E-034 | Final closeout approval recorded | M3, M4 | Change management system / evidence package | TBD | TBD | PENDING |  | No closeout until all evidence, approvals, and verification are complete. |

## Final Notes

- **M3/M4 Neon Production execution is NOT APPROVED.**
- All `TBD`, `PENDING`, and blank evidence fields must be completed with approved evidence before any execution decision.
- Local checksums listed above are **LOCAL artifact evidence only** and must not be treated as Neon Production verification or approval.
- No blind rerun after partial/ambiguous execution. `scripts/migrate.cjs apply` must not be used for M3/M4 in its current form.