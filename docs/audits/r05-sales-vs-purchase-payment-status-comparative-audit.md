# R-05 SalesOrder vs PurchaseOrder Payment Status Comparative Audit

**Project:** `D:\OpneAISoftandWeb\InventoryManagementSystem\app`  
**Local Database:** `inventory_management` (audit context only; no DB writes performed)  
**Audit Date:** 2026-11-23  
**Mode:** STRICT READ-ONLY comparative audit. No implementation. No migration. No schema change. No DB write.

> **Simple Bangla:** এই রিপোর্টে SalesOrder-এর বর্তমান পেমেন্ট হিসাব কীভাবে কোডে আছে, PurchaseOrder-এ বর্তমানে কী নেই, এবং UQ-R2/UQ-R3 এর সাথে কোন ফর্মুলা নিরাপদ—তা সোর্স কোড ও স্কিমা/মাইগ্রেশন প্রমাণের ভিত্তিতে তুলনা করা হয়েছে। কোনো কোড/ডাটাবেস পরিবর্তন করা হয়নি।

---

## 1. Executive Summary

| Area | Finding | Label |
|---|---|---|
| SalesOrder formula | Existing cash-based formula exists: `paymentStatusFor(paid,due)` with `due<=0 => Paid`, `paid>0 => Partial`, else `Unpaid`; `recordPayment` adds cash, reduces due. | VERIFIED EXISTING BEHAVIOR |
| PurchaseOrder formula | No `paid_amount/due_amount/payment_status` fields in Prisma schema or initial migration; no purchase payment allocation/credit application implementation found. | VERIFIED EXISTING BEHAVIOR / GAP |
| UQ-R2 | Paid amount must remain cash-only; Supplier Credit Application must not increase paid_amount. | USER-SELECTED DECISION |
| UQ-R3 | Status is settlement-based: UNPAID/PARTIAL/PAID; full credit settlement can be PAID; due reflects cash+credit settlement. | USER-SELECTED DECISION |
| Recommended PO formula | **Candidate B (Ledger-Derived Projection)** with due-based status derivation; Candidate A acceptable as simplified projection if ledger reconciliation exists; Candidate C risky without credit-applied visibility. | PROPOSED DESIGN / RECOMMENDATION (NOT APPROVED) |
| Readiness | Implementation/Migration **NO-GO**. | BLOCKED |

---

## 2. Audit Scope and Restrictions

- **Inspected:** `services/database.service.ts`, `app/api/sales/[id]/payment/route.ts`, `app/api/sales/route.ts`, `prisma/schema.prisma`, `prisma/migrations/20240101_initial.sql`, `prisma/migrations/20261120_add_sales_orders.sql`, prior R-05 audit docs.
- **Not performed:** Source/schema/migration edits, DB writes, migrations, live DB queries, remote access, commit/push/deploy.
- **Limitation:** Live database data/constraints not inspected. Runtime behavior is inferred only from static code/schema/migration evidence; where uncertain, marked UNRESOLVED.

---

## 3. Existing SalesOrder Implementation

### 3.1 Evidence Table

| # | Question | Finding | Evidence | Label |
|---|---|---|---|---|
| 1 | paid_amount initialization | `paidAmount = Number(data.paidAmount || 0)` during create | `services/database.service.ts`, `salesOrderService.create`, L4872 | VERIFIED EXISTING BEHAVIOR |
| 2 | due_amount initialization | `dueAmount = Math.max(0, grandTotal - paidAmount)` | `services/database.service.ts` L4877 | VERIFIED EXISTING BEHAVIOR |
| 3 | payment_status initialization | `paymentStatus = paymentStatusFor(paidAmount, dueAmount)` | `services/database.service.ts` L4878; helper L4639-L4642 | VERIFIED EXISTING BEHAVIOR |
| 4 | paid_amount changes during sale creation | Set from input paidAmount; initial payment row inserted if paidAmount>0; no credit auto-apply observed | L4872-L4878,L4928-L4933 | VERIFIED EXISTING BEHAVIOR |
| 5 | recordPayment changes paid_amount | `newPaid = Number(current.paid_amount) + amount`; updates SO `paid_amount` | `salesOrderService.recordPayment`, L5100-L5105 | VERIFIED EXISTING BEHAVIOR |
| 6 | due_amount recalculation | Create: `Math.max(0, grandTotal-paidAmount)`. recordPayment: `newDue = Math.max(0, due - amount)` | L4877,L5090,L5101 | VERIFIED EXISTING BEHAVIOR |
| 7 | payment_status recalculation | `paymentStatusFor` returns `Paid` if `due<=0`, `Partial` if `paid>0`, else `Unpaid` | L4639-L4642,L4878,L5102 | VERIFIED EXISTING BEHAVIOR |
| 8 | Partial payment supported | Yes. paid>0 and due>0 => Partial | L4641,L4873-L4878,L5091-L5102 | VERIFIED EXISTING BEHAVIOR |
| 9 | Full payment supported | Yes. due becomes 0 => Paid | L4640,L4877-L4878,L5101-L5102 | VERIFIED EXISTING BEHAVIOR |
| 10 | Zero-cash payment supported | Create allows paidAmount 0 (due=grandTotal, Unpaid). recordPayment rejects amount<=0. No zero-cash credit settlement observed. | L4872-L4878,L5080 | VERIFIED EXISTING BEHAVIOR |
| 11 | Any credit auto-applied | No evidence of customer credit auto-apply in inspected create/recordPayment. D4 is USER-SELECTED future decision, not implemented. | L4872-L4939,L5073-L5127 | VERIFIED EXISTING BEHAVIOR (no auto-credit) |
| 12 | Refunds/Sales Return affect projections | No evidence SalesReturn service updates SalesOrder paid_amount/due_amount/payment_status. SalesReturn posting/cancel affects stock/stock movements. | `salesReturnService` L5702+ grep shows no SO paid/due/status updates | VERIFIED EXISTING BEHAVIOR / GAP |
| 13 | Cancellation reverses payment projections | Cancel restores stock and clears customer outstanding by `due_amount`; does **not** change SO `paid_amount/due_amount/payment_status` fields, only sets status Cancelled/payment_method/notes. | `salesOrderService.update` cancel branch L4970-L5038, especially L5005-L5022 | VERIFIED EXISTING BEHAVIOR |
| 14 | All related updates in one DB transaction | Create uses `withTransaction`; recordPayment uses `withTransaction`; cancel/update uses `withTransaction`. | L4830+ create tx, L5083 recordPayment tx, L4970+ update tx | VERIFIED EXISTING BEHAVIOR |
| 15 | Decimal/rounding behavior safe | Uses JS `Number`, `Math.max`, `toFixed` for messages, `+ 1e-9` comparisons. No NUMERIC/decimal minor-unit money strategy. | L4872-L4878,L5090-L5102 | VERIFIED EXISTING BEHAVIOR / RISK |

### 3.2 Key Code Evidence

| File | Function/Area | Lines | Behavior |
|---|---|---:|---|
| `services/database.service.ts` | `paymentStatusFor` | 4639-4642 | `due <= 0 => Paid`; `paid > 0 => Partial`; else `Unpaid` |
| `services/database.service.ts` | `salesOrderService.create` | 4872-4902 | Initializes paid/due/status; validates non-negative; paid<=grandTotal; inserts SalesOrder |
| `services/database.service.ts` | `salesOrderService.create` | 4928-4939 | Inserts SalesOrderPayment for initial paidAmount>0; increases Customer.outstanding_balance by dueAmount |
| `services/database.service.ts` | `salesOrderService.update` cancel | 5005-5022 | On cancel, clears customer outstanding by due_amount; updates SO status/payment_method/notes only |
| `services/database.service.ts` | `salesOrderService.recordPayment` | 5073-5127 | Validates amount>0 and <=due; inserts SalesOrderPayment; newPaid=paid+amount; newDue=max(0,due-amount); status recalculated; customer outstanding decreased by amount |
| `app/api/sales/[id]/payment/route.ts` | `POST` | 26-37 | Calls `salesOrderService.recordPayment` with actorUserId |
| `prisma/migrations/20261120_add_sales_orders.sql` | SalesOrder/SalesOrderPayment DDL | 18-62 | SalesOrder has `paid_amount FLOAT DEFAULT 0`, `due_amount FLOAT DEFAULT 0`, `payment_status VARCHAR(50) DEFAULT 'Unpaid'`; SalesOrderPayment has amount/method/paid_at |

### 3.3 SalesOrder Formula (Verified)

```text
VERIFIED EXISTING BEHAVIOR (cash-only)
paid_amount_initial = Number(input.paidAmount || 0)
due_amount_initial = max(0, grand_total - paid_amount_initial)
payment_status_initial = paymentStatusFor(paid_amount_initial, due_amount_initial)

recordPayment(amount):
  new_paid = paid_amount + amount
  new_due = max(0, due_amount - amount)
  payment_status = paymentStatusFor(new_paid, new_due)

paymentStatusFor(paid, due):
  if due <= 0: "Paid"
  else if paid > 0: "Partial"
  else "Unpaid"
```

**Important observation:** Current SalesOrder status uses cash paid and due. It has no supplier/customer credit-application component. This is **not** the same as UQ-R3's future settlement-based rule where full credit settlement can make PAID with paid_amount cash-only = 0.

---

## 4. Existing PurchaseOrder Implementation

### 4.1 Evidence Table

| Question | Finding | Evidence | Label |
|---|---|---|---|
| PO has paid_amount? | No, not in Prisma schema or initial migration. No service mapping found. | `prisma/schema.prisma` L300-318; `20240101_initial.sql` L254-271; `services/database.service.ts` PO selects L1657,L1720,L1824 | VERIFIED EXISTING BEHAVIOR (missing) |
| PO has due_amount? | No. | Same evidence | VERIFIED EXISTING BEHAVIOR (missing) |
| PO has payment_status? | No. | Same evidence | VERIFIED EXISTING BEHAVIOR (missing) |
| Supplier payment allocation? | No PurchasePaymentAllocation table/model/service found. PaymentHistory is supplier-only, no PO FK. | `schema.prisma` L233-244; `20240101_initial.sql` L197-207; `services/database.service.ts` L3531-L3649 | VERIFIED EXISTING BEHAVIOR (missing) |
| Supplier Credit Application? | No implementation found. | Code search; prior R-05 audits | VERIFIED EXISTING BEHAVIOR (missing) |
| Cash payment tracking? | PaymentHistory exists for supplier payments, but no PO allocation and no PO paid/due projection. | `paymentService.create/update` L3531-L3649 | VERIFIED EXISTING BEHAVIOR (partial/unlinked) |
| Payment reconciliation? | No PO/ledger reconciliation found. | Repo inspection | VERIFIED EXISTING BEHAVIOR (missing) |

### 4.2 PurchaseOrder Formula (Current)

```text
VERIFIED EXISTING BEHAVIOR
PurchaseOrder payment formula: NONE IMPLEMENTED.
Existing PO tracks grand_total and workflow/receiving status only.
No paid_amount, due_amount, payment_status, allocation, or credit application projection exists.
```

---

## 5. Schema and Migration Evidence

| Object | Field/Fact | Evidence | Label |
|---|---|---|---|
| Prisma `PurchaseOrder` | Has grandTotal, status, receivingStatus; no paidAmount/dueAmount/paymentStatus | `prisma/schema.prisma` L300-318 | VERIFIED EXISTING BEHAVIOR |
| SQL `PurchaseOrder` | Has grand_total; no paid_amount/due_amount/payment_status | `20240101_initial.sql` L254-271 | VERIFIED EXISTING BEHAVIOR |
| Prisma `PaymentHistory` | supplierId, amount, date, type, referenceNumber, notes, createdAt; no updatedAt | `prisma/schema.prisma` L233-244 | VERIFIED EXISTING BEHAVIOR |
| SQL `PaymentHistory` | no updated_at, no customer_id, no PO FK | `20240101_initial.sql` L197-207 | VERIFIED EXISTING BEHAVIOR |
| SQL `SalesOrder` | paid_amount, due_amount, payment_status, grand_total, SalesOrderPayment table | `20261120_add_sales_orders.sql` L18-62 | VERIFIED EXISTING BEHAVIOR |
| Prisma schema drift | SalesOrder/SalesOrderPayment/SalesReturn/PurchaseReturn missing in `schema.prisma` | Prior audits + file presence | VERIFIED EXISTING BEHAVIOR / DRIFT |

---

## 6. UQ-R2/UQ-R3 Compliance

| Rule | UQ-R2/UQ-R3 | Current SalesOrder | Current PurchaseOrder | Compliance Gap |
|---|---|---|---|---|
| paid_amount cash-only | Required | Currently cash-only in observed behavior (no credit apply) | No paid_amount exists | PO missing; future design must enforce |
| Credit application not cash payment | Required | No credit apply implemented | No credit apply implemented | Future implementation must separate events |
| due_amount decreases by credit | Required | No credit apply; due decreases by cash only | No due_amount exists | PO missing; SalesOrder future change needed for D4/D5 |
| Full credit settlement => PAID | Required (UQ-R3) | Current formula would be PAID only if due<=0; but no credit path exists to reduce due without cash | No status exists | Future formula must allow due<=0 from credit settlement |
| Combined cash+credit full settlement => PAID | Required (UQ-R3) | Not implemented | Not implemented | Future design required |
| due reflects cash and credit settlement | Required | Currently cash only | Missing | Future design required |

**Consistency result:** UQ-R2 and UQ-R3 are **compatible** with each other. They are **not fully compatible** with the current SalesOrder cash-only implementation once D4/D5 customer credit application is implemented; SalesOrder will need settlement-aware due/status logic. PurchaseOrder has no current payment projection to conflict, but proposed PO design must follow UQ-R2/R3.

---

## 7. Candidate Formula Comparison

### Candidate A — Settlement-Based Due Formula

```text
PROPOSED DESIGN (NOT APPROVED)
paid_amount = cumulative actual cash paid
credit_applied_amount = cumulative Supplier Credit applied
due_amount = max(0, total_payable - paid_amount - credit_applied_amount)
payment_status:
  due_amount <= 0 => PAID
  settled_total > 0 => PARTIAL
  else UNPAID
```

### Candidate B — Ledger-Derived Projection

```text
PROPOSED DESIGN (NOT APPROVED)
Ledger is source of truth.
paid_amount_cash = SUM(cash settlement ledger effects for PO)
credit_applied_amount = SUM(credit application ledger effects for PO)
due_amount = max(0, total_payable - paid_amount_cash - credit_applied_amount)
payment_status derived from reconciled due_amount.
All projections rebuilt/reconciled from ledger; no auto-correct.
```

### Candidate C — Existing-Field-Only Approach

```text
PROPOSED DESIGN (NOT APPROVED)
Keep paid_amount as cash-only.
Keep due_amount as remaining payable.
Derive payment_status from due_amount.
No separate credit_applied_amount field unless proven necessary.
```

### Comparison Matrix

| Criterion | A: Settlement-Based Due | B: Ledger-Derived Projection | C: Existing-Field-Only |
|---|---|---|---|
| UQ-R2 compliance | Yes, if paid_amount cash-only | Yes | Yes, if paid_amount cash-only |
| UQ-R3 compliance | Yes | Yes | Yes |
| Ledger source-of-truth compatibility | Medium; needs ledger reconciliation | **High** | Medium/Low |
| Reconciliation capability | Good if credit_applied stored | **Best** | Weaker without credit_applied visibility |
| Idempotency | Needs event/allocation idempotency | **Strong** with N4 ledger idempotency | Needs allocation idempotency |
| Cancellation/reversal support | Medium | **Strong** with compensating ledger events | Medium |
| Historical data compatibility | Additive projections | Additive + cutover (D13) | Additive projections |
| API compatibility | Additive fields | Additive projections; may expose ledger refs | Minimal additive fields |
| Prisma schema impact | Add PO fields + allocation table | Add ledger tables + projections + allocation | Add PO fields; maybe allocation table |
| Migration complexity | Medium | **High** | Medium-Low |
| Risk of double counting | Medium | Lower if ledger unique constraints enforced | Medium |
| Risk of projection drift | Medium | Lower with reconciliation; still possible if buggy | Higher |
| Audit/reporting visibility | Good with credit_applied_amount | **Best** | Limited |

**Recommendation (PROPOSED DESIGN, NOT APPROVED):** **Candidate B** as target architecture, with **Candidate A/C-compatible projection fields** on PurchaseOrder for API/read performance. Specifically: ledger is source of truth; `paid_amount` (cash-only), `due_amount`, `payment_status` are projections; store or derivably reconcile `credit_applied_amount` for audit/reconciliation. Candidate C alone is not recommended because it hides credit-applied visibility and weakens reconciliation.

---

## 8. Numeric Example Results

> All examples are conceptual for proposed PO formula. `paid_amount` = cash only (UQ-R2). `credit_applied_amount` = supplier credit applied. `due_amount = max(0, total_payable - paid_amount - credit_applied_amount)`.

| Example | Total | Cash Paid | Credit Applied | Formula | paid_amount | credit_applied_amount | due_amount | payment_status | Validation Warning |
|---|---:|---:|---:|---|---:|---:|---:|---|---|
| 1 | 10,000 | 0 | 0 | due=10000-0-0 | 0 | 0 | 10,000 | UNPAID | None |
| 2 | 10,000 | 4,000 | 0 | due=10000-4000-0 | 4,000 | 0 | 6,000 | PARTIAL | None |
| 3 | 10,000 | 4,000 | 3,000 | due=10000-4000-3000 | 4,000 | 3,000 | 3,000 | PARTIAL | None |
| 4 | 10,000 | 4,000 | 6,000 | due=10000-4000-6000 | 4,000 | 6,000 | 0 | PAID | None |
| 5 | 10,000 | 0 | 10,000 | due=10000-0-10000 | 0 | 10,000 | 0 | PAID | Full credit settlement; paid_amount remains cash-only |
| 6 | 10,000 | 10,000 | 0 | due=10000-10000-0 | 10,000 | 0 | 0 | PAID | None |
| 7 | 10,000 | 7,000 | 5,000 | raw due=10000-7000-5000=-2000 | 7,000 | 5,000 | 0 (if clamped) | PAID (if clamped) | **OVER-SETTLEMENT 2,000 BDT. Do not silently clamp/discard. Reject transaction or route to approved compensating/refund/credit workflow.** |

**Safe validation rule (PROPOSED DESIGN):** Before posting, compute `new_settled = existing_cash + existing_credit + incoming_cash + incoming_credit`; if `new_settled > total_payable + epsilon`, reject with validation error. For legacy data repair, report as reconciliation exception; never auto-correct.

---

## 9. Edge Case Analysis

| # | Edge Case | Current Implementation | Design-only / Required | Status |
|---|---|---|---|---|
| 1 | Repeated payment request | Sales recordPayment has no explicit idempotency key; duplicate POST may double-pay unless externally prevented. PO none. | N4 event/line idempotency required | PARTIAL/UNRESOLVED |
| 2 | Duplicate credit application | Not implemented | N4 + unique allocation/ledger keys | DESIGN-ONLY |
| 3 | Concurrent credit application | Not implemented | N6 locks + non-negative checks | DESIGN-ONLY |
| 4 | Partial Supplier Credit use | Not implemented | D10 FIFO, allocation tracking | DESIGN-ONLY |
| 5 | Full Supplier Credit use | Not implemented | Allowed by UQ-R3; paid_amount stays cash-only | DESIGN-ONLY |
| 6 | Credit application cancellation | Not implemented | UQ-R4 compensating; D11/N5/N8 rules | DESIGN-ONLY |
| 7 | Purchase Return after payment | Returns exist; no PO payable/ledger integration | Must reconcile due/credit per approved rules | DESIGN-ONLY |
| 8 | Purchase Return after credit application | Not implemented | Block/compensating rules apply | DESIGN-ONLY |
| 9 | Purchase Return after applied credit consumed elsewhere | Not implemented | D11 block cancellation/compensating workflow | DESIGN-ONLY |
| 10 | External supplier settlement | Not implemented | N8/UQ-R4: block automated reversal, manual compensating | DESIGN-ONLY |
| 11 | Payment allocation across multiple POs | Not implemented | D2/D14/UQ-R1 | DESIGN-ONLY |
| 12 | Combined cash and credit settlement | Not implemented | UQ5 one tx, separate lines; UQ-R3 PAID possible | DESIGN-ONLY |
| 13 | Overpayment | Sales recordPayment rejects amount>due+1e-9 (L5091-L5093). Create rejects paid>grandTotal (L4874-L4876). PO none. | Must reject over-settlement; no silent clamp | VERIFIED for Sales / DESIGN-ONLY for PO |
| 14 | Zero-value order | Not explicitly observed; Sales grandTotal can be 0? create allows grandTotal>=0 but paymentStatusFor(due<=0) returns Paid. | Define policy; likely PAID/NotApplicable by approval | UNRESOLVED |
| 15 | Rounding to two decimal places | Sales uses JS Number; no half-even 2dp strategy. D8/D9 selected for R-05. | D8/D9 for R-05 money fields | VERIFIED RISK / DESIGN-ONLY |
| 16 | Legacy orders with incomplete payment data | Sales has paid/due/status columns. PO has none. | D13 cutover/opening balances; no authoritative auto-backfill | UNRESOLVED / DESIGN-ONLY |

---

## 10. Risks and Contradictions

| Risk/Contradiction | Severity | Evidence | Status |
|---|---|---|---|
| SalesOrder current formula is cash-only; UQ-R3/D4/D5 require credit settlement awareness | High | `paymentStatusFor` L4639-L4642; recordPayment L5100-L5104 | UNRESOLVED DESIGN IMPACT |
| Sales cancel clears customer outstanding by due but leaves SO paid/due/payment_status unchanged | Medium | L5005-L5022 | VERIFIED EXISTING BEHAVIOR / RISK |
| Sales recordPayment lacks idempotency key | Medium | L5073-L5127 no idempotency key | VERIFIED RISK |
| JS Number money math in SalesOrder | Medium | L4872,L5100-L5102 | VERIFIED RISK |
| PO has no payable projection fields | High | schema/migration/service | VERIFIED GAP |
| Over-settlement can be silently mishandled if clamped | High | Example 7 | DESIGN RISK |
| No contradiction between UQ-R2 and UQ-R3 | None | UQ-R2 cash-only paid_amount; UQ-R3 settlement-based status | VERIFIED CONSISTENT |

---

## 11. Recommended PurchaseOrder Formula

**Recommendation (PROPOSED DESIGN, NOT FORMALLY APPROVED):**

```text
paid_amount_cash = sum(posted cash settlement amounts for PO)   -- cash only, UQ-R2
credit_applied_amount = sum(posted supplier credit applications for PO)
total_payable = PO grand_total (or approved payable total)
due_amount = max(0, total_payable - paid_amount_cash - credit_applied_amount)
settled_total = paid_amount_cash + credit_applied_amount

Validation:
  if settled_total > total_payable + epsilon: REJECT (no silent clamp)
  if any component < 0: REJECT

payment_status:
  if due_amount <= 0 and total_payable >= 0: PAID
  else if settled_total > 0: PARTIAL
  else: UNPAID
```

**Justification:**
- Satisfies UQ-R2: `paid_amount_cash` remains cash-only; credit application does not increase it.
- Satisfies UQ-R3: full credit settlement yields `due_amount=0 => PAID`.
- Supports reconciliation when `credit_applied_amount` is stored/derived from ledger.
- Compatible with Candidate B ledger source-of-truth and AD-04 reconciliation.
- Avoids over-settlement by explicit rejection.

**Caveat:** Existing SalesOrder code currently uses cash-only `paymentStatusFor(paid,due)`. Future D4/D5 implementation for SalesOrder must be aligned carefully to avoid semantic drift; this is UNRESOLVED and requires formal approval.

---

## 12. Required Business Decisions

| Decision | Why Needed | Status |
|---|---|---|
| Approve PO status formula (due/settled-based) | UQ-R3 rule given; exact formula/boundary needed | REQUIRES FORMAL APPROVAL |
| Approve whether PO stores `credit_applied_amount` projection | Audit/reconciliation visibility vs minimal schema | REQUIRES FORMAL APPROVAL |
| Approve SalesOrder alignment for D4/D5 credit settlement | Current sales formula cash-only; D4/D5 selected | REQUIRES FORMAL APPROVAL |
| Approve zero-value/edge-case status policy | Not defined | REQUIRES FORMAL APPROVAL |
| Approve over-settlement handling workflow | Reject vs compensating workflow | REQUIRES FORMAL APPROVAL |

---

## 13. Required Schema Reconciliation

| Item | Evidence | Status |
|---|---|---|
| Prisma schema drift (Sales/Return models missing in schema.prisma) | `schema.prisma` vs migrations present | BLOCKED / REQUIRES APPROVAL |
| PaymentHistory.updated_at mismatch | schema/migration missing; service writes updated_at | BLOCKED / REQUIRES APPROVAL |
| PurchaseOrder payable projection fields missing | no paid/due/payment_status in schema/migration | BLOCKED / REQUIRES APPROVAL |
| PurchasePaymentAllocation/Supplier Credit ledger tables missing | no models/tables | BLOCKED / REQUIRES APPROVAL |

---

## 14. Migration Dependencies

1. Separate schema reconciliation approval (drift + PaymentHistory.updated_at) — **NOT APPROVED**.
2. D12 additive migration design/approval — **NOT APPROVED**.
3. R-05 ledger/allocation/PO projection migration design/approval — **NOT APPROVED**.
4. D13 cutover/opening-balance verification plan — **NOT APPROVED**.
5. Disposable DB validation before any migration — required when approved.

---

## 15. Implementation Blockers

- No formal business approval for final PO formula/projections.
- N9-final mapping/templates unresolved (including compensating templates).
- Schema drift and PaymentHistory.updated_at mismatch unresolved.
- No migration authorization.
- No implementation authorization.
- SalesOrder D4/D5 credit-settlement alignment unresolved.

---

## 16. Final Readiness Verdict

| Area | Verdict | Reason |
|---|---|---|
| Existing SalesOrder formula audit | **COMPLETE (READ-ONLY)** | Code/schema evidence captured |
| Existing PurchaseOrder formula audit | **COMPLETE (READ-ONLY)** | Confirmed missing payable projection fields/logic |
| UQ-R2/UQ-R3 consistency | **CONSISTENT** | No conflict; current SalesOrder needs future alignment for D4/D5 |
| Recommended PO formula | **PROPOSED - NOT APPROVED** | Due/settled-based ledger-derived projection recommended |
| Migration readiness | **NO-GO** | Schema reconciliation + migration authorization missing |
| Implementation readiness | **NO-GO** | Approvals, schema, migration, and alignment blockers remain |

*End of read-only comparative audit. No source code, schema, migration, or database was changed.*