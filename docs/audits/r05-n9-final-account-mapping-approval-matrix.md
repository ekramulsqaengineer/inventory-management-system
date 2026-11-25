# R-05 N9-Final Account Mapping Approval Matrix

**Project:** `D:\OpneAISoftandWeb\InventoryManagementSystem\app`  
**Date:** 2026-11-23  
**Mode:** STRICT READ-ONLY — Business approval preparation only. No implementation. No migration. No schema change. No DB write.

> **Simple Bangla:** এই ডকুমেন্টটি শুধু চূড়ান্ত হিসাব ম্যাপিং অনুমোদনের জন্য তৈরি। কোন লেনদেনে কোন অ্যাকাউন্ট বাড়বে বা কমবে, আর Due/Credit কীভাবে বদলাবে—তা পরিষ্কারভাবে দেখানো হয়েছে। যেখানে তথ্য যথেষ্ট নয়, সেখানে **UNRESOLVED — USER APPROVAL REQUIRED** লেখা আছে। কোনো কোড/ডাটাবেস পরিবর্তন করা হয়নি।

---

## 1. Executive Summary

- **Ledger model (USER-SELECTED):** N1 Lightweight FinancialAccount, N2 Single-sided Ledger, N3 Transaction header + multiple lines, N4 Event+line idempotency, AD-03 positive amount + INCREASE/DECREASE, AD-01 minimal Cash/Bank/Clearing, AD-02 BDT-only.
- **Safety (USER-SELECTED):** N5 no reversal-of-reversal, N6 locks + non-negative projection checks + reconciliation, N7 separate credit application event/no synthetic cash row, N8 block automated reversal after external settlement.
- **Business rules (USER-SELECTED/limited approval):** D1 business model only approved; D2-D14, Q1-Q7 selected as recorded. Due reduction before credit grant; no cash refund; FIFO; half-even 2dp; NUMERIC money; shipping excluded from purchase return.
- **N9-final status:** **NOT APPROVED**. This matrix is for approval preparation only.
- **Key unresolved areas:** exact line-role templates, clearing-account necessity-by-event, external settlement compensating templates, purchase combined cash+credit event composition, Q6 final payment-method confirmation beyond defaults.

---

## 2. Confirmed User Decisions

| Group | Decision | Status | Simple Bangla |
|---|---|---|---|
| Architecture | N1=A Lightweight FinancialAccount | USER-SELECTED | হালকা অ্যাকাউন্ট মডেল |
| Architecture | N2=B Single-sided Ledger | USER-SELECTED | একপাক্ষিক লেজার |
| Architecture | N3=A Header + multiple lines | USER-SELECTED | এক ইভেন্টে একাধিক লাইন |
| Architecture | N4=A Event+line idempotency | USER-SELECTED | ডুপ্লিকেট পোস্ট রোধ |
| Architecture | N5=A No reversal-of-reversal; compensating tx | USER-SELECTED | রিভার্সাল আবার রিভার্স নয় |
| Architecture | N6=A Locks + non-negative projection checks + reconciliation | USER-SELECTED | লক ও নন-নেগেটিভ চেক |
| Architecture | N7=A Separate credit application event; no synthetic cash row | USER-SELECTED | ক্রেডিট আলাদা ইভেন্ট |
| Architecture | N8=A Block automated reversal after external settlement | USER-SELECTED | বাইরের সেটেলমেন্টে অটো রিভার্সাল নয় |
| Architecture | N9=A Provisional mapping now; final approval required | USER-SELECTED / PROVISIONAL | এখন খসড়া, পরে চূড়ান্ত অনুমোদন |
| Architecture | AD-01=A Minimal Cash/Bank/Clearing accounts | USER-SELECTED | ন্যূনতম সিস্টেম অ্যাকাউন্ট |
| Architecture | AD-02=A BDT-only, currency field retained | USER-SELECTED | শুধু BDT |
| Architecture | AD-03=A Positive amount + INCREASE/DECREASE | USER-SELECTED | পরিমাণ ধনাত্মক, দিক INCREASE/DECREASE |
| Architecture | AD-04=C Read-only reconciliation + authorized manual correction workflow | USER-SELECTED | শুধু রিপোর্ট + অনুমোদিত ম্যানুয়াল সংশোধন |
| Business | D1 Business model only | FORMALLY BUSINESS-APPROVED (limited) | শুধু ব্যবসায়িক মডেল অনুমোদিত |
| Business | D2-D14, Q1-Q7 as recorded | USER-SELECTED | নির্বাচন করা হয়েছে, বাস্তবায়ন অনুমোদন নয় |

---

## 3. Ledger Architecture Rules

| Rule | Meaning (Technical) | Simple Bangla | Status |
|---|---|---|---|
| Single-sided Ledger | Each line records one account effect with direction; no forced balanced pair. | প্রতিটি লাইন এক অ্যাকাউন্টের প্রভাব দেখায়; জোর করে জোড়া balancing line নয়। | USER-SELECTED N2 |
| Positive amount + direction | `amount > 0`, direction `INCREASE` or `DECREASE`. | টাকা সবসময় ধনাত্মক; বাড়ছে/কমছে আলাদা লেখা থাকবে। | USER-SELECTED AD-03 |
| Event header + multiple lines | One FinancialTransaction can have multiple FinancialLedgerEntry lines. | এক ইভেন্টে একাধিক লাইন থাকতে পারে। | USER-SELECTED N3 |
| Idempotency | Event-level + line-level unique keys prevent duplicates. | একই ইভেন্ট/লাইন দুইবার পোস্ট হবে না। | USER-SELECTED N4 |
| Atomicity | Event, lines, and projection updates commit/rollback together. | সবকিছু একসাথে সফল বা একসাথে বাতিল। | Provisional technical rule |
| No reversal-of-reversal | Corrections use compensating transaction. | রিভার্সাল আবার রিভার্স নয়। | USER-SELECTED N5 |
| No auto-correct | Reconciliation is read-only; corrections require authorized workflow. | সিস্টেম নিজে ব্যালেন্স ঠিক করবে না। | USER-SELECTED AD-04 |
| No synthetic cash row | Credit application does not create SalesOrderPayment cash row. | ক্রেডিট প্রয়োগে ভুয়া cash row নয়। | USER-SELECTED N7/D5 |

### Ledger Components

| Component | Purpose | Simple Bangla |
|---|---|---|
| Ledger event (FinancialTransaction) | Business financial event header: source, date, actor, idempotency key, correlation. | লেনদেনের মূল হেডার। |
| Ledger line (FinancialLedgerEntry) | Single account effect: account, direction, amount, party, refs. | এক অ্যাকাউন্টের এক লাইনের প্রভাব। |
| FinancialAccount | Lightweight account master (e.g., CUSTOMER_RECEIVABLE, SUPPLIER_CREDIT, CASH-DEFAULT). | হিসাবের খাতা/অ্যাকাউন্ট। |
| Customer/Supplier projection | Cached balance for customer/supplier due or credit; ledger is proposed source of truth. | দ্রুত দেখার জন্য ব্যালেন্স সারাংশ; আসল সত্য লেজার। |
| PurchaseOrder/SalesOrder projection | Paid/due/payment status on order documents; updated in same tx. | অর্ডারের বকেয়া/পরিশোধিত অবস্থা। |

---

## 4. Customer Account Mapping

| # | Event Name | Source Document | Party Type | FinancialAccount | Account Kind | Direction | Amount Calculation Basis | Customer Due Projection Effect | Customer Credit Projection Effect | SO Paid/Due Projection Effect | Idempotency Key Requirement | Reversal/Cancellation Behavior | Current Decision Status | Remaining Approval Required |
|---:|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| C1 | Sales Return Posting — Due Reduction | SalesReturn + SalesOrder | Customer | `CUSTOMER_RECEIVABLE` | Receivable | DECREASE | `min(return_net, sales_due_remaining)`; return_net per D6-D9 | Decrease customer receivable by amount | None | Decrease SO due by amount; paid unchanged; payment status recalculated per approved rules | N4: unique event key + unique line key | Posted cancel/reversal: opposite line INCREASE; blocked if generated credit used (D11); no reversal-of-reversal (N5) | PROVISIONAL | N9-final; exact line-role template; payment status rule confirmation |
| C2 | Sales Return Posting — Credit Grant | SalesReturn + SalesOrder | Customer | `CUSTOMER_CREDIT` | Credit | INCREASE | `max(return_net - due_reduction, 0)` | None | Increase customer credit by amount | None | N4 | Reversal DECREASE; blocked if credit used (D11) | PROVISIONAL | N9-final; line-role template |
| C3 | Customer Credit Application | SalesOrder/Sale creation or recordPayment event | Customer | `CUSTOMER_CREDIT` | Credit | DECREASE | `min(available_customer_credit, so_due_remaining)`; FIFO by D10 | — | Decrease customer credit by applied amount | — | N4; unique application event key | Compensating tx only per N5/N8; no reversal-of-reversal | USER-SELECTED (Q1,D4,D5,D10,N7) | N9-final line template |
| C4 | Customer Credit Application — Companion | Same as C3 | Customer | `CUSTOMER_RECEIVABLE` | Receivable | DECREASE | Same applied amount as C3 (Q1) | Decrease customer receivable by applied amount | — | Decrease SO due by applied amount; payment status recalculated | Same event idempotency as C3 | Same as C3 | USER-SELECTED (Q1) / N9-final pending | N9-final line template |
| C5 | Customer Cash Received | SalesOrderPayment/receipt reference | Customer | `CASH-DEFAULT` or `BANK-DEFAULT` | Cash/Bank | INCREASE | `cash_amount > 0` | — | — | — (cash receipt recorded separately) | N4 | Compensating/reversal per approved policy | USER-SELECTED (Q3,Q6) | Q6 final payment method confirmation; N9-final |
| C6 | Customer Cash Received — Companion | Same as C5 | Customer | `CUSTOMER_RECEIVABLE` | Receivable | DECREASE | Same `cash_amount` (Q3) | Decrease customer receivable by cash amount | — | Decrease SO due; increase SO paid by cash amount; payment status recalculated | Same event as C5 | Same as C5 | USER-SELECTED (Q3) | N9-final; SO paid projection rule confirmation |
| C7 | Sales Return Cancellation/Reversal | SalesReturn cancel event | Customer | Original affected accounts | Receivable/Credit | Opposite of original | Original posted line amounts; blocked if any generated credit used | Restore/reverse original due effect | Restore/reverse original credit effect; blocked if used | Restore SO due/paid/status per approved rules | N4 unique cancel event | N5 no reversal-of-reversal; N8/Q7 external settlement blocks automated reversal | PROVISIONAL | N9-final; compensating template |
| C8 | Customer External Settlement / Compensating | External settlement evidence + compensating tx | Customer | Per approved compensating template | UNRESOLVED | Per approved template | Approved compensating amount | Per approved template | Per approved template | Per approved template | N4 | N5 compensating only; audit approval required | UNRESOLVED — USER APPROVAL REQUIRED | Compensating template, approval workflow, audit metadata |

---

## 5. Supplier Account Mapping

| # | Event Name | Source Document | Party Type | FinancialAccount | Account Kind | Direction | Amount Calculation Basis | Supplier Due Projection Effect | Supplier Credit Projection Effect | PO Paid/Due Projection Effect | Idempotency Key Requirement | Reversal/Cancellation Behavior | Current Decision Status | Remaining Approval Required |
|---:|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| S1 | Purchase Return Posting — Due Reduction | PurchaseReturn + PO/GRN | Supplier | `SUPPLIER_PAYABLE` | Payable | DECREASE | `min(return_net, po_due_remaining)`; return_net per D6-D9; shipping excluded D6 | Decrease supplier payable by amount | None | Decrease PO due by amount | N4 | Opposite INCREASE on approved cancel/reversal; blocked if credit used (D11) | PROVISIONAL | N9-final; D2/D14 PO payable model finalization |
| S2 | Purchase Return Posting — Credit Grant | PurchaseReturn + PO/GRN | Supplier | `SUPPLIER_CREDIT` | Credit | INCREASE | `max(return_net - due_reduction, 0)` | None | Increase supplier credit by amount | None | N4 | Opposite DECREASE; blocked if used | PROVISIONAL | N9-final |
| S3 | Supplier Credit Application | PurchasePaymentAllocation/payment event | Supplier | `SUPPLIER_CREDIT` | Credit | DECREASE | `min(available_supplier_credit, eligible_payable_due)`; FIFO D10 | — | Decrease supplier credit by applied amount | — | N4 | Compensating only per N5/N8 | USER-SELECTED (Q2,D10,D14) | N9-final; allocation template |
| S4 | Supplier Credit Application — Companion | Same as S3 | Supplier | `SUPPLIER_PAYABLE` | Payable | DECREASE | Same applied amount (Q2) | Decrease supplier payable by applied amount | — | Decrease PO due by applied amount | Same event | Same as S3 | USER-SELECTED (Q2) | N9-final; D2 allocation |
| S5 | Supplier Cash Paid | PaymentHistory/Purchase payment ref | Supplier | `CASH-DEFAULT` or `BANK-DEFAULT` (Q6) | Cash/Bank | DECREASE | `cash_amount > 0` | — | — | — | N4 | Compensating/reversal per approved policy | USER-SELECTED (Q4,Q6) | Q6 final confirmation; N9-final |
| S6 | Supplier Cash Paid — Companion | Same as S5 | Supplier | `SUPPLIER_PAYABLE` | Payable | DECREASE | Same `cash_amount` (Q4) | Decrease supplier payable by cash amount | — | Decrease PO due; increase PO paid | Same event | Same as S5 | USER-SELECTED (Q4) | N9-final; D2 allocation |
| S7 | Purchase Return Cancellation/Reversal | PurchaseReturn cancel event | Supplier | Original affected accounts | Payable/Credit | Opposite of original | Original posted line amounts; blocked if credit used | Restore/reverse payable effect | Restore/reverse credit effect; blocked if used | Restore PO due/paid/status per approved rules | N4 unique cancel event | N5/N8/D11 apply | PROVISIONAL | N9-final; compensating template |
| S8 | Supplier External Settlement / Compensating | External settlement evidence + compensating tx | Supplier | Per approved compensating template | UNRESOLVED | Per approved template | Approved compensating amount | Per approved template | Per approved template | Per approved template | N4 | N5 compensating only; audit approval required | UNRESOLVED — USER APPROVAL REQUIRED | Compensating template, approval workflow |

---

## 6. Purchase Payment Allocation Mapping

| # | Event Name | Source Document | Party Type | FinancialAccount | Account Kind | Direction | Amount Calculation Basis | Due Projection Effect | Credit Projection Effect | PO Paid/Due Projection Effect | Idempotency Key Requirement | Reversal/Cancellation Behavior | Current Decision Status | Remaining Approval Required |
|---:|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| P1 | Supplier cash payment allocated to one PO | PaymentHistory + PurchasePaymentAllocation | Supplier | `CASH-DEFAULT`/`BANK-DEFAULT` | Cash/Bank | DECREASE | Allocated cash amount | — | — | Target PO paid increases, due decreases | N4; allocation idempotency key | Compensating tx per approved policy | USER-SELECTED (D2,D3,D14,Q4,Q6) | Exact allocation line template |
| P2 | Supplier cash payment allocated to one PO — Companion | Same | Supplier | `SUPPLIER_PAYABLE` | Payable | DECREASE | Same allocated amount | Supplier payable decreases | — | Target PO due decreases | Same event | Same | USER-SELECTED (Q4) | N9-final template |
| P3 | Supplier cash payment allocated across multiple POs | PaymentHistory + multiple PurchasePaymentAllocation rows | Supplier | `CASH-DEFAULT`/`BANK-DEFAULT` | Cash/Bank | DECREASE | Total cash amount or per-allocation lines (UNRESOLVED template) | — | — | Each target PO paid/due updated by allocation amount | N4; parent+line idempotency | Compensating tx | USER-SELECTED (D2) | **UNRESOLVED — USER APPROVAL REQUIRED**: one cash line vs per-PO cash lines |
| P4 | Multi-PO allocation — Payable companions | Same | Supplier | `SUPPLIER_PAYABLE` | Payable | DECREASE | Per-PO allocated amount | Supplier payable decreases by total allocated | — | Each PO due decreases by allocation | Same event/line keys | Same | USER-SELECTED (Q4,D2) | Line-role template |
| P5 | Supplier Credit application to one PO | Credit application event + allocation | Supplier | `SUPPLIER_CREDIT` | Credit | DECREASE | `min(available_credit, po_due_remaining)` | — | Supplier credit decreases | — | N4 | Compensating tx | USER-SELECTED (D14,Q2,D10) | N9-final template |
| P6 | Supplier Credit application to one PO — Companion | Same | Supplier | `SUPPLIER_PAYABLE` | Payable | DECREASE | Same applied amount | Supplier payable decreases | — | PO due decreases | Same event | Same | USER-SELECTED (Q2) | N9-final template |
| P7 | Supplier Credit application across multiple POs | Credit application event + multiple allocations | Supplier | `SUPPLIER_CREDIT` | Credit | DECREASE | Total applied or per-PO lines (UNRESOLVED template) | — | Supplier credit decreases by total | — | N4 | Compensating tx | USER-SELECTED (D14,D10) | **UNRESOLVED — USER APPROVAL REQUIRED**: line granularity |
| P8 | Multi-PO credit — Payable companions | Same | Supplier | `SUPPLIER_PAYABLE` | Payable | DECREASE | Per-PO applied amount | Supplier payable decreases by total | — | Each PO due decreases | Same event | Same | USER-SELECTED (Q2) | Line-role template |
| P9 | Combined cash + credit allocation | Payment/allocation event | Supplier | `CASH-DEFAULT`/`BANK-DEFAULT` and `SUPPLIER_CREDIT` | Cash/Bank, Credit | DECREASE (both) | Cash portion + credit portion; total <= due | — | Supplier credit decreases by credit portion | PO paid increases by cash portion; PO due decreases by cash+credit | N4; composite event key | Compensating tx | USER-SELECTED (D2,D14,Q2,Q4) | **UNRESOLVED — USER APPROVAL REQUIRED**: exact line composition/order |

---

## 7. Sales Credit Application Mapping

| # | Event Name | Source Document | Party Type | FinancialAccount | Account Kind | Direction | Amount Calculation Basis | Customer Due Projection Effect | Customer Credit Projection Effect | SO Paid/Due Projection Effect | Idempotency Key Requirement | Reversal/Cancellation Behavior | Current Decision Status | Remaining Approval Required |
|---:|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| SC1 | Auto-apply customer credit on sale creation | SalesOrder create event | Customer | `CUSTOMER_CREDIT` | Credit | DECREASE | `min(available_customer_credit, so_due_at_creation)` before cash; FIFO D10 | — | Decrease customer credit | — | N4; sale-create financial event key | Compensating tx; sale cancel rules apply | USER-SELECTED (D4,D10) | N9-final line template |
| SC2 | Auto-apply customer credit on sale creation — Companion | Same | Customer | `CUSTOMER_RECEIVABLE` | Receivable | DECREASE | Same applied amount (Q1) | Decrease customer receivable | — | Decrease SO due; status recalculated | Same event | Same | USER-SELECTED (Q1,D4) | N9-final |
| SC3 | Auto-apply customer credit on recordPayment | SalesOrder recordPayment event | Customer | `CUSTOMER_CREDIT` | Credit | DECREASE | `min(available_customer_credit, so_due_remaining)` before cash; FIFO D10 | — | Decrease customer credit | — | N4 | Compensating tx | USER-SELECTED (D4,D10) | N9-final |
| SC4 | Auto-apply customer credit on recordPayment — Companion | Same | Customer | `CUSTOMER_RECEIVABLE` | Receivable | DECREASE | Same applied amount (Q1) | Decrease customer receivable | — | Decrease SO due; status recalculated | Same event | Same | USER-SELECTED (Q1,D4) | N9-final |
| SC5 | Zero-cash settlement by credit | Sale create/recordPayment event | Customer | `CUSTOMER_CREDIT` + `CUSTOMER_RECEIVABLE` | Credit/Receivable | DECREASE/DECREASE | Applied = due remaining; cash = 0 | Decrease receivable to zero | Decrease credit by applied | SO due becomes 0; status Paid/settled per approved rule | N4 | Compensating tx | USER-SELECTED (D5,Q1,N7) | Payment status label for zero-cash settlement |
| SC6 | Cash portion after credit | Sale create/recordPayment event | Customer | `CASH-DEFAULT`/`BANK-DEFAULT` | Cash/Bank | INCREASE | Cash amount after credit applied | — | — | SO paid increases by cash | Same event or linked event (UNRESOLVED template) | Compensating tx | USER-SELECTED (D4) | **UNRESOLVED — USER APPROVAL REQUIRED**: same event vs linked events |
| SC7 | Cash portion after credit — Companion | Same | Customer | `CUSTOMER_RECEIVABLE` | Receivable | DECREASE | Same cash amount (Q3) | Decrease customer receivable | — | SO due decreases by cash | Same event/link | Same | USER-SELECTED (Q3,D4) | Same as SC6 |

---

## 8. Return Posting Examples

> Examples are illustrative for approval. Amounts in BDT. Calculations follow D6-D9, D7, D8 selected rules. Exact line-role templates remain PROVISIONAL pending N9-final.

### Example R1 — Return fully consumed by outstanding due

| Item | Value |
|---|---:|
| Original SO due remaining | 10,000.00 |
| Return net (after D6-D9 rules) | 2,000.00 |
| Due reduction (C1) | 2,000.00 |
| Credit grant (C2) | 0.00 |

| Line | Account | Direction | Amount | Projection Effect |
|---|---|---|---:|---|
| L1 | CUSTOMER_RECEIVABLE | DECREASE | 2,000.00 | Customer receivable -2,000; SO due -2,000 |
| L2 | CUSTOMER_CREDIT | INCREASE | — | Not created (amount 0) |

**Simple Bangla:** পুরো রিটার্ন টাকাটা বকেয়া থেকে কমে গেল, তাই নতুন ক্রেডিট তৈরি হয়নি।

### Example R2 — Partially consumed by due, remaining credited

| Item | Value |
|---|---:|
| Original SO due remaining | 1,500.00 |
| Return net | 2,000.00 |
| Due reduction (C1) | 1,500.00 |
| Credit grant (C2) | 500.00 |

| Line | Account | Direction | Amount | Projection Effect |
|---|---|---|---:|---|
| L1 | CUSTOMER_RECEIVABLE | DECREASE | 1,500.00 | Receivable/due -1,500 |
| L2 | CUSTOMER_CREDIT | INCREASE | 500.00 | Customer credit +500 |

**Simple Bangla:** আগে বকেয়া ১,৫০০ কমল, বাকি ৫০০ ক্রেডিট হলো।

### Example R3 — Due is zero, full amount becomes credit

| Item | Value |
|---|---:|
| Original SO due remaining | 0.00 |
| Return net | 2,000.00 |
| Due reduction (C1) | 0.00 |
| Credit grant (C2) | 2,000.00 |

| Line | Account | Direction | Amount | Projection Effect |
|---|---|---|---:|---|
| L1 | CUSTOMER_RECEIVABLE | DECREASE | — | Not created (amount 0) |
| L2 | CUSTOMER_CREDIT | INCREASE | 2,000.00 | Customer credit +2,000 |

**Simple Bangla:** বকেয়া ছিল না, তাই পুরো ২,০০০ ক্রেডিট হলো। কোনো নগদ ফেরত নয় (D1 policy).

**Unresolved:** Whether zero-amount lines should be omitted or stored as explicit no-op lines is **UNRESOLVED — USER APPROVAL REQUIRED** (template choice).

---

## 9. Reversal and Compensating Mapping

| # | Scenario | Selected Rule | Account/Direction Mapping | Status | Remaining Approval Required |
|---:|---|---|---|---|---|
| RV1 | Draft cancellation | Draft cancellation allowed | No financial ledger posting if never posted financially; if draft had no posted ledger event, no reversal needed | PROVISIONAL | Confirm draft has no financial posting |
| RV2 | Posted return, unused credit | May be reversed only per approved reversal policy | Opposite direction lines for original affected accounts | PROVISIONAL | Exact line template |
| RV3 | Generated credit used | Entire cancellation blocked (D11) | No reversal posting | USER-SELECTED D11 | None for rule; workflow detail needed |
| RV4 | External settlement exists | Automated reversal blocked (N8/Q7) | No automated reversal; manual compensating workflow required | USER-SELECTED N8/Q7 | Compensating template |
| RV5 | Reversal-of-reversal attempt | Prohibited (N5) | No reversal-of-reversal event; compensating tx instead | USER-SELECTED N5 | Compensating template |
| RV6 | Compensating transaction | Approved compensating tx only | **UNRESOLVED — USER APPROVAL REQUIRED** | UNRESOLVED | Which accounts, direction, amount, approval metadata, audit trail |

### Unresolved Reversal Questions

| Question | Why Unresolved | Approval Needed |
|---|---|---|
| Which exact accounts increase/decrease during reversal for each original event type? | Original line templates not finally approved | N9-final |
| Which accounts are affected by compensating transaction? | N5/N8 selected principle, not template | N9-final + workflow approval |
| How should external settlement be represented in ledger? | Q7/N8 block automated reversal but do not define ledger representation | N9-final |
| What approval/audit metadata is mandatory for compensating tx? | Not defined | Business/process approval |

---

## 10. Cash/Bank/Clearing Account Mapping

| Account | Purpose | Event May Use | Mandatory/Optional | Direction | Cleared/Reconciled How | Direct Account Posting Possible? | Status |
|---|---|---|---|---|---|---|---|
| `CASH-DEFAULT` | Default cash bucket | Customer cash received, supplier cash paid, cash components of mixed payments | Mandatory as default for cash method (Q6) | INCREASE when cash received; DECREASE when cash paid | AD-04 read-only reconciliation vs cash/payment projections; never auto-correct | Yes, direct posting is possible and simple | USER-SELECTED AD-01,Q6 |
| `BANK-DEFAULT` | Default bank/card/transfer bucket | Bank/card/transfer receipts/payments | Mandatory as default for bank/card/transfer (Q6 final confirmation pending) | INCREASE when received; DECREASE when paid | AD-04 read-only reconciliation | Yes | USER-SELECTED AD-01,Q6 |
| `CLEARING-RETURNS` | Bridging return-related financial effects if approved mapping requires | Potentially return posting/cancel/compensating events | **Optional / UNRESOLVED necessity** | **UNRESOLVED** per event | Reconciliation to zero/expected balance by approved rules | **Possible** — many return events can be mapped directly to RECEIVABLE/PAYABLE/CREDIT without clearing | USER-SELECTED AD-01,Q5; necessity UNRESOLVED |
| `CLEARING-CREDIT` | Bridging credit application effects if approved mapping requires | Potentially credit application/compensating events | **Optional / UNRESOLVED necessity** | **UNRESOLVED** per event | Reconciliation by approved rules | **Possible** — Q1/Q2 already define companion receivable/payable decreases; clearing may be unnecessary | USER-SELECTED AD-01,Q5; necessity UNRESOLVED |

**Simple Bangla:** CASH-DEFAULT ও BANK-DEFAULT স্পষ্ট। কিন্তু CLEARING-RETURNS এবং CLEARING-CREDIT সত্যিই দরকার কি না, সেটা প্রতিটি ইভেন্টের জন্য আলাদাভাবে অনুমোদন লাগবে। N2 single-sided লেজারে জোর করে clearing line যোগ করা যাবে না।

---

## 11. Projection Update Matrix

| Projection | Increased By | Decreased By | Source of Truth | Reconciliation | Status |
|---|---|---|---|---|---|
| Customer Receivable/Due | Reversal restoring due (provisional); other approved events only | Sales return due reduction (C1), customer credit application companion (C4/Q1), customer cash received companion (C6/Q3) | Ledger proposed source of truth | AD-04 read-only reconciliation | PROVISIONAL |
| Customer Credit | Sales return credit grant (C2) | Customer credit application (C3/Q1), reversal of unused credit (provisional) | Ledger proposed source of truth | AD-04 | PROVISIONAL |
| Supplier Payable/Due | Reversal restoring payable (provisional) | Purchase return due reduction (S1), supplier credit application companion (S4/Q2), supplier cash paid companion (S6/Q4) | Ledger proposed source of truth | AD-04 | PROVISIONAL |
| Supplier Credit | Purchase return credit grant (S2) | Supplier credit application (S3/Q2), reversal of unused credit (provisional) | Ledger proposed source of truth | AD-04 | PROVISIONAL |
| SalesOrder paid/due/status | Cash received; credit application effect per Q1/D4 | Return due reduction, cancellations per approved rules | Ledger + order projection rules | AD-04 | PROVISIONAL |
| PurchaseOrder paid/due/status | Cash paid allocation; credit application effect per Q2/D2/D14 | Return due reduction, cancellations per approved rules | Ledger + order projection rules | AD-04 | PROVISIONAL |

---

## 12. Idempotency and Transaction Safety

| Control | Rule | Status | Simple Bangla |
|---|---|---|---|
| Event idempotency | Unique FinancialTransaction idempotency key per business event | USER-SELECTED N4 | একই ইভেন্ট দুইবার হবে না। |
| Line idempotency | Unique line_no/line_key within event | USER-SELECTED N4 | একই লাইন দুইবার হবে না। |
| Atomicity | Event+lines+projection updates in same DB transaction | PROVISIONAL | সব একসাথে সফল/ব্যর্থ। |
| Locks | DB transaction locks for credit application/allocation | USER-SELECTED N6 | একসাথে দুইবার ক্রেডিট খরচ রোধ। |
| Non-negative checks | Projection non-negative guards; ordinary CHECK cannot enforce cross-row SUM | USER-SELECTED N6 | ব্যালেন্স মাইনাস হওয়া রোধ। |
| Reconciliation | Read-only reports; no auto-correct | USER-SELECTED AD-04 | অমিল রিপোর্ট, অটো ফিক্স নয়। |
| Append-only history | No delete/edit of original financial events; compensating tx only | USER-SELECTED N5/N8 | পুরনো ইতিহাস মুছবে না। |

---

## 13. Unresolved Mapping Questions

| ID | Question | Why It Matters | Status |
|---|---|---|---|
| UQ1 | AD-03/AD-04 original repo definitions missing; can formal approval proceed on restated definitions? | Governance evidence gap | UNRESOLVED — USER APPROVAL REQUIRED |
| UQ2 | Final N9 mapping approval for all event line templates? | Implementation cannot start without final mapping | UNRESOLVED — USER APPROVAL REQUIRED |
| UQ3 | Are CLEARING-RETURNS/CLEARING-CREDIT required for any specific event, or can direct posting be used? | Avoid unnecessary lines; keep N2 simple | UNRESOLVED — USER APPROVAL REQUIRED |
| UQ4 | Zero-amount lines: omit or store explicit no-op? | Template consistency | UNRESOLVED — USER APPROVAL REQUIRED |
| UQ5 | Combined cash+credit event composition: single event with multiple lines or linked events? | Idempotency and audit clarity | UNRESOLVED — USER APPROVAL REQUIRED |
| UQ6 | Multi-PO allocation: one cash line total + per-PO payable lines, or per-allocation line pairs? | Template consistency | UNRESOLVED — USER APPROVAL REQUIRED |
| UQ7 | External settlement compensating template: which accounts/directions/metadata? | N5/N8/Q7 require it but template not defined | UNRESOLVED — USER APPROVAL REQUIRED |
| UQ8 | Q6 final confirmation for all payment methods beyond Cash/Bank Transfer/Card? | Mapping completeness | UNRESOLVED — USER APPROVAL REQUIRED |
| UQ9 | SalesOrder paid/due status recalculation rule when credit applied/return posted? | Projection consistency | UNRESOLVED — USER APPROVAL REQUIRED |
| UQ10 | PurchaseOrder payable model exact fields/behavior (D2/D14 detail) before implementation? | Purchase side mapping completeness | UNRESOLVED — USER APPROVAL REQUIRED |

---

## 14. Final Approval Table

| Item | Status | Notes |
|---|---|---|
| D1 Business model only | FORMALLY BUSINESS-APPROVED (limited) | Not implementation authorization |
| N1-N8, AD-01-AD-04, Q1-Q7, D2-D14 | USER-SELECTED | Not formal implementation authorization |
| N9 provisional mapping | PROVISIONAL | N9-final required |
| AD-03/AD-04 repo original definitions | UNRESOLVED | Not found in repo reports |
| N9-final account mapping matrix | NOT APPROVED | This document is approval preparation |
| C1-C8, S1-S8, P1-P9, SC1-SC7 mapping rows | PROVISIONAL / mixed | Q1-Q4 companion effects selected; templates unresolved |
| RV6 compensating template | UNRESOLVED | User approval required |
| CLEARING-RETURNS/CLEARING-CREDIT necessity | UNRESOLVED | Optional unless approved necessary |
| Implementation/migration/schema authorization | NOT APPROVED | Separate approvals required |

---

## 15. Risks and Dependencies

| Risk/Dependency | Severity | Simple Bangla | Depends On |
|---|---:|---|---|
| AD-03/AD-04 definition evidence gap | High | আসল সংজ্ঞা রিপোতে নেই | Repo record + approval |
| N9-final not approved | Critical | চূড়ান্ত ম্যাপিং অনুমোদন নেই | AD-03,AD-04,N9-final |
| Wrong companion effect | Critical | ভুল অ্যাকাউন্টে বাড়া/কমা | N9-final, AD-03 |
| Clearing overuse/underuse | Medium | অপ্রয়োজনীয় clearing বা প্রয়োজনীয় clearing বাদ | N9-final, Q5 |
| Prisma schema drift | Critical | schema.prisma বাস্তব DB-এর সাথে মিলছে না | Separate reconciliation approval |
| PaymentHistory.updated_at mismatch | High | Payment update ব্যর্থ হতে পারে | D12 migration approval |
| No migration/implementation approval | Critical | এখন কোনো বাস্তবায়ন করা যাবে না | All required approvals |

---

## 16. Exact User Approval Questions

1. **AD-03:** Do you formally approve **Option A — positive amount + explicit INCREASE/DECREASE direction** as the final ledger direction convention?
2. **AD-04:** Do you formally approve **Option C — read-only reconciliation report + explicitly authorized manual correction workflow** (never auto-correct)?
3. **N9-final:** Do you approve the mapping matrix in Sections 4-7 as the final N9 mapping, subject to resolving UQ3-UQ10?
4. **UQ3:** For N2 single-sided ledger, should `CLEARING-RETURNS` / `CLEARING-CREDIT` be used only when a specific approved event template requires them, with direct posting preferred otherwise?
5. **UQ4:** Should zero-amount lines be omitted (no line created) rather than stored as no-op lines?
6. **UQ5:** Should combined cash+credit payment be represented as one FinancialTransaction with multiple lines (recommended for atomicity/idempotency)?
7. **UQ6:** For multi-PO allocations, should the event contain one cash/credit total line per account kind plus per-PO payable companion lines (template to be finalized)?
8. **UQ7:** Do you approve that external settlement compensating transactions require a separate approved template with mandatory audit metadata (actor, reason, evidence ref, original event ref, approval ref)?
9. **UQ8:** Do you confirm Q6 payment method mapping is limited to Cash->CASH-DEFAULT and Bank Transfer/Card->BANK-DEFAULT unless separately approved?
10. **UQ9:** When credit is applied or a return reduces due, should SalesOrder/PurchaseOrder paid/due/payment status be recalculated in the same transaction by approved rules?
11. **UQ10:** Do you approve preparing a separate D2/D14 Purchase Payment Allocation detailed template before implementation (required because PO payable model is still design-level)?

---

## 17. GO/NO-GO Verdict

| Area | Verdict | Reason |
|---|---|---|
| Business decision readiness | **PARTIAL** | Many selections recorded; AD-03/AD-04/N9-final not formally approved. |
| Accounting mapping readiness | **NO-GO** | N9-final not approved; UQ3-UQ10 unresolved. |
| Technical architecture readiness | **PARTIAL** | N1-N8, AD-01-AD-04 selected; implementation details pending. |
| Prisma schema readiness | **NO-GO** | Confirmed schema drift; PaymentHistory.updated_at mismatch. |
| Migration readiness | **NO-GO** | No migration approval; D12 not executed. |
| Implementation readiness | **NO-GO** | No implementation authorization; unresolved approvals/blockers remain. |

**Final verdict: NO-GO for implementation/migration. This matrix is ready for user approval review.**