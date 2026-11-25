# R-05 Canonical Decision ID Registry & Traceability Audit

**Project:** `D:\OpneAISoftandWeb\InventoryManagementSystem\app`  
**Local Database:** `inventory_management` (audit context only; no DB writes performed)  
**Audit Date:** 2026-11-23  
**Mode:** STRICTLY READ-ONLY. Documentation-only registry. No implementation. No migration. No database writes.

> **Simple Bangla:** এই রিপোর্টে R-05 এর সব সিদ্ধান্তের জন্য একটি কানোনিকাল (মানক) ID রেজিস্ট্রি তৈরি করা হয়েছে, যাতে আগের D1-D14 এবং নতুন D1-D30 এর ID সংঘর্ষ স্পষ্টভাবে আলাদা করা যায়। এটি শুধু ডকুমেন্টেশন; কোনো ব্যবসায়িক সিদ্ধান্ত বদলানো হয়নি, কোনো অনুমোদন দেওয়া হয়নি, এবং কোনো কোড/স্কিমা/মাইগ্রেশন/ডাটাবেস পরিবর্তন করা হয়নি।

---

## 1. Executive Summary

| Item | Result |
|---|---|
| Critical ID collision | **CONFIRMED**: Earlier R05 D1-D14 and new Correction Workflow D1-D30 share overlapping IDs with different meanings. |
| Canonical ID scheme | **PROPOSED ONLY** (not approved, not applied to existing reports). |
| Repo evidence for earlier R05/N/AD/UQ/UQ-R | Found in existing R-05 audit docs. |
| Repo evidence for new D1-D30 correction workflow | **NOT VERIFIED — SOURCE EVIDENCE NOT FOUND IN REPO FILES**. Definitions recorded from user-provided chat input (2026-11-23). |
| Formal approvals | D1-R05 earlier has limited formal business approval (business model only). All others: NOT APPROVED / NOT VERIFIED. |
| Implementation/Migration authorization | **NOT AUTHORIZED** for all decisions. |

**Final Verdict:** **PASS WITH OPEN ITEMS** — Registry is substantially complete and proposed canonical IDs uniquely identify all registered decisions, but source-evidence gaps, approval gaps, and unresolved decision questions remain.

---

## 2. Audit Scope

- **Included:** Earlier R05 D1-D14, new Correction Workflow D1-D30, N1-N9, AD-01-AD-04, UQ3-UQ10, UQ-R1-R6, earlier accounting/financial policies, traceability/collision/governance.
- **Excluded:** Any source modification, schema/migration, DB writes, remote access, implementation, approval conversion.
- **Naming:** Proposed canonical IDs are documentation labels only; original IDs preserved.

---

## 3. Evidence Inspected

| Evidence | Path | Status |
|---|---|---|
| Updated decision register/blockers | `docs/audits/r05-updated-decision-register-and-blockers.md` | Inspected |
| Updated consolidated decision register | `docs/audits/r05-updated-consolidated-decision-register.md` | Inspected |
| Consolidated final account mapping matrix | `docs/audits/r05-consolidated-final-account-mapping-approval-matrix.md` | Inspected |
| N9-final account mapping approval matrix | `docs/audits/r05-n9-final-account-mapping-approval-matrix.md` | Inspected |
| Final accounting decisions approval sheet | `docs/audits/r05-final-accounting-decisions-approval-sheet.md` | Inspected |
| PO payable model design | `docs/audits/r05-purchase-order-payable-model-design.md` | Inspected |
| Sales vs PO payment status comparative audit | `docs/audits/r05-sales-vs-purchase-payment-status-comparative-audit.md` | Inspected |
| D1-D30 consistency gap audit | `docs/audits/r05-d1-d30-decision-consistency-gap-audit.md` | Inspected |
| Prisma schema | `prisma/schema.prisma` | Inspected (targeted) |
| Initial migration | `prisma/migrations/20240101_initial.sql` | Inspected (targeted) |
| Sales orders migration | `prisma/migrations/20261120_add_sales_orders.sql` | Inspected |
| Purchase/Sales returns migration | `prisma/migrations/20261121_p0_purchase_sales_returns.sql` | Presence confirmed; **NOT reapplied** |
| Sales payment service/API | `services/database.service.ts`, `app/api/sales/[id]/payment/route.ts` | Inspected (targeted) |
| D1-D30 correction workflow definitions | User chat input (2026-11-23) | **NOT FOUND IN REPO FILES** |

---

## 4. Canonical ID Naming Convention

### 4.1 Proposed Scheme (PROPOSED ONLY — NOT APPROVED)

| Group | Proposed Canonical ID Range | Original ID Pattern | Status |
|---|---|---|---|
| Earlier Purchase/Sales Payment decisions | `R05-PAY-D01` to `R05-PAY-D14` (use only where source-verified) | D1-D14 (earlier R05) | PROPOSED ONLY |
| New Correction Workflow decisions | `R05-COR-D01` to `R05-COR-D30` | D1-D30 (new) | PROPOSED ONLY |
| Accounting Architecture | `R05-ACC-N01` to `R05-ACC-N09` | N1-N9 | PROPOSED ONLY |
| Account Design | `R05-ACC-AD01` to `R05-ACC-AD04` | AD-01-AD-04 | PROPOSED ONLY |
| Earlier clarification questions | `R05-UQ-03` to `R05-UQ-10` | UQ3-UQ10 | PROPOSED ONLY |
| Payable/settlement clarifications | `R05-UQR-01` to `R05-UQR-06` | UQ-R1-UQ-R6 | PROPOSED ONLY |

### 4.2 Naming Rules

- Original IDs are preserved in all registries and never replaced in existing reports.
- Canonical IDs are cross-reference aliases for future docs/discussions only after approval.
- If same original ID maps to different meanings, canonical IDs must differ.
- Missing evidence: do not invent; mark `NOT VERIFIED — SOURCE EVIDENCE NOT FOUND`.
- Canonicalization does not grant business/finance/technical/security/implementation/migration approval.

---

## 5. Complete Decision Registry

### 5.1 Earlier R05 Purchase/Sales Payment Decisions (R05-PAY)

| Proposed Canonical ID | Original ID | Group | Title | Exact Original Option Definition (evidence-based) | Selected | Selection Date | Selection Evidence | Source File | Source Line/Section | Related | Dependencies | Potential Conflicts | User Selection | Formal Business | Finance | Technical | Security | Impl Auth | Migration Auth | Canonicalization | Open Questions | Notes |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| R05-PAY-D01 | D1 | Earlier R05 | Business model approval boundary | Business model approval only. Not implementation authorization. | Approved business model only | NOT VERIFIED | Repo register | `docs/audits/r05-updated-decision-register-and-blockers.md` | L29 | All R05 | None | R05-COR-D01 ID collision | USER-SELECTED | **FORMALLY APPROVED (limited)** | NOT VERIFIED | NOT VERIFIED | NOT VERIFIED | NOT AUTHORIZED | NOT AUTHORIZED | PROPOSED ONLY | Scope detail | Only limited formal approval found |
| R05-PAY-D02 | D2 | Earlier R05 | PurchasePaymentAllocation | Option A - create `PurchasePaymentAllocation`; supplier payment may be allocated across one or more POs | A | NOT VERIFIED | Repo register | same | L44 | D14,UQ-R1,Q2,Q4 | N1-N4,N6 | R05-COR-D02 ID collision | USER-SELECTED | NOT APPROVED | NOT VERIFIED | NOT VERIFIED | NOT VERIFIED | NOT AUTHORIZED | NOT AUTHORIZED | PROPOSED ONLY | PO payable fields | - |
| R05-PAY-D03 | D3 | Earlier R05 | PaymentHistory compatibility | Option A - keep legacy-compatible supplier cash payment document; preserve existing API/workflow; add compatible ledger integration | A | NOT VERIFIED | Repo register | same | L45 | D12 | D12 | R05-COR-D03 ID collision | USER-SELECTED | NOT APPROVED | NOT VERIFIED | NOT VERIFIED | NOT VERIFIED | NOT AUTHORIZED | NOT AUTHORIZED | PROPOSED ONLY | Linkage strategy | - |
| R05-PAY-D04 | D4 | Earlier R05 | Customer Credit auto-apply | Option A - auto-apply in both Sale creation `paidAmount` flow and `recordPayment` flow; credit first, cash second | A | NOT VERIFIED | Repo register | same | L46 | D5,N7,Q1 | D5,N6,D10 | R05-COR-D04 ID collision | USER-SELECTED | NOT APPROVED | NOT VERIFIED | NOT VERIFIED | NOT VERIFIED | NOT AUTHORIZED | NOT AUTHORIZED | PROPOSED ONLY | Sales status alignment | - |
| R05-PAY-D05 | D5 | Earlier R05 | Zero-cash credit settlement | Option A - allow zero-cash settlement when credit fully covers due; separate credit application ledger event; no synthetic `SalesOrderPayment` cash row | A | NOT VERIFIED | Repo register | same | L47 | D4,N7,Q1 | D4 | R05-COR-D05 ID collision | USER-SELECTED | NOT APPROVED | NOT VERIFIED | NOT VERIFIED | NOT VERIFIED | NOT AUTHORIZED | NOT AUTHORIZED | PROPOSED ONLY | Status semantics | - |
| R05-PAY-D06 | D6 | Earlier R05 | Purchase Return shipping exclusion | Option A - exclude PO shipping cost from Purchase Return credit by default | A | NOT VERIFIED | Repo register | same | L48 | D7,D8,D9 | Return calc | R05-COR-D06 ID collision | USER-SELECTED | NOT APPROVED | NOT VERIFIED | NOT VERIFIED | NOT VERIFIED | NOT AUTHORIZED | NOT AUTHORIZED | PROPOSED ONLY | Edge cases | - |
| R05-PAY-D07 | D7 | Earlier R05 | Proportional discount/tax allocation | Option A - allocate order-level discount and tax proportionally using original order gross value | A | NOT VERIFIED | Repo register | same | L49 | D6,D8,D9 | Return calc | R05-COR-D07 ID collision | USER-SELECTED | NOT APPROVED | NOT VERIFIED | NOT VERIFIED | NOT VERIFIED | NOT AUTHORIZED | NOT AUTHORIZED | PROPOSED ONLY | Gross value definition | - |
| R05-PAY-D08 | D8 | Earlier R05 | Rounding rule | Option A - half-even rounding to 2 decimal places; final penny adjustment to largest return line; recorded in snapshot | A | NOT VERIFIED | Repo register | same | L50 | D6,D7,D9 | Return calc | R05-COR-D08 ID collision | USER-SELECTED | NOT APPROVED | NOT VERIFIED | NOT VERIFIED | NOT VERIFIED | NOT AUTHORIZED | NOT AUTHORIZED | PROPOSED ONLY | Snapshot storage | - |
| R05-PAY-D09 | D9 | Earlier R05 | Money precision | Option A - PostgreSQL `NUMERIC(p,s)` for new R-05 DB money fields + deterministic decimal/integer-minor-unit app math; no JS float money calculations | A | NOT VERIFIED | Repo register | same | L51 | All money calcs | Schema approval | R05-COR-D09 ID collision | USER-SELECTED | NOT APPROVED | NOT VERIFIED | NOT VERIFIED | NOT VERIFIED | NOT AUTHORIZED | NOT AUTHORIZED | PROPOSED ONLY | JS Number migration | - |
| R05-PAY-D10 | D10 | Earlier R05 | FIFO credit consumption | Option A - FIFO by party and currency; oldest credit grant first | A | NOT VERIFIED | Repo register | same | L52 | N6,D11 | Credit model | R05-COR-D10 ID collision | USER-SELECTED | NOT APPROVED | NOT VERIFIED | NOT VERIFIED | NOT VERIFIED | NOT AUTHORIZED | NOT AUTHORIZED | PROPOSED ONLY | Tie-breaker | - |
| R05-PAY-D11 | D11 | Earlier R05 | Cancel if credit used blocked | Option A - block entire return cancellation if any generated credit has been used; require manual compensating workflow | A | NOT VERIFIED | Repo register | same | L53 | N5,N8 | Reversal policy | R05-COR-D11 ID collision | USER-SELECTED | NOT APPROVED | NOT VERIFIED | NOT VERIFIED | NOT VERIFIED | NOT AUTHORIZED | NOT AUTHORIZED | PROPOSED ONLY | Partial-use definition | - |
| R05-PAY-D12 | D12 | Earlier R05 | PaymentHistory.updated_at | Option A - add `PaymentHistory.updated_at` through approved additive migration and service compatibility guard | A | NOT VERIFIED | Repo register | same | L54 | D3 | Migration approval | R05-COR-D12 ID collision | USER-SELECTED | NOT APPROVED | NOT VERIFIED | NOT VERIFIED | NOT VERIFIED | NOT AUTHORIZED | NOT AUTHORIZED | PROPOSED ONLY | Migration timing | Confirmed mismatch in schema/service evidence |
| R05-PAY-D13 | D13 | Earlier R05 | Historical cutover/backfill | Option A - cutover from implementation date; no authoritative automatic historical backfill; opening balances/reconciliation require business verification | A | NOT VERIFIED | Repo register | same | L55 | D2,D3,D9 | Verification | R05-COR-D13 ID collision | USER-SELECTED | NOT APPROVED | NOT VERIFIED | NOT VERIFIED | NOT VERIFIED | NOT AUTHORIZED | NOT AUTHORIZED | PROPOSED ONLY | Opening balance process | - |
| R05-PAY-D14 | D14 | Earlier R05 | Purchase payment scope | Option A - include minimal Purchase Payment Allocation and Supplier Credit Application in R-05 | A | NOT VERIFIED | Repo register | same | L56 | D2,Q2 | D2 | R05-COR-D14 ID collision | USER-SELECTED | NOT APPROVED | NOT VERIFIED | NOT VERIFIED | NOT VERIFIED | NOT AUTHORIZED | NOT AUTHORIZED | PROPOSED ONLY | Scope boundaries | - |

### 5.2 New Correction Workflow Decisions (R05-COR)

> **SOURCE DEFINITION GAP:** D1-D30 correction-workflow definitions were not found in repository decision register files. Definitions below are recorded from user chat input (2026-11-23). **USER-SELECTED ONLY, NOT FORMALLY APPROVED.**

| Proposed Canonical ID | Original ID | Title | Exact Original Option Definition (chat-provided) | Selected | Source Evidence | Related | Dependencies | Potential Conflicts | User Selection | Formal/Finance/Tech/Security | Impl Auth | Migration Auth | Canonicalization | Open Questions |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| R05-COR-D01 | D1 | PO credit_applied_amount projection | PurchaseOrder: Option A - Add separate credit_applied_amount projection field. | A | NOT VERIFIED - SOURCE EVIDENCE NOT FOUND IN REPO (chat input) | UQ-R2,UQ-R3 | PO payable model | R05-PAY-D01 ID collision | USER-SELECTED | NOT APPROVED/NOT VERIFIED | NOT AUTHORIZED | NOT AUTHORIZED | PROPOSED ONLY | Store vs derive? |
| R05-COR-D02 | D2 | SO credit_applied_amount projection | SalesOrder: Option A - Add separate credit_applied_amount projection field. | A | NOT VERIFIED (chat input) | R05-PAY-D04,D05 | SO settlement model | R05-PAY-D02 ID collision | USER-SELECTED | NOT APPROVED/NOT VERIFIED | NOT AUTHORIZED | NOT AUTHORIZED | PROPOSED ONLY | SO alignment |
| R05-COR-D03 | D3 | NO_PAYMENT_REQUIRED | Zero-value order: Option C - Use NO_PAYMENT_REQUIRED. | C | NOT VERIFIED (chat input) | R05-COR-D05,D06 | Status enum | R05-PAY-D03 ID collision | USER-SELECTED | NOT APPROVED/NOT VERIFIED | NOT AUTHORIZED | NOT AUTHORIZED | PROPOSED ONLY | Zero-total definition |
| R05-COR-D04 | D4 | Reject over-settlement | Over-settlement: Option A - Reject entire transaction. No silent clamping or automatic excess credit creation. | A | NOT VERIFIED (chat input) | UQ-R2,UQ-R3 | Validation | R05-PAY-D04 ID collision | USER-SELECTED | NOT APPROVED/NOT VERIFIED | NOT AUTHORIZED | NOT AUTHORIZED | PROPOSED ONLY | Epsilon/minor units |
| R05-COR-D05 | D5 | No financial tx for zero-value | Zero-value order ledger event: Option A - No FinancialTransaction or Ledger Line. | A | NOT VERIFIED (chat input) | R05-COR-D03,N3 | Audit policy | R05-PAY-D05 ID collision | USER-SELECTED | NOT APPROVED/NOT VERIFIED | NOT AUTHORIZED | NOT AUTHORIZED | PROPOSED ONLY | Non-financial audit event? |
| R05-COR-D06 | D6 | Uppercase payment status enums | Payment status naming: Option A - Uppercase API/database enum: UNPAID, PARTIAL, PAID, NO_PAYMENT_REQUIRED. UI may display human-friendly labels. Existing API compatibility must be reviewed. | A | NOT VERIFIED (chat input) | R05-COR-D03 | Migration/compat | R05-PAY-D06 ID collision; existing title-case | USER-SELECTED | NOT APPROVED/NOT VERIFIED | NOT AUTHORIZED | NOT AUTHORIZED | PROPOSED ONLY | Backward compat |
| R05-COR-D07 | D7 | Atomic ledger+projection update | Ledger and projection update: Option A - Same atomic database transaction. Rollback all on failure. | A | NOT VERIFIED (chat input) | N6,UQ9 | Tx boundaries | R05-PAY-D07 ID collision | USER-SELECTED | NOT APPROVED/NOT VERIFIED | NOT AUTHORIZED | NOT AUTHORIZED | PROPOSED ONLY | Async boundary |
| R05-COR-D08 | D8 | Read-only reconciliation+approved correction | Reconciliation mismatch: Option A - Read-only reconciliation report plus separately authorized manual correction workflow. | A | NOT VERIFIED (chat input) | AD-04,N6 | Correction model | R05-PAY-D08 ID collision | USER-SELECTED | NOT APPROVED/NOT VERIFIED | NOT AUTHORIZED | NOT AUTHORIZED | PROPOSED ONLY | Scope |
| R05-COR-D09 | D9 | Maker-Checker approval | Manual correction approval: Option A - Maker-Checker. Request creator cannot approve own request. | A | NOT VERIFIED (chat input) | D22,D24 | RBAC | R05-PAY-D09 ID collision | USER-SELECTED | NOT APPROVED/NOT VERIFIED | NOT AUTHORIZED | NOT AUTHORIZED | PROPOSED ONLY | Role model |
| R05-COR-D10 | D10 | Compensating/correction transaction | Correction execution: Option A - Separate compensating/correction FinancialTransaction. Original Ledger Entries remain immutable. | A | NOT VERIFIED (chat input) | N5,N8,UQ-R4 | Ledger templates | R05-PAY-D10 ID collision | USER-SELECTED | NOT APPROVED/NOT VERIFIED | NOT AUTHORIZED | NOT AUTHORIZED | PROPOSED ONLY | Template approval |
| R05-COR-D11 | D11 | Correction idempotency | Correction idempotency: Option A - Unique idempotency key per correction request. Duplicate execution must not create duplicate posting. | A | NOT VERIFIED (chat input) | N4,D19 | Idempotency | R05-PAY-D11 ID collision | USER-SELECTED | NOT APPROVED/NOT VERIFIED | NOT AUTHORIZED | NOT AUTHORIZED | PROPOSED ONLY | Key lineage |
| R05-COR-D12 | D12 | No automatic pending expiry | Pending correction expiry: Option C - No automatic expiry. Pending requests remain pending until action. | C | NOT VERIFIED (chat input) | D15,D20 | Ops | R05-PAY-D12 ID collision | USER-SELECTED | NOT APPROVED/NOT VERIFIED | NOT AUTHORIZED | NOT AUTHORIZED | PROPOSED ONLY | Backlog control |
| R05-COR-D13 | D13 | Permanent rejected-request history | Rejected correction: Option A - Preserve as REJECTED with reason, checker identity and timestamp. No deletion. | A | NOT VERIFIED (chat input) | D20 | Audit storage | R05-PAY-D13 ID collision | USER-SELECTED | NOT APPROVED/NOT VERIFIED | NOT AUTHORIZED | NOT AUTHORIZED | PROPOSED ONLY | Retention |
| R05-COR-D14 | D14 | Exact verified mismatch amount | Correction amount: Option A - Must equal verified reconciliation mismatch. No greater or smaller amount accepted. | A | NOT VERIFIED (chat input) | D15,D16 | Snapshot | R05-PAY-D14 ID collision | USER-SELECTED | NOT APPROVED/NOT VERIFIED | NOT AUTHORIZED | NOT AUTHORIZED | PROPOSED ONLY | Tolerance |
| R05-COR-D15 | D15 | Snapshot revalidation/stale | Stale reconciliation snapshot: Option A - Reconcile again before approval. If changed, old request becomes STALE. New request requires new verified snapshot. | A | NOT VERIFIED (chat input) | D14,D16 | Reconciliation | - | USER-SELECTED | NOT APPROVED/NOT VERIFIED | NOT AUTHORIZED | NOT AUTHORIZED | PROPOSED ONLY | Snapshot definition |
| R05-COR-D16 | D16 | Lock/version check+atomic execution | Correction race condition: Option A - Lock + version check + atomic approval, final reconciliation and execution. Rollback if snapshot changes. | A | NOT VERIFIED (chat input) | D7,D17 | Concurrency | - | USER-SELECTED | NOT APPROVED/NOT VERIFIED | NOT AUTHORIZED | NOT AUTHORIZED | PROPOSED ONLY | Critical section |
| R05-COR-D17 | D17 | Full rollback on execution failure | Correction execution failure: Option A - Complete atomic rollback. No partial ledger/projection write. Approved request remains approved with execution failure recorded separately. | A | NOT VERIFIED (chat input) | D18,D19 | Tx boundary | D18/D19 tension | USER-SELECTED | NOT APPROVED/NOT VERIFIED | NOT AUTHORIZED | NOT AUTHORIZED | PROPOSED ONLY | Failure record persistence |
| R05-COR-D18 | D18 | Max 3 automatic execution attempts | Automatic execution retry: Option A - Maximum 3 automatic attempts. Then EXECUTION_FAILED and Manual Review. | A | NOT VERIFIED (chat input) | D17,D19 | Retry | D17 tension | USER-SELECTED | NOT APPROVED/NOT VERIFIED | NOT AUTHORIZED | NOT AUTHORIZED | PROPOSED ONLY | Attempt model |
| R05-COR-D19 | D19 | Manual retry new Maker-Checker request | Manual retry: Option A - New Maker-Checker approved retry request. Preserve original idempotency and execution history. No duplicate correction posting. | A | NOT VERIFIED (chat input) | D11,D17,D18 | Retry lineage | D11 ambiguity | USER-SELECTED | NOT APPROVED/NOT VERIFIED | NOT AUTHORIZED | NOT AUTHORIZED | PROPOSED ONLY | Idempotency lineage |
| R05-COR-D20 | D20 | Maker may cancel pending request | Pending request cancellation: Option A - Maker may cancel pending request. Preserve cancellation actor, reason and timestamp. Approved/Executed request cannot use this cancellation path. | A | NOT VERIFIED (chat input) | D21,D13 | Request state | Approved-not-executed gap | USER-SELECTED | NOT APPROVED/NOT VERIFIED | NOT AUTHORIZED | NOT AUTHORIZED | PROPOSED ONLY | Withdrawal after approval? |
| R05-COR-D21 | D21 | Pending request cannot be edited | Request modification: Option B - Pending request cannot be edited. Cancel old request and create a new request. | B | NOT VERIFIED (chat input) | D20 | Immutable request | - | USER-SELECTED | NOT APPROVED/NOT VERIFIED | NOT AUTHORIZED | NOT AUTHORIZED | PROPOSED ONLY | - |
| R05-COR-D22 | D22 | Permission boundaries | Access control: Option A - Maker: Create and Cancel. Checker: Approve and Reject. System: Execute approved correction. Admin: Access/configuration management. Admin does not automatically get financial approval rights. | A | NOT VERIFIED (chat input) | D23,D24 | RBAC | Missing RBAC | USER-SELECTED | NOT APPROVED/NOT VERIFIED | NOT AUTHORIZED | NOT AUTHORIZED | PROPOSED ONLY | Role mapping |
| R05-COR-D23 | D23 | Delegated Checker | Checker delegation: Option A - Authorized delegated checker allowed. Delegation must have approval, start/end time and audit history. | A | NOT VERIFIED (chat input) | D22,D24 | Delegation | D24 override | USER-SELECTED | NOT APPROVED/NOT VERIFIED | NOT AUTHORIZED | NOT AUTHORIZED | PROPOSED ONLY | Delegation scope |
| R05-COR-D24 | D24 | Self-approval prohibition | Self-approval: Option A - Maker cannot approve own request, even when delegated checker. | A | NOT VERIFIED (chat input) | D22,D23 | RBAC enforcement | - | USER-SELECTED | NOT APPROVED/NOT VERIFIED | NOT AUTHORIZED | NOT AUTHORIZED | PROPOSED ONLY | - |
| R05-COR-D25 | D25 | Approve/execute/automated verification | Approval and final verification: Option A - Checker approves. System executes. Automated reconciliation verifies. Checker cannot directly change ledger/projection. | A | NOT VERIFIED (chat input) | D26-D29 | Verification | D26 mismatch | USER-SELECTED | NOT APPROVED/NOT VERIFIED | NOT AUTHORIZED | NOT AUTHORIZED | PROPOSED ONLY | Verification timing |
| R05-COR-D26 | D26 | No auto reversal on verification mismatch | Final verification mismatch: Option A - Do not automatically reverse committed correction. Set verification failure and require investigation/manual review. | A | NOT VERIFIED (chat input) | D27,D28 | Investigation | Committed wrong state | USER-SELECTED | NOT APPROVED/NOT VERIFIED | NOT AUTHORIZED | NOT AUTHORIZED | PROPOSED ONLY | Investigation workflow |
| R05-COR-D27 | D27 | Separate verification status | Verification status: Option A - Separate verification status: PENDING_VERIFICATION, VERIFIED, VERIFICATION_FAILED, MANUAL_REVIEW_REQUIRED. | A | NOT VERIFIED (chat input) | D25,D26,D28 | State model | Domain mixing | USER-SELECTED | NOT APPROVED/NOT VERIFIED | NOT AUTHORIZED | NOT AUTHORIZED | PROPOSED ONLY | Status separation |
| R05-COR-D28 | D28 | Max 3 automatic verification attempts | Verification retry: Option A - Maximum 3 automatic verification attempts. After that MANUAL_REVIEW_REQUIRED. No correction reversal. | A | NOT VERIFIED (chat input) | D26,D29 | Retry | - | USER-SELECTED | NOT APPROVED/NOT VERIFIED | NOT AUTHORIZED | NOT AUTHORIZED | PROPOSED ONLY | Scheduling |
| R05-COR-D29 | D29 | Verification attempt idempotency | Verification idempotency: Option A - Unique idempotency key per verification attempt. No duplicate result for the same attempt. | A | NOT VERIFIED (chat input) | D28,D30 | Attempt model | - | USER-SELECTED | NOT APPROVED/NOT VERIFIED | NOT AUTHORIZED | NOT AUTHORIZED | PROPOSED ONLY | Key format |
| R05-COR-D30 | D30 | Permanent verification evidence retention | Verification evidence retention: Option A - Permanently preserve verification reports, snapshots, results, attempts, errors, references and history. | A | NOT VERIFIED (chat input) | D27-D29 | Storage/security | Privacy/retention | USER-SELECTED | NOT APPROVED/NOT VERIFIED | NOT AUTHORIZED | NOT AUTHORIZED | PROPOSED ONLY | Legal/security policy |

### 5.3 N1-N9 Architecture Registry (R05-ACC-N)

| Proposed Canonical ID | Original ID | Title | Exact Original Option Definition (repo evidence) | Selected | Source File | Source Line/Section | Related | Dependencies | Conflicts | User Selection | Formal Business | Finance | Technical | Security | Impl Auth | Migration Auth | Canonicalization | Open Questions |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| R05-ACC-N01 | N1 | Lightweight FinancialAccount | Option A - Lightweight FinancialAccount | A | `r05-updated-decision-register-and-blockers.md` | L30 | AD-01,N9 | - | - | USER-SELECTED | NOT APPROVED | NOT VERIFIED | NOT VERIFIED | NOT VERIFIED | NOT AUTHORIZED | NOT AUTHORIZED | PROPOSED ONLY | Account fields |
| R05-ACC-N02 | N2 | Single-sided Ledger | Option B - Single-sided Ledger | B | same | L31 | AD-03,N3 | - | Double-entry drift risk | USER-SELECTED | NOT APPROVED | NOT VERIFIED | NOT VERIFIED | NOT VERIFIED | NOT AUTHORIZED | NOT AUTHORIZED | PROPOSED ONLY | - |
| R05-ACC-N03 | N3 | FinancialTransaction header+lines | Option A - FinancialTransaction header + multiple ledger lines | A | same | L32 | N4,AD-03 | - | Zero-value tx | USER-SELECTED | NOT APPROVED | NOT VERIFIED | NOT VERIFIED | NOT VERIFIED | NOT AUTHORIZED | NOT AUTHORIZED | PROPOSED ONLY | - |
| R05-ACC-N04 | N4 | Event+line idempotency | Option A - Event-level + line-level idempotency | A | same | L33 | R05-COR-D11,D29 | - | Retry lineage ambiguity | USER-SELECTED | NOT APPROVED | NOT VERIFIED | NOT VERIFIED | NOT VERIFIED | NOT AUTHORIZED | NOT AUTHORIZED | PROPOSED ONLY | Key format |
| R05-ACC-N05 | N5 | No reversal-of-reversal | Option A - prohibit reversal-of-reversal; corrections use approved compensating transaction | A | same | L57 | R05-COR-D10,UQ-R4 | - | - | USER-SELECTED | NOT APPROVED | NOT VERIFIED | NOT VERIFIED | NOT VERIFIED | NOT AUTHORIZED | NOT AUTHORIZED | PROPOSED ONLY | Compensating templates |
| R05-ACC-N06 | N6 | Credit safety controls | Option A - DB transaction locks + non-negative projection checks + reconciliation | A | same | L58 | R05-COR-D07,D16 | - | - | USER-SELECTED | NOT APPROVED | NOT VERIFIED | NOT VERIFIED | NOT VERIFIED | NOT AUTHORIZED | NOT AUTHORIZED | PROPOSED ONLY | Lock granularity |
| R05-ACC-N07 | N7 | Separate credit application event | Option A - separate credit-application ledger event/projection record; never fabricate SalesOrderPayment cash row for credit usage | A | same | L59 | R05-PAY-D04,D05 | - | - | USER-SELECTED | NOT APPROVED | NOT VERIFIED | NOT VERIFIED | NOT VERIFIED | NOT AUTHORIZED | NOT AUTHORIZED | PROPOSED ONLY | - |
| R05-ACC-N08 | N8 | External settlement reversal block | Option A - block automated reversal when external settlement exists; require manual compensating workflow with audit approval | A | same | L60 | R05-COR-D26,UQ-R4 | - | - | USER-SELECTED | NOT APPROVED | NOT VERIFIED | NOT VERIFIED | NOT VERIFIED | NOT AUTHORIZED | NOT AUTHORIZED | PROPOSED ONLY | External settlement definition |
| R05-ACC-N09 | N9 | Provisional mapping/final approval | Option A - Provisional account mapping now; final approval before implementation | A | same | L34 | AD-03,AD-04 | Final approval | Mapping unresolved | USER-SELECTED/PROVISIONAL | NOT APPROVED | NOT VERIFIED | NOT VERIFIED | NOT VERIFIED | NOT AUTHORIZED | NOT AUTHORIZED | PROPOSED ONLY | N9-final approval |

### 5.4 AD-01 to AD-04 Registry (R05-ACC-AD)

| Proposed Canonical ID | Original ID | Title | Exact Original Option Definition (repo evidence) | Selected | Source File | Source Line/Section | Related | Dependencies | Conflicts | User Selection | Formal Business | Finance | Technical | Security | Impl Auth | Migration Auth | Canonicalization | Open Questions |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| R05-ACC-AD01 | AD-01 | Minimal Cash/Bank/Clearing | Option A - Minimal Cash/Bank/Clearing system accounts | A | `r05-updated-decision-register-and-blockers.md` | L35 | UQ-R5 | - | - | USER-SELECTED | NOT APPROVED | NOT VERIFIED | NOT VERIFIED | NOT VERIFIED | NOT AUTHORIZED | NOT AUTHORIZED | PROPOSED ONLY | Account master |
| R05-ACC-AD02 | AD-02 | BDT-only, retain currency | Option A - BDT-only initial scope; retain currency field | A | same | L36 | D9 | - | - | USER-SELECTED | NOT APPROVED | NOT VERIFIED | NOT VERIFIED | NOT VERIFIED | NOT AUTHORIZED | NOT AUTHORIZED | PROPOSED ONLY | Multi-currency future |
| R05-ACC-AD03 | AD-03 | Positive amount + INCREASE/DECREASE | Option A - Positive amount with explicit INCREASE/DECREASE direction | A | `r05-consolidated-final-account-mapping-approval-matrix.md` / approval sheet | Decision register sections | N2,N3 | - | Original repo definition gap noted | USER-SELECTED | NOT APPROVED | NOT VERIFIED | NOT VERIFIED | NOT VERIFIED | NOT AUTHORIZED | NOT AUTHORIZED | PROPOSED ONLY | Restore original repo definition |
| R05-ACC-AD04 | AD-04 | Read-only reconciliation + authorized manual correction | Option C - Read-only reconciliation report plus explicitly authorized manual correction workflow | C | same | Decision register sections | R05-COR-D08,N6 | - | Original repo definition gap noted | USER-SELECTED | NOT APPROVED | NOT VERIFIED | NOT VERIFIED | NOT VERIFIED | NOT AUTHORIZED | NOT AUTHORIZED | PROPOSED ONLY | Restore original repo definition |

### 5.5 UQ3-UQ10 Registry (R05-UQ)

| Proposed Canonical ID | Original ID | Title | Exact Definition (repo evidence) | Selected | Source File | Source Line/Section | Statuses | Canonicalization | Open Questions |
|---|---|---|---|---|---|---|---|---|---|
| R05-UQ-03 | UQ3 | Clearing necessity | Clearing not mandatory for every event; prefer direct posting; use only when specific approved template requires | A | `r05-consolidated-final-account-mapping-approval-matrix.md` | L92 | USER-SELECTED; NOT APPROVED; NOT AUTHORIZED | PROPOSED ONLY | Event template approval |
| R05-UQ-04 | UQ4 | Zero-amount lines | Do not create zero-amount Ledger Lines; store only positive-amount lines | A | same | L93 | USER-SELECTED | PROPOSED ONLY | - |
| R05-UQ-05 | UQ5 | Combined cash+credit | One FinancialTransaction; cash and credit separate Ledger Lines; event+line idempotency preserved | A | same | L94 | USER-SELECTED | PROPOSED ONLY | - |
| R05-UQ-06 | UQ6 | Multi-PO cash allocation structure | One Cash Account Ledger Line for total cash; each PO separate Payable Companion Line; exact companion Account/Direction still require explicit template approval | A | same | L95 | USER-SELECTED/PARTIALLY UNRESOLVED | PROPOSED ONLY | Companion finalized by UQ-R1? confirm |
| R05-UQ-07 | UQ7 | External settlement compensating | Separate Compensating Transaction Template; mandatory audit metadata (actor, reason, evidence_ref, original_event_ref, approval_ref); automated reversal blocked | A | same | L96 | USER-SELECTED/TEMPLATE UNRESOLVED | PROPOSED ONLY | Template approval |
| R05-UQ-08 | UQ8 | Payment methods | Cash->CASH-DEFAULT; Bank Transfer->BANK-DEFAULT; Card->BANK-DEFAULT; other/new separate business approval | A | same | L97 | USER-SELECTED | PROPOSED ONLY | Other methods |
| R05-UQ-09 | UQ9 | Atomic projection updates | Ledger Event, Credit Application, and related Order Projection updates in one DB transaction; any failure rolls back all; paid/due/payment_status updated atomically | A | same | L98 | USER-SELECTED | PROPOSED ONLY | Async boundaries |
| R05-UQ-10 | UQ10 | PPA detailed templates | Before implementation, create separate detailed Purchase Payment Allocation templates covering 5 scenarios | A | same | L99 | USER-SELECTED | PROPOSED ONLY | Template approval |

### 5.6 UQ-R1 to UQ-R6 Registry (R05-UQR)

| Proposed Canonical ID | Original ID | Title | Exact Definition (repo evidence) | Selected | Source File | Source Section | Statuses | Canonicalization | Open Questions |
|---|---|---|---|---|---|---|---|---|---|
| R05-UQR-01 | UQ-R1 | Multi-PO cash allocation line structure | One CASH-DEFAULT Ledger Line, DECREASE, total cash; each PO separate SUPPLIER_PAYABLE Payable DECREASE companion line, allocated amount; no forced double-entry | A | `r05-updated-consolidated-decision-register.md` | UQ-R1 section | USER-SELECTED; NOT APPROVED; NOT AUTHORIZED | PROPOSED ONLY | - |
| R05-UQR-02 | UQ-R2 | Supplier Credit Application semantics | PO paid_amount unchanged; paid_amount cash-only; due_amount decreases by applied Supplier Credit; Supplier Credit balance decreases; Supplier Payable decreases; not cash payment | A | same | UQ-R2 section | USER-SELECTED | PROPOSED ONLY | credit_applied projection field |
| R05-UQR-03 | UQ-R3 | Payment status rules | No settlement UNPAID; Partial PARTIAL; Fully settled PAID; Full credit settlement PAID; Combined cash+credit full settlement PAID; paid_amount cash-only; credit separate ledger event; due reflects cash+credit | A | same | UQ-R3 section | USER-SELECTED | PROPOSED ONLY | Exact formula/boundaries |
| R05-UQR-04 | UQ-R4 | Compensating transaction templates | Separate mapping template per compensating scenario; explicit Account/Kind/Direction/Amount/line key; mandatory actor,reason,evidence_ref,original_event_ref,approval_ref; no compensating until specific template approved; no auto reversal after external settlement/credit usage as applicable; original ledger immutable | A | same | UQ-R4 section | USER-SELECTED | PROPOSED ONLY | Scenario templates |
| R05-UQR-05 | UQ-R5 | Clearing accounts initial use | CLEARING-RETURNS/CLEARING-CREDIT not mandatory initially; prefer direct posting; only specific approved event template may introduce; no unauthorized account/posting rule creation | A | same | UQ-R5 section | USER-SELECTED | PROPOSED ONLY | - |
| R05-UQR-06 | UQ-R6 | PO payable model design doc | Prepare separate detailed Purchase Order Payable Model Design Document covering cash-only paid_amount, remaining due_amount, Supplier Credit Application tracking, Purchase Payment Allocation, Payment Status calculation, Ledger-to-PO projection mapping, Reconciliation rules, Existing API compatibility, Prisma schema/migration impact, Backward compatibility and risks. No implementation authorization. | A | same | UQ-R6 section | USER-SELECTED | PROPOSED ONLY | Design approved? |

---

## 6. Earlier D2-D14 vs New D1-D30 Collision Matrix

| Collision | Earlier Meaning (R05-PAY) | New Meaning (R05-COR) | Why Ambiguous | Proposed Canonical IDs | Exact Source Evidence Found |
|---|---|---|---|---|---|
| D1 | R05-PAY-D01: Business model approval only | R05-COR-D01: PO credit_applied_amount projection | Same ID, different domain | R05-PAY-D01 / R05-COR-D01 | Earlier: repo register L29. New: chat only (NOT VERIFIED IN REPO) |
| D2 | R05-PAY-D02: PurchasePaymentAllocation | R05-COR-D02: SO credit_applied_amount projection | Same ID | R05-PAY-D02 / R05-COR-D02 | Earlier repo L44; new chat only |
| D3 | R05-PAY-D03: PaymentHistory compatibility | R05-COR-D03: NO_PAYMENT_REQUIRED for zero-value orders | Same ID | R05-PAY-D03 / R05-COR-D03 | Earlier repo L45; new chat only |
| D4 | R05-PAY-D04: Customer Credit auto-apply | R05-COR-D04: Reject over-settlement | Same ID | R05-PAY-D04 / R05-COR-D04 | Earlier repo L46; new chat only |
| D5 | R05-PAY-D05: Zero-cash credit settlement | R05-COR-D05: No financial tx for zero-value orders | Same ID | R05-PAY-D05 / R05-COR-D05 | Earlier repo L47; new chat only |
| D6 | R05-PAY-D06: Purchase Return shipping exclusion | R05-COR-D06: Uppercase payment status enums | Same ID | R05-PAY-D06 / R05-COR-D06 | Earlier repo L48; new chat only |
| D7 | R05-PAY-D07: Proportional discount/tax allocation | R05-COR-D07: Atomic ledger+projection update | Same ID | R05-PAY-D07 / R05-COR-D07 | Earlier repo L49; new chat only |
| D8 | R05-PAY-D08: Half-even rounding | R05-COR-D08: Read-only reconciliation+approved correction | Same ID | R05-PAY-D08 / R05-COR-D08 | Earlier repo L50; new chat only |
| D9 | R05-PAY-D09: NUMERIC money precision | R05-COR-D09: Maker-Checker approval | Same ID | R05-PAY-D09 / R05-COR-D09 | Earlier repo L51; new chat only |
| D10 | R05-PAY-D10: FIFO credit consumption | R05-COR-D10: Compensating/correction transaction | Same ID | R05-PAY-D10 / R05-COR-D10 | Earlier repo L52; new chat only |
| D11 | R05-PAY-D11: Cancel if credit used blocked | R05-COR-D11: Correction idempotency | Same ID | R05-PAY-D11 / R05-COR-D11 | Earlier repo L53; new chat only |
| D12 | R05-PAY-D12: PaymentHistory.updated_at | R05-COR-D12: No automatic pending expiry | Same ID | R05-PAY-D12 / R05-COR-D12 | Earlier repo L54; new chat only |
| D13 | R05-PAY-D13: Cutover/no historical backfill | R05-COR-D13: Permanent rejected-request history | Same ID | R05-PAY-D13 / R05-COR-D13 | Earlier repo L55; new chat only |
| D14 | R05-PAY-D14: Minimal Purchase Payment Allocation+Supplier Credit Application scope | R05-COR-D14: Exact verified mismatch amount | Same ID | R05-PAY-D14 / R05-COR-D14 | Earlier repo L56; new chat only |

**Additional collision observations:** R05-COR-D15-D30 have no earlier D15-D30 equivalents in the inspected earlier R05 register, but they remain in a different semantic family and should keep `R05-COR-*` namespace.

---

## 7. N1-N9 Architecture Registry

See Section 5.3. All N1-N9 are USER-SELECTED (N9 provisional). No formal/finance/technical/security/implementation/migration approval evidenced.

## 8. AD-01 to AD-04 Registry

See Section 5.4. AD-03/AD-04 have prior source-definition gap noted in repo audits; current selections are USER-SELECTED, NOT APPROVED.

## 9. UQ3-UQ10 Registry

See Section 5.5. All USER-SELECTED, NOT APPROVED.

## 10. UQ-R1 to UQ-R6 Registry

See Section 5.6. All USER-SELECTED, NOT APPROVED.

---

## 11. Decision Dependency Matrix

| Decision | Depends On | Blocks | Status |
|---|---|---|---|
| R05-PAY-D01 | - | R05 scope interpretation | Limited formal approval (business model only) |
| R05-PAY-D02/D14 | N1-N4,N6,AD-01 | Purchase allocation implementation | USER-SELECTED |
| R05-PAY-D03/D12 | Schema reconciliation/migration approval | PaymentHistory update fix | USER-SELECTED/BLOCKED |
| R05-PAY-D04/D05 | N6,N7,D10-R05 | Sales credit auto-apply | USER-SELECTED |
| R05-COR-D01/D02 | UQ-R2,UQ-R3,N9-final | PO/SO projection schema | USER-SELECTED |
| R05-COR-D03/D05/D06 | Status/enum compatibility, audit policy | Zero-value/payment status implementation | USER-SELECTED |
| R05-COR-D07/D16 | N6, tx boundary design | Atomic posting/correction | USER-SELECTED |
| R05-COR-D08-D30 | AD-04,N5,N8,RBAC, attempt persistence model | Correction workflow | USER-SELECTED/UNRESOLVED |
| R05-ACC-N09 | AD-03,AD-04,Q1-Q7 | Final mapping/implementation | PROVISIONAL |
| R05-UQR-01-R06 | N9-final, PO schema design | PO payable implementation | USER-SELECTED |

---

## 12. Decision Traceability Matrix

| Canonical ID | Business Requirement | Technical Design Implication (PROPOSED unless implemented) | Related Schema/Table/Entity | Related API/Service | Accounting/Ledger Effect | Security Control | Required Tests | Required Approval | Implementation Blocker |
|---|---|---|---|---|---|---|---|---|---|
| R05-PAY-D01 | R05 business model boundary | No implementation implied | - | - | - | - | - | Formal business already limited | - |
| R05-PAY-D02 | Multi-PO supplier payment allocation | PurchasePaymentAllocation table/service | PROPOSED: PurchasePaymentAllocation | PROPOSED: payment/allocation APIs | Cash/payable allocation lines | Authz/audit | Allocation/idempotency tests | Business, Finance, Technical, Migration | Schema missing |
| R05-PAY-D03 | Preserve legacy payment behavior | Keep PaymentHistory, additive ledger integration | PaymentHistory (existing) | paymentService | Cash payment ledger integration | Audit | Compatibility tests | Technical, Migration | D12 mismatch |
| R05-PAY-D04 | Auto credit use | Credit-first on sale create/recordPayment | SalesOrder, PROPOSED credit app | salesOrderService | Credit application + receivable decrease | Tx lock/idempotency | Concurrency/settlement tests | Business, Technical | Not implemented |
| R05-COR-D01 | PO credit visibility | credit_applied_amount projection | PROPOSED PO field | PO APIs | Projection only; ledger source of truth | Read-only reconciliation | Projection tests | Business, Finance, Technical, Migration | PO schema missing |
| R05-COR-D06 | Standard status enum | Uppercase enum + NO_PAYMENT_REQUIRED | SalesOrder/PO payment_status | Sales/PO APIs | Status derived from settlement | Compatibility | API contract tests | Business, Technical, Migration | Breaking change risk |
| R05-COR-D09 | Maker-Checker | Approval workflow | PROPOSED correction tables | PROPOSED correction APIs | No direct ledger edit | RBAC, SoD | Authz tests | Security, Business | RBAC missing |
| R05-COR-D17-D19 | Safe execution/retry | Attempt persistence + rollback + lineage idempotency | PROPOSED attempt/audit tables | PROPOSED workflow engine | No duplicate correction posting | Audit/idempotency | Failure/retry tests | Technical, Accounting, Security | Model undefined |
| R05-ACC-N02 | Single-sided ledger | No forced balancing lines | PROPOSED ledger tables | Ledger service | INCREASE/DECREASE lines | Immutability | Ledger invariant tests | Accounting, Technical | N9-final unresolved |
| R05-ACC-AD04 | No auto-correct | Read-only reconciliation + authorized manual correction | PROPOSED reconciliation/correction | Recon service | Projection correction via approved tx | Maker-checker | Recon tests | Business, Security | Workflow missing |

*Traceability is registry-level; rows marked PROPOSED are not implemented features.*

---

## 13. Source Evidence Gaps

| Gap ID | Item | Status | Impact |
|---|---|---|---|
| G-001 | D1-D30 correction workflow exact definitions in repo files | NOT VERIFIED - SOURCE EVIDENCE NOT FOUND IN REPO | Registry relies on chat-provided definitions |
| G-002 | AD-03 original repo definition/question/options | NOT VERIFIED - SOURCE EVIDENCE NOT FOUND | Governance gap |
| G-003 | AD-04 original repo definition/question/options | NOT VERIFIED - SOURCE EVIDENCE NOT FOUND | Governance gap |
| G-004 | Live DB constraints/indexes/runtime behavior | NOT VERIFIED - LIVE DB NOT INSPECTED | Runtime assumptions unconfirmed |
| G-005 | RBAC/maker-checker/delegation existing implementation | NOT VERIFIED - SOURCE EVIDENCE NOT FOUND | Security/control gap |
| G-006 | Earlier D1-R05 beyond "business model approval only" details | PARTIALLY VERIFIED | Limited scope only |

---

## 14. Approval and Authorization Matrix

| Status | Meaning | Decisions with evidence | Decisions without evidence |
|---|---|---|---|
| USER-SELECTED | User selected option | Most R05-PAY/N/AD/UQ/UQ-R; D1-D30 as chat-provided | - |
| FORMALLY BUSINESS-APPROVED | Explicit business approval evidence | R05-PAY-D01 limited only | All others |
| FINANCE-APPROVED | Finance/accounting signoff evidence | None | All financial decisions |
| TECHNICALLY VALIDATED | Technical validation evidence | None | All |
| SECURITY-APPROVED | Security signoff evidence | None | R05-COR-D09,D22-D30 especially |
| IMPLEMENTATION AUTHORIZED | Explicit implementation authorization | None | All |
| MIGRATION AUTHORIZED | Explicit migration authorization | None | All |

**Rule:** A decision may have multiple statuses; none inferred. D1-D30 remain USER-SELECTED ONLY unless repo evidence proves otherwise.

---

## 15. Unresolved Decision Register

| UR ID | Decision(s) | Issue | Status | Required Action |
|---|---|---|---|---|
| UR-001 | R05-COR-D01-D30 | Repo source definitions missing | UNRESOLVED | Publish canonical repo decision register |
| UR-002 | R05-PAY-D01-D14 vs R05-COR-D01-D14 | ID collision | UNRESOLVED | Adopt canonical namespace |
| UR-003 | R05-COR-D17/D18/D19 | Rollback/retry/idempotency persistence ambiguity | UNRESOLVED | Define attempt lineage model |
| UR-004 | R05-COR-D20 | Approved-but-not-executed withdrawal gap | UNRESOLVED | Business/technical decision |
| UR-005 | R05-ACC-N09 | N9-final mapping not approved | UNRESOLVED | Formal approval |
| UR-006 | R05-ACC-AD03/AD04 | Original repo definitions missing | UNRESOLVED | Restore source record |
| UR-007 | R05-COR-D06 | Title-case to uppercase/NO_PAYMENT_REQUIRED compatibility | UNRESOLVED | Compatibility plan approval |
| UR-008 | R05-COR-D22-D24 | RBAC/delegation/self-approval model missing | UNRESOLVED | Security design approval |

---

## 16. Canonicalization Recommendations

1. **Adopt namespaces as PROPOSED ONLY**: `R05-PAY-*`, `R05-COR-*`, `R05-ACC-N*`, `R05-ACC-AD*`, `R05-UQ-*`, `R05-UQR-*`.
2. **Do not rewrite existing reports**; add a canonical cross-reference index in future approved docs.
3. **Publish R05-COR-D01-D30 in repo** as USER-SELECTED decision register with source date/chat reference.
4. **Resolve ID collision before any implementation ticketing**; no ticket should reference bare "D3" without namespace.
5. **Add governance fields** (formal business, finance, technical, security, implementation, migration) to every decision record.
6. **Preserve original meanings**; canonical ID is alias, not reinterpretation.

---

## 17. Final Audit Verdict

**VERDICT: PASS WITH OPEN ITEMS**

**Justification:** All inspected decisions are registered with proposed unique canonical IDs and collision mapping is complete. However, material open items remain: D1-D30 repo source definitions missing, AD-03/AD-04 original definitions missing, no formal finance/technical/security approvals, no implementation/migration authorization, and unresolved workflow ambiguity (D17-D19, D20). Therefore PASS is not possible without open items; FAIL is not assigned because the collision is documentable via canonical registry, but it remains a critical governance risk until adopted.

---

## Final Safety Confirmation

- **No source code modified.** Confirmed (only this new audit report created).
- **No schema modified.** Confirmed.
- **No migration created or executed.** Confirmed.
- **No database writes.** Confirmed.
- **No Production/Neon/Netlify access.** Confirmed.
- **No secrets printed.** Confirmed.
- **No commit/push/deployment.** Confirmed.
- **Existing uncommitted changes preserved.** Confirmed.
- **Existing return migration NOT reapplied.** Confirmed (`20261121_p0_purchase_sales_returns.sql` not executed).
- **Only the specified new audit report was created.** Confirmed (`docs/audits/r05-canonical-decision-id-registry.md`).