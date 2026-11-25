# R-05 Updated Decision Register and Blockers (READ-ONLY Audit)

**Project:** `D:\OpneAISoftandWeb\InventoryManagementSystem\app`  
**Database:** LOCAL `inventory_management` (audit context only; no DB writes performed)  
**Date:** 2026-11-23  
**Mode:** STRICT READ-ONLY audit/documentation. No implementation. No migration. No schema change.

---

## 1. Executive Summary

- **User-selected decisions recorded:** 22 (D1 preserved as approved business model only; N1-N4,N9 provisional,AD-01,AD-02,Q1-Q7,D2-D14,N5-N8 selected as recorded below). See Section 16 for exact counts.
- **Formally business-approved:** 1 (D1 — business model only). No other decision is formally business-approved.
- **Provisional:** N9 account mapping is provisional; N9-final remains unresolved. Several design controls are provisional recommendations only.
- **Unresolved / not approved:** N9-final, AD-03, AD-04, and all implementation/migration/schema approvals remain unresolved.
- **Critical blockers:** AD-03/AD-04 exact definitions missing from repository reports; N9-final not approved; Prisma schema drift; no schema/migration/implementation approval; D12 migration not approved; D13 cutover not approved.
- **GO/NO-GO:** Implementation **NO-GO**. Schema/migration **NO-GO**. Business decision readiness **PARTIAL**. Accounting mapping readiness **NO-GO**. Technical architecture readiness **PARTIAL**. Prisma schema readiness **NO-GO**.

**Confirmed facts (এই অডিটে যাচাই করা তথ্য):** এই রিপোর্ট শুধু বিদ্যমান ডকুমেন্ট, schema, migration, এবং read-only code inspection থেকে তৈরি। কোনো সোর্স কোড, schema, migration, ডাটাবেস, বা remote system পরিবর্তন করা হয়নি।

---

## 2. Confirmed User-Selected Decisions

> **Classification note (গুরুত্বপূর্ণ):** USER-SELECTED মানে ব্যবহারকারী সিদ্ধান্তটি নির্বাচন করেছেন; কিন্তু এটি নিজে থেকে FORMALLY BUSINESS-APPROVED বা implementation authorization নয়, যতক্ষণ না স্পষ্টভাবে formally approved না করা হয়।

| ID | Decision | User Selection | Classification | Notes |
|---|---|---|---|---|
| D1 | Business model | Approved business model only | **FORMALLY BUSINESS-APPROVED (limited scope)** | Business model only. **NOT** implementation authorization. |
| N1 | Financial account model | Option A — Lightweight FinancialAccount | **USER-SELECTED** | Not implementation authorization. |
| N2 | Ledger style | Option B — Single-sided Ledger | **USER-SELECTED** | Do not silently change to balanced double-entry. |
| N3 | Event granularity | Option A — FinancialTransaction header + multiple ledger lines | **USER-SELECTED** | — |
| N4 | Idempotency | Option A — Event-level + line-level idempotency | **USER-SELECTED** | — |
| N9 | Account mapping | Option A — Provisional account mapping now; final approval before implementation | **USER-SELECTED / PROVISIONAL** | N9-final still required. |
| AD-01 | Cash/Bank/Clearing accounts | Option A — Minimal Cash/Bank/Clearing system accounts | **USER-SELECTED** | — |
| AD-02 | Currency scope | Option A — BDT-only initial scope; retain currency field | **USER-SELECTED** | — |
| Q1 | Customer credit application | Option A — decreases Customer Credit and Customer Receivable/Due | **USER-SELECTED** | Companion effect selected. |
| Q2 | Supplier credit application | Option A — decreases Supplier Credit and Supplier Payable/Due | **USER-SELECTED** | — |
| Q3 | Customer cash received | Option A — increases Cash/Bank and decreases Customer Receivable | **USER-SELECTED** | — |
| Q4 | Supplier cash paid | Option A — decreases Cash/Bank and decreases Supplier Payable | **USER-SELECTED** | — |
| Q5 | Clearing accounts | Option A — only necessary Return/Credit clearing accounts | **USER-SELECTED** | — |
| Q6 | Payment method mapping | Option A — Cash -> CASH-DEFAULT; Bank Transfer/Card -> BANK-DEFAULT; business confirmation subject to final approval | **USER-SELECTED (with final confirmation pending)** | Final business confirmation still needed. |
| Q7 | External settlement cancellation | Option A — block automated reversal; require manual compensating workflow | **USER-SELECTED** | — |
| D2 | Purchase payment allocation | Option A — create `PurchasePaymentAllocation`; supplier payment may be allocated across one or more POs | **USER-SELECTED** | Not implementation authorization. |
| D3 | PaymentHistory role | Option A — keep legacy-compatible supplier cash payment document; preserve existing API/workflow; add compatible ledger integration | **USER-SELECTED** | — |
| D4 | Customer credit auto-apply timing | Option A — auto-apply in both Sale creation `paidAmount` flow and `recordPayment` flow; credit first, cash second | **USER-SELECTED** | — |
| D5 | Zero-cash settlement | Option A — allow zero-cash settlement when credit fully covers due; separate credit application ledger event; do not create synthetic `SalesOrderPayment` cash row | **USER-SELECTED** | — |
| D6 | Purchase shipping in return | Option A — exclude PO shipping cost from Purchase Return credit by default | **USER-SELECTED** | — |
| D7 | Discount/tax allocation base | Option A — allocate order-level discount and tax proportionally using original order gross value | **USER-SELECTED** | — |
| D8 | Rounding rule | Option A — half-even rounding to 2 decimal places; final penny adjustment to largest return line; recorded in snapshot | **USER-SELECTED** | — |
| D9 | Money precision | Option A — PostgreSQL `NUMERIC(p,s)` for new R-05 DB money fields + deterministic decimal/integer-minor-unit app math; no JS floating-point money calculations | **USER-SELECTED** | — |
| D10 | Credit consumption ordering | Option A — FIFO by party and currency; oldest credit grant first | **USER-SELECTED** | — |
| D11 | Partial-use cancel behavior | Option A — block entire return cancellation if any generated credit has been used; require manual compensating workflow | **USER-SELECTED** | — |
| D12 | PaymentHistory.updated_at fix | Option A — add `PaymentHistory.updated_at` through approved additive migration and service compatibility guard | **USER-SELECTED** | Migration not approved/executed. |
| D13 | Historical cutover/backfill | Option A — cutover from implementation date; no authoritative automatic historical backfill; opening balances/reconciliation require business verification | **USER-SELECTED** | — |
| D14 | Purchase payment workflow scope | Option A — include minimal Purchase Payment Allocation and Supplier Credit Application in R-05 | **USER-SELECTED** | — |
| N5 | Reversal-of-reversal | Option A — prohibit reversal-of-reversal; corrections use approved compensating transaction | **USER-SELECTED** | — |
| N6 | Credit safety enforcement | Option A — DB transaction locks + non-negative projection checks + reconciliation | **USER-SELECTED** | — |
| N7 | Credit application representation | Option A — separate credit-application ledger event/projection record; never fabricate SalesOrderPayment cash row for credit usage | **USER-SELECTED** | — |
| N8 | Cancel after external settlement | Option A — block automated reversal when external settlement exists; require manual compensating workflow with audit approval | **USER-SELECTED** | — |

---

## 3. Formal Business Approval Status

| Category | Count | Items | Status |
|---|---:|---|---|
| Formally business-approved (limited) | 1 | D1 | **APPROVED — business model only**. Not implementation authorization. |
| User-selected (not formally business-approved) | 30 | N1-N4,N9(provisional),AD-01,AD-02,Q1-Q7,D2-D14,N5-N8 | **USER-SELECTED**. Do not treat as implementation authorization. |
| Provisional | 1 | N9 mapping | Provisional mapping selected; final approval required before implementation. |
| Not approved / unresolved | 2+ | N9-final, AD-03, AD-04, implementation/migration/schema approvals | See Sections 5, 13, 15. |

**Simple Bangla:** ব্যবহারকারী অনেক সিদ্ধান্ত নির্বাচন করেছেন, কিন্তু D1 ছাড়া এগুলোকে এখনো চূড়ান্ত ব্যবসায়িক অনুমোদন বা বাস্তবায়ন অনুমোদন হিসেবে ধরা যাবে না।

---

## 4. Provisional Decisions

| ID | Provisional Item | Why Provisional | Required Before Implementation |
|---|---|---|---|
| N9 | Provisional account mapping | User selected provisional mapping now; final account mapping must be approved. | N9-final formal approval. |
| Q6 | Payment method mapping confirmation | User selected Cash->CASH-DEFAULT, Bank Transfer/Card->BANK-DEFAULT, but noted business confirmation subject to final approval. | Final business confirmation. |
| AD-03 convention candidate | Prior reports recommended INCREASE/DECREASE | Recommendation only; AD-03 exact original question/options not found in repository reports. | Retrieve AD-03 original definition and obtain formal approval. |
| AD-04 control candidate | Prior reports recommended read-only reconciliation, never auto-correct | Recommendation only; AD-04 exact original question/options not found in repository reports. | Retrieve AD-04 original definition and obtain formal approval. |

---

## 5. Remaining Decisions (N9-final, AD-03, AD-04)

| ID | Exact Original Decision Question / Options (from repo reports) | Status | Source | Action Needed |
|---|---|---|---|---|
| N9-final | Final account mapping approval. N9 was selected as Option A: provisional account mapping now; final approval before implementation. Exact final mapping matrix is not formally approved in repo. | **UNRESOLVED / NOT APPROVED** | `docs/audits/purchase-sales-return-business-logic-audit.md` does not define N9-final; current conversation provides selected decisions but no formally approved final mapping document. | Approve final account-mapping matrix (Section 6) as formal business/accounting decision. |
| AD-03 | **Exact original question/options NOT FOUND in repository reports.** | **UNRESOLVED** | Searched `docs/**/*.md` and workspace files for `AD-03`, `Direction Convention` — no matches found in repo files. Prior conversation responses described AD-03 as direction convention (INCREASE/DECREASE vs DEBIT/CREDIT vs signed), but that is not a repository-sourced decision record. | Retrieve/record AD-03 exact original question and options in a repo decision record; then obtain formal approval. |
| AD-04 | **Exact original question/options NOT FOUND in repository reports.** | **UNRESOLVED** | Searched `docs/**/*.md` and workspace files for `AD-04`, `Reconciliation Controls` — no matches found in repo files. Prior conversation responses described AD-04 as reconciliation controls, but not repository-sourced. | Retrieve/record AD-04 exact original question and options in a repo decision record; then obtain formal approval. |

**Simple Bangla:** AD-03 এবং AD-04 এর আসল প্রশ্ন ও অপশন রিপোজিটরির রিপোর্টে পাওয়া যায়নি। তাই এগুলো এখনো unresolved হিসেবে রাখতে হবে; অনুমান করা যাবে না।

---

## 6. Final Account Mapping Matrix

> **Status:** PROVISIONAL — for review only. N9-final is **NOT APPROVED**. N2 is Single-sided Ledger. Do not introduce balanced double-entry requirements. Do not invent balancing lines. Do not assume clearing account mandatory for every event.

| Event Type | Party | Account | Direction (INCREASE/DECREASE) | Amount Basis | Related Due/Credit Projection Effect | Mapping Status | Dependencies / Required Approval |
|---|---|---|---|---|---|---|---|
| Customer Credit Grant (Sales Return excess) | Customer | `CUSTOMER_CREDIT` | INCREASE | `max(return_net - due_reduction, 0)` | Increase customer available credit projection | **Provisional** | D6-D9 formulas, N9-final, AD-03. |
| Sales Return Due Reduction | Customer | `CUSTOMER_RECEIVABLE` | DECREASE | `min(return_net, sales_due_remaining)` | Decrease SO due/customer receivable projection (Q1 context for application; return due reduction follows Policy #3) | **Provisional** | D6-D9, N9-final, AD-03. |
| Customer Credit Application | Customer | `CUSTOMER_CREDIT` | DECREASE | `min(available_customer_credit, so_due_remaining)` | Decrease customer credit projection | **User-selected effect (Q1)** | N6,N7,D4,D5,D10,N9-final. |
| Customer Credit Application (companion effect) | Customer | `CUSTOMER_RECEIVABLE` | DECREASE | same applied amount | Decrease customer receivable/SO due | **User-selected effect (Q1)** | AD-03,N9-final; projection reconciliation. |
| Supplier Credit Grant (Purchase Return excess) | Supplier | `SUPPLIER_CREDIT` | INCREASE | `max(return_net - due_reduction, 0)` | Increase supplier available credit projection | **Provisional** | D6-D9,N9-final,AD-03. |
| Purchase Return Due Reduction | Supplier | `SUPPLIER_PAYABLE` | DECREASE | `min(return_net, po_due_remaining)` | Decrease PO due/supplier payable projection | **Provisional** | D2,D14,D6-D9,N9-final. |
| Supplier Credit Application | Supplier | `SUPPLIER_CREDIT` | DECREASE | `min(available_supplier_credit, eligible_payable_due)` | Decrease supplier credit projection | **User-selected effect (Q2)** | D2,D14,N6,D10,N9-final. |
| Supplier Credit Application (companion effect) | Supplier | `SUPPLIER_PAYABLE` | DECREASE | same applied amount | Decrease supplier payable/PO due | **User-selected effect (Q2)** | D2,D14,N9-final. |
| Customer Cash Received | Customer | `CASH-DEFAULT` or `BANK-DEFAULT` | INCREASE | `cash_amount` | Increase cash/bank projection | **User-selected (Q3,Q6)** | Q6 final confirmation, AD-03, N9-final. |
| Customer Cash Received (companion effect) | Customer | `CUSTOMER_RECEIVABLE` | DECREASE | `cash_amount` | Decrease customer receivable/SO due | **User-selected effect (Q3)** | N9-final, AD-03. |
| Supplier Cash Paid | Supplier | `CASH-DEFAULT` or `BANK-DEFAULT` | DECREASE | `cash_amount` | Decrease cash/bank projection | **User-selected (Q4,Q6)** | D2,D14,Q6 final confirmation. |
| Supplier Cash Paid (companion effect) | Supplier | `SUPPLIER_PAYABLE` | DECREASE | `cash_amount` | Decrease supplier payable/PO due | **User-selected effect (Q4)** | D2,D14,N9-final. |
| Purchase Return Posting | Supplier | `SUPPLIER_PAYABLE` / `SUPPLIER_CREDIT` | DECREASE / INCREASE | Per due reduction + excess | Due first, credit second (D1 model) | **Provisional** | D2,D6-D9,D14,N9-final. |
| Sales Return Posting | Customer | `CUSTOMER_RECEIVABLE` / `CUSTOMER_CREDIT` | DECREASE / INCREASE | Per due reduction + excess | Due first, credit second (D1 model) | **Provisional** | D6-D9,N9-final. |
| Return Cancellation / Reversal | Supplier/Customer | Same affected accounts as original | Opposite direction of original lines | Original posted amounts, unless blocked | Reverse projections; block if credit used (D11) | **Provisional** | D11,N5,N8,N9-final. |
| External Settlement / Compensating Event | Supplier/Customer/System | Accounts per approved compensating template | Per approved compensating mapping | Approved compensating amount | Manual compensating workflow; no automated reversal (Q7/N8) | **Unresolved / Provisional** | N5,N8,N9-final, audit approval. |
| Clearing-Returns | System | `CLEARING-RETURNS` | As approved mapping | Only if required by approved mapping | Bridging effect only if needed | **Provisional (Q5 allows only necessary clearing)** | N9-final, AD-03. |
| Clearing-Credit | System | `CLEARING-CREDIT` | As approved mapping | Only if required by approved mapping | Bridging effect only if needed | **Provisional (Q5 allows only necessary clearing)** | N9-final, AD-03. |

### Ambiguities (অনিশ্চয়তা — অনুমান করা হয়নি)

| Area | Ambiguity | Status |
|---|---|---|
| Return posting | Single-sided N2 means no automatic balanced pair; each event line role must be explicitly mapped. | **Unresolved pending N9-final/AD-03** |
| Due reduction vs credit grant | Same event may create 1 or 2 lines depending on excess; must be deterministic. | Provisional, needs N9-final |
| Credit application companion effect | Q1/Q2 selected effects, but exact event template/line roles not formally approved. | **Unresolved pending N9-final** |
| Cash collection/payment companion effect | Q3/Q4 selected effects, but event template not formally approved. | **Unresolved pending N9-final** |
| Reversal | N5 prohibits reversal-of-reversal; D11 blocks cancel if credit used; line-level reversal template not approved. | **Unresolved** |
| Compensating transaction | Required by N5/N8/Q7, but workflow/approval/template undefined. | **Unresolved** |
| Clearing accounts | Q5 allows only necessary clearing accounts; necessity per event not finally approved. | **Unresolved pending N9-final** |

---

## 7. Single-sided Ledger Safety Controls

> N2 = Single-sided Ledger (User-selected). Controls below are **provisional recommendations** unless explicitly user-selected.

| Control | Recommendation | Status | Simple Bangla |
|---|---|---|---|
| Event-level idempotency | `FinancialTransaction.idempotency_key` unique; same payload retry returns same result; different payload conflict. | **User-selected N4 / implementation detail provisional** | একই ইভেন্ট দুইবার পোস্ট হবে না। |
| Line-level idempotency | `UNIQUE(transaction_id,line_no)` and deterministic `line_key`. | **User-selected N4 / provisional** | একই ইভেন্টের একই লাইন ডুপ্লিকেট হবে না। |
| Credit safety | DB tx lock + non-negative projection guard + reconciliation. | **User-selected N6 / implementation design provisional** | ক্রেডিট ওভার-অ্যাপ্লাই বা ডাবল স্পেন্ড রোধ। |
| No JS float money math | Use NUMERIC(p,s) in DB and deterministic decimal/integer-minor-unit app math. | **User-selected D9** | JS float দিয়ে টাকার হিসাব নয়। |
| Append-only ledger | No UPDATE/DELETE on financial history; reversal/compensating events only. | **Provisional recommendation; aligned with N5/N8/Q7** | পুরনো লেজার এডিট/ডিলিট নয়। |
| Read-only reconciliation | Detect mismatches; never auto-correct. | **Provisional recommendation; AD-04 unresolved** | অমিল ধরা হবে, অটো ঠিক নয়। |
| Ordinary CHECK limitation | Cross-row SUM cannot be enforced by ordinary PostgreSQL CHECK. | **Confirmed design fact** | CHECK শুধু এক সারি দেখে; মোট ব্যালেন্স গার্ড করতে লক+প্রজেকশন+reconciliation লাগে। |

---

## 8. Credit Grant/Application/Reversal Rules

| Rule | Current Decision | Status | Notes |
|---|---|---|---|
| Customer credit grant | Sales Return excess becomes Customer Credit | D1 business model approved; D5/D6-D9/N9-final affect implementation | Policy. |
| Supplier credit grant | Purchase Return excess becomes Supplier Credit | D1 business model approved | Policy. |
| Due reduction first | Reduce due first, excess becomes credit | D1 business model approved | Policy #3. |
| Credit auto-apply timing | Both sale create paidAmount and recordPayment; credit first, cash second | **User-selected D4** | — |
| Zero-cash settlement | Allowed when credit fully covers due; separate credit application ledger event; no synthetic SalesOrderPayment cash row | **User-selected D5, N7** | — |
| Credit consumption order | FIFO by party and currency; oldest grant first | **User-selected D10** | — |
| Cancel when credit used | Block entire cancellation if any generated credit used; manual compensating workflow | **User-selected D11** | — |
| Reversal-of-reversal | Prohibited; compensating transaction required | **User-selected N5** | — |
| External settlement reversal | Block automated reversal; manual compensating workflow with audit approval | **User-selected Q7, N8** | — |
| Credit application companion effect | Q1 decreases Customer Credit + Customer Receivable/Due; Q2 decreases Supplier Credit + Supplier Payable/Due | **User-selected Q1,Q2** | N9-final template still required. |

---

## 9. Purchase Payment Allocation Rules

| Rule | Current Decision | Status | Notes |
|---|---|---|---|
| Allocation model | Create `PurchasePaymentAllocation`; supplier payment may be allocated across one or more POs | **User-selected D2** | Not implementation authorization. |
| PaymentHistory role | Keep legacy-compatible supplier cash payment document; preserve existing API/workflow; add compatible ledger integration | **User-selected D3** | — |
| Purchase scope | Include minimal Purchase Payment Allocation and Supplier Credit Application in R-05 | **User-selected D14** | — |
| Supplier cash paid effect | Decreases Cash/Bank and decreases Supplier Payable (Q4) | **User-selected Q4** | N9-final mapping still required. |
| Exact allocation behavior | Partial allocation, overpayment, prepayment, PO selection order, idempotency key format, concurrency | **Unresolved / Provisional** | Needs design approval before implementation. |

**Confirmed fact:** `PaymentHistory` is currently supplier-only and has no PO FK. `schema.prisma` L233-L244 shows `supplierId, amount, date, type, referenceNumber, notes, createdAt` only; no `updated_at`, no PO link. `services/database.service.ts` L3531-L3535 rejects customer payments because PaymentHistory has no `customer_id`.

---

## 10. PaymentHistory Compatibility

| Item | Confirmed Fact | Status | Risk |
|---|---|---|---|
| PaymentHistory schema | `PaymentHistory` has no `updated_at` column in `prisma/schema.prisma` L233-L244 and `20240101_initial.sql` L197-L207. | **Confirmed fact** | Runtime/schema mismatch. |
| paymentService.update | `services/database.service.ts` L3616 sets `updated_at = NOW()` and L3620 updates `PaymentHistory`. | **Confirmed fact** | Update can fail on DB lacking column. |
| Existing test observation | `tests/p0-14-financial-transaction-integrity.ts` L317-L318 comments mismatch. | **Confirmed fact** | Known pre-existing issue. |
| Fix decision | D12 Option A selected: add additive `updated_at` migration + service compatibility guard. | **User-selected D12** | Migration not approved/executed. |
| API compatibility | D3 selected: preserve existing PaymentHistory API/workflow. | **User-selected D3** | Must avoid breaking existing payment endpoints. |

---

## 11. Prisma Schema Drift

### Confirmed Facts

| Area | schema.prisma | Migrations/DB evidence | Status |
|---|---|---|---|
| Models present in schema.prisma | 24 models: User, RoleModel, RolePermission, AuditLog, Category, Brand, Unit, ProductBatch, Supplier, PaymentHistory, Customer, Warehouse, WarehouseLocation, PurchaseOrder, PurchaseItem, GoodsReceivedNote, GoodsReceivedItem, StockBalance, StockMovement, StockTransfer, StockTransferItem, StockAdjustment, Product, CompanySettings | — | **Confirmed fact** |
| SalesOrder/SalesOrderItem/SalesOrderPayment | Missing from schema.prisma | Present in `prisma/migrations/20261120_add_sales_orders.sql` and used by services/tests | **Drift confirmed** |
| PurchaseReturn/PurchaseReturnItem/SalesReturn/SalesReturnItem | Missing from schema.prisma | Present in `prisma/migrations/20261121_p0_purchase_sales_returns.sql` and used by services/tests | **Drift confirmed** |
| PaymentHistory.updated_at | Missing in schema.prisma and initial migration | Service writes `updated_at` | **Mismatch confirmed** |
| Financial ledger tables | Missing | Missing | **Not yet implemented (expected)** |

### Safe Reconciliation Options (Provisional recommendations)

| Option | Description | Risk | Recommendation |
|---|---|---|---|
| A | Manual SQL-first reconciliation: update schema.prisma to match existing migrations/DB reality in a separate approved task; no `prisma migrate dev/db push/generate`. | Low-medium if carefully reviewed | **Preferred** |
| B | Prisma introspection on disposable DB copy, then carefully merge into schema.prisma. | Medium; introspection may miss desired Prisma-level relations/naming. | Acceptable with review |
| C | `prisma migrate dev` / `db push` / migration generation from current drifted state. | **High/Critical** — may create destructive or incorrect migration. | **Do not use now** |

### Recommended Order of Work

1. Record/approve remaining decisions (N9-final, AD-03, AD-04, etc.).
2. Read-only drift inventory and reconciliation design.
3. Approved schema reconciliation task (schema.prisma only, no DB write).
4. Approved additive migration design for R-05 tables/columns.
5. Disposable DB validation.
6. Formal migration approval.
7. Implementation approval.

**Simple Bangla:** Prisma schema এখন বাস্তব DB/migration-এর সাথে পুরোপুরি মিলছে না। এই অবস্থায় Prisma migrate/generate চালানো বিপজ্জনক। আগে আলাদা approved reconciliation করতে হবে।

---

## 12. Projection and Reconciliation Requirements

| Projection | Source of Truth (proposed) | Update Rule | Reconciliation | Status |
|---|---|---|---|---|
| Customer outstanding / receivable | Ledger (proposed) | Same tx as financial event; no direct ad-hoc update | Read-only ledger-vs-projection report | **Provisional** |
| Supplier outstanding / payable | Ledger (proposed) | Same tx | Read-only report | **Provisional** |
| Customer credit balance | Ledger (proposed) | Same tx; non-negative guard | Read-only report | **User-selected N6 + provisional** |
| Supplier credit balance | Ledger (proposed) | Same tx; non-negative guard | Read-only report | **User-selected N6 + provisional** |
| PurchaseOrder paid/due/payment_status | Ledger/projection (proposed) | Additive fields; same tx; D2/D14 dependent | Read-only report | **User-selected D2/D14, design provisional** |
| SalesOrder due/paid/payment_status | Ledger/projection (proposed) | Same tx; existing sales flow compatibility required | Read-only report | **Provisional** |
| Cash/Bank system accounts | Ledger (proposed) | Same tx | Read-only report | **User-selected AD-01, provisional** |

**No auto-correction policy (Provisional recommendation, AD-04 unresolved):** mismatches produce reports/alerts only.

---

## 13. Dependency Matrix

| Decision/Item | Depends On | Blocks |
|---|---|---|
| N9-final | AD-03, Q1-Q7, N1-N4, AD-01, AD-02 | Implementation, posting templates |
| AD-03 | Repo definition retrieval + approval | N9-final, direction validation |
| AD-04 | Repo definition retrieval + approval | Reconciliation controls, go-live readiness |
| D2 | D14, N1-N4, N6 | Purchase allocation implementation |
| D3 | D12, D2 | PaymentHistory compatibility |
| D4 | D5, N7, N6, D10 | Sales auto credit apply |
| D5 | D4, N7 | Zero-cash settlement |
| D6-D9 | Each other, N9-final | Return net calculation |
| D10 | D11, N6 | Credit consumption |
| D11 | D10, N5, N8 | Cancel behavior |
| D12 | Migration approval | PaymentHistory update fix |
| D13 | D2,D3,D9,N1-N3 | Historical cutover |
| D14 | D2,D3,D9,D10,N6 | Purchase scope |
| N5 | N8,D11 | Reversal policy |
| N6 | N3,N4,AD-03,AD-04 | Credit safety |
| N7 | D4,D5 | Sales payment semantics |
| N8 | Q7,N5,D11 | External settlement handling |
| Prisma drift reconciliation | Approval | Safe schema/migration work |

---

## 14. Risk Register

| ID | Risk | Severity | Status | Mitigation |
|---|---|---:|---|---|
| RSK-01 | AD-03/AD-04 exact definitions missing from repo reports | High | Open | Retrieve original questions/options; record in repo; get formal approval. |
| RSK-02 | N9-final not approved; mapping ambiguity | Critical | Open | Approve final mapping matrix before implementation. |
| RSK-03 | Single-sided ledger wrong direction/companion effect | Critical | Open | AD-03 + N9-final + AD-04 + tests. |
| RSK-04 | Credit double-spend/negative balance | Critical | Open | N6 tx lock + projection guard + idempotency + reconciliation. |
| RSK-05 | Prisma drift causes destructive migration | Critical | Open | No Prisma generate/migrate/db push; separate reconciliation. |
| RSK-06 | PaymentHistory.updated_at mismatch | High | Open | D12 approved additive migration + compatibility guard. |
| RSK-07 | Purchase allocation incomplete | High | Open | Finalize D2/D14 design and approval. |
| RSK-08 | Historical backfill creates false authoritative data | High | Open | D13 cutover only; no authoritative auto-backfill. |
| RSK-09 | Fabricated cash row for credit usage | High | Mitigated by selection | N7/D5 selected; must be enforced in implementation. |
| RSK-10 | Implementation started without approvals | Critical | Open | Keep NO-GO until required approvals complete. |

---

## 15. GO/NO-GO Verdict

| Area | Verdict | Reason |
|---|---|---|
| Business decision readiness | **PARTIAL / NO-GO for implementation** | Many user selections recorded, but D1 is only limited formal approval; N9-final/AD-03/AD-04 unresolved. |
| Accounting mapping readiness | **NO-GO** | N9-final not formally approved; AD-03/AD-04 definitions missing from repo reports; mapping ambiguities remain. |
| Technical architecture readiness | **PARTIAL / NO-GO** | Direction selected (N1-N4,N6,N7,N5,N8,AD-01,AD-02), but control-pack details and approvals incomplete. |
| Prisma schema readiness | **NO-GO** | Confirmed schema drift: Sales/Return models missing in schema.prisma; PaymentHistory updated_at mismatch. |
| Database migration readiness | **NO-GO** | No migration approval; D12 not executed; R-05 schema not approved; drift unresolved. |
| Implementation readiness | **NO-GO** | Required approvals, mapping finalization, schema reconciliation, and migration approvals incomplete. |

---

## 16. Exact Next Approval Actions

1. **Retrieve and record AD-03 exact original question/options** in a repository decision record; then obtain formal approval. (Source currently missing from repo.)
2. **Retrieve and record AD-04 exact original question/options** in a repository decision record; then obtain formal approval. (Source currently missing from repo.)
3. **Approve N9-final account mapping matrix** (Section 6), including companion effects, clearing-account necessity, and reversal/compensating templates.
4. **Confirm Q6 final business mapping** for payment methods beyond default (if any other methods exist).
5. **Approve AD-04 reconciliation policy** explicitly as read-only, never auto-correct (once AD-04 definition is restored).
6. **Approve AD-03 direction convention** explicitly (once AD-03 definition is restored).
7. **Approve Prisma schema drift reconciliation plan** as separate task (no Prisma generate/migrate/db push).
8. **Approve D12 additive migration design** (PaymentHistory.updated_at) before any code/schema execution.
9. **Approve R-05 migration package/design** only after N9-final/AD-03/AD-04 and schema reconciliation are resolved.
10. **Only after all above:** give explicit implementation authorization.

**Simple Bangla:** এখনকার সবচেয়ে জরুরি কাজ হলো AD-03/AD-04 এর আসল সংজ্ঞা রিপোজিটরিতে নিশ্চিত করা, N9-final ম্যাপিং অনুমোদন করা, এবং Prisma schema drift নিরাপদভাবে সমাধানের অনুমোদন নেওয়া। এগুলো ছাড়া implementation শুরু করা যাবে না।

---

## Audit Evidence (Confirmed Facts)

- `docs/audits/purchase-sales-return-business-logic-audit.md` exists and was read.
- `prisma/schema.prisma` contains 24 models and lacks SalesOrder/SalesOrderItem/SalesOrderPayment/PurchaseReturn/PurchaseReturnItem/SalesReturn/SalesReturnItem.
- `prisma/migrations/20261120_add_sales_orders.sql` contains SalesOrder/SalesOrderItem/SalesOrderPayment.
- `prisma/migrations/20261121_p0_purchase_sales_returns.sql` contains PurchaseReturn/PurchaseReturnItem/SalesReturn/SalesReturnItem.
- `PaymentHistory` lacks `updated_at` in schema and initial migration; `paymentService.update` writes `updated_at`.
- Repo search found no `AD-03` / `AD-04` definitions in repository files.

*End of read-only audit report.*
