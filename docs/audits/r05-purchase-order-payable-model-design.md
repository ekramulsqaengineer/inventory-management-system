# R-05 Purchase Order Payable Model Design (READ-ONLY DESIGN PROPOSAL)

**Project:** `D:\OpneAISoftandWeb\InventoryManagementSystem\app`  
**Local Database:** `inventory_management` (audit context only; no DB writes performed)  
**Audit Date:** 2026-11-23  
**Mode:** STRICT READ-ONLY audit and design documentation. No implementation. No migration. No schema change. No DB write.

> **Simple Bangla:** এই ডকুমেন্টটি Purchase Order payable (দেনা) কীভাবে হিসাব হবে তার ডিজাইন প্রস্তাব। `paid_amount` মানে শুধু আসল নগদ পরিশোধ। Supplier Credit দিলে `due_amount` কমবে, কিন্তু `paid_amount` বাড়বে না। এটি শুধু ডিজাইন; কোনো কোড/স্কিমা/মাইগ্রেশন/ডাটাবেস পরিবর্তন করা হয়নি এবং এটি implementation authorization নয়।

---

## 1. Scope and Status

| Item | Value |
|---|---|
| Document type | Design proposal / approval preparation |
| Implementation authorization | **NOT APPROVED** |
| Migration authorization | **NOT APPROVED** |
| Schema reconciliation approval | **NOT APPROVED** |
| Related decisions | D2, D3, D12, D14, Q2, Q4, Q6, UQ-R1, UQ-R2, UQ-R3, UQ-R4, UQ-R5, UQ-R6, N1-N8, AD-01-AD-04 |

---

## 2. Existing Implementation Evidence (Read-only)

| Area | Confirmed Evidence | Source |
|---|---|---|
| PurchaseOrder fields | `schema.prisma` L300-318: id, poNumber, supplierId, status, totalAmount, discount, tax, shippingCost, grandTotal, receivingStatus, expectedDeliveryDate, receivedAt, notes, createdAt, updatedAt. **No `paidAmount`, `dueAmount`, `paymentStatus`, credit-applied field.** | `prisma/schema.prisma` |
| PurchaseOrder migration | `20240101_initial.sql` L254-271: same core columns; no paid/due/payment_status. | `prisma/migrations/20240101_initial.sql` |
| PO service mapping | `purchaseOrderService` selects/maps `grand_total` etc.; no paid/due/payment_status mapping. | `services/database.service.ts` L1657,L1720,L1824,L1876,L1933 |
| PaymentHistory schema | Supplier-only: supplierId, amount, date, type, referenceNumber, notes, createdAt. **No updatedAt, no customerId, no PO allocation FK.** | `prisma/schema.prisma` L233-244 |
| PaymentHistory migration | Same supplier-only shape; no updated_at. | `20240101_initial.sql` L197-207 |
| PaymentHistory service | `paymentService.create` rejects customer payments: table has no customer_id. `paymentService.update` writes `updated_at = NOW()` (mismatch risk). No PO allocation logic observed. | `services/database.service.ts` L3531-L3538,L3616-L3620 |
| Supplier balance | Supplier has `outstandingBalance` in schema and service maps/updates it in supplier CRUD; paymentService create does not visibly update supplier outstandingBalance in inspected snippet (NOT CONFIRMED as complete behavior). | `schema.prisma` L224-L225; `services/database.service.ts` supplier/payment sections |
| SalesOrder behavior (reference) | SalesOrder service uses `paid_amount`, `due_amount`, `payment_status`; `recordPayment` increases paid, decreases due, updates status; customer outstanding adjusted. | `services/database.service.ts` L4655-L4714,L4883,L5005-L5109 |
| Payment status in sales code | Existing sales status appears calculated/updated in service (exact formula needs careful confirmation before reuse for purchase). | `services/database.service.ts` L5100-L5104 (read-only evidence) |

**Gaps/Not Confirmed:** No live DB inspection; no full runtime test; no existing PurchasePaymentAllocation table/model; no existing Supplier Credit ledger/projection table/model.

---

## 3. A. Business Semantics

| Term | Meaning | Simple Bangla | Status |
|---|---|---|---|
| Cash actually paid | Money actually paid by cash/bank/card/transfer through a payment record | আসলে নগদ/ব্যাংক/কার্ডে পরিশোধ করা টাকা | USER-SELECTED (UQ-R2/R3) |
| Supplier Credit granted | Credit created for supplier, e.g. purchase return excess; increases supplier credit balance | সাপ্লায়ারকে দেওয়া/পাওয়া ক্রেডিট | USER-SELECTED (D1,Q2) |
| Supplier Credit applied | Using existing supplier credit to settle PO due; decreases supplier credit and payable/due | সাপ্লায়ার ক্রেডিট ব্যবহার করে দেনা কমানো | USER-SELECTED (Q2,D14,UQ-R2) |
| Remaining Purchase Order payable | PO due amount still unsettled after cash + credit settlement | PO-এর বাকি দেনা | USER-SELECTED (UQ-R2/R3) |
| Total settlement | Cash settled + credit settled against PO due | মোট সেটেলমেন্ট = নগদ + ক্রেডিট | USER-SELECTED (UQ-R3) |
| Supplier outstanding balance | Supplier-level payable projection; must reconcile with ledger/projections | সাপ্লায়ারের মোট বকেয়া দেনা | PROVISIONAL design |

**UQ-R2 rule (must preserve):** `paid_amount` represents actual cash paid only. Supplier Credit Application does **not** increase `paid_amount`.

---

## 4. B. Proposed Purchase Order Projection

### 4.1 Existing Fields (Confirmed)

| Field | Exists? | Business Meaning | Type (current) | Source of Truth (current) | Notes |
|---|---|---|---|---|---|
| `grandTotal` / `grand_total` | Yes | PO gross payable total after discount/tax/shipping as currently modeled | Float | PO record | Existing field; money precision redesign is D9 concern for new R-05 fields |
| `status` | Yes | PO workflow status (Draft/Pending/Approved/etc.) | String/enum | PO record | Not payment status |
| `receivingStatus` | Yes | Receiving state | String | PO record | Separate from payment |

### 4.2 Proposed/Required Projection Fields

| Field | Business Meaning | Data Type Recommendation | Source of Truth | Update Event | Reconciliation Rule | Existing API Impact | Schema Change Required | Status |
|---|---|---|---|---|---|---|---|---|
| `paid_amount` | Actual cash paid only (UQ-R2) | `NUMERIC(14,2)` for new R-05 design; existing sales uses float-like columns in current system | Ledger cash settlement events + allocation records | Cash payment/allocation posting; compensating approved events | Sum of valid cash allocations/payments posted to PO minus approved compensating cash effects = paid_amount | PO read APIs need additive field; existing clients must tolerate default/null migration strategy | **Yes** (additive) | PROVISIONAL DESIGN |
| `due_amount` | Remaining payable after cash and credit settlement (UQ-R2/R3) | `NUMERIC(14,2)` | Ledger settlement projections for PO | Cash payment, supplier credit application, approved compensating/reversal events | `grand_total - settled_cash - settled_credit` equivalent by approved formula; never < 0 | PO read APIs need additive field | **Yes** (additive) | PROVISIONAL DESIGN |
| `payment_status` | Settlement state: UNPAID/PARTIAL/PAID (UQ-R3) | Enum/string constrained | Derived from due_amount/grand_total (preferred) or stored projection | Any settlement/projection update | Recompute from approved formula; reconcile with due_amount | PO list/detail filters may need support | **Yes** (additive) | PROVISIONAL DESIGN |
| `credit_applied_amount` (optional projection) | Total supplier credit applied to PO | `NUMERIC(14,2)` | Ledger credit application/allocation records | Supplier credit application events | Sum of valid credit allocations = credit_applied_amount; due reflects it | Additive API field | **Yes** if added | UNRESOLVED — USER APPROVAL REQUIRED |
| `settled_amount` (optional derived) | cash + credit settled | derived or `NUMERIC(14,2)` | Derived | Same as above | `paid_amount_cash + credit_applied_amount` or `grand_total-due_amount` | Additive/derived | Maybe | UNRESOLVED — USER APPROVAL REQUIRED |

**Do not assume proposed fields already exist.** Current PO schema/migration do **not** contain them.

---

## 5. C. Purchase Payment Allocation

### 5.1 Scenarios

| Scenario | Design Rule | Status |
|---|---|---|
| Single-PO cash payment | One cash payment/allocation event affects one PO; cash decreases Cash/Bank and PO payable/due; paid_amount increases by cash | USER-SELECTED (Q4,D2,D14,UQ-R2) |
| Multi-PO cash payment | One total `CASH-DEFAULT` DECREASE line, amount=total cash; each PO gets separate `SUPPLIER_PAYABLE` Payable DECREASE companion line, amount=allocated amount. No forced double-entry balancing. | USER-SELECTED (UQ-R1) |
| Single-PO Supplier Credit Application | Credit application decreases Supplier Credit and Supplier Payable; PO due decreases; PO paid_amount unchanged | USER-SELECTED (Q2,UQ-R2) |
| Multi-PO Supplier Credit Application | Total credit applied allocated across POs; each PO gets allocation; due decreases per allocation; paid_amount unchanged | USER-SELECTED (D2,D14,Q2,UQ-R2) |
| Combined Cash + Credit settlement | One FinancialTransaction with separate lines (UQ5); cash affects paid_amount; credit affects due but not paid_amount; full settlement can be PAID (UQ-R3) | USER-SELECTED (UQ5,UQ-R2,UQ-R3) |

### 5.2 Allocation Entity (Design Proposal)

| Field | Purpose | Status |
|---|---|---|
| `id` | Allocation identity | PROVISIONAL |
| `payment_id` / source ref | PaymentHistory or cash event ref | PROVISIONAL; D3 compatibility required |
| `supplier_id` | Supplier party | PROVISIONAL |
| `purchase_order_id` | Target PO | PROVISIONAL |
| `allocated_cash_amount` | Cash portion allocated | PROVISIONAL |
| `allocated_credit_amount` | Credit portion allocated | PROVISIONAL |
| `currency` | BDT initially (AD-02) | PROVISIONAL |
| `idempotency_key` / line ref | N4 idempotency | PROVISIONAL |
| `status` | Active/compensated/reversed as approved | PROVISIONAL |

**No table currently exists.** Creation requires schema reconciliation + migration authorization.

---

## 6. D. Supplier Credit Application

| Topic | Design Rule | Status |
|---|---|---|
| Credit source | Supplier credit grant (e.g., purchase return excess) or approved opening/adjustment source | PROVISIONAL |
| FIFO consumption | Oldest available supplier credit first by party and currency (D10) | USER-SELECTED |
| Transaction locks | Lock credit/projection/allocation rows in same DB tx (N6, UQ9) | USER-SELECTED |
| Non-negative balance protection | Reject application if insufficient credit or projection would go negative (N6) | USER-SELECTED |
| Idempotency | Event-level and line-level idempotency keys (N4) | USER-SELECTED |
| Separate credit application event | Not cash payment; no synthetic PaymentHistory cash row (N7 analogue for supplier side, UQ-R2) | USER-SELECTED |
| Atomic ledger and projection updates | Ledger, allocation, supplier credit, supplier payable, PO due/status updated atomically (UQ9) | USER-SELECTED |
| Cancellation restrictions | If generated credit used, block cancellation (D11); external settlement blocks automated reversal (N8); compensating tx required (UQ-R4) | USER-SELECTED |
| Reconciliation | Read-only reconciliation report compares ledger, credit projection, PO projections, allocations (AD-04) | USER-SELECTED |

**UQ-R2 enforcement:** Supplier Credit Application **must not** increase `PurchaseOrder.paid_amount`.

---

## 7. E. Payment Status

### 7.1 UQ-R3 Rules (Preserved)

| Settlement State | payment_status | Notes |
|---|---|---|
| No settlement | UNPAID | due_amount == grand_total (by approved formula) |
| Partial settlement | PARTIAL | 0 < settled < grand_total |
| Fully settled by cash | PAID | due_amount == 0 |
| Fully settled by Supplier/Customer Credit | PAID | due_amount == 0; paid_amount may be 0 cash |
| Fully settled by combined Cash + Credit | PAID | due_amount == 0; paid_amount is cash-only |

### 7.2 Formula Guidance (Design Proposal - NOT APPROVED)

| Candidate | Formula | Compatible with UQ-R2/R3? | Risk |
|---|---|---|---|
| Cash-only formula | `paid_amount >= grand_total ? PAID : paid_amount > 0 ? PARTIAL : UNPAID` | **No** for full credit settlement | Would incorrectly leave credit-only full settlement as UNPAID/PARTIAL |
| Due-based formula | `due_amount <= 0 ? PAID : due_amount < grand_total ? PARTIAL : UNPAID` | **Yes** | Requires accurate due_amount including cash+credit settlement |
| Settled-based formula | `settled_total >= grand_total ? PAID : settled_total > 0 ? PARTIAL : UNPAID` | **Yes** if settled_total includes cash+credit | Needs clear settled_total definition |

**Recommended design direction (PROVISIONAL):** Use due-based or settled-based status derived from approved PO projection fields. Do **not** use cash-only paid_amount for status when credit settlement exists.

**Existing semantics ambiguity:** SalesOrder service currently has `paid_amount`, `due_amount`, `payment_status` and `recordPayment` sets paid/due/status (`services/database.service.ts` L5100-L5104). The exact current formula/threshold behavior must be verified before reuse. PurchaseOrder currently has no such fields. **UNRESOLVED — USER APPROVAL REQUIRED** for final formula.

---

## 8. F. Ledger Mapping

| Rule | Decision | Status |
|---|---|---|
| Ledger type | Single-sided Ledger (N2) | USER-SELECTED |
| Amount/direction | Positive amount + explicit INCREASE/DECREASE (AD-03) | USER-SELECTED |
| Zero-amount lines | Do not create (UQ4) | USER-SELECTED |
| Idempotency | Event-level + line-level (N4) | USER-SELECTED |
| Double-entry balancing | No forced double-entry balancing | USER-SELECTED |
| Clearing accounts | Not mandatory initially; direct posting preferred; only specific approved template may introduce (UQ-R5) | USER-SELECTED |
| Multi-PO cash allocation | One CASH-DEFAULT DECREASE total + per-PO SUPPLIER_PAYABLE Payable DECREASE allocated (UQ-R1) | USER-SELECTED |
| Supplier credit application | SUPPLIER_CREDIT DECREASE + SUPPLIER_PAYABLE DECREASE; paid_amount unchanged (Q2,UQ-R2) | USER-SELECTED |
| Unresolved templates | Compensating scenario account/direction/amount/line key not final until specifically approved (UQ-R4) | UNRESOLVED |

---

## 9. G. Cancellation and Compensating Transactions

| Scenario | Rule | Status |
|---|---|---|
| Normal cancellation eligibility | Only when allowed by approved policy and no blocking condition exists | PROVISIONAL |
| Credit already used | Block entire cancellation (D11) | USER-SELECTED |
| External settlement | Block automated reversal (N8,Q7); compensating tx required | USER-SELECTED |
| Automated reversal restrictions | No automated reversal after external settlement or credit usage as applicable | USER-SELECTED |
| Compensating approval requirements | Separate template per scenario; explicit Account/Kind/Direction/Amount/line key; mandatory actor, reason, evidence_ref, original_event_ref, approval_ref; no compensating until specific template approved (UQ-R4) | USER-SELECTED |
| Immutable audit history | Original ledger entries never deleted or modified (UQ-R4, N5) | USER-SELECTED |

---

## 10. H. Reconciliation

### 10.1 Read-only Reconciliation Report (AD-04)

| Compare | Against | Mismatch Example | Action |
|---|---|---|---|
| Financial Ledger cash payment lines | PurchaseOrder.paid_amount | Sum mismatch | Report only; no auto-correct |
| Financial Ledger credit application lines | PO credit_applied/settled credit projection | Sum mismatch | Report only |
| PO grand_total - settled cash - settled credit | PurchaseOrder.due_amount | Due mismatch | Report only |
| due_amount/payment_status | UQ-R3 status rules | PAID but due > 0 | Report only |
| PurchasePaymentAllocation records | Ledger allocation lines | Missing/orphan allocation | Report only |
| Supplier payable projection | Ledger payable-affecting lines | Balance mismatch | Report only |
| Supplier credit projection | Ledger credit grant/apply lines | Negative/over-applied | Report only |

**Manual correction:** Explicitly authorized manual correction workflow only. Never auto-correct projections.

---

## 11. I. Schema and Migration Impact

| Area | Existing State | Proposed Additive Change | Compatibility Risk | Migration Dependency | Status |
|---|---|---|---|---|---|
| PurchaseOrder | No paid_amount/due_amount/payment_status | Add additive numeric/status projection fields as approved | Existing APIs must tolerate new fields/defaults | Schema reconciliation approval + migration authorization | BLOCKED |
| PurchasePaymentAllocation | No table/model | New table/model for cash+credit allocation | New entity; no legacy rows | R-05 schema approval | BLOCKED |
| FinancialAccount/FinancialTransaction/LedgerLine | No tables/models | New ledger tables | Additive; cutover rules needed (D13) | R-05 schema approval | BLOCKED |
| Supplier credit projection | No dedicated ledger-backed projection | New projection/table or approved model | Must not conflict with Supplier.outstandingBalance semantics | Design approval | BLOCKED |
| PaymentHistory.updated_at | Missing in schema/migration; service writes it | Additive column + compatibility guard (D12) | Existing code path may fail before fix; migration needed | D12 approval | BLOCKED |
| Prisma schema drift | Sales/Return models missing in schema.prisma | Separate reconciliation task | Prisma generate/migrate unsafe before reconciliation | Separate approval | BLOCKED |

### Backup and Isolated Test Requirements (Design)

- No migration execution now. Before any future approved migration: backup local DB, test on disposable DB copy, verify rollback/restore path.
- No write-capable tests unless explicitly approved.

---

## 12. Consistency Checks (UQ-R1-R6)

| Check | Result | Notes |
|---|---|---|
| UQ-R1 recorded exactly | PASS | One total CASH-DEFAULT DECREASE + per-PO SUPPLIER_PAYABLE Payable DECREASE; no forced double-entry |
| UQ-R2 recorded exactly | PASS | paid_amount cash-only; credit application does not increase paid_amount; due decreases |
| UQ-R3 recorded exactly | PASS | UNPAID/PARTIAL/PAID; full credit settlement = PAID; combined cash+credit full settlement = PAID |
| UQ-R2 vs UQ-R3 conflict | NO CONFLICT | paid_amount remains cash-only; status is settlement-based, not cash-paid-only |
| Multi-PO cash line structure | PASS | Matches UQ-R1 |
| Single-sided ledger preserved | PASS | No forced balancing lines |
| Clearing accounts optional | PASS | UQ-R5 preserved |
| Compensating templates require approval | PASS | UQ-R4 preserved |
| No user-selected decision marked formally approved | PASS | D1 limited only |
| No implementation/migration authorization inferred | PASS | Design only |

---

## 13. Open Design Questions (Require User/Business Approval)

1. **PO paid semantics for credit:** Confirm PO paid_amount remains cash-only and no separate "paid including credit" field is required for v1 UI/API, or approve optional credit_applied_amount projection.
2. **Status formula:** Approve due-based status formula and exact boundary conditions (`due_amount <= 0` vs `< 0.005` with NUMERIC).
3. **Existing sales semantics alignment:** Verify and decide whether SalesOrder payment_status semantics need alignment/migration under UQ-R3 (read-only code shows sales has paid/due/status; exact behavior needs confirmation).
4. **Supplier outstandingBalance source:** Decide whether Supplier.outstandingBalance remains projection from ledger/PO allocations or legacy field with reconciliation.
5. **PaymentHistory linkage:** Approve additive linkage strategy for PaymentHistory -> allocations/POs while preserving D3 legacy compatibility.
6. **Compensating templates:** Approve specific UQ-R4 templates before any compensating implementation.

---

## 14. Final Design Verdict

| Area | Verdict | Reason |
|---|---|---|
| UQ-R2/R3 semantic design | **READY FOR REVIEW** | Cash-only paid_amount + settlement-based status documented; no conflict |
| UQ-R1 allocation structure | **READY FOR REVIEW** | Multi-PO cash structure documented exactly |
| Schema design | **NO-GO for implementation** | Additive fields/tables need schema reconciliation and migration approval |
| Implementation | **NO-GO** | No authorization |

*End of read-only design proposal. No code/schema/migration/DB changes made.*