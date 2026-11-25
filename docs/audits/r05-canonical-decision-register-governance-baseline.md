# R-05 Canonical Decision Register & Governance Baseline

## 1. Document Control

| Field | Value |
|---|---|
| Document | `docs/audits/r05-canonical-decision-register-governance-baseline.md` |
| Project | `D:\OpneAISoftandWeb\InventoryManagementSystem\app` |
| Local Database (context only) | `inventory_management` |
| Production (NOT accessed) | `https://inventory-manageme.netlify.app` |
| Date | 2026-11-23 |
| Mode | **DOCUMENTATION-ONLY / STRICTLY READ-ONLY** |
| Baseline Verdict | **PASS WITH OPEN ITEMS** (documentation baseline only; does **NOT** imply R-05 implementation approval) |

> **Simple Bangla:** এই ডকুমেন্টটি R-05 এর ৭১টি সিদ্ধান্তের জন্য একটি কানোনিকাল গভর্নেন্স বেসলাইন। এটি শুধু ট্রেসেবিলিটি ও অনুমোদন-সীমানা রেকর্ড করে। কোনো সিদ্ধান্তের অনুমোদন, বাস্তবায়ন, মাইগ্রেশন, স্কিমা পরিবর্তন, ডাটাবেস রাইট, বা প্রোডাকশন অ্যাক্সেস এই ডকুমেন্ট দিয়ে দেওয়া হয়নি।

---

## 2. Purpose and Scope

This baseline consolidates R-05 decision evidence into one canonical, traceable governance register. It is based on existing audit reports and verified decision evidence.

**In scope:** R05-PAY-D01-D14, R05-COR-D01-D30, R05-ACC-N01-N09, R05-ACC-AD01-AD04, R05-UQ-03-UQ-10, R05-UQR-01-UQR-06 (71 decisions total), approval boundaries, approval gaps, implementation authorization baseline, and governance rules.

**Out of scope:** Source-code changes, Prisma schema changes, migration creation/execution, database writes, production/remote access, new business/architecture decisions, formal approval creation/modification, implementation authorization, commit/push/deployment.

---

## 3. Governance and Safety Boundaries

- **READ-ONLY / DOCUMENTATION-ONLY.** Only this new Markdown document was created.
- No existing audit report or decision-register file was modified.
- No source code, Prisma schema, migration, environment config, or database was changed.
- No Production/Neon/Netlify/remote DB access occurred. No secrets exposed.
- Existing uncommitted changes preserved, including `services/database.service.ts`.
- Existing return migration `prisma/migrations/20261121_p0_purchase_sales_returns.sql` was **NOT** reapplied.
- A user-selected option is **not** formal business approval. Formal approval is **not** implementation/migration/deployment authorization.

> **Canonical ID namespaces are adopted as documentation references for traceability in this baseline only. Their use does not constitute business approval, architecture approval, or implementation authorization.**

---

## 4. Evidence Sources

| # | Source | Role | Notes |
|---|---|---|---|
| 1 | `docs/audits/r05-canonical-decision-id-registry.md` | Canonical ID/traceability reference | Proposed IDs only; no approval grant. |
| 2 | `docs/audits/r05-d1-d30-decision-consistency-gap-audit.md` | D1-D30 gap/collision evidence | COR source definitions not found in repo. |
| 3 | `docs/audits/r05-consolidated-final-account-mapping-approval-matrix.md` | UQ/AD/N9 mapping evidence | Provisional; not approved. |
| 4 | `docs/audits/r05-updated-consolidated-decision-register.md` | UQ-R1-R6 evidence | USER-SELECTED only. |
| 5 | `docs/audits/r05-purchase-order-payable-model-design.md` | UQ-R6 design evidence | Design only; no authorization. |
| 6 | `docs/audits/r05-sales-vs-purchase-payment-status-comparative-audit.md` | Comparative evidence | Recommendation not approval. |
| 7 | `docs/audits/r05-decision-evidence-consolidation-approval-boundary-audit.md` | **Primary approval/evidence classification reference** | Latest verified classification. |
| 8 | `docs/audits/purchase-sales-return-business-logic-audit.md` | Baseline return audit context | Referenced by prior reports. |
| 9 | `docs/audits/r05-updated-decision-register-and-blockers.md` | Earlier D1/N/AD/Q/D2-D14/N5-N8 evidence | Contains limited D1 approval statement. |
| 10 | `docs/audits/r05-n9-final-account-mapping-approval-matrix.md` | N9-final evidence | Unresolved. |
| 11 | `docs/audits/r05-final-accounting-decisions-approval-sheet.md` | AD-03/AD-04 approval prep | Not approved. |
| 12 | Chat-provided D1-D30 definitions (2026-11-23) | COR selection intent evidence | **NOT FOUND IN REPO FILES**; evidence-quality warning. |

**Conflict rule:** If earlier reports conflict with Source #7, the conflict is recorded and the latest verified classification from Source #7 is preserved.

---

## 5. Canonical ID Namespace Registry

| Namespace | Proposed Canonical IDs | Original IDs | Count | Status |
|---|---|---:|---:|---|
| Payment Decisions | `R05-PAY-D01`–`R05-PAY-D14` | D1-D14 (earlier R05) | 14 | PROPOSED GOVERNANCE IDENTIFIER (documentation traceability only) |
| Correction Workflow Decisions | `R05-COR-D01`–`R05-COR-D30` | D1-D30 (new correction workflow) | 30 | PROPOSED GOVERNANCE IDENTIFIER (documentation traceability only) |
| Accounting / Architecture Decisions | `R05-ACC-N01`–`R05-ACC-N09` | N1-N9 | 9 | PROPOSED GOVERNANCE IDENTIFIER (documentation traceability only) |
| Accounting Detail Decisions | `R05-ACC-AD01`–`R05-ACC-AD04` | AD-01-AD-04 | 4 | PROPOSED GOVERNANCE IDENTIFIER (documentation traceability only) |
| UQ Decisions | `R05-UQ-03`–`R05-UQ-10` | UQ3-UQ10 | 8 | PROPOSED GOVERNANCE IDENTIFIER (documentation traceability only) |
| UQ-R Decisions | `R05-UQR-01`–`R05-UQR-06` | UQ-R1-UQ-R6 | 6 | PROPOSED GOVERNANCE IDENTIFIER (documentation traceability only) |
| **Total** | | | **71** | |

No decision was renumbered or merged. Original unqualified numeric IDs must not be reused without namespace.

---

## 6. Original Decision ID Collision Resolution

Earlier R-05 Payment D1-D14 and separate Correction Workflow D1-D30 are distinct decision families sharing overlapping numeric IDs. The canonical namespaces disambiguate them for traceability only.

| Original Family | Original ID | Canonical Reference | Collision Note |
|---|---|---|---|
| Earlier R05 Payment | D1 | `R05-PAY-D01` | Distinct from `R05-COR-D01` |
| Earlier R05 Payment | D2 | `R05-PAY-D02` | Distinct from `R05-COR-D02` |
| Earlier R05 Payment | D3 | `R05-PAY-D03` | Distinct from `R05-COR-D03` |
| Earlier R05 Payment | D4 | `R05-PAY-D04` | Distinct from `R05-COR-D04` |
| Earlier R05 Payment | D5 | `R05-PAY-D05` | Distinct from `R05-COR-D05` |
| Earlier R05 Payment | D6 | `R05-PAY-D06` | Distinct from `R05-COR-D06` |
| Earlier R05 Payment | D7 | `R05-PAY-D07` | Distinct from `R05-COR-D07` |
| Earlier R05 Payment | D8 | `R05-PAY-D08` | Distinct from `R05-COR-D08` |
| Earlier R05 Payment | D9 | `R05-PAY-D09` | Distinct from `R05-COR-D09` |
| Earlier R05 Payment | D10 | `R05-PAY-D10` | Distinct from `R05-COR-D10` |
| Earlier R05 Payment | D11 | `R05-PAY-D11` | Distinct from `R05-COR-D11` |
| Earlier R05 Payment | D12 | `R05-PAY-D12` | Distinct from `R05-COR-D12` |
| Earlier R05 Payment | D13 | `R05-PAY-D13` | Distinct from `R05-COR-D13` |
| Earlier R05 Payment | D14 | `R05-PAY-D14` | Distinct from `R05-COR-D14` |
| Correction Workflow | D1 | `R05-COR-D01` | Distinct from `R05-PAY-D01` |
| Correction Workflow | D2 | `R05-COR-D02` | Distinct from `R05-PAY-D02` |
| Correction Workflow | D3 | `R05-COR-D03` | Distinct from `R05-PAY-D03` |
| Correction Workflow | D4 | `R05-COR-D04` | Distinct from `R05-PAY-D04` |
| Correction Workflow | D5 | `R05-COR-D05` | Distinct from `R05-PAY-D05` |
| Correction Workflow | D6 | `R05-COR-D06` | Distinct from `R05-PAY-D06` |
| Correction Workflow | D7 | `R05-COR-D07` | Distinct from `R05-PAY-D07` |
| Correction Workflow | D8 | `R05-COR-D08` | Distinct from `R05-PAY-D08` |
| Correction Workflow | D9 | `R05-COR-D09` | Distinct from `R05-PAY-D09` |
| Correction Workflow | D10 | `R05-COR-D10` | Distinct from `R05-PAY-D10` |
| Correction Workflow | D11 | `R05-COR-D11` | Distinct from `R05-PAY-D11` |
| Correction Workflow | D12 | `R05-COR-D12` | Distinct from `R05-PAY-D12` |
| Correction Workflow | D13 | `R05-COR-D13` | Distinct from `R05-PAY-D13` |
| Correction Workflow | D14 | `R05-COR-D14` | Distinct from `R05-PAY-D14` |
| Correction Workflow | D15 | `R05-COR-D15` | No earlier D15 collision in inspected R05 register |
| Correction Workflow | D16 | `R05-COR-D16` | No earlier D16 collision in inspected R05 register |
| Correction Workflow | D17 | `R05-COR-D17` | No earlier D17 collision in inspected R05 register |
| Correction Workflow | D18 | `R05-COR-D18` | No earlier D18 collision in inspected R05 register |
| Correction Workflow | D19 | `R05-COR-D19` | No earlier D19 collision in inspected R05 register |
| Correction Workflow | D20 | `R05-COR-D20` | No earlier D20 collision in inspected R05 register |
| Correction Workflow | D21 | `R05-COR-D21` | No earlier D21 collision in inspected R05 register |
| Correction Workflow | D22 | `R05-COR-D22` | No earlier D22 collision in inspected R05 register |
| Correction Workflow | D23 | `R05-COR-D23` | No earlier D23 collision in inspected R05 register |
| Correction Workflow | D24 | `R05-COR-D24` | No earlier D24 collision in inspected R05 register |
| Correction Workflow | D25 | `R05-COR-D25` | No earlier D25 collision in inspected R05 register |
| Correction Workflow | D26 | `R05-COR-D26` | No earlier D26 collision in inspected R05 register |
| Correction Workflow | D27 | `R05-COR-D27` | No earlier D27 collision in inspected R05 register |
| Correction Workflow | D28 | `R05-COR-D28` | No earlier D28 collision in inspected R05 register |
| Correction Workflow | D29 | `R05-COR-D29` | No earlier D29 collision in inspected R05 register |
| Correction Workflow | D30 | `R05-COR-D30` | No earlier D30 collision in inspected R05 register |

---

## 7. Complete 71-Decision Register

The table below contains all 71 decisions exactly once. Primary approval classification follows the latest Decision Evidence Consolidation audit (Source #7). Evidence-quality warnings are kept separate.

| Canonical ID | Original ID | Group | Original Decision Description | Selected Option | Selected Option Description | Selection Evidence | Evidence Source | Selection Date | Approval Classification | Formal Approval Evidence | Approved Scope | Excluded Scope | Implementation Authorization | Evidence Quality | Open Questions | Related Approval Gap IDs |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| R05-PAY-D01 | D1 | PAY | Business model approval boundary | Approved business model only | Business model approval only; not implementation authorization | Repo register records limited approval | `r05-updated-decision-register-and-blockers.md` L29,L68; Source #7 | NOT VERIFIED | LIMITED / CONDITIONAL BUSINESS APPROVAL | Repo register states "FORMALLY BUSINESS-APPROVED (limited scope) - Business model only. NOT implementation authorization." Independent external approval artifact NOT VERIFIED. | Business model only | Architecture, schema, migration, implementation, deployment, all other R05 decisions | NOT AUTHORIZED | Medium (repo register; independent artifact NOT VERIFIED) | Independent approval artifact archival/scope confirmation | GAP-003, GAP-022 |
| R05-PAY-D02 | D2 | PAY | PurchasePaymentAllocation | A | Create PurchasePaymentAllocation; supplier payment allocatable across one+ POs | Repo register | `r05-updated-decision-register-and-blockers.md` L44; Source #7 | NOT VERIFIED | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation/migration | NOT AUTHORIZED | High | PO payable fields; allocation schema | GAP-002, GAP-009 |
| R05-PAY-D03 | D3 | PAY | PaymentHistory compatibility | A | Keep legacy-compatible supplier cash payment document; preserve API/workflow; add compatible ledger integration | Repo register | same L45; Source #7 | NOT VERIFIED | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation/migration | NOT AUTHORIZED | High | Linkage strategy; D12 dependency | GAP-002, GAP-009 |
| R05-PAY-D04 | D4 | PAY | Customer Credit auto-apply | A | Auto-apply on sale creation paidAmount and recordPayment; credit first, cash second | Repo register | same L46; Source #7 | NOT VERIFIED | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation | NOT AUTHORIZED | High | SalesOrder alignment | GAP-002, GAP-011 |
| R05-PAY-D05 | D5 | PAY | Zero-cash credit settlement | A | Allow zero-cash settlement when credit fully covers due; separate credit application event; no synthetic SalesOrderPayment cash row | Repo register | same L47; Source #7 | NOT VERIFIED | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation | NOT AUTHORIZED | High | Status semantics | GAP-002, GAP-011 |
| R05-PAY-D06 | D6 | PAY | Purchase Return shipping exclusion | A | Exclude PO shipping cost from Purchase Return credit by default | Repo register | same L48; Source #7 | NOT VERIFIED | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation | NOT AUTHORIZED | High | Edge cases | GAP-002 |
| R05-PAY-D07 | D7 | PAY | Proportional discount/tax allocation | A | Allocate order-level discount/tax proportionally using original order gross value | Repo register | same L49; Source #7 | NOT VERIFIED | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation | NOT AUTHORIZED | High | Gross value definition | GAP-002 |
| R05-PAY-D08 | D8 | PAY | Rounding rule | A | Half-even rounding to 2 decimals; final penny adjustment on largest return line; recorded in snapshot | Repo register | same L50; Source #7 | NOT VERIFIED | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation | NOT AUTHORIZED | High | Snapshot storage; JS Number migration | GAP-002, GAP-017 |
| R05-PAY-D09 | D9 | PAY | Money precision | A | PostgreSQL NUMERIC(p,s) for new R-05 DB money fields + deterministic decimal/integer-minor-unit app math; no JS float | Repo register | same L51; Source #7 | NOT VERIFIED | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation/migration | NOT AUTHORIZED | High | JS Number existing risk | GAP-002, GAP-017 |
| R05-PAY-D10 | D10 | PAY | FIFO credit consumption | A | FIFO by party and currency; oldest credit grant first | Repo register | same L52; Source #7 | NOT VERIFIED | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation | NOT AUTHORIZED | High | Tie-breaker | GAP-002 |
| R05-PAY-D11 | D11 | PAY | Cancel if credit used blocked | A | Block entire return cancellation if any generated credit used; manual compensating workflow | Repo register | same L53; Source #7 | NOT VERIFIED | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation | NOT AUTHORIZED | High | Partial-use definition | GAP-002, GAP-015 |
| R05-PAY-D12 | D12 | PAY | PaymentHistory.updated_at | A | Add PaymentHistory.updated_at via approved additive migration + service compatibility guard | Repo register | same L54; Source #7 | NOT VERIFIED | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | Migration/implementation | NOT AUTHORIZED | High | Migration timing; schema mismatch confirmed | GAP-002, GAP-009 |
| R05-PAY-D13 | D13 | PAY | Historical cutover/backfill | A | Cutover from implementation date; no authoritative automatic historical backfill; opening balances/reconciliation require business verification | Repo register | same L55; Source #7 | NOT VERIFIED | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | Backfill/migration | NOT AUTHORIZED | High | Opening balance/verification process | GAP-002, GAP-013 |
| R05-PAY-D14 | D14 | PAY | Purchase payment scope | A | Include minimal Purchase Payment Allocation and Supplier Credit Application in R-05 | Repo register | same L56; Source #7 | NOT VERIFIED | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation | NOT AUTHORIZED | High | Scope boundaries | GAP-002, GAP-009 |
| R05-COR-D01 | D1 | COR | PO credit_applied_amount projection | A | Add separate credit_applied_amount projection field to PurchaseOrder | Chat input 2026-11-23; gap audit records repo source gap | Source #7; `r05-d1-d30-decision-consistency-gap-audit.md` | 2026-11-23 (chat) | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation/migration | NOT AUTHORIZED | Low (NOT VERIFIED IN REPO; chat-provided) | Store vs derive? | GAP-001, GAP-002, GAP-008 |
| R05-COR-D02 | D2 | COR | SO credit_applied_amount projection | A | Add separate credit_applied_amount projection field to SalesOrder | Chat input 2026-11-23 | Source #7 | 2026-11-23 (chat) | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation/migration | NOT AUTHORIZED | Low (NOT VERIFIED IN REPO; chat-provided) | SO alignment | GAP-001, GAP-002, GAP-008, GAP-011 |
| R05-COR-D03 | D3 | COR | NO_PAYMENT_REQUIRED for zero-value orders | C | Use NO_PAYMENT_REQUIRED | Chat input 2026-11-23 | Source #7 | 2026-11-23 (chat) | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation | NOT AUTHORIZED | Low (NOT VERIFIED IN REPO; chat-provided) | Zero-total definition | GAP-001, GAP-002, GAP-007 |
| R05-COR-D04 | D4 | COR | Reject over-settlement | A | Reject entire transaction; no silent clamping or automatic excess credit creation | Chat input 2026-11-23 | Source #7 | 2026-11-23 (chat) | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation | NOT AUTHORIZED | Low (NOT VERIFIED IN REPO; chat-provided) | Epsilon/minor units | GAP-001, GAP-002 |
| R05-COR-D05 | D5 | COR | No financial tx for zero-value orders | A | No FinancialTransaction or Ledger Line for zero-value orders | Chat input 2026-11-23 | Source #7 | 2026-11-23 (chat) | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation | NOT AUTHORIZED | Low (NOT VERIFIED IN REPO; chat-provided) | Non-financial audit event? | GAP-001, GAP-002 |
| R05-COR-D06 | D6 | COR | Uppercase payment status enums | A | Uppercase API/database enum: UNPAID, PARTIAL, PAID, NO_PAYMENT_REQUIRED; UI human-friendly labels; review existing API compatibility | Chat input 2026-11-23 | Source #7 | 2026-11-23 (chat) | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation/migration | NOT AUTHORIZED | Low (NOT VERIFIED IN REPO; chat-provided) | Backward compat mapping | GAP-001, GAP-002, GAP-007 |
| R05-COR-D07 | D7 | COR | Atomic ledger and projection update | A | Same atomic database transaction; rollback all on failure | Chat input 2026-11-23 | Source #7 | 2026-11-23 (chat) | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation | NOT AUTHORIZED | Low (NOT VERIFIED IN REPO; chat-provided) | Async boundary | GAP-001, GAP-002 |
| R05-COR-D08 | D8 | COR | Read-only reconciliation + approved correction | A | Read-only reconciliation report plus separately authorized manual correction workflow | Chat input 2026-11-23 | Source #7 | 2026-11-23 (chat) | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation | NOT AUTHORIZED | Low (NOT VERIFIED IN REPO; chat-provided) | Scope | GAP-001, GAP-002 |
| R05-COR-D09 | D9 | COR | Maker-Checker approval | A | Maker-Checker; request creator cannot approve own request | Chat input 2026-11-23 | Source #7 | 2026-11-23 (chat) | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation | NOT AUTHORIZED | Low (NOT VERIFIED IN REPO; chat-provided) | Role model | GAP-001, GAP-002, GAP-006 |
| R05-COR-D10 | D10 | COR | Compensating/correction transaction | A | Separate compensating/correction FinancialTransaction; original Ledger Entries remain immutable | Chat input 2026-11-23 | Source #7 | 2026-11-23 (chat) | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation | NOT AUTHORIZED | Low (NOT VERIFIED IN REPO; chat-provided) | Template approval | GAP-001, GAP-002, GAP-015 |
| R05-COR-D11 | D11 | COR | Correction idempotency | A | Unique idempotency key per correction request; no duplicate posting | Chat input 2026-11-23 | Source #7 | 2026-11-23 (chat) | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation | NOT AUTHORIZED | Low (NOT VERIFIED IN REPO; chat-provided) | Key lineage | GAP-001, GAP-002, GAP-005 |
| R05-COR-D12 | D12 | COR | No automatic pending expiry | C | No automatic expiry; pending requests remain pending until action | Chat input 2026-11-23 | Source #7 | 2026-11-23 (chat) | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation | NOT AUTHORIZED | Low (NOT VERIFIED IN REPO; chat-provided) | Backlog control | GAP-001, GAP-002 |
| R05-COR-D13 | D13 | COR | Permanent rejected-request history | A | Preserve as REJECTED with reason, checker identity and timestamp; no deletion | Chat input 2026-11-23 | Source #7 | 2026-11-23 (chat) | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation | NOT AUTHORIZED | Low (NOT VERIFIED IN REPO; chat-provided) | Retention | GAP-001, GAP-002 |
| R05-COR-D14 | D14 | COR | Exact verified mismatch amount | A | Correction amount must equal verified reconciliation mismatch; no greater or smaller amount accepted | Chat input 2026-11-23 | Source #7 | 2026-11-23 (chat) | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation | NOT AUTHORIZED | Low (NOT VERIFIED IN REPO; chat-provided) | Tolerance | GAP-001, GAP-002 |
| R05-COR-D15 | D15 | COR | Snapshot revalidation | A | Reconcile again before approval; if changed old request becomes STALE; new request requires new verified snapshot | Chat input 2026-11-23 | Source #7 | 2026-11-23 (chat) | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation | NOT AUTHORIZED | Low (NOT VERIFIED IN REPO; chat-provided) | Snapshot definition | GAP-001, GAP-005 |
| R05-COR-D16 | D16 | COR | Lock/version check + atomic execution | A | Lock + version check + atomic approval, final reconciliation and execution; rollback if snapshot changes | Chat input 2026-11-23 | Source #7 | 2026-11-23 (chat) | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation | NOT AUTHORIZED | Low (NOT VERIFIED IN REPO; chat-provided) | Critical section | GAP-001, GAP-005 |
| R05-COR-D17 | D17 | COR | Full rollback on execution failure | A | Complete atomic rollback; no partial ledger/projection write; approved request remains approved with execution failure recorded separately | Chat input 2026-11-23 | Source #7 | 2026-11-23 (chat) | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation | NOT AUTHORIZED | Low (NOT VERIFIED IN REPO; chat-provided) | Failure record persistence; D18/D19 tension | GAP-001, GAP-005 |
| R05-COR-D18 | D18 | COR | Max 3 automatic execution attempts | A | Maximum 3 automatic attempts; then EXECUTION_FAILED and Manual Review | Chat input 2026-11-23 | Source #7 | 2026-11-23 (chat) | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation | NOT AUTHORIZED | Low (NOT VERIFIED IN REPO; chat-provided) | Attempt model; D17 tension | GAP-001, GAP-005 |
| R05-COR-D19 | D19 | COR | Manual retry new Maker-Checker request | A | New Maker-Checker approved retry request; preserve original idempotency and execution history; no duplicate correction posting | Chat input 2026-11-23 | Source #7 | 2026-11-23 (chat) | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation | NOT AUTHORIZED | Low (NOT VERIFIED IN REPO; chat-provided) | Idempotency lineage ambiguity | GAP-001, GAP-005 |
| R05-COR-D20 | D20 | COR | Maker may cancel pending request | A | Maker may cancel pending request; preserve cancellation actor, reason and timestamp; Approved/Executed cannot use this path | Chat input 2026-11-23 | Source #7 | 2026-11-23 (chat) | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation | NOT AUTHORIZED | Low (NOT VERIFIED IN REPO; chat-provided) | Approved-not-executed withdrawal gap | GAP-001, GAP-016 |
| R05-COR-D21 | D21 | COR | Pending request cannot be edited | B | Pending request cannot be edited; cancel old request and create a new request | Chat input 2026-11-23 | Source #7 | 2026-11-23 (chat) | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation | NOT AUTHORIZED | Low (NOT VERIFIED IN REPO; chat-provided) | - | GAP-001 |
| R05-COR-D22 | D22 | COR | Permission boundaries | A | Maker: Create/Cancel; Checker: Approve/Reject; System: Execute; Admin: Access/config only; Admin no automatic financial approval rights | Chat input 2026-11-23 | Source #7 | 2026-11-23 (chat) | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation | NOT AUTHORIZED | Low (NOT VERIFIED IN REPO; chat-provided) | RBAC missing | GAP-001, GAP-006 |
| R05-COR-D23 | D23 | COR | Delegated Checker | A | Authorized delegated checker allowed; delegation must have approval, start/end time and audit history | Chat input 2026-11-23 | Source #7 | 2026-11-23 (chat) | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation | NOT AUTHORIZED | Low (NOT VERIFIED IN REPO; chat-provided) | Delegation scope | GAP-001, GAP-006 |
| R05-COR-D24 | D24 | COR | Self-approval prohibition | A | Maker cannot approve own request, even when delegated checker | Chat input 2026-11-23 | Source #7 | 2026-11-23 (chat) | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation | NOT AUTHORIZED | Low (NOT VERIFIED IN REPO; chat-provided) | - | GAP-001, GAP-006 |
| R05-COR-D25 | D25 | COR | Approve/execute/automated verification | A | Checker approves; System executes; Automated reconciliation verifies; Checker cannot directly change ledger/projection | Chat input 2026-11-23 | Source #7 | 2026-11-23 (chat) | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation | NOT AUTHORIZED | Low (NOT VERIFIED IN REPO; chat-provided) | D26 mismatch | GAP-001, GAP-012 |
| R05-COR-D26 | D26 | COR | No auto reversal on verification mismatch | A | Do not automatically reverse committed correction; set verification failure and require investigation/manual review | Chat input 2026-11-23 | Source #7 | 2026-11-23 (chat) | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation | NOT AUTHORIZED | Low (NOT VERIFIED IN REPO; chat-provided) | Committed wrong state | GAP-001, GAP-012 |
| R05-COR-D27 | D27 | COR | Separate verification status | A | PENDING_VERIFICATION, VERIFIED, VERIFICATION_FAILED, MANUAL_REVIEW_REQUIRED | Chat input 2026-11-23 | Source #7 | 2026-11-23 (chat) | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation | NOT AUTHORIZED | Low (NOT VERIFIED IN REPO; chat-provided) | - | GAP-001, GAP-012 |
| R05-COR-D28 | D28 | COR | Max 3 automatic verification attempts | A | Max 3 automatic verification attempts; then MANUAL_REVIEW_REQUIRED; no correction reversal | Chat input 2026-11-23 | Source #7 | 2026-11-23 (chat) | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation | NOT AUTHORIZED | Low (NOT VERIFIED IN REPO; chat-provided) | - | GAP-001, GAP-012 |
| R05-COR-D29 | D29 | COR | Verification attempt idempotency | A | Unique idempotency key per verification attempt; no duplicate result for same attempt | Chat input 2026-11-23 | Source #7 | 2026-11-23 (chat) | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation | NOT AUTHORIZED | Low (NOT VERIFIED IN REPO; chat-provided) | - | GAP-001, GAP-012 |
| R05-COR-D30 | D30 | COR | Permanent verification evidence retention | A | Permanently preserve verification reports, snapshots, results, attempts, errors, references and history | Chat input 2026-11-23 | Source #7 | 2026-11-23 (chat) | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation | NOT AUTHORIZED | Low (NOT VERIFIED IN REPO; chat-provided) | Privacy/retention | GAP-001, GAP-012, GAP-021 |
| R05-ACC-N01 | N1 | ACC-N | Lightweight FinancialAccount | A | Lightweight FinancialAccount | Repo register | `r05-updated-decision-register-and-blockers.md` L30; Source #7 | NOT VERIFIED | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation/migration | NOT AUTHORIZED | High | Account fields | GAP-010 |
| R05-ACC-N02 | N2 | ACC-N | Single-sided Ledger | B | Single-sided Ledger | Repo register | same L31; Source #7 | NOT VERIFIED | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation | NOT AUTHORIZED | High | - | GAP-010 |
| R05-ACC-N03 | N3 | ACC-N | FinancialTransaction header+lines | A | FinancialTransaction header + multiple ledger lines | Repo register | same L32; Source #7 | NOT VERIFIED | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation | NOT AUTHORIZED | High | - | GAP-010 |
| R05-ACC-N04 | N4 | ACC-N | Event+line idempotency | A | Event-level + line-level idempotency | Repo register | same L33; Source #7 | NOT VERIFIED | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation | NOT AUTHORIZED | High | - | GAP-010 |
| R05-ACC-N05 | N5 | ACC-N | No reversal-of-reversal | A | Prohibit reversal-of-reversal; corrections use approved compensating transaction | Repo register | same L57; Source #7 | NOT VERIFIED | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation | NOT AUTHORIZED | High | Compensating templates | GAP-010, GAP-015 |
| R05-ACC-N06 | N6 | ACC-N | Credit safety controls | A | DB transaction locks + non-negative projection checks + reconciliation | Repo register | same L58; Source #7 | NOT VERIFIED | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation | NOT AUTHORIZED | High | Lock granularity | GAP-010 |
| R05-ACC-N07 | N7 | ACC-N | Separate credit application event | A | Separate credit-application ledger event/projection record; no synthetic SalesOrderPayment cash row | Repo register | same L59; Source #7 | NOT VERIFIED | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation | NOT AUTHORIZED | High | - | GAP-010 |
| R05-ACC-N08 | N8 | ACC-N | External settlement reversal block | A | Block automated reversal when external settlement exists; require manual compensating workflow with audit approval | Repo register | same L60; Source #7 | NOT VERIFIED | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation | NOT AUTHORIZED | High | External settlement definition | GAP-010, GAP-015 |
| R05-ACC-N09 | N9 | ACC-N | Provisional mapping/final approval | A | Provisional account mapping now; final approval before implementation | Repo register | same L34; Source #7 | NOT VERIFIED | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation | NOT AUTHORIZED | High | N9-final formal approval | GAP-004, GAP-010 |
| R05-ACC-AD01 | AD-01 | ACC-AD | Minimal Cash/Bank/Clearing | A | Minimal Cash/Bank/Clearing system accounts | Repo register | same L35; Source #7 | NOT VERIFIED | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation | NOT AUTHORIZED | High | - | GAP-010 |
| R05-ACC-AD02 | AD-02 | ACC-AD | BDT-only, retain currency | A | BDT-only initial scope; retain currency field | Repo register | same L36; Source #7 | NOT VERIFIED | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation | NOT AUTHORIZED | High | - | GAP-010 |
| R05-ACC-AD03 | AD-03 | ACC-AD | Positive amount + INCREASE/DECREASE | A | Positive amount with explicit INCREASE/DECREASE direction | Consolidated matrix selection | `r05-consolidated-final-account-mapping-approval-matrix.md` L70; Source #7 | NOT VERIFIED | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation | NOT AUTHORIZED | Medium (original repo definition gap) | Restore original repo definition; formal approval | GAP-004, GAP-014 |
| R05-ACC-AD04 | AD-04 | ACC-AD | Read-only reconciliation + authorized manual correction | C | Read-only reconciliation report plus explicitly authorized manual correction workflow | Consolidated matrix selection | same L71; Source #7 | NOT VERIFIED | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation | NOT AUTHORIZED | Medium (original repo definition gap) | Restore original repo definition; formal approval | GAP-004, GAP-014 |
| R05-UQ-03 | UQ3 | UQ | Clearing necessity | A | Not mandatory for every event; prefer direct posting; use only when specific approved template requires | Consolidated matrix | same L92; Source #7 | NOT VERIFIED | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation | NOT AUTHORIZED | High | Event template approval | GAP-010 |
| R05-UQ-04 | UQ4 | UQ | Zero-amount lines | A | Do not create zero-amount Ledger Lines; store only positive-amount lines | Consolidated matrix | same L93; Source #7 | NOT VERIFIED | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation | NOT AUTHORIZED | High | - | GAP-010 |
| R05-UQ-05 | UQ5 | UQ | Combined cash+credit | A | One FinancialTransaction; cash and credit separate Ledger Lines; event+line idempotency preserved | Consolidated matrix | same L94; Source #7 | NOT VERIFIED | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation | NOT AUTHORIZED | High | - | GAP-010 |
| R05-UQ-06 | UQ6 | UQ | Multi-PO cash allocation structure | A | One Cash Account Ledger Line for total cash; each PO separate Payable Companion Line; exact companion Account/Direction still require explicit template approval | Consolidated matrix | same L95; Source #7 | NOT VERIFIED | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation | NOT AUTHORIZED | Medium (partially unresolved) | Companion finalized by UQ-R1 but template approval required | GAP-010 |
| R05-UQ-07 | UQ7 | UQ | External settlement compensating | A | Separate Compensating Transaction Template; mandatory audit metadata (actor,reason,evidence_ref,original_event_ref,approval_ref); automated reversal blocked | Consolidated matrix | same L96; Source #7 | NOT VERIFIED | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation | NOT AUTHORIZED | Medium (template unresolved) | Template approval | GAP-010, GAP-015 |
| R05-UQ-08 | UQ8 | UQ | Payment methods | A | Cash->CASH-DEFAULT; Bank Transfer->BANK-DEFAULT; Card->BANK-DEFAULT; other/new separate business approval | Consolidated matrix | same L97; Source #7 | NOT VERIFIED | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation | NOT AUTHORIZED | High | Other methods process | GAP-019 |
| R05-UQ-09 | UQ9 | UQ | Atomic projection updates | A | Ledger Event, Credit Application, and related Order Projection updates in one DB transaction; any failure rolls back all; paid/due/payment_status updated atomically | Consolidated matrix | same L98; Source #7 | NOT VERIFIED | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation | NOT AUTHORIZED | High | - | GAP-010 |
| R05-UQ-10 | UQ10 | UQ | PPA detailed templates | A | Before implementation, create separate detailed Purchase Payment Allocation templates covering 5 scenarios | Consolidated matrix | same L99; Source #7 | NOT VERIFIED | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation | NOT AUTHORIZED | High | Template approval | GAP-010, GAP-015 |
| R05-UQR-01 | UQ-R1 | UQ-R | Multi-PO cash allocation line structure | A | One CASH-DEFAULT Ledger Line, DECREASE, total cash; each PO separate SUPPLIER_PAYABLE Payable DECREASE companion line, allocated amount; no forced double-entry | Consolidated register | `r05-updated-consolidated-decision-register.md` UQ-R1; Source #7 | NOT VERIFIED | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation | NOT AUTHORIZED | High | - | GAP-010 |
| R05-UQR-02 | UQ-R2 | UQ-R | Supplier Credit Application semantics | A | PO paid_amount unchanged; paid_amount cash-only; due_amount decreases by applied Supplier Credit; Supplier Credit balance decreases; Supplier Payable decreases; not cash payment | Consolidated register | same UQ-R2; Source #7 | NOT VERIFIED | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation | NOT AUTHORIZED | High | credit_applied projection field | GAP-008, GAP-010 |
| R05-UQR-03 | UQ-R3 | UQ-R | Payment status rules | A | No settlement UNPAID; Partial PARTIAL; Fully settled PAID; Full credit settlement PAID; Combined cash+credit full settlement PAID; paid_amount cash-only; credit separate ledger event; due reflects cash+credit | Consolidated register | same UQ-R3; Source #7 | NOT VERIFIED | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation | NOT AUTHORIZED | High | Exact formula/boundaries | GAP-007, GAP-008, GAP-010 |
| R05-UQR-04 | UQ-R4 | UQ-R | Compensating transaction templates | A | Separate mapping template per compensating scenario; explicit Account/Kind/Direction/Amount/line key; mandatory actor,reason,evidence_ref,original_event_ref,approval_ref; no compensating until specific template approved; no auto reversal after external settlement/credit usage as applicable; original ledger immutable | Consolidated register | same UQ-R4; Source #7 | NOT VERIFIED | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation | NOT AUTHORIZED | High | Scenario templates | GAP-010, GAP-015 |
| R05-UQR-05 | UQ-R5 | UQ-R | Clearing accounts initial use | A | CLEARING-RETURNS/CLEARING-CREDIT not mandatory initially; prefer direct posting; only specific approved event template may introduce; no unauthorized account/posting rule creation | Consolidated register | same UQ-R5; Source #7 | NOT VERIFIED | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | All implementation | NOT AUTHORIZED | High | - | GAP-010 |
| R05-UQR-06 | UQ-R6 | UQ-R | PO payable model design doc | A | Prepare separate detailed PO Payable Model Design Document covering cash-only paid_amount, remaining due_amount, Supplier Credit Application tracking, Purchase Payment Allocation, Payment Status calculation, Ledger-to-PO projection mapping, Reconciliation rules, Existing API compatibility, Prisma schema/migration impact, Backward compatibility and risks. No implementation authorization. | Consolidated register | same UQ-R6; Source #7 | NOT VERIFIED | USER-SELECTED — NOT FORMALLY APPROVED | None found | None | Implementation/migration | NOT AUTHORIZED | High | Design approved? | GAP-010 |
---

## 8. Payment Decision Register

| Canonical ID | Original ID | Selected | Approval Classification | Impl Auth | Evidence Quality | Gaps |
|---|---|---|---|---|---|---|
| R05-PAY-D01 | D1 | Approved business model only | LIMITED / CONDITIONAL BUSINESS APPROVAL | NOT AUTHORIZED | Medium (independent artifact NOT VERIFIED) | GAP-003,GAP-022 |
| R05-PAY-D02 | D2 | A - PurchasePaymentAllocation | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | High | GAP-002,GAP-009 |
| R05-PAY-D03 | D3 | A - PaymentHistory compatibility | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | High | GAP-002,GAP-009 |
| R05-PAY-D04 | D4 | A - Customer Credit auto-apply | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | High | GAP-002,GAP-011 |
| R05-PAY-D05 | D5 | A - Zero-cash credit settlement | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | High | GAP-002,GAP-011 |
| R05-PAY-D06 | D6 | A - Exclude PO shipping from return credit | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | High | GAP-002 |
| R05-PAY-D07 | D7 | A - Proportional discount/tax allocation | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | High | GAP-002 |
| R05-PAY-D08 | D8 | A - Half-even rounding, 2dp, final penny to largest line | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | High | GAP-002,GAP-017 |
| R05-PAY-D09 | D9 | A - NUMERIC(p,s) + deterministic decimal/minor-unit math | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | High | GAP-002,GAP-017 |
| R05-PAY-D10 | D10 | A - FIFO credit consumption by party/currency | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | High | GAP-002 |
| R05-PAY-D11 | D11 | A - Block entire cancellation if credit used | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | High | GAP-002,GAP-015 |
| R05-PAY-D12 | D12 | A - Add PaymentHistory.updated_at via approved additive migration | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | High | GAP-002,GAP-009 |
| R05-PAY-D13 | D13 | A - Cutover from implementation date; no authoritative auto historical backfill | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | High | GAP-002,GAP-013 |
| R05-PAY-D14 | D14 | A - Include minimal Purchase Payment Allocation and Supplier Credit Application in R-05 | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | High | GAP-002,GAP-009 |

## 9. Correction Workflow Decision Register

> **Evidence-quality warning:** R05-COR-D01–D30 definitions were **NOT VERIFIED — SOURCE EVIDENCE NOT FOUND IN REPO FILES**. Selections are chat-provided (2026-11-23) and recorded as USER-SELECTED — NOT FORMALLY APPROVED. The warning is an evidence-quality flag, not a different primary approval classification.

| Canonical ID | Original ID | Selected | Approval Classification | Impl Auth | Evidence Quality | Gaps |
|---|---|---|---|---|---|---|
| R05-COR-D01 | D1 | A - Add separate PO credit_applied_amount projection field | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | Low (chat-provided; not in repo) | GAP-001,GAP-002,GAP-008 |
| R05-COR-D02 | D2 | A - Add separate SO credit_applied_amount projection field | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | Low | GAP-001,GAP-002,GAP-008,GAP-011 |
| R05-COR-D03 | D3 | C - NO_PAYMENT_REQUIRED for zero-value orders | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | Low | GAP-001,GAP-002,GAP-007 |
| R05-COR-D04 | D4 | A - Reject over-settlement; no silent clamping/excess credit | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | Low | GAP-001,GAP-002 |
| R05-COR-D05 | D5 | A - No FinancialTransaction/Ledger Line for zero-value orders | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | Low | GAP-001,GAP-002 |
| R05-COR-D06 | D6 | A - Uppercase enum UNPAID/PARTIAL/PAID/NO_PAYMENT_REQUIRED; UI labels; compat review | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | Low | GAP-001,GAP-002,GAP-007 |
| R05-COR-D07 | D7 | A - Atomic DB transaction; rollback all on failure | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | Low | GAP-001,GAP-002 |
| R05-COR-D08 | D8 | A - Read-only reconciliation report + separately authorized manual correction workflow | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | Low | GAP-001,GAP-002 |
| R05-COR-D09 | D9 | A - Maker-Checker; creator cannot approve own request | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | Low | GAP-001,GAP-002,GAP-006 |
| R05-COR-D10 | D10 | A - Separate compensating/correction FinancialTransaction; original ledger immutable | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | Low | GAP-001,GAP-002,GAP-015 |
| R05-COR-D11 | D11 | A - Unique idempotency key per correction request; no duplicate posting | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | Low | GAP-001,GAP-002,GAP-005 |
| R05-COR-D12 | D12 | C - No automatic expiry; pending until action | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | Low | GAP-001,GAP-002 |
| R05-COR-D13 | D13 | A - Preserve REJECTED with reason/checker/timestamp; no deletion | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | Low | GAP-001,GAP-002 |
| R05-COR-D14 | D14 | A - Correction amount must equal verified reconciliation mismatch | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | Low | GAP-001,GAP-002 |
| R05-COR-D15 | D15 | A - Reconcile before approval; changed snapshot => STALE; new request needs new snapshot | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | Low | GAP-001,GAP-005 |
| R05-COR-D16 | D16 | A - Lock+version check+atomic approval/final reconciliation/execution; rollback if snapshot changes | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | Low | GAP-001,GAP-005 |
| R05-COR-D17 | D17 | A - Complete atomic rollback; no partial write; approved remains approved with execution failure recorded separately | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | Low | GAP-001,GAP-005 |
| R05-COR-D18 | D18 | A - Max 3 automatic execution attempts; then EXECUTION_FAILED and Manual Review | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | Low | GAP-001,GAP-005 |
| R05-COR-D19 | D19 | A - New Maker-Checker approved retry request; preserve original idempotency/execution history; no duplicate posting | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | Low | GAP-001,GAP-005 |
| R05-COR-D20 | D20 | A - Maker may cancel pending; preserve actor/reason/timestamp; Approved/Executed cannot use this path | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | Low | GAP-001,GAP-016 |
| R05-COR-D21 | D21 | B - Pending request cannot be edited; cancel old and create new | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | Low | GAP-001 |
| R05-COR-D22 | D22 | A - Maker Create/Cancel; Checker Approve/Reject; System Execute; Admin config only, no automatic financial approval rights | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | Low | GAP-001,GAP-006 |
| R05-COR-D23 | D23 | A - Authorized delegated checker allowed; delegation has approval/start/end/audit history | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | Low | GAP-001,GAP-006 |
| R05-COR-D24 | D24 | A - Maker cannot approve own request, even when delegated checker | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | Low | GAP-001,GAP-006 |
| R05-COR-D25 | D25 | A - Checker approves; System executes; Automated reconciliation verifies; Checker cannot directly change ledger/projection | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | Low | GAP-001,GAP-012 |
| R05-COR-D26 | D26 | A - No auto reversal on verification mismatch; set failure and require investigation/manual review | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | Low | GAP-001,GAP-012 |
| R05-COR-D27 | D27 | A - Separate verification status: PENDING_VERIFICATION, VERIFIED, VERIFICATION_FAILED, MANUAL_REVIEW_REQUIRED | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | Low | GAP-001,GAP-012 |
| R05-COR-D28 | D28 | A - Max 3 automatic verification attempts; then MANUAL_REVIEW_REQUIRED; no correction reversal | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | Low | GAP-001,GAP-012 |
| R05-COR-D29 | D29 | A - Unique idempotency key per verification attempt; no duplicate result | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | Low | GAP-001,GAP-012 |
| R05-COR-D30 | D30 | A - Permanently preserve verification reports/snapshots/results/attempts/errors/references/history | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | Low | GAP-001,GAP-012,GAP-021 |

## 10. Accounting / Architecture Decision Register

| Canonical ID | Original ID | Selected | Approval Classification | Impl Auth | Evidence Quality | Gaps |
|---|---|---|---|---|---|---|
| R05-ACC-N01 | N1 | A - Lightweight FinancialAccount | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | High | GAP-010 |
| R05-ACC-N02 | N2 | B - Single-sided Ledger | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | High | GAP-010 |
| R05-ACC-N03 | N3 | A - FinancialTransaction header + multiple ledger lines | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | High | GAP-010 |
| R05-ACC-N04 | N4 | A - Event-level + line-level idempotency | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | High | GAP-010 |
| R05-ACC-N05 | N5 | A - No reversal-of-reversal; corrections use approved compensating transaction | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | High | GAP-010,GAP-015 |
| R05-ACC-N06 | N6 | A - DB transaction locks + non-negative projection checks + reconciliation | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | High | GAP-010 |
| R05-ACC-N07 | N7 | A - Separate credit-application ledger event/projection record; no synthetic SalesOrderPayment cash row | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | High | GAP-010 |
| R05-ACC-N08 | N8 | A - Block automated reversal when external settlement exists; require manual compensating workflow with audit approval | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | High | GAP-010,GAP-015 |
| R05-ACC-N09 | N9 | A - Provisional account mapping now; final approval before implementation | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | High | GAP-004,GAP-010 |

## 11. Accounting Detail Decision Register

| Canonical ID | Original ID | Selected | Approval Classification | Impl Auth | Evidence Quality | Gaps |
|---|---|---|---|---|---|---|
| R05-ACC-AD01 | AD-01 | A - Minimal Cash/Bank/Clearing system accounts | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | High | GAP-010 |
| R05-ACC-AD02 | AD-02 | A - BDT-only initial scope; retain currency field | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | High | GAP-010 |
| R05-ACC-AD03 | AD-03 | A - Positive amount with explicit INCREASE/DECREASE direction | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | Medium (original repo definition gap) | GAP-004,GAP-014 |
| R05-ACC-AD04 | AD-04 | C - Read-only reconciliation report plus explicitly authorized manual correction workflow | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | Medium (original repo definition gap) | GAP-004,GAP-014 |

## 12. UQ Decision Register

| Canonical ID | Original ID | Selected | Approval Classification | Impl Auth | Evidence Quality | Gaps |
|---|---|---|---|---|---|---|
| R05-UQ-03 | UQ3 | A - Clearing not mandatory for every event; prefer direct posting; only specific approved template may require | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | High | GAP-010 |
| R05-UQ-04 | UQ4 | A - Do not create zero-amount Ledger Lines; store only positive-amount lines | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | High | GAP-010 |
| R05-UQ-05 | UQ5 | A - One FinancialTransaction; cash and credit separate Ledger Lines; event+line idempotency preserved | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | High | GAP-010 |
| R05-UQ-06 | UQ6 | A - One Cash Account Ledger Line for total cash; each PO separate Payable Companion Line; exact companion Account/Direction still require explicit template approval | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | Medium (partially unresolved) | GAP-010 |
| R05-UQ-07 | UQ7 | A - Separate Compensating Transaction Template; mandatory audit metadata; automated reversal blocked | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | Medium (template unresolved) | GAP-010,GAP-015 |
| R05-UQ-08 | UQ8 | A - Cash->CASH-DEFAULT; Bank Transfer->BANK-DEFAULT; Card->BANK-DEFAULT; other/new separate business approval | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | High | GAP-019 |
| R05-UQ-09 | UQ9 | A - Ledger Event, Credit Application, and related Order Projection updates in one DB transaction; any failure rolls back all | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | High | GAP-010 |
| R05-UQ-10 | UQ10 | A - Before implementation, create separate detailed PPA templates covering 5 scenarios | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | High | GAP-010,GAP-015 |

## 13. UQ-R Decision Register

| Canonical ID | Original ID | Selected | Approval Classification | Impl Auth | Evidence Quality | Gaps |
|---|---|---|---|---|---|---|
| R05-UQR-01 | UQ-R1 | A - One CASH-DEFAULT DECREASE total cash; each PO separate SUPPLIER_PAYABLE Payable DECREASE companion line; no forced double-entry | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | High | GAP-010 |
| R05-UQR-02 | UQ-R2 | A - PO paid_amount unchanged/cash-only; due decreases by applied Supplier Credit; Supplier Credit balance decreases; Supplier Payable decreases; not cash payment | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | High | GAP-008,GAP-010 |
| R05-UQR-03 | UQ-R3 | A - No settlement UNPAID; Partial PARTIAL; Fully settled PAID; Full credit settlement PAID; Combined cash+credit full settlement PAID; paid_amount cash-only; credit separate ledger event; due reflects cash+credit | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | High | GAP-007,GAP-008,GAP-010 |
| R05-UQR-04 | UQ-R4 | A - Separate compensating template per scenario; mandatory audit metadata; no compensating until specific template approved; original ledger immutable | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | High | GAP-010,GAP-015 |
| R05-UQR-05 | UQ-R5 | A - CLEARING-RETURNS/CLEARING-CREDIT not mandatory initially; prefer direct posting; only specific approved event template may introduce | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | High | GAP-010 |
| R05-UQR-06 | UQ-R6 | A - Prepare separate detailed PO Payable Model Design Document (specified scope); no implementation authorization | USER-SELECTED — NOT FORMALLY APPROVED | NOT AUTHORIZED | High | GAP-010 |

## 14. Approval Classification Summary

| Classification | Count | Decisions |
|---|---:|---|
| FORMALLY BUSINESS-APPROVED | 0 | None |
| LIMITED / CONDITIONAL BUSINESS APPROVAL | 1 | R05-PAY-D01 (business model only; independent external artifact NOT VERIFIED) |
| USER-SELECTED — NOT FORMALLY APPROVED | 70 | R05-PAY-D02-D14, R05-COR-D01-D30, R05-ACC-N01-N09, R05-ACC-AD01-AD04, R05-UQ-03-UQ-10, R05-UQR-01-UQR-06 |
| PROPOSED — NOT SELECTED | 0 | None |
| SOURCE EVIDENCE NOT FOUND (primary) | 0 | None (used as evidence-quality flag where applicable) |
| CONFLICTED / AMBIGUOUS (primary) | 0 | None (conflicts flagged in evidence quality/open questions) |
| **Total** | **71** | |

**Evidence-quality warnings:** 30 COR decisions have repo source-definition gap (chat-provided, NOT VERIFIED IN REPO); AD-03/AD-04 have original repo definition gap; R05-PAY-D01 independent external approval artifact NOT VERIFIED.

## 15. R05-PAY-D01 Limited Approval Boundary

| Item | Status |
|---|---|
| Decision | R05-PAY-D01 (Original D1, Earlier R05 Payment) |
| Reported classification | LIMITED / CONDITIONAL BUSINESS APPROVAL |
| Approved scope (as reported) | Business model only |
| Excluded scope | Architecture, schema, migration, implementation, deployment, all other R05 decisions |
| Formal approval evidence | Repo register states "FORMALLY BUSINESS-APPROVED (limited scope) - Business model only. NOT implementation authorization." (`r05-updated-decision-register-and-blockers.md` L29,L68) |
| Independent external approval artifact | **NOT VERIFIED** |

> **Mandatory caveat:** Limited business-model approval is reported in prior audit evidence; independent external approval artifact is NOT VERIFIED. This does not authorize implementation.

## 16. Approval Gap Register

All 22 gaps carried forward from `r05-decision-evidence-consolidation-approval-boundary-audit.md` (Source #7). No gap closed, downgraded, reclassified, or invented.

| Gap ID | Priority | Related Canonical Decision IDs | Exact Unresolved Question | Why Approval Required | Existing Evidence | Missing Explicit Approval | Blocks Implementation | Blocks Migration | Blocks Deployment |
|---|---|---|---|---|---|---|---|---|---|
| GAP-001 | P0 | R05-COR-D01-D30 | Are D1-D30 correction workflow definitions formally approved and entered into repo decision register? | Source evidence missing in repo; governance ambiguity | Chat-provided definitions; gap audits | Formal business approval + repo register publication | Yes | Yes | Yes |
| GAP-002 | P0 | R05-PAY-D01-D14 vs R05-COR-D01-D14 | Canonical ID namespace adoption approved? | ID collision creates wrong implementation risk | Collision matrix in registry | Formal governance approval | Yes | Yes | Yes |
| GAP-003 | P0 | R05-PAY-D01 | Is there independent formal approval artifact for limited business-model approval? | Prevent generalized/unauthorized approval | Repo register entry only | Independent approval artifact/scope confirmation | Yes | Yes | Yes |
| GAP-004 | P0 | R05-ACC-N09, R05-ACC-AD03, R05-ACC-AD04 | N9-final mapping, AD-03/AD-04 formal approval? | Ledger posting cannot be safely implemented | Provisional mappings/selected options | N9-final, AD-03, AD-04 formal approvals | Yes | Yes | Yes |
| GAP-005 | P0 | R05-COR-D17-D19 | Execution failure persistence, retry lineage idempotency, approved-but-not-executed withdrawal? | Duplicate/missing financial correction risk | User-selected text only | Technical+accounting+business approval of workflow model | Yes | Yes | Yes |
| GAP-006 | P0 | R05-COR-D09,D22-D24 | Maker-checker/RBAC/delegation/self-approval security model approved? | Unauthorized financial correction risk | User-selected text only | Security/business approval | Yes | Yes | Yes |
| GAP-007 | P1 | R05-COR-D06, R05-UQR-03 | Uppercase status enum + NO_PAYMENT_REQUIRED + existing title-case compatibility approved? | API/DB breaking change | Existing SalesOrder uses Unpaid/Partial/Paid | Compatibility/migration approval | Yes | Yes | Yes |
| GAP-008 | P1 | R05-COR-D01,D02,R05-UQR-02,R05-UQR-03 | credit_applied_amount stored vs derived and settlement formulas approved? | Projection drift / wrong status | Design docs and comparative audit | Finance/technical approval | Yes | Yes | Yes |
| GAP-009 | P1 | R05-PAY-D02,D03,D12,D14 | PO allocation schema, PaymentHistory linkage, D12 migration approved? | Schema/migration prerequisites | Existing schema gaps confirmed | Schema reconciliation + migration authorization | Yes | Yes | No |
| GAP-010 | P1 | R05-ACC-N01-N08, R05-UQR-04 (and related mapping/template decisions) | Ledger tables and compensating templates approved? | No safe posting templates | Provisional mapping | N9-final/template approvals | Yes | Yes | Yes |
| GAP-011 | P1 | R05-PAY-D04,D05,R05-COR-D02 | SalesOrder credit settlement alignment approved? | Current cash-only sales logic conflicts | Code evidence in service | Formal design approval | Yes | Potentially | No |
| GAP-012 | P1 | R05-COR-D25-D30 | Verification workflow, failure handling, retention/legal policy approved? | Committed wrong state/privacy risk | User-selected text only | Business/security/legal approval | Yes | No | Yes |
| GAP-013 | P1 | R05-PAY-D13 | Cutover/opening-balance verification process approved? | Historical financial risk | D13 selected | Business/finance approval | Yes | Yes | Yes |
| GAP-014 | P1 | R05-ACC-AD03,AD04 | Original repo definitions restored and formally approved? | Governance evidence gap | Prior audits note missing source | Source record + formal approval | Yes | Yes | No |
| GAP-015 | P1 | R05-UQ-07,R05-UQR-04 | Specific compensating templates per scenario approved? | Unapproved compensating posting risk | Template requirements only | Per-scenario template approval | Yes | No | Yes |
| GAP-016 | P1 | R05-COR-D20 | Approved-but-not-executed withdrawal/revocation policy approved? | Stuck or unsafe approved request | Gap identified | Business/technical approval | Yes | No | No |
| GAP-017 | P1 | R05-PAY-D08,D09 | Rounding/money precision migration strategy for existing JS Number flows approved? | Financial rounding drift | D8/D9 selected; JS Number evidence | Technical/finance approval | Yes | Yes | No |
| GAP-018 | P1 | Schema drift | Prisma schema drift reconciliation approved? | Unsafe Prisma operations | Drift confirmed | Schema reconciliation approval | Yes | Yes | No |
| GAP-019 | P2 | R05-UQ-08 | Non-default payment methods approval process | Mapping completeness | Default mapping selected | Business approval process | No | No | No |
| GAP-020 | P2 | All canonical IDs | Proposed canonical IDs formally adopted in governance? | Traceability confusion | Registry created | Governance approval | No | No | No |
| GAP-021 | P2 | R05-COR-D30 | Evidence retention classification/redaction policy | Privacy/compliance | D30 selected | Security/legal policy | No | No | Potentially |
| GAP-022 | P2 | R05-PAY-D01 | Independent approval artifact archival | Evidence quality | Repo register entry only | Governance artifact | No | No | No |

## 17. Implementation Authorization Matrix

| Activity | Status | Direct Evidence | Scope/Notes |
|---|---|---|---|
| Documentation-only updates | LIMITED AUTHORIZATION | This documentation-only task requested baseline creation | Limited to creation of this specific new baseline report; no existing doc modification; does not grant blanket future documentation authorization. |
| Architecture finalization | NOT AUTHORIZED | No explicit approval evidence | R05 decisions selected only. |
| Source-code implementation | NOT AUTHORIZED | No explicit approval evidence; R05-PAY-D01 excludes implementation | Includes services/database.service.ts and all app code. |
| Prisma schema changes | NOT AUTHORIZED | No explicit approval evidence; drift unresolved | schema.prisma must remain unchanged. |
| New migration creation | NOT AUTHORIZED | No explicit approval evidence | D12/R05 migrations not authorized. |
| Local database migration execution | NOT AUTHORIZED | No explicit approval evidence | No local migration execution. |
| Financial ledger posting implementation | NOT AUTHORIZED | N9-final/templates/approvals unresolved | No ledger posting. |
| Credit application implementation | NOT AUTHORIZED | No approval; UQ-R2/R3/N7 selected only | No credit application code. |
| Return financial integration | NOT AUTHORIZED | R05 audit still blocked | No return financial posting. |
| Purchase Order payable implementation | NOT AUTHORIZED | UQ-R6 design only; no approval | No PO payable changes. |
| Correction workflow implementation | NOT AUTHORIZED | R05-COR source/approval/security gaps | No correction workflow code. |
| Historical data backfill | NOT AUTHORIZED | D13 forbids authoritative auto backfill; no approval | No backfill. |
| Automated reconciliation | NOT AUTHORIZED | AD-04 read-only selected; no implementation approval | No auto-correct/auto-implementation. |
| Manual correction execution | NOT AUTHORIZED | No approved templates/workflow | No correction execution. |
| Production deployment | NOT AUTHORIZED | No explicit approval evidence | No deployment. |

## 18. Cross-Decision Traceability

| Topic | Related Canonical IDs | Approval State | Key Dependencies/Blockers | Impl/Migration Auth |
|---|---|---|---|---|
| Financial Account & Ledger Architecture | R05-ACC-N01-N05,N07-N09,R05-ACC-AD01-AD04 | USER-SELECTED only | N9-final, AD-03/AD-04, GAP-004,GAP-010,GAP-014 | NOT AUTHORIZED / NOT AUTHORIZED |
| Single-sided vs Double-entry | R05-ACC-N02 | USER-SELECTED only | Guardrail against double-entry drift | NOT AUTHORIZED |
| FinancialTransaction & Ledger Line structure | R05-ACC-N03,N04,R05-UQ-04,UQ-05,R05-COR-D05 | USER-SELECTED only | Zero-value audit traceability | NOT AUTHORIZED |
| Idempotency & concurrency controls | R05-ACC-N04,N06,R05-UQ-09,R05-COR-D11,D15-D19,D29 | USER-SELECTED only | D17-D19 lineage ambiguity, GAP-005 | NOT AUTHORIZED |
| Purchase Payment Allocation | R05-PAY-D02,D14,R05-UQ-05,UQ-06,UQ-10,R05-UQR-01 | USER-SELECTED only | Templates/companion approval, GAP-009,GAP-010 | NOT AUTHORIZED |
| Supplier Credit Application | R05-PAY-D14,R05-UQR-02 | USER-SELECTED only | Projection/formula approval, GAP-008,GAP-010 | NOT AUTHORIZED |
| Customer Credit Application | R05-PAY-D04,D05,R05-ACC-N07 | USER-SELECTED only | SalesOrder alignment, GAP-011 | NOT AUTHORIZED |
| Sales Order payment status & credit application | R05-COR-D02,D03,D05,D06,R05-UQR-03 | USER-SELECTED only | Title-case compat/NO_PAYMENT_REQUIRED, GAP-007,GAP-008 | NOT AUTHORIZED |
| Purchase Order paid/due/credit-applied/payment-status | R05-COR-D01,D03,D06,R05-UQR-02,UQR-03,UQR-06 | USER-SELECTED only | PO schema missing, GAP-008,GAP-009 | NOT AUTHORIZED |
| Return settlement & cancellation | R05-PAY-D06-D11,R05-ACC-N05,N08,R05-UQR-04 | USER-SELECTED only | Compensating templates, GAP-015 | NOT AUTHORIZED |
| External cash settlement & compensating tx | R05-ACC-N05,N08,R05-UQ-07,R05-UQR-04,R05-COR-D10,D26 | USER-SELECTED only | Approved template required, GAP-015 | NOT AUTHORIZED |
| Account mapping & system accounts | R05-ACC-N09,AD-01,AD-03,AD-04,R05-UQ-03,UQ-08 | USER-SELECTED only | N9-final, GAP-004,GAP-014 | NOT AUTHORIZED |
| Money precision, decimal, rounding | R05-PAY-D08,D09 | USER-SELECTED only | JS Number risk, GAP-017 | NOT AUTHORIZED |
| Reconciliation & manual correction | R05-ACC-AD04,N06,R05-COR-D08-D19,D25-D30 | USER-SELECTED only | Workflow/state model, GAP-005,GAP-012 | NOT AUTHORIZED |
| Maker-Checker & RBAC | R05-COR-D09,D20-D24 | USER-SELECTED only | RBAC/security model, GAP-006,GAP-016 | NOT AUTHORIZED |
| Correction execution, retry & verification | R05-COR-D07,D10,D15-D19,D25-D29 | USER-SELECTED only | D17-D19 ambiguity, GAP-005,GAP-012 | NOT AUTHORIZED |
| Audit history & retention | R05-COR-D13,D30,R05-ACC-N05 | USER-SELECTED only | Retention/privacy/legal, GAP-021 | NOT AUTHORIZED |

## 19. Evidence Quality and Missing Sources

| ID | Type | Related Decisions | Status | Impact |
|---|---|---|---|---|
| EQ-001 | Missing source | R05-COR-D01-D30 | NOT VERIFIED - SOURCE EVIDENCE NOT FOUND IN REPO | Repo source register missing; chat-provided only |
| EQ-002 | Missing independent artifact | R05-PAY-D01 | NOT INDEPENDENTLY VERIFIED | Limited approval scope could be misread |
| EQ-003 | Missing source | R05-ACC-AD03,AD04 | NOT VERIFIED - SOURCE EVIDENCE NOT FOUND | Original definition/approval evidence gap |
| EQ-004 | Not verified | All runtime-dependent assumptions | NOT VERIFIED | Live DB not inspected |
| EQ-005 | Ambiguity | R05-PAY-D01-D14 vs R05-COR-D01-D14 | CONFLICTED / AMBIGUOUS (naming) | Implementation/governance risk |
| EQ-006 | Ambiguity | R05-COR-D17-D19 | CONFLICTED / AMBIGUOUS | Correction retry/idempotency risk |
| EQ-007 | Ambiguity | R05-COR-D06, R05-UQR-03 | CONFLICTED / AMBIGUOUS | Existing title-case status compatibility risk |

## 20. Governance Rules

**RULE 1:** Decision selection is not formal business approval.

**RULE 2:** Formal business approval is not implementation authorization.

**RULE 3:** Architecture approval is not migration authorization.

**RULE 4:** Migration authorization is separate from production deployment authorization.

**RULE 5:** Limited approval cannot be generalized beyond its explicitly approved scope.

**RULE 6:** No financial posting implementation may proceed without explicit approval of the applicable financial policies, account mappings, event templates, and technical design.

**RULE 7:** Original financial ledger history must not be deleted or rewritten as part of future correction workflows.

**RULE 8:** Existing return migration must not be reapplied.

**RULE 9:** Any future implementation task must identify its exact approved decision IDs and explicit authorization scope.

**RULE 10:** Unresolved P0/P1 gaps must remain visible and must not be silently treated as resolved.

**RULE 11:** The decision register is a governance and traceability document, not an implementation specification.

**RULE 12:** Any future change in approval status requires new, traceable approval evidence.

## 21. Outstanding Approval Requirements

| Priority | Count | Requirement | Blocking Effect |
|---|---:|---|---|
| P0 | 6 | Resolve GAP-001-GAP-006: COR repo register/approval, canonical namespace governance approval, D01 independent artifact, N9-final/AD-03/AD-04, D17-D19 workflow model, RBAC/maker-checker security model | Blocks implementation, migration, deployment (as recorded) |
| P1 | 12 | Resolve GAP-007-GAP-018: compatibility, formulas, schema reconciliation/migration auth, templates, sales alignment, verification/retention, cutover, AD definitions, compensating templates, withdrawal policy, money precision strategy, schema drift reconciliation | Mostly blocks implementation/migration; some deployment/blockers as recorded |
| P2 | 4 | Resolve GAP-019-GAP-022: non-default payment method process, canonical ID governance adoption, retention classification/redaction, D01 artifact archival | Non-blocking/documentation-governance improvements (per GAP table) |

**No implementation, migration, financial posting, correction workflow, or deployment is authorized by this baseline.**

## 22. Final Governance Baseline Status

**VERDICT: PASS WITH OPEN ITEMS**

The documentation baseline is complete and traceable for the required 71 decisions, with canonical namespace disambiguation, preserved approval classifications from the latest evidence consolidation audit, all 22 approval gaps carried forward, and no implementation/migration authorization inferred. Open items remain (P0/P1/P2 gaps, COR repo source-definition gap, D01 independent artifact not verified), so this is not a clean PASS and does **not** imply R-05 implementation approval.

## 23. Change History

| Date | Change | Author/Context | Notes |
|---|---|---|---|
| 2026-11-23 | Initial baseline created | Documentation-only audit task | Created `docs/audits/r05-canonical-decision-register-governance-baseline.md`; no existing files modified; no code/schema/migration/DB changes. |

