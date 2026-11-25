# R-05 Final Accounting Decisions Approval Sheet

**Project:** `D:\OpneAISoftandWeb\InventoryManagementSystem\app`  
**Date:** 2026-11-23  
**Mode:** READ-ONLY approval preparation. No implementation. No migration. No schema change. No database write.

> **গুরুত্বপূর্ণ (Simple Bangla):** এই ডকুমেন্টটি শুধু সিদ্ধান্ত নেওয়ার জন্য প্রস্তুত করা হয়েছে। এখানে কোনো কোড, ডাটাবেস, স্কিমা বা মাইগ্রেশন পরিবর্তন করা হয়নি। "Recommendation" মানে অনুমোদন নয়।

---

## 1. Executive Summary

- **D1** is formally business-approved for **business model only**. It is **NOT** implementation authorization.
- **N1-N4, N9 provisional, AD-01, AD-02, Q1-Q7, D2-D14, N5-N8** are **USER-SELECTED** decisions as recorded. They are **NOT** formally business-approved and **NOT** implementation authorization.
- **Remaining decision approvals needed:** **AD-03, AD-04, N9-final**.
- **AD-03/AD-04 original definition evidence:** not found in repository report files (`docs/**/*.md` search returned no AD-03/AD-04 definitions). This document restates the decision questions/options for approval preparation; it does **not** invent original approvals.
- **N2 = Single-sided Ledger** is preserved. No balanced double-entry is introduced.
- **Prisma schema drift** and **PaymentHistory.updated_at mismatch** remain confirmed blockers.

---

## 2. Existing User-Selected Decisions

| ID | User Selection | Classification | Simple Bangla |
|---|---|---|---|
| D1 | Business model approval only | **FORMALLY BUSINESS-APPROVED (limited scope)** | ব্যবসায়িক মডেল ঠিক আছে, কিন্তু কোড/মাইগ্রেশন করার অনুমতি নয়। |
| N1 | Option A — Lightweight FinancialAccount | USER-SELECTED | হালকা FinancialAccount মডেল ব্যবহার হবে। |
| N2 | Option B — Single-sided Ledger | USER-SELECTED | একপাক্ষিক লেজার; double-entry বাধ্যতামূলক নয়। |
| N3 | Option A — FinancialTransaction header + multiple ledger lines | USER-SELECTED | এক ইভেন্টের হেডার এবং একাধিক লাইন থাকবে। |
| N4 | Option A — Event-level + line-level idempotency | USER-SELECTED | একই ইভেন্ট/লাইন ডুপ্লিকেট হবে না। |
| N9 | Option A — Provisional mapping now; final approval before implementation | USER-SELECTED / PROVISIONAL | এখন খসড়া ম্যাপিং, বাস্তবায়নের আগে চূড়ান্ত অনুমোদন লাগবে। |
| AD-01 | Option A — Minimal Cash/Bank/Clearing system accounts | USER-SELECTED | ন্যূনতম Cash/Bank/Clearing অ্যাকাউন্ট। |
| AD-02 | Option A — BDT-only initial scope, currency field retained | USER-SELECTED | শুরুতে শুধু BDT, currency ফিল্ড থাকবে। |
| Q1 | Customer Credit Application decreases Customer Credit and Customer Receivable/Due | USER-SELECTED | কাস্টমার ক্রেডিট ব্যবহার হলে ক্রেডিট ও পাওনা দুটোই কমবে। |
| Q2 | Supplier Credit Application decreases Supplier Credit and Supplier Payable/Due | USER-SELECTED | সাপ্লায়ার ক্রেডিট ব্যবহার হলে ক্রেডিট ও দেনা দুটোই কমবে। |
| Q3 | Customer Cash Received increases Cash/Bank and decreases Customer Receivable | USER-SELECTED | কাস্টমার নগদ দিলে Cash/Bank বাড়বে, পাওনা কমবে। |
| Q4 | Supplier Cash Paid decreases Cash/Bank and decreases Supplier Payable | USER-SELECTED | সাপ্লায়ারকে নগদ দিলে Cash/Bank কমবে, দেনা কমবে। |
| Q5 | Only necessary Return/Credit clearing accounts | USER-SELECTED | শুধু প্রয়োজনীয় Return/Credit clearing অ্যাকাউন্ট। |
| Q6 | Cash -> CASH-DEFAULT; Bank Transfer/Card -> BANK-DEFAULT; final confirmation pending | USER-SELECTED (final confirmation pending) | ক্যাশ ডিফল্ট ক্যাশে, ব্যাংক/কার্ড ডিফল্ট ব্যাংকে; চূড়ান্ত নিশ্চিতকরণ লাগবে। |
| Q7 | External settlement blocks automated reversal; manual compensating workflow | USER-SELECTED | বাইরের সেটেলমেন্ট থাকলে অটো রিভার্সাল নয়, ম্যানুয়াল compensating workflow লাগবে। |
| D2 | PurchasePaymentAllocation; supplier payment can be allocated across one or more POs | USER-SELECTED | সাপ্লায়ার পেমেন্ট এক বা একাধিক PO-তে ভাগ করা যাবে। |
| D3 | Keep legacy-compatible PaymentHistory | USER-SELECTED | পুরনো PaymentHistory API/workflow থাকবে। |
| D4 | Auto-apply Customer Credit on sale creation and recordPayment; credit first, cash second | USER-SELECTED | বিক্রি তৈরি ও পেমেন্ট রেকর্ড—দুই জায়গায় ক্রেডিট আগে, তারপর নগদ। |
| D5 | Zero-cash settlement allowed when credit covers due; separate credit application event; no synthetic SalesOrderPayment cash row | USER-SELECTED | ক্রেডিটে পুরো বকেয়া মিটলে নগদ এন্ট্রি লাগবে না। |
| D6 | Exclude Purchase Return shipping cost | USER-SELECTED | ক্রয় রিটার্নে শিপিং খরচ ডিফল্টভাবে বাদ। |
| D7 | Proportional tax/discount allocation based on original order gross value | USER-SELECTED | ট্যাক্স/ডিসকাউন্ট মূল অর্ডারের gross value অনুপাতে ভাগ হবে। |
| D8 | Half-even rounding to 2 decimals; final adjustment on largest line | USER-SELECTED | half-even রাউন্ডিং, শেষ সামঞ্জস্য সবচেয়ে বড় লাইনে। |
| D9 | PostgreSQL NUMERIC + deterministic decimal/integer-minor-unit app math; no JS float money math | USER-SELECTED | ডাটাবেসে NUMERIC, অ্যাপে নির্ভুল হিসাব; JS float নয়। |
| D10 | FIFO credit consumption | USER-SELECTED | পুরনো ক্রেডিট আগে খরচ হবে। |
| D11 | Block entire cancellation if generated credit has been used | USER-SELECTED | ক্রেডিট ব্যবহার হয়ে গেলে পুরো ক্যানসেল ব্লক। |
| D12 | Additive PaymentHistory.updated_at migration + compatibility guard | USER-SELECTED | PaymentHistory.updated_at যোগ হবে, কিন্তু অনুমোদিত মাইগ্রেশনের পরে। |
| D13 | Cutover from implementation date; verified opening balances only | USER-SELECTED | পুরনো সব ডাটা অটো ব্যাকফিল নয়; যাচাইকৃত opening balance লাগবে। |
| D14 | Minimal Purchase Payment Allocation + Supplier Credit Application | USER-SELECTED | R-05 এ ন্যূনতম ক্রয় পেমেন্ট allocation ও সাপ্লায়ার ক্রেডিট প্রয়োগ থাকবে। |
| N5 | Prohibit reversal-of-reversal; use compensating transaction | USER-SELECTED | রিভার্সালকে আবার রিভার্স নয়; compensating transaction লাগবে। |
| N6 | DB transaction locks + non-negative projection checks + reconciliation | USER-SELECTED | লক, নন-নেগেটিভ চেক, reconciliation দিয়ে ক্রেডিট নিরাপত্তা। |
| N7 | Separate Credit Application event; no synthetic SalesOrderPayment cash row | USER-SELECTED | ক্রেডিট প্রয়োগ আলাদা ইভেন্ট; ভুয়া cash row নয়। |
| N8 | Block automated reversal after external settlement; manual compensating workflow | USER-SELECTED | বাইরের সেটেলমেন্টের পরে অটো রিভার্সাল ব্লক। |

---

## 3. AD-03 — Ledger Direction Convention

### Exact Decision Question

**How should amounts and directions be represented in the Single-sided Financial Ledger?**  
**(Single-sided Financial Ledger-এ টাকার পরিমাণ ও দিক কীভাবে দেখানো হবে?)**

> **Evidence note:** AD-03 original question/options were **not found in repository report files**. Options below are prepared for approval decision; no option is approved.

### Options

| Option | Description | Simple Bangla |
|---|---|---|
| **A** | Positive amount + explicit direction: `INCREASE` / `DECREASE` | পরিমাণ সবসময় ধনাত্মক থাকবে; আলাদা ফিল্ড বলবে বাড়ছে না কমছে। |
| **B** | Signed amount: positive / negative values | একই সংখ্যায় `+` বা `-` দিয়ে বাড়া/কমা বোঝানো হবে। |
| **C** | Accounting labels: `DEBIT` / `CREDIT` | হিসাববিজ্ঞানের ডেবিট/ক্রেডিট লেবেল ব্যবহার হবে। |

### Comparison (N2 Single-sided preserved — no debit/credit balancing assumed)

| Topic | Option A: INCREASE/DECREASE | Option B: Signed +/- | Option C: DEBIT/CREDIT |
|---|---|---|---|
| Customer Credit increases/decreases | Grant = INCREASE; application/reversal = DECREASE | Grant = +; application = - | Depends on normal-balance convention; easy to confuse in single-sided |
| Supplier Credit increases/decreases | Grant = INCREASE; application/reversal = DECREASE | + / - | Convention-dependent |
| Customer Receivable/Due changes | Cash received/credit applied/due reduction = DECREASE; reversal = INCREASE | - / + | Convention-dependent |
| Supplier Payable/Due changes | Cash paid/credit applied/due reduction = DECREASE; reversal = INCREASE | - / + | Convention-dependent |
| Cash/Bank changes | Cash received = INCREASE; cash paid = DECREASE | + / - | Convention-dependent |
| Return and Reversal entries | Original direction per mapping; reversal uses opposite direction, never delete | Opposite sign | Opposite debit/credit by convention |
| Reporting/reconciliation impact | Clear filters by direction; easy for non-accountants | Compact but sign errors harder to spot | Familiar to accountants, risky for single-sided app logic |
| Database validation requirements | `amount > 0`, direction enum CHECK, account/direction mapping validation | amount != 0; sign semantics need careful rules | debit/credit enum; normal-balance mapping required |
| API/UI impact | Easy labels ("Increased/Decreased") | Needs sign formatting | Needs accounting explanation in UI |
| Risk of wrong-direction posting | Lower if mapping registry enforced | Medium-high (sign confusion) | High in single-sided context without balanced pairs |

### Provisional Recommendation (NOT APPROVED)

**Recommended:** **Option A — INCREASE/DECREASE**.  
**Reason (কারণ):** N2 single-sided লেজারে DEBIT/CREDIT ব্যালেন্সিং নেই, তাই INCREASE/DECREASE সাধারণ ব্যবসায়িক ব্যবহারকারী ও ডেভেলপারদের জন্য কম বিভ্রান্তিকর। `amount > 0` + explicit direction + mapping registry enforcement ভুল দিকের এন্ট্রি কমায়।  
**Status:** **NOT APPROVED — WAITING FOR USER DECISION**.

---

## 4. AD-04 — Reconciliation Control

### Exact Decision Question

**How should the system detect discrepancies between Financial Ledger and business projections?**  
**(Financial Ledger এবং ব্যবসায়িক projection-এর মধ্যে অমিল কীভাবে ধরা হবে?)**

> **Evidence note:** AD-04 original question/options were **not found in repository report files**. Options below are prepared for approval decision; no option is approved.

### Options

| Option | Description | Simple Bangla |
|---|---|---|
| **A** | Read-only reconciliation report. Detect discrepancies, report them, and require separately approved correction. | শুধু রিপোর্ট দেখাবে; ভুল নিজে ঠিক করবে না। |
| **B** | Automatic reconciliation that also modifies incorrect projections. | অমিল পেলে সিস্টেম নিজে projection ঠিক করবে। |
| **C** | Read-only report plus an explicitly authorized manual correction workflow. | রিপোর্ট দেখাবে, তারপর অনুমোদিত মানুষ/manual workflow দিয়ে ঠিক করবে। |

### Comparison

| Topic | Option A: Read-only report | Option B: Auto-correct | Option C: Read-only + authorized manual correction |
|---|---|---|---|
| Simple Bangla meaning | অমিল ধরা, ঠিক না করা | অমিল ধরা ও নিজে ঠিক করা | অমিল ধরা, অনুমোদিতভাবে ম্যানুয়াল ঠিক করা |
| Customer outstanding balance | Compare ledger vs projection; report delta | May overwrite projection | Report + approved compensating/correction workflow |
| Customer credit balance | Report mismatch/negative | Auto-adjust risky | Report + authorized correction |
| Supplier outstanding balance | Report mismatch | Auto-adjust risky | Report + authorized correction |
| Supplier credit balance | Report mismatch/negative | Auto-adjust risky | Report + authorized correction |
| PurchaseOrder paid/due projections | Report mismatch | May hide root cause | Report + approved correction |
| SalesOrder paid/due projections | Report mismatch | May hide root cause | Report + approved correction |
| Ledger-to-projection comparison | Core function | Core function | Core function |
| Negative balance detection | Alert/report | May auto-adjust dangerously | Alert/report + controlled action |
| Duplicate/missing event detection | Report | Dangerous to auto-fix | Report + investigation |
| Orphan ledger line detection | Report | Dangerous to auto-fix | Report + investigation |
| Audit trail | Strong | Weak if auto changes | Strong if manual workflow audited |
| Concurrency/transaction-lock requirements | Read-only reports need careful snapshot/isolation | Auto-correct needs strong locks; high risk | Correction workflow needs locks/approval |
| Operational risk of automatic correction | Low | **High** — wrong auto-fix can corrupt financial truth | Medium-low if approval controlled |

### Important Technical Note

- **Ordinary PostgreSQL CHECK constraints cannot enforce cross-row SUM invariants.** CHECK only validates the current row. (Bangla: CHECK শুধু একটি row দেখে; অনেক row-এর মোট হিসাব ধরে রাখতে পারে না।)
- **Transaction locks** prevent concurrent write races during posting/application. (Bangla: একসাথে দুইটি লেনদেন একই ক্রেডিট খরচ না করে তার জন্য lock দরকার।)
- **Reconciliation** is a separate read-only detection control. (Bangla: reconciliation হলো পরে মিলিয়ে দেখা; এটা lock-এর বিকল্প নয়।)

### Provisional Recommendation (NOT APPROVED)

**Recommended:** **Option C — Read-only report plus explicitly authorized manual correction workflow**.  
**Reason:** Financial data auto-correct করা বিপজ্জনক; কিন্তু শুধু রিপোর্ট রেখে সংশোধনের অনুমোদিত পথ না রাখলেও অপারেশন থেমে যেতে পারে। Option C নিরাপত্তা ও অপারেশনাল নিয়ন্ত্রণের মধ্যে ভারসাম্য দেয়।  
**Status:** **NOT APPROVED — WAITING FOR USER DECISION**.

---

## 5. N9-FINAL — Final Account Mapping Matrix

> **N2 Single-sided Ledger preserved.** No forced double-entry balancing. No silent balancing lines. No invented mappings. Unresolved items marked clearly.

### A. Customer Events

| Event Type | Party | Account | Direction | Amount Basis | Due Projection Effect | Credit Projection Effect | Source Document/Reference | Idempotency Requirement | Reversal/Cancellation Rule | Approval Status |
|---|---|---|---|---|---|---|---|---|---|---|
| Sales Return Posting — Due Reduction | Customer | `CUSTOMER_RECEIVABLE` | DECREASE | `min(return_net, sales_due_remaining)` | Decrease SO due / customer receivable | None | SalesReturn, SalesOrder | Event+line idempotency (N4) | Reversal line INCREASE on approved cancel/reversal; block if credit used (D11) | **Provisional** |
| Sales Return Posting — Credit Grant | Customer | `CUSTOMER_CREDIT` | INCREASE | `max(return_net - due_reduction, 0)` | None | Increase customer available credit | SalesReturn, SalesOrder | N4 | Reversal line DECREASE; block cancel if credit used (D11) | **Provisional** |
| Customer Credit Application | Customer | `CUSTOMER_CREDIT` | DECREASE | `min(available_customer_credit, so_due_remaining)` per D10 FIFO | — | Decrease customer credit | SalesOrder/payment event, credit grant refs | N4; unique application event key | Compensating event only if approved (N5/N8) | **User-selected effect Q1 / mapping PROVISIONAL** |
| Customer Credit Application — Companion | Customer | `CUSTOMER_RECEIVABLE` | DECREASE | same applied amount (Q1) | Decrease customer receivable/SO due | — | Same event | Same event/line idempotency | Same compensating rules | **User-selected Q1 / N9-final NOT APPROVED** |
| Customer Cash Received | Customer | `CASH-DEFAULT` or `BANK-DEFAULT` (Q6) | INCREASE | `cash_amount` | — | — | SalesOrderPayment/receipt ref | N4 | Compensating/reversal per approved policy | **User-selected Q3,Q6 / PROVISIONAL** |
| Customer Cash Received — Companion | Customer | `CUSTOMER_RECEIVABLE` | DECREASE | `cash_amount` (Q3) | Decrease customer receivable/SO due | — | Same event | N4 | Compensating/reversal per approved policy | **User-selected Q3 / PROVISIONAL** |
| Sales Return Cancellation/Reversal | Customer | Affected original accounts | Opposite of original | Original line amounts | Restore due projection if original reduced it | Restore/reduce credit projection per original; block if used | SalesReturn cancel event | N4; unique cancel event | N5: no reversal-of-reversal; N8/Q7 external settlement blocks automated reversal | **Provisional** |

### B. Supplier Events

| Event Type | Party | Account | Direction | Amount Basis | Due Projection Effect | Credit Projection Effect | Source Document/Reference | Idempotency Requirement | Reversal/Cancellation Rule | Approval Status |
|---|---|---|---|---|---|---|---|---|---|---|
| Purchase Return Posting — Due Reduction | Supplier | `SUPPLIER_PAYABLE` | DECREASE | `min(return_net, po_due_remaining)` | Decrease PO due / supplier payable | None | PurchaseReturn, PO/GRN | N4 | Reversal INCREASE; D11 block if credit used | **Provisional** |
| Purchase Return Posting — Credit Grant | Supplier | `SUPPLIER_CREDIT` | INCREASE | `max(return_net - due_reduction, 0)` | None | Increase supplier available credit | PurchaseReturn, PO/GRN | N4 | Reversal DECREASE; D11 block if credit used | **Provisional** |
| Supplier Credit Application | Supplier | `SUPPLIER_CREDIT` | DECREASE | `min(available_supplier_credit, eligible_payable_due)` per D10 FIFO | — | Decrease supplier credit | PurchasePaymentAllocation/PO/payment event | N4 | Compensating only (N5/N8) | **User-selected Q2 / PROVISIONAL** |
| Supplier Credit Application — Companion | Supplier | `SUPPLIER_PAYABLE` | DECREASE | same applied amount (Q2) | Decrease supplier payable/PO due | — | Same event | N4 | Compensating only | **User-selected Q2 / PROVISIONAL** |
| Supplier Cash Paid | Supplier | `CASH-DEFAULT` or `BANK-DEFAULT` (Q6) | DECREASE | `cash_amount` | — | — | PaymentHistory/PO payment ref | N4 | Compensating/reversal per approved policy | **User-selected Q4,Q6 / PROVISIONAL** |
| Supplier Cash Paid — Companion | Supplier | `SUPPLIER_PAYABLE` | DECREASE | `cash_amount` (Q4) | Decrease supplier payable/PO due | — | Same event | N4 | Compensating/reversal per approved policy | **User-selected Q4 / PROVISIONAL** |
| Purchase Return Cancellation/Reversal | Supplier | Affected original accounts | Opposite of original | Original line amounts | Restore payable projection | Restore/reduce credit projection; block if used | PurchaseReturn cancel event | N4 | N5/N8/D11 apply | **Provisional** |

### C. Payment and System Accounts

| Account | Purpose | Direction Meaning | Status | Notes |
|---|---|---|---|---|
| `CASH-DEFAULT` | Default cash account | INCREASE = cash in; DECREASE = cash out | **User-selected AD-01,Q6** | Q6 final confirmation pending. |
| `BANK-DEFAULT` | Default bank/card/transfer account | INCREASE = money in; DECREASE = money out | **User-selected AD-01,Q6** | Q6 final confirmation pending. |
| `CLEARING-RETURNS` | Necessary return clearing only (if required by approved mapping) | Per approved mapping only | **User-selected Q5 / PROVISIONAL necessity** | Not mandatory for every event. |
| `CLEARING-CREDIT` | Necessary credit clearing only (if required by approved mapping) | Per approved mapping only | **User-selected Q5 / PROVISIONAL necessity** | Not mandatory for every event. |

### D. External Settlement

| Event Type | Party | Account | Direction | Amount Basis | Due/Credit Projection Effect | Source/Reference | Idempotency | Rule | Approval Status |
|---|---|---|---|---|---|---|---|---|---|
| External Settlement Detected | Any | N/A (control event) | N/A | External settled amount | No automated projection reversal | External evidence ref | N/A | Block automated reversal | **User-selected Q7,N8** |
| Manual Compensating Transaction | Supplier/Customer/System | Per approved compensating template | Per approved template | Approved compensating amount | Per approved template; audited | Original event + audit approval ref | N4 | N5: compensating, no reversal-of-reversal | **PROVISIONAL / UNRESOLVED template** |

---

## 6. Unresolved Mapping Questions

| # | Question | Why Unresolved | Impact |
|---|---|---|---|
| U1 | AD-03 exact original question/options in repo record? | Not found in repository report files. | Cannot formally close AD-03 from repo evidence. |
| U2 | AD-04 exact original question/options in repo record? | Not found in repository report files. | Cannot formally close AD-04 from repo evidence. |
| U3 | Final N9 mapping approval? | N9 selected as provisional; final matrix not formally approved. | No implementation-safe posting templates. |
| U4 | Are `CLEARING-RETURNS`/`CLEARING-CREDIT` required for any specific event under N2 single-sided? | Q5 allows only necessary clearing accounts, but necessity-by-event not approved. | May over/under-model events. |
| U5 | Exact line-role template per event (line_key naming, required/optional lines)? | Not formally approved. | Idempotency/reconciliation ambiguity. |
| U6 | External settlement compensating template details? | Q7/N8/N5 selected, but exact account/direction template not approved. | Manual workflow cannot be automated safely. |
| U7 | Q6 final business confirmation for all payment methods? | Q6 selected with "final confirmation pending". | Payment method mapping gaps. |
| U8 | Purchase payment allocation event lines when cash+credit both used? | D2/D14/Q2/Q4 selected; exact event composition not approved. | Purchase posting ambiguity. |

---

## 7. Credit and Reversal Safety Rules

| Rule | Decision | Status | Simple Bangla |
|---|---|---|---|
| Single-sided ledger | N2 Option B | USER-SELECTED | Double-entry বাধ্যতামূলক নয়। |
| No forced balancing lines | — | **Required by N2** | জোর করে balancing line যোগ করা যাবে না। |
| Credit before cash | D4: credit first, cash second | USER-SELECTED | আগে ক্রেডিট, পরে নগদ। |
| No synthetic cash row | D5/N7 | USER-SELECTED | ক্রেডিট প্রয়োগকে ভুয়া cash payment বানানো যাবে না। |
| FIFO consumption | D10 | USER-SELECTED | পুরনো ক্রেডিট আগে খরচ। |
| Block cancel if credit used | D11 | USER-SELECTED | ক্রেডিট ব্যবহৃত হলে পুরো ক্যানসেল ব্লক। |
| No reversal-of-reversal | N5 | USER-SELECTED | রিভার্সাল আবার রিভার্স নয়। |
| External settlement block | Q7/N8 | USER-SELECTED | বাইরের সেটেলমেন্টে অটো রিভার্সাল নয়। |
| Credit safety controls | N6: locks + non-negative projection checks + reconciliation | USER-SELECTED | লক, নন-নেগেটিভ চেক, reconciliation। |
| Ordinary CHECK limitation | Cross-row SUM not enforceable by ordinary CHECK | **Confirmed fact** | CHECK এক row দেখে; মোট SUM নয়। |

---

## 8. Purchase Payment Allocation

| Item | Decision/Fact | Status |
|---|---|---|
| Allocation model | D2: `PurchasePaymentAllocation`, one supplier payment can allocate across one or more POs | USER-SELECTED |
| Scope | D14: minimal Purchase Payment Allocation + Supplier Credit Application in R-05 | USER-SELECTED |
| PaymentHistory role | D3: legacy-compatible supplier cash payment document preserved | USER-SELECTED |
| Supplier credit application effect | Q2: decreases Supplier Credit and Supplier Payable/Due | USER-SELECTED |
| Supplier cash paid effect | Q4: decreases Cash/Bank and Supplier Payable/Due | USER-SELECTED |
| Exact allocation behavior details | Partial/overpayment/prepayment/order/idempotency/concurrency template | **UNRESOLVED / PROVISIONAL** |

---

## 9. PaymentHistory Compatibility

| Item | Evidence | Status |
|---|---|---|
| PaymentHistory has no `updated_at` | `prisma/schema.prisma` L233-L244; `20240101_initial.sql` L197-L207 | **Confirmed fact** |
| `paymentService.update` writes `updated_at` | `services/database.service.ts` L3616,L3620 | **Confirmed fact** |
| Existing test observed mismatch | `tests/p0-14-financial-transaction-integrity.ts` L317-L318 | **Confirmed fact** |
| Fix decision | D12 Option A: additive migration + compatibility guard | USER-SELECTED, migration NOT approved/executed |
| Compatibility requirement | D3: preserve existing API/workflow | USER-SELECTED |

---

## 10. Prisma Schema Drift

| Item | Evidence | Status |
|---|---|---|
| `schema.prisma` model count | 24 models present | **Confirmed fact** |
| Missing from schema.prisma but present in migrations/services | SalesOrder, SalesOrderItem, SalesOrderPayment, PurchaseReturn, PurchaseReturnItem, SalesReturn, SalesReturnItem | **Confirmed drift** |
| Migrations present | `20261120_add_sales_orders.sql`, `20261121_p0_purchase_sales_returns.sql` | **Confirmed fact** |
| PaymentHistory.updated_at mismatch | Missing in schema/migration, used by service | **Confirmed fact** |
| Safe option | Manual SQL-first reconciliation / careful introspection on disposable DB copy; separate approval | **Provisional recommendation** |
| Unsafe option | `prisma migrate dev` / `db push` / generate from drifted state | **High risk — DO NOT USE NOW** |
| Authorization required | Separate schema reconciliation approval + separate migration authorization + separate implementation authorization | **Required** |

---

## 11. Dependency Matrix

| Item | Depends On | Blocks |
|---|---|---|
| AD-03 | Repo definition retrieval/record + formal approval | N9-final, posting validation |
| AD-04 | Repo definition retrieval/record + formal approval | Reconciliation policy/go-live controls |
| N9-final | AD-03, AD-04, Q1-Q7, N1-N6, D6-D9 | Implementation-safe mapping |
| D2 | D14, D3, N6 | Purchase allocation |
| D12 | Migration approval | PaymentHistory fix |
| Prisma reconciliation | Separate approval | Safe schema/migration work |
| Migration authorization | Schema reconciliation + N9-final/AD-03/AD-04 | Any DB schema change |
| Implementation authorization | All required approvals | Any R-05 implementation |

---

## 12. Risk Register

| Risk | Severity | Simple Bangla | Mitigation |
|---|---:|---|---|
| AD-03/AD-04 repo definition missing | High | AD-03/AD-04 এর আসল সংজ্ঞা রিপোতে নেই | Retrieve/record original definitions; formal approval. |
| N9-final unapproved | Critical | চূড়ান্ত ম্যাপিং অনুমোদিত নয় | Approve final mapping matrix before implementation. |
| Wrong companion effect/direction | Critical | টাকা বাড়া/কমা ভুল হলে হিসাব ভুল হবে | AD-03 + N9-final + AD-04 + tests. |
| Credit over-application | Critical | একই ক্রেডিট দুইবার খরচ হতে পারে | N6 locks + projection guard + idempotency. |
| Prisma drift destructive migration | Critical | ভুল migrate/schema generate বিপজ্জনক | No Prisma generate/migrate/db push. |
| Auto-correct financial data | High | সিস্টেম নিজে ভুলভাবে ব্যালেন্স ঠিক করতে পারে | AD-04 Option C/A style read-only control. |
| Historical auto-backfill | High | পুরনো ভুল ডাটা authoritative হয়ে যেতে পারে | D13 cutover only. |

---

## 13. Final Approval Table

| Decision | Exact Decision Question | Options | Provisional Recommendation | Business Impact | Technical Impact | Risks | Dependencies | If Deferred | Explicit Approval Field |
|---|---|---|---|---|---|---|---|---|---|
| **AD-03** | How should amounts and directions be represented in the Single-sided Financial Ledger? | A) INCREASE/DECREASE positive amount; B) Signed +/-; C) DEBIT/CREDIT | Option A (NOT APPROVED) | Clear financial meaning for staff/reports | Direction enum, validation, mapping registry | Wrong-direction posting | N2,N9-final,AD-04 | Mapping/posting remains ambiguous; implementation blocked | **NOT APPROVED — WAITING FOR USER DECISION** |
| **AD-04** | How should the system detect discrepancies between Financial Ledger and business projections? | A) Read-only report; B) Auto-correct projections; C) Read-only report + authorized manual correction workflow | Option C (NOT APPROVED) | Detects mismatches safely; controls corrections | Reconciliation reports, alerts, audit workflow | Auto-correct corruption or unmanaged drift | N6,N9-final,AD-03 | Financial drift may go undetected/uncontrolled; implementation blocked | **NOT APPROVED — WAITING FOR USER DECISION** |
| **N9-final** | Approve final account mapping for single-sided ledger events, including companion effects and reversal templates? | A) Approve final mapping matrix before implementation; B) Keep provisional/defer final mapping | Option A (NOT APPROVED) | Ensures receivable/payable/credit/cash move correctly | Posting templates, idempotency keys, reconciliation rules, tests | Wrong postings, audit failure, blocked implementation | AD-03,AD-04,Q1-Q7,D2-D14,N5-N8 | No implementation-safe posting; R-05 remains NO-GO | **NOT APPROVED — WAITING FOR USER DECISION** |

---

## 14. Exact Next Actions

1. **Record AD-03 original definition** in repo decision record (currently missing from repo reports), then obtain formal AD-03 decision.
2. **Record AD-04 original definition** in repo decision record (currently missing from repo reports), then obtain formal AD-04 decision.
3. **Review and formally approve N9-final mapping matrix** (Section 5), resolving U3-U8.
4. **Confirm Q6 payment method mapping scope** for any non-cash/bank-transfer/card methods.
5. **Approve separate Prisma schema drift reconciliation task** (read-only plan already identified; no Prisma generate/migrate/db push).
6. **Approve D12 additive migration design** separately (no execution now).
7. **After approvals:** issue separate schema reconciliation authorization, migration authorization, and implementation authorization.

**STOP CONDITION:** This document is approval preparation only. No implementation. No migration. No schema change. No database write. Wait for user decisions.