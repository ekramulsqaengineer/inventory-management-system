# R-05 Consolidated Final Account Mapping & Purchase Payment Allocation Approval Matrix

**Project:** `D:\OpneAISoftandWeb\InventoryManagementSystem\app`  
**Date:** 2026-11-23  
**Mode:** STRICT READ-ONLY — Business and technical approval preparation only. No implementation. No migration. No schema change. No DB write.

> **Simple Bangla:** এই ডকুমেন্টে R-05 এর সব নির্বাচিত সিদ্ধান্ত, ৩৬টি পুরনো ম্যাপিং, AD-03/AD-04, UQ3-UQ10, এবং Purchase Payment Allocation/Customer Credit/Reversal টেমপ্লেট একসাথে সাজানো হয়েছে। যেখানে হিসাবের দিক/অ্যাকাউন্ট/নিয়ম এখনো নিশ্চিত নয়, সেখানে **UNRESOLVED — USER APPROVAL REQUIRED** লেখা আছে। এটি শুধু অনুমোদনের প্রস্তুতি; কোনো কোড/ডাটাবেস পরিবর্তন করা হয়নি।

---

## 1. Executive Summary

| Item | Status | Simple Bangla |
|---|---|---|
| D1 | FORMALLY BUSINESS-APPROVED (limited: business model only) | শুধু ব্যবসায়িক মডেল অনুমোদিত; বাস্তবায়ন নয় |
| N1-N8, N9(provisional), AD-01, AD-02, AD-03, AD-04, Q1-Q7, D2-D14, UQ3-UQ10 | USER-SELECTED | ব্যবহারকারী নির্বাচন করেছেন; ফর্মাল অনুমোদন/বাস্তবায়ন নয় |
| N9-final | NOT APPROVED | চূড়ান্ত ম্যাপিং অনুমোদন বাকি |
| Original mappings | 36 reviewed (C1-C8, S1-S8, P1-P9, SC1-SC7, 4 system accounts) | ৩৬টি পুরনো ম্যাপিং পর্যালোচনা করা হয়েছে |
| Newly prepared templates | 12 | PPA-01..05 (5), Customer credit 4, Reversal/compensating 3 |
| Implementation/Migration/Schema authorization | NOT APPROVED | কোনো বাস্তবায়ন/মাইগ্রেশন অনুমোদিত নয় |

**Key consolidations:** AD-03 fixes INCREASE/DECREASE positive amount; AD-04 fixes read-only reconciliation + authorized manual correction; UQ4 omits zero-amount lines; UQ5 makes combined cash+credit one FinancialTransaction with separate lines; UQ6 sets multi-PO cash allocation structure but companion account/direction remains unresolved; UQ7 requires compensating template with mandatory audit metadata; UQ9 requires atomic ledger+projection update.

---

## 2. Source Documents Reviewed

| Document | Reviewed | Notes |
|---|---|---|
| `docs/audits/r05-n9-final-account-mapping-approval-matrix.md` | Yes | Primary source for original 36 mappings, UQ1-UQ10, GO/NO-GO. |
| `docs/audits/r05-final-accounting-decisions-approval-sheet.md` | Yes | AD-03/AD-04 options, decision register, dependencies. |
| `docs/audits/r05-updated-decision-register-and-blockers.md` | Yes | User-selected decisions, blockers, Prisma drift, PaymentHistory mismatch. |
| `docs/audits/purchase-sales-return-business-logic-audit.md` | Previously reviewed/read-only evidence | R-05 baseline audit; not modified. |
| `prisma/schema.prisma` | Read-only evidence (prior inspection) | 24 models; Sales/Return models missing; PaymentHistory has no `updated_at`. |
| `prisma/migrations/20261120_add_sales_orders.sql` | Read-only evidence | SalesOrder/SalesOrderItem/SalesOrderPayment exist. |
| `prisma/migrations/20261121_p0_purchase_sales_returns.sql` | Read-only evidence | PurchaseReturn/SalesReturn tables exist. |

**Not overwritten:** All previous reports preserved. This is a new file.

---

## 3. Complete Decision Register

### 3.1 Governance Status Legend

| Status | Meaning (Bangla) |
|---|---|
| FORMALLY BUSINESS-APPROVED (limited) | সীমিতভাবে আনুষ্ঠানিক ব্যবসায়িক অনুমোদন; বাস্তবায়ন অনুমোদন নয় |
| USER-SELECTED | ব্যবহারকারী নির্বাচন করেছেন; ফর্মাল অনুমোদন/বাস্তবায়ন নয় |
| PROVISIONAL | খসড়া/অস্থায়ী; চূড়ান্ত অনুমোদন দরকার |
| UNRESOLVED | অমীমাংসিত; ব্যবহারকারীর অনুমোদন দরকার |
| NOT APPROVED | অনুমোদিত নয় |

### 3.2 Decision Register

| ID | Decision | Selected Option | Status | Simple Bangla |
|---|---|---|---|---|
| D1 | Business model | Business model approval only | FORMALLY BUSINESS-APPROVED (limited) | শুধু ব্যবসায়িক মডেল |
| N1 | FinancialAccount | A: Lightweight FinancialAccount | USER-SELECTED | হালকা অ্যাকাউন্ট মডেল |
| N2 | Ledger style | B: Single-sided Ledger | USER-SELECTED | একপাক্ষিক লেজার |
| N3 | Event granularity | A: Header + multiple lines | USER-SELECTED | হেডার + একাধিক লাইন |
| N4 | Idempotency | A: Event+line idempotency | USER-SELECTED | ডুপ্লিকেট রোধ |
| N5 | Reversal-of-reversal | A: Prohibit; compensating tx | USER-SELECTED | রিভার্সাল আবার রিভার্স নয় |
| N6 | Credit safety | A: Locks + non-negative projection checks + reconciliation | USER-SELECTED | লক, নন-নেগেটিভ চেক |
| N7 | Credit application representation | A: Separate event; no synthetic SalesOrderPayment cash row | USER-SELECTED | ভুয়া cash row নয় |
| N8 | External settlement reversal | A: Block automated reversal; manual compensating workflow | USER-SELECTED | অটো রিভার্সাল ব্লক |
| N9 | Mapping | A: Provisional now; final approval required | USER-SELECTED / PROVISIONAL | N9-final বাকি |
| AD-01 | System accounts | A: Minimal Cash/Bank/Clearing | USER-SELECTED | ন্যূনতম সিস্টেম অ্যাকাউন্ট |
| AD-02 | Currency | A: BDT-only initial scope; retain currency field | USER-SELECTED | শুধু BDT |
| AD-03 | Direction convention | A: Positive amount + INCREASE/DECREASE | USER-SELECTED | ধনাত্মক পরিমাণ + দিক |
| AD-04 | Reconciliation control | C: Read-only report + authorized manual correction workflow; never auto-correct | USER-SELECTED | অটো ফিক্স নয় |
| Q1 | Customer credit application effect | A: decreases Customer Credit and Customer Receivable/Due | USER-SELECTED | ক্রেডিট ও পাওনা কমে |
| Q2 | Supplier credit application effect | A: decreases Supplier Credit and Supplier Payable/Due | USER-SELECTED | ক্রেডিট ও দেনা কমে |
| Q3 | Customer cash received effect | A: increases Cash/Bank and decreases Customer Receivable | USER-SELECTED | Cash বাড়ে, পাওনা কমে |
| Q4 | Supplier cash paid effect | A: decreases Cash/Bank and decreases Supplier Payable | USER-SELECTED | Cash কমে, দেনা কমে |
| Q5 | Clearing accounts | A: Only necessary Return/Credit clearing accounts | USER-SELECTED | শুধু প্রয়োজনীয় clearing |
| Q6 | Payment method mapping | A: Cash->CASH-DEFAULT; Bank Transfer/Card->BANK-DEFAULT; other/new separate approval | USER-SELECTED (final confirmation pending) | ডিফল্ট ম্যাপিং |
| Q7 | External settlement | A: Block automated reversal; manual compensating workflow | USER-SELECTED | ম্যানুয়াল compensating |
| D2 | Purchase payment allocation | A: PurchasePaymentAllocation, across one or more POs | USER-SELECTED | PO allocation |
| D3 | PaymentHistory | A: Preserve legacy-compatible PaymentHistory | USER-SELECTED | পুরনো API থাকবে |
| D4 | Customer credit auto-apply | A: Sale creation + recordPayment; credit first, cash second | USER-SELECTED | ক্রেডিট আগে |
| D5 | Zero-cash settlement | A: Allowed when credit covers due; separate credit event; no synthetic cash row | USER-SELECTED | ভুয়া cash row নয় |
| D6 | Purchase return shipping | A: Exclude shipping cost | USER-SELECTED | শিপিং বাদ |
| D7 | Tax/discount allocation | A: Proportional by original order gross value | USER-SELECTED | gross value অনুপাতে |
| D8 | Rounding | A: Half-even 2dp; final adjustment on largest return line | USER-SELECTED | half-even |
| D9 | Money precision | A: PostgreSQL NUMERIC + deterministic decimal/integer-minor-unit app math; no JS float | USER-SELECTED | NUMERIC |
| D10 | Credit consumption | A: FIFO by party/currency | USER-SELECTED | FIFO |
| D11 | Cancel if credit used | A: Block entire cancellation; manual compensating workflow | USER-SELECTED | পুরো ক্যানসেল ব্লক |
| D12 | PaymentHistory.updated_at | A: Additive migration + compatibility guard | USER-SELECTED | migration অনুমোদন বাকি |
| D13 | Historical cutover | A: Cutover from implementation date; verified opening balances only | USER-SELECTED | অটো ব্যাকফিল নয় |
| D14 | Purchase scope | A: Minimal Purchase Payment Allocation + Supplier Credit Application | USER-SELECTED | ন্যূনতম ক্রয় স্কোপ |
| UQ3 | Clearing necessity | A: Not mandatory for every event; prefer direct posting; use only when specific approved template requires | USER-SELECTED | direct posting অগ্রাধিকার |
| UQ4 | Zero-amount lines | A: Do not create zero-amount Ledger Lines; store only positive-amount lines | USER-SELECTED | শূন্য লাইনের নয় |
| UQ5 | Combined cash+credit | A: One FinancialTransaction; cash and credit separate Ledger Lines; event+line idempotency preserved | USER-SELECTED | এক tx, আলাদা লাইন |
| UQ6 | Multi-PO cash allocation | A: One Cash Account Ledger Line for total cash; each PO separate Payable Companion Line; exact companion Account/Direction still require explicit template approval | USER-SELECTED / PARTIALLY UNRESOLVED | companion দিক/অ্যাকাউন্ট বাকি |
| UQ7 | External settlement compensating | A: Separate Compensating Transaction Template; mandatory audit metadata (actor, reason, evidence_ref, original_event_ref, approval_ref); automated reversal blocked | USER-SELECTED / TEMPLATE UNRESOLVED | টেমপ্লেট বাকি |
| UQ8 | Payment methods | A: Cash->CASH-DEFAULT; Bank Transfer->BANK-DEFAULT; Card->BANK-DEFAULT; other/new separate business approval | USER-SELECTED | অন্যান্য পদ্ধতি আলাদা অনুমোদন |
| UQ9 | Atomic projection updates | A: Ledger Event, Credit Application, and related Order Projection updates in one DB transaction; any failure rolls back all; paid/due/payment_status updated atomically | USER-SELECTED | এক tx-এ সব |
| UQ10 | PPA detailed templates | A: Before implementation, create separate detailed PPA templates covering 5 scenarios and required rules | USER-SELECTED | এই রিপোর্টে খসড়া প্রস্তুত |

---

## 4. Original 36 Mapping Consolidation

### 4.1 Consolidation Summary

| Group | IDs | Count | Supported by selected decisions | Provisional | Unresolved |
|---|---|---:|---:|---:|---:|
| Customer Events | C1-C8 | 8 | 4 | 3 | 1 |
| Supplier Events | S1-S8 | 8 | 4 | 3 | 1 |
| Purchase Payment Allocation | P1-P9 | 9 | 5 | 1 | 3 |
| Sales Credit Application | SC1-SC7 | 7 | 6 | 0 | 1 |
| System Accounts | SYS-1..SYS-4 | 4 | 2 | 2 | 0 |
| **Total** | | **36** | **21** | **9** | **6** |

> **Classification rule:** "Supported by selected decisions" means core decision basis exists (e.g., Q1-Q4, D2, D4, D5, D10, AD-03, UQ5/UQ6/UQ9). It does **not** mean formally approved or implementation-ready. "Provisional" = template/line-role details pending. "Unresolved" = account/direction/template materially undefined.

### 4.2 Consolidated Mapping Table

| Mapping ID | Event Name | Source Document | Party Type | FinancialAccount | Account Kind | Direction | Amount Calculation Basis | Due Projection Effect | Credit Projection Effect | Order Paid/Due/Status Effect | Idempotency Requirements | Reversal/Cancellation Behavior | Decision Status | Remaining Approval Requirement | Consolidation Note |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| C1 | Sales Return Posting — Due Reduction | SalesReturn + SalesOrder | Customer | `CUSTOMER_RECEIVABLE` | Receivable | DECREASE | `min(return_net, sales_due_remaining)`; D6-D9; UQ4 omit zero line | Decrease customer receivable | None | Decrease SO due; paid unchanged; status recalculated | N4 event+line keys | Opposite INCREASE on approved reversal; D11 block if credit used; N5 no reversal-of-reversal | PROVISIONAL | N9-final line template; status rule | UQ4 applied: no zero-amount line. |
| C2 | Sales Return Posting — Credit Grant | SalesReturn + SalesOrder | Customer | `CUSTOMER_CREDIT` | Credit | INCREASE | `max(return_net - due_reduction, 0)`; UQ4 | None | Increase customer credit | None | N4 | Opposite DECREASE; D11 block if used | PROVISIONAL | N9-final line template | UQ4 applied. |
| C3 | Customer Credit Application | SalesOrder create / recordPayment | Customer | `CUSTOMER_CREDIT` | Credit | DECREASE | `min(available_customer_credit, so_due_remaining)`; FIFO D10 | — | Decrease customer credit | — | N4 unique application event+line keys | Compensating tx per N5/N8; no reversal-of-reversal | USER-SELECTED basis; PROVISIONAL template | N9-final line template | Q1,D4,D5,D10,N7,UQ5,UQ9. |
| C4 | Customer Credit Application — Companion | Same as C3 | Customer | `CUSTOMER_RECEIVABLE` | Receivable | DECREASE | Same applied amount (Q1) | Decrease customer receivable | — | Decrease SO due; status recalculated atomically (UQ9) | Same event N4 | Same as C3 | USER-SELECTED basis; PROVISIONAL template | N9-final line template | Q1,UQ9. |
| C5 | Customer Cash Received | SalesOrderPayment/receipt | Customer | `CASH-DEFAULT` or `BANK-DEFAULT` | Cash/Bank | INCREASE | `cash_amount > 0` | — | — | — (cash recorded) | N4 | Compensating/reversal per approved policy | USER-SELECTED basis; PROVISIONAL template | Q6 final confirmation; N9-final | Q3,Q6,UQ8. |
| C6 | Customer Cash Received — Companion | Same as C5 | Customer | `CUSTOMER_RECEIVABLE` | Receivable | DECREASE | Same cash amount (Q3) | Decrease customer receivable | — | Decrease SO due; increase SO paid; status recalculated atomically (UQ9) | Same event N4 | Same as C5 | USER-SELECTED basis; PROVISIONAL template | N9-final; status rule | Q3,UQ9. |
| C7 | Sales Return Cancellation/Reversal | SalesReturn cancel | Customer | Original affected accounts | Receivable/Credit | Opposite of original | Original posted line amounts; blocked if credit used (D11) | Restore due effect | Restore/reduce credit effect; blocked if used | Restore SO paid/due/status | N4 unique cancel event | N5 no reversal-of-reversal; N8/Q7 external settlement blocks automated reversal | PROVISIONAL | N9-final reversal template | UQ7 compensating metadata applies if compensating tx used. |
| C8 | Customer External Settlement / Compensating | External evidence + compensating tx | Customer | Per approved compensating template | UNRESOLVED | Per approved template | Approved compensating amount | Per approved template | Per approved template | Per approved template | N4 | N5 compensating only; audit approval required | UNRESOLVED — USER APPROVAL REQUIRED | Compensating template; account/direction approval | UQ7 metadata mandatory. |
| S1 | Purchase Return Posting — Due Reduction | PurchaseReturn + PO/GRN | Supplier | `SUPPLIER_PAYABLE` | Payable | DECREASE | `min(return_net, po_due_remaining)`; D6-D9; shipping excluded D6; UQ4 | Decrease supplier payable | None | Decrease PO due | N4 | Opposite INCREASE; D11 block; N5 | PROVISIONAL | N9-final; D2/D14 PO payable model | UQ4 applied. |
| S2 | Purchase Return Posting — Credit Grant | PurchaseReturn + PO/GRN | Supplier | `SUPPLIER_CREDIT` | Credit | INCREASE | `max(return_net - due_reduction, 0)`; UQ4 | None | Increase supplier credit | None | N4 | Opposite DECREASE; D11 block | PROVISIONAL | N9-final | UQ4 applied. |
| S3 | Supplier Credit Application | PurchasePaymentAllocation/payment event | Supplier | `SUPPLIER_CREDIT` | Credit | DECREASE | `min(available_supplier_credit, eligible_payable_due)`; FIFO D10 | — | Decrease supplier credit | — | N4 | Compensating only per N5/N8 | USER-SELECTED basis; PROVISIONAL template | N9-final; allocation template | Q2,D10,D14,UQ9. |
| S4 | Supplier Credit Application — Companion | Same as S3 | Supplier | `SUPPLIER_PAYABLE` | Payable | DECREASE | Same applied amount (Q2) | Decrease supplier payable | — | Decrease PO due; paid/status recalculated atomically (UQ9) | Same event N4 | Same as S3 | USER-SELECTED basis; PROVISIONAL template | N9-final; D2 allocation | Q2,UQ9. |
| S5 | Supplier Cash Paid | PaymentHistory/Purchase payment | Supplier | `CASH-DEFAULT` or `BANK-DEFAULT` | Cash/Bank | DECREASE | `cash_amount > 0` | — | — | — | N4 | Compensating/reversal per approved policy | USER-SELECTED basis; PROVISIONAL template | Q6 final confirmation; N9-final | Q4,Q6,UQ8. |
| S6 | Supplier Cash Paid — Companion | Same as S5 | Supplier | `SUPPLIER_PAYABLE` | Payable | DECREASE | Same cash amount (Q4) | Decrease supplier payable | — | Decrease PO due; increase PO paid; status recalculated atomically (UQ9) | Same event N4 | Same as S5 | USER-SELECTED basis; PROVISIONAL template | N9-final; D2 allocation | Q4,UQ9. |
| S7 | Purchase Return Cancellation/Reversal | PurchaseReturn cancel | Supplier | Original affected accounts | Payable/Credit | Opposite of original | Original posted line amounts; blocked if credit used | Restore payable effect | Restore/reduce credit effect; blocked if used | Restore PO paid/due/status | N4 unique cancel event | N5/N8/D11 apply | PROVISIONAL | N9-final reversal template | UQ7 metadata if compensating. |
| S8 | Supplier External Settlement / Compensating | External evidence + compensating tx | Supplier | Per approved compensating template | UNRESOLVED | Per approved template | Approved compensating amount | Per approved template | Per approved template | Per approved template | N4 | N5 compensating only; audit approval required | UNRESOLVED — USER APPROVAL REQUIRED | Compensating template; account/direction approval | UQ7 mandatory metadata. |
| P1 | Supplier cash payment allocated to one PO | PaymentHistory + PurchasePaymentAllocation | Supplier | `CASH-DEFAULT`/`BANK-DEFAULT` | Cash/Bank | DECREASE | Allocated cash amount > 0 | — | — | Target PO paid increases, due decreases | N4; allocation event+line keys | Compensating tx per approved policy | USER-SELECTED basis; PROVISIONAL template | PPA-01 approval | D2,D3,D14,Q4,Q6,UQ9. |
| P2 | Supplier cash payment allocated to one PO — Companion | Same | Supplier | `SUPPLIER_PAYABLE` | Payable | DECREASE | Same allocated amount | Supplier payable decreases | — | Target PO due decreases | Same event N4 | Same | USER-SELECTED basis; PROVISIONAL template | PPA-01 approval | Q4,D2. |
| P3 | Supplier cash payment allocated across multiple POs | PaymentHistory + multiple PurchasePaymentAllocation rows | Supplier | `CASH-DEFAULT`/`BANK-DEFAULT` | Cash/Bank | DECREASE | Total cash amount > 0 (single cash line per UQ6) | — | — | Each target PO paid/due updated by allocation amount | N4; parent+line idempotency | Compensating tx | USER-SELECTED basis; TEMPLATE UNRESOLVED | **UQ6 companion account/direction approval**; PPA-02 approval | UQ6 structure selected. |
| P4 | Multi-PO allocation — Payable companions | Same | Supplier | `SUPPLIER_PAYABLE` (PROVISIONAL — requires approval) | Payable (PROVISIONAL) | DECREASE (PROVISIONAL) | Per-PO allocated amount | Supplier payable decreases by total allocated | — | Each PO due decreases by allocation | Same event/line keys | Same | PROVISIONAL | **USER APPROVAL REQUIRED**: companion account kind/direction | UQ6 leaves companion unresolved. |
| P5 | Supplier Credit application to one PO | Credit application event + allocation | Supplier | `SUPPLIER_CREDIT` | Credit | DECREASE | `min(available_credit, po_due_remaining)`; FIFO D10 | — | Supplier credit decreases | — | N4 | Compensating tx | USER-SELECTED basis; PROVISIONAL template | PPA-03 approval | D14,Q2,D10,UQ9. |
| P6 | Supplier Credit application to one PO — Companion | Same | Supplier | `SUPPLIER_PAYABLE` | Payable | DECREASE | Same applied amount | Supplier payable decreases | — | PO due decreases | Same event N4 | Same | USER-SELECTED basis; PROVISIONAL template | PPA-03 approval | Q2. |
| P7 | Supplier Credit application across multiple POs | Credit application event + multiple allocations | Supplier | `SUPPLIER_CREDIT` | Credit | DECREASE | Total applied amount or per-line total (UQ6 analogous structure; template unresolved) | — | Supplier credit decreases by total | — | N4 | Compensating tx | USER-SELECTED basis; TEMPLATE UNRESOLVED | PPA-04 approval; line granularity | D14,D10. |
| P8 | Multi-PO credit — Payable companions | Same | Supplier | `SUPPLIER_PAYABLE` (PROVISIONAL) | Payable (PROVISIONAL) | DECREASE (PROVISIONAL) | Per-PO applied amount | Supplier payable decreases by total | — | Each PO due decreases | Same event | Same | PROVISIONAL | **USER APPROVAL REQUIRED**: companion account kind/direction | Analogous to P4. |
| P9 | Combined cash + credit allocation | Payment/allocation event | Supplier | `CASH-DEFAULT`/`BANK-DEFAULT` and `SUPPLIER_CREDIT` | Cash/Bank, Credit | DECREASE (both) | Cash portion + credit portion; total <= due | — | Supplier credit decreases by credit portion | PO paid increases by cash portion; PO due decreases by cash+credit | N4; composite event key (UQ5) | Compensating tx | USER-SELECTED basis; TEMPLATE UNRESOLVED | PPA-05 approval; companion account/direction | UQ5 one tx; UQ6 cash structure; companion unresolved. |
| SC1 | Auto-apply customer credit on sale creation | SalesOrder create | Customer | `CUSTOMER_CREDIT` | Credit | DECREASE | `min(available_customer_credit, so_due_at_creation)` before cash; FIFO D10 | — | Decrease customer credit | — | N4 | Compensating tx | USER-SELECTED basis; PROVISIONAL template | N9-final line template | D4,D10,UQ9. |
| SC2 | Auto-apply customer credit on sale creation — Companion | Same | Customer | `CUSTOMER_RECEIVABLE` | Receivable | DECREASE | Same applied amount (Q1) | Decrease customer receivable | — | Decrease SO due; status recalculated atomically | Same event N4 | Same | USER-SELECTED basis; PROVISIONAL template | N9-final | Q1,UQ9. |
| SC3 | Auto-apply customer credit on recordPayment | SalesOrder recordPayment | Customer | `CUSTOMER_CREDIT` | Credit | DECREASE | `min(available_customer_credit, so_due_remaining)` before cash; FIFO D10 | — | Decrease customer credit | — | N4 | Compensating tx | USER-SELECTED basis; PROVISIONAL template | N9-final | D4,D10,UQ9. |
| SC4 | Auto-apply customer credit on recordPayment — Companion | Same | Customer | `CUSTOMER_RECEIVABLE` | Receivable | DECREASE | Same applied amount (Q1) | Decrease customer receivable | — | Decrease SO due; status recalculated atomically | Same event N4 | Same | USER-SELECTED basis; PROVISIONAL template | N9-final | Q1,UQ9. |
| SC5 | Zero-cash settlement by credit | Sale create/recordPayment | Customer | `CUSTOMER_CREDIT` + `CUSTOMER_RECEIVABLE` | Credit/Receivable | DECREASE/DECREASE | Applied = due remaining; cash = 0; UQ4 no zero cash line | Decrease receivable to zero | Decrease credit by applied | SO due 0; status Paid/settled per approved rule | N4 | Compensating tx | USER-SELECTED basis; PROVISIONAL template | Status label approval | D5,Q1,N7,UQ4,UQ9. |
| SC6 | Cash portion after credit | Sale create/recordPayment | Customer | `CASH-DEFAULT`/`BANK-DEFAULT` | Cash/Bank | INCREASE | Cash amount after credit applied | — | — | SO paid increases by cash | Same event per UQ5 (PROVISIONAL template) | Compensating tx | USER-SELECTED basis; PROVISIONAL template | N9-final line template | D4,UQ5,UQ8. |
| SC7 | Cash portion after credit — Companion | Same | Customer | `CUSTOMER_RECEIVABLE` | Receivable | DECREASE | Same cash amount (Q3) | Decrease customer receivable | — | SO due decreases by cash | Same event per UQ5 | Same | USER-SELECTED basis; PROVISIONAL template | N9-final | Q3,UQ5,UQ9. |
| SYS-1 | CASH-DEFAULT system account | N/A (system account) | System | `CASH-DEFAULT` | Cash | INCREASE on receipt; DECREASE on payment | N/A | N/A | N/A | N/A | N/A | N/A | USER-SELECTED | Q6 final method confirmation | AD-01,Q6,UQ8. |
| SYS-2 | BANK-DEFAULT system account | N/A | System | `BANK-DEFAULT` | Bank | INCREASE on receipt; DECREASE on payment | N/A | N/A | N/A | N/A | N/A | N/A | USER-SELECTED | Q6 final confirmation | AD-01,Q6,UQ8. |
| SYS-3 | CLEARING-RETURNS system account | N/A | System | `CLEARING-RETURNS` | Clearing | UNRESOLVED (event-specific) | Only if specific approved template requires | UNRESOLVED | UNRESOLVED | UNRESOLVED | N/A | N/A | PROVISIONAL / OPTIONAL | **UNRESOLVED — USER APPROVAL REQUIRED** per event template | UQ3: not mandatory; direct posting preferred. |
| SYS-4 | CLEARING-CREDIT system account | N/A | System | `CLEARING-CREDIT` | Clearing | UNRESOLVED (event-specific) | Only if specific approved template requires | UNRESOLVED | UNRESOLVED | UNRESOLVED | N/A | N/A | PROVISIONAL / OPTIONAL | **UNRESOLVED — USER APPROVAL REQUIRED** per event template | UQ3: not mandatory. |

---

## 5. Customer Account Mapping

> **Simple Bangla:** কাস্টমার সংক্রান্ত লেনদেনে কোন অ্যাকাউন্ট বাড়বে/কমবে, Due ও Credit কীভাবে বদলাবে তা এখানে দেখানো হলো। AD-03 অনুযায়ী দিক শুধু INCREASE/DECREASE। UQ4 অনুযায়ী শূন্য-টাকার লাইন তৈরি হবে না।

| Mapping ID | Event | FinancialAccount | Direction | Amount Basis | Customer Due | Customer Credit | SO Paid/Due/Status | Status | Approval Needed |
|---|---|---|---|---|---|---|---|---|---|
| C1 | Sales Return Due Reduction | `CUSTOMER_RECEIVABLE` | DECREASE | `min(return_net, sales_due_remaining)` | Decrease | None | Due decreases; status recalculated | PROVISIONAL | N9-final template |
| C2 | Sales Return Credit Grant | `CUSTOMER_CREDIT` | INCREASE | `max(return_net-due_reduction,0)`; omit if 0 (UQ4) | None | Increase | None | PROVISIONAL | N9-final template |
| C3 | Customer Credit Application | `CUSTOMER_CREDIT` | DECREASE | `min(available_credit, so_due_remaining)`, FIFO D10 | — | Decrease | — | USER-SELECTED basis | N9-final template |
| C4 | Credit Application Companion | `CUSTOMER_RECEIVABLE` | DECREASE | Same as C3 (Q1) | Decrease | — | Due decreases atomically (UQ9) | USER-SELECTED basis | N9-final template |
| C5 | Customer Cash Received | `CASH-DEFAULT`/`BANK-DEFAULT` | INCREASE | cash_amount > 0 | — | — | — | USER-SELECTED basis | Q6 confirmation |
| C6 | Cash Received Companion | `CUSTOMER_RECEIVABLE` | DECREASE | Same cash amount (Q3) | Decrease | — | Paid increases, due decreases, status recalculated (UQ9) | USER-SELECTED basis | N9-final template |
| C7 | Sales Return Cancellation/Reversal | Original affected accounts | Opposite of original | Original amounts; blocked if credit used (D11) | Restore | Restore/blocked | Restore projections | PROVISIONAL | Reversal template |
| C8 | External Settlement/Compensating | Per approved template | Per approved template | Approved amount | Per template | Per template | Per template | **UNRESOLVED — USER APPROVAL REQUIRED** | Compensating template + account/direction |

---

## 6. Supplier Account Mapping

> **Simple Bangla:** সাপ্লায়ার সংক্রান্ত লেনদেনে Payable/Credit/Cash কীভাবে প্রভাবিত হবে তা এখানে। Purchase return shipping বাদ (D6)। UQ6 multi-PO cash allocation-এর companion account/direction এখনো চূড়ান্ত অনুমোদন বাকি।

| Mapping ID | Event | FinancialAccount | Direction | Amount Basis | Supplier Due | Supplier Credit | PO Paid/Due/Status | Status | Approval Needed |
|---|---|---|---|---|---|---|---|---|---|
| S1 | Purchase Return Due Reduction | `SUPPLIER_PAYABLE` | DECREASE | `min(return_net, po_due_remaining)`; D6-D9 | Decrease | None | PO due decreases | PROVISIONAL | N9-final template |
| S2 | Purchase Return Credit Grant | `SUPPLIER_CREDIT` | INCREASE | `max(return_net-due_reduction,0)`; UQ4 | None | Increase | None | PROVISIONAL | N9-final template |
| S3 | Supplier Credit Application | `SUPPLIER_CREDIT` | DECREASE | `min(available_credit, eligible_due)`, FIFO D10 | — | Decrease | — | USER-SELECTED basis | PPA template approval |
| S4 | Supplier Credit Companion | `SUPPLIER_PAYABLE` | DECREASE | Same applied amount (Q2) | Decrease | — | PO due decreases atomically (UQ9) | USER-SELECTED basis | PPA template approval |
| S5 | Supplier Cash Paid | `CASH-DEFAULT`/`BANK-DEFAULT` | DECREASE | cash_amount > 0 | — | — | — | USER-SELECTED basis | Q6 confirmation |
| S6 | Supplier Cash Paid Companion | `SUPPLIER_PAYABLE` | DECREASE | Same cash amount (Q4) | Decrease | — | PO paid increases, due decreases, status recalculated (UQ9) | USER-SELECTED basis | PPA template approval |
| S7 | Purchase Return Cancellation/Reversal | Original affected accounts | Opposite of original | Original amounts; D11 block | Restore | Restore/blocked | Restore projections | PROVISIONAL | Reversal template |
| S8 | External Settlement/Compensating | Per approved template | Per approved template | Approved amount | Per template | Per template | Per template | **UNRESOLVED — USER APPROVAL REQUIRED** | Compensating template |

---

## 7. Purchase Payment Allocation Templates (PPA-01 to PPA-05)

> **Simple Bangla:** সাপ্লায়ার পেমেন্ট কীভাবে এক বা একাধিক PO-তে ভাগ হবে, Cash/Credit কোন লাইনে যাবে, আর কোন projection আপডেট হবে—তার খসড়া টেমপ্লেট নিচে। UQ6 বলে একাধিক PO cash allocation-এ মোট ক্যাশের জন্য একটাই Cash line হবে, আর প্রতিটি PO-তে আলাদা Payable companion line থাকবে। কিন্তু companion line-এর সঠিক Account Kind/Direction এখনো স্পষ্ট অনুমোদন দরকার—এখানে অনুমান করা হয়নি।

### Common PPA Rules (all templates)

| Rule | Value | Status |
|---|---|---|
| Amount sign | Positive amount + INCREASE/DECREASE (AD-03) | USER-SELECTED |
| Zero-amount lines | Do not create (UQ4) | USER-SELECTED |
| Idempotency | Event-level + line-level (N4) | USER-SELECTED |
| Atomicity | Ledger event + allocation + projections in one DB transaction; rollback all on failure (UQ9) | USER-SELECTED |
| Credit FIFO | Oldest credit first by party/currency (D10) | USER-SELECTED |
| No synthetic cash row | Credit application is separate event/line, no fake SalesOrderPayment/PaymentHistory cash row (N7,D5) | USER-SELECTED |
| External settlement | Block automated reversal; compensating tx with UQ7 metadata (N8,Q7,UQ7) | USER-SELECTED |
| Reversal-of-reversal | Prohibited (N5) | USER-SELECTED |
| Legacy PaymentHistory | Preserve compatible behavior (D3); D12 updated_at migration still not approved | USER-SELECTED / BLOCKED |

### TEMPLATE PPA-01: Single Purchase Order Cash Payment

| Field | Proposed Value (Approval Pending) |
|---|---|
| 1. Business scenario | Supplier cash payment allocated to one PO. Example A: Cash 5,000 BDT to PO-001. |
| 2. Source document | PaymentHistory + PurchasePaymentAllocation (D2) |
| 3. FinancialTransaction header | `event_type`, `event_date`, `supplier_id`, `currency=BDT`, `source_type`, `source_id`, `idempotency_key`, `actor`, `status` |
| 4. Financial event type | `SUPPLIER_CASH_PAYMENT_ALLOCATED` (PROVISIONAL name) |
| 5. Ledger line sequence | L1 Cash; L2 Payable companion |
| 6. Proposed line_key | `...:cash`, `...:po:{poId}:payable` (PROVISIONAL) |
| 7. FinancialAccount | L1: `CASH-DEFAULT` or `BANK-DEFAULT` per UQ8; L2: `SUPPLIER_PAYABLE` (PROVISIONAL) |
| 8. Account kind | L1 Cash/Bank; L2 Payable |
| 9. Direction | L1 DECREASE (Q4); L2 DECREASE (Q4, PROVISIONAL companion) |
| 10. Positive amount | L1 5000.00; L2 5000.00 |
| 11. Allocation reference | PurchasePaymentAllocation row for PO-001 |
| 12. PO reference | PO-001 |
| 13. Supplier payable projection | Decrease by 5000.00 |
| 14. Supplier credit projection | No change |
| 15. PO paid/due/status effect | paid_amount += 5000; due_amount -= 5000; status recalculated atomically (UQ9) |
| 16. Idempotency keys | Event key unique; line keys unique within event (N4) |
| 17. Transaction locking | Lock supplier/payment/PO projection rows as needed; N6 non-negative checks |
| 18. Zero-amount line behavior | Omit (UQ4) |
| 19. Reversal eligibility | Compensating tx only if approved; external settlement blocks automated reversal (N5,N8,UQ7) |
| 20. Cancellation behavior | Follow approved compensating workflow; no reversal-of-reversal |
| 21. Audit metadata | actor, reason, source refs; compensating adds evidence_ref, original_event_ref, approval_ref (UQ7) |
| 22. Unresolved approval questions | Confirm L2 account kind/direction as final; confirm PO status formula; confirm PaymentHistory linkage. |

### TEMPLATE PPA-02: Multiple Purchase Order Cash Allocation

| Field | Proposed Value (Approval Pending) |
|---|---|
| 1. Business scenario | One supplier cash payment allocated to multiple POs. Example B: total 10,000; PO-001=6,000; PO-002=4,000. |
| 2. Source document | PaymentHistory + multiple PurchasePaymentAllocation rows |
| 3. FinancialTransaction header | Same as PPA-01; includes allocation group ref |
| 4. Financial event type | `SUPPLIER_CASH_PAYMENT_MULTI_PO_ALLOCATED` (PROVISIONAL) |
| 5. Ledger line sequence | L1 Cash total; L2 Payable companion PO-001; L3 Payable companion PO-002 |
| 6. Proposed line_key | `...:cash:total`, `...:po:PO-001:payable`, `...:po:PO-002:payable` (PROVISIONAL) |
| 7. FinancialAccount | L1 `CASH-DEFAULT`/`BANK-DEFAULT`; L2/L3 `SUPPLIER_PAYABLE` (PROVISIONAL — **USER APPROVAL REQUIRED**) |
| 8. Account kind | L1 Cash/Bank; L2/L3 Payable (PROVISIONAL) |
| 9. Direction | L1 DECREASE selected by Q4; L2/L3 **DECREASE PROVISIONAL — USER APPROVAL REQUIRED** (UQ6 states companion line exists but does not finalize account/direction) |
| 10. Positive amount | L1 10000; L2 6000; L3 4000 |
| 11. Allocation reference | One allocation row per PO |
| 12. PO reference | PO-001, PO-002 |
| 13. Supplier payable projection | Decrease by 10000 total (subject to approved companion template) |
| 14. Supplier credit projection | No change |
| 15. PO paid/due/status effect | PO-001 paid+6000/due-6000; PO-002 paid+4000/due-4000; atomic (UQ9) |
| 16. Idempotency keys | Event key + per-line keys; allocation rows unique by payment+PO (PROVISIONAL) |
| 17. Transaction locking | Lock payment/supplier/all affected PO projections; prevent concurrent over-allocation |
| 18. Zero-amount line behavior | Omit (UQ4) |
| 19. Reversal eligibility | Compensating tx only; external settlement blocked |
| 20. Cancellation behavior | No reversal-of-reversal; compensating template required |
| 21. Audit metadata | Standard + UQ7 metadata for compensating |
| 22. Unresolved approval questions | **Approve L2/L3 FinancialAccount, Account Kind, Direction.** Confirm whether supplier payable decreases once total or per-PO line semantics. |

### TEMPLATE PPA-03: Single Purchase Order Supplier Credit Application

| Field | Proposed Value (Approval Pending) |
|---|---|
| 1. Business scenario | Supplier credit applied to one PO. Example C: 3,000 BDT. |
| 2. Source document | Credit application event + PurchasePaymentAllocation/credit-application reference |
| 3. FinancialTransaction header | supplier_id, currency, source refs, idempotency_key, actor |
| 4. Financial event type | `SUPPLIER_CREDIT_APPLIED` (PROVISIONAL) |
| 5. Ledger line sequence | L1 Supplier Credit; L2 Payable companion |
| 6. Proposed line_key | `...:supplier_credit`, `...:po:{poId}:payable` |
| 7. FinancialAccount | L1 `SUPPLIER_CREDIT`; L2 `SUPPLIER_PAYABLE` |
| 8. Account kind | Credit; Payable |
| 9. Direction | L1 DECREASE; L2 DECREASE (Q2) |
| 10. Positive amount | 3000.00 |
| 11. Allocation reference | PO allocation / credit application ref |
| 12. PO reference | PO-001 |
| 13. Supplier payable projection | Decrease by 3000.00 |
| 14. Supplier credit projection | Decrease by 3000.00 (FIFO D10) |
| 15. PO paid/due/status effect | due decreases 3000; paid unchanged unless business separately defines credit-applied paid semantics (**UNRESOLVED — USER APPROVAL REQUIRED**) ; status recalculated atomically (UQ9) |
| 16. Idempotency keys | N4 event+line keys |
| 17. Transaction locking | Lock supplier credit balance/projection and PO; N6 non-negative checks |
| 18. Zero-amount line behavior | Omit (UQ4) |
| 19. Reversal eligibility | Compensating only; if external settlement, block automated reversal |
| 20. Cancellation behavior | Compensating workflow; no reversal-of-reversal |
| 21. Audit metadata | Standard + UQ7 when compensating |
| 22. Unresolved approval questions | Does credit application increase PO paid_amount or only decrease due_amount? Confirm projection semantics. |

### TEMPLATE PPA-04: Multiple Purchase Order Supplier Credit Application

| Field | Proposed Value (Approval Pending) |
|---|---|
| 1. Business scenario | Supplier credit applied across multiple POs. Example D: PO-001=2,000; PO-002=3,000; total 5,000. |
| 2. Source document | Credit application event + multiple allocations |
| 3. FinancialTransaction header | Standard; allocation group ref |
| 4. Financial event type | `SUPPLIER_CREDIT_APPLIED_MULTI_PO` (PROVISIONAL) |
| 5. Ledger line sequence | L1 Supplier Credit total; L2 Payable companion PO-001; L3 Payable companion PO-002 |
| 6. Proposed line_key | `...:supplier_credit:total`, `...:po:PO-001:payable`, `...:po:PO-002:payable` |
| 7. FinancialAccount | L1 `SUPPLIER_CREDIT`; L2/L3 `SUPPLIER_PAYABLE` (PROVISIONAL — **USER APPROVAL REQUIRED**) |
| 8. Account kind | Credit; Payable/Payable |
| 9. Direction | L1 DECREASE; L2/L3 **DECREASE PROVISIONAL — USER APPROVAL REQUIRED** |
| 10. Positive amount | L1 5000; L2 2000; L3 3000 |
| 11. Allocation reference | Per-PO allocation rows |
| 12. PO reference | PO-001, PO-002 |
| 13. Supplier payable projection | Decrease by 5000 total (subject to template approval) |
| 14. Supplier credit projection | Decrease by 5000 total, FIFO (D10) |
| 15. PO paid/due/status effect | Per PO due decreases; paid semantics **UNRESOLVED — USER APPROVAL REQUIRED**; atomic (UQ9) |
| 16. Idempotency keys | N4 |
| 17. Transaction locking | Lock credit + all PO projections; N6 |
| 18. Zero-amount line behavior | Omit (UQ4) |
| 19. Reversal eligibility | Compensating only |
| 20. Cancellation behavior | Compensating workflow |
| 21. Audit metadata | Standard + UQ7 for compensating |
| 22. Unresolved approval questions | Companion account/direction approval; credit-applied paid semantics. |

### TEMPLATE PPA-05: Combined Cash + Supplier Credit Payment

| Field | Proposed Value (Approval Pending) |
|---|---|
| 1. Business scenario | One settlement uses cash and supplier credit. Example E: Cash 6,000; Credit 4,000; total 10,000. |
| 2. Source document | PaymentHistory/cash ref + credit application ref + allocations |
| 3. FinancialTransaction header | Single event header (UQ5) |
| 4. Financial event type | `SUPPLIER_PAYMENT_CASH_AND_CREDIT` (PROVISIONAL) |
| 5. Ledger line sequence | L1 Cash account total; L2 Supplier Credit total; L3..Ln per-PO payable companions (PROVISIONAL) |
| 6. Proposed line_key | `...:cash:total`, `...:supplier_credit:total`, `...:po:{poId}:payable` |
| 7. FinancialAccount | L1 CASH-DEFAULT/BANK-DEFAULT; L2 SUPPLIER_CREDIT; L3+ SUPPLIER_PAYABLE (PROVISIONAL — **USER APPROVAL REQUIRED**) |
| 8. Account kind | Cash/Bank, Credit, Payable |
| 9. Direction | L1 DECREASE (Q4); L2 DECREASE (Q2); L3+ **DECREASE PROVISIONAL — USER APPROVAL REQUIRED** |
| 10. Positive amount | L1 6000; L2 4000; L3+ per allocation |
| 11. Allocation reference | Cash and credit allocation refs per PO |
| 12. PO reference | One or more POs |
| 13. Supplier payable projection | Decrease by total allocated (10000) subject to approved companion lines |
| 14. Supplier credit projection | Decrease by 4000, FIFO D10 |
| 15. PO paid/due/status effect | paid increases by cash portion only or cash+credit? (**UNRESOLVED — USER APPROVAL REQUIRED**); due decreases by cash+credit; atomic (UQ9) |
| 16. Idempotency keys | Single event key + unique line keys (UQ5, N4) |
| 17. Transaction locking | Lock cash/payment, supplier credit, all affected POs; N6 |
| 18. Zero-amount line behavior | Omit; if cash or credit is zero, use simpler template instead (UQ4) |
| 19. Reversal eligibility | Compensating only; external settlement blocked |
| 20. Cancellation behavior | Compensating workflow; no reversal-of-reversal |
| 21. Audit metadata | Standard + UQ7 for compensating |
| 22. Unresolved approval questions | Companion account/direction; PO paid semantics for credit portion; allocation ordering when multiple POs. |

---

## 8. Customer Credit Application Templates

> **Simple Bangla:** কাস্টমার ক্রেডিট কীভাবে বিক্রির সময় বা পেমেন্ট রেকর্ডের সময় প্রয়োগ হবে, নগদ থাকলে কী হবে, আর ক্রেডিট পুরো বকেয়া মিটালে কী হবে—তা এখানে। D4/D5/N7/UQ5/UQ9 অনুযায়ী ক্রেডিট আগে, নগদ পরে; credit-only হলে ভুয়া cash row নয়; সব একই DB transaction-এ হবে।

### Common Customer Credit Rules

| Rule | Decision | Status |
|---|---|---|
| Credit first, cash second | D4 | USER-SELECTED |
| FIFO consumption | D10 | USER-SELECTED |
| Zero-cash settlement allowed | D5 | USER-SELECTED |
| No synthetic SalesOrderPayment cash row for credit-only | D5, N7 | USER-SELECTED |
| Combined cash+credit in one FinancialTransaction, separate lines | UQ5 | USER-SELECTED |
| Atomic ledger + projection update | UQ9 | USER-SELECTED |
| No zero-amount lines | UQ4 | USER-SELECTED |

### CCA-01: Customer Credit Application during Sale Creation

| Field | Proposed Template (Approval Pending) |
|---|---|
| Scenario | New SalesOrder created with due; available customer credit auto-applied before cash. |
| Source document | SalesOrder create event |
| Event type | `CUSTOMER_CREDIT_APPLIED_ON_SALE_CREATE` (PROVISIONAL) |
| Header | customer_id, sales_order_id, currency=BDT, idempotency_key, actor, event_date |
| Line L1 | `CUSTOMER_CREDIT`, DECREASE, `min(available_credit, so_due_at_creation)`, line_key `...:customer_credit` |
| Line L2 | `CUSTOMER_RECEIVABLE`, DECREASE, same amount (Q1), line_key `...:customer_receivable` |
| FIFO | Consume oldest available credit grants first (D10) |
| Due projection | Customer receivable decreases; SO due decreases |
| Credit projection | Customer credit decreases |
| SO paid/due/status | due_amount decreases by applied credit; paid_amount unchanged by credit; status recalculated atomically (UQ9) |
| No synthetic cash row | Yes (N7/D5) |
| Concurrency | Lock customer credit/projection and SO; N6 non-negative check |
| Rollback | Any failure rolls back entire transaction (UQ9) |
| Unresolved | **UNRESOLVED — USER APPROVAL REQUIRED**: exact status label semantics when partially/fully covered by credit. |

### CCA-02: Customer Credit Application during recordPayment

| Field | Proposed Template (Approval Pending) |
|---|---|
| Scenario | Existing SO has due; recordPayment triggers auto credit application before cash. |
| Source document | SalesOrder recordPayment event |
| Event type | `CUSTOMER_CREDIT_APPLIED_ON_RECORD_PAYMENT` (PROVISIONAL) |
| Line L1 | `CUSTOMER_CREDIT`, DECREASE, `min(available_credit, so_due_remaining)` |
| Line L2 | `CUSTOMER_RECEIVABLE`, DECREASE, same amount (Q1) |
| SO effect | due decreases; status recalculated atomically (UQ9) |
| No synthetic cash row | Yes |
| Unresolved | Same as CCA-01 status semantics. |

### CCA-03: Zero-Cash Sale Fully Covered by Customer Credit

| Field | Proposed Template (Approval Pending) |
|---|---|
| Scenario | Available credit >= SO due; customer pays 0 cash. Example: due 2,000, credit applied 2,000, cash 0. |
| Source document | SalesOrder create/recordPayment event |
| Event type | `CUSTOMER_ZERO_CASH_CREDIT_SETTLEMENT` (PROVISIONAL) |
| Line L1 | `CUSTOMER_CREDIT`, DECREASE, 2000.00 |
| Line L2 | `CUSTOMER_RECEIVABLE`, DECREASE, 2000.00 |
| Cash line | **Not created** (UQ4, D5/N7) |
| SO effect | due becomes 0; paid_amount unchanged by credit unless separately approved; status becomes Paid/Settled per approved rule (**UNRESOLVED — USER APPROVAL REQUIRED**) |
| Atomicity/idempotency | UQ9, N4 |
| Unresolved | Status label for zero-cash credit settlement. |

### CCA-04: Partial Customer Credit + Cash Payment

| Field | Proposed Template (Approval Pending) |
|---|---|
| Scenario | Credit covers part, cash covers rest. Example: due 5,000; credit 2,000; cash 3,000. |
| Source document | SalesOrder create/recordPayment event |
| Event type | `CUSTOMER_CREDIT_AND_CASH_SETTLEMENT` (PROVISIONAL) |
| Tx structure | **One FinancialTransaction, separate Ledger Lines** (UQ5) |
| Line L1 | `CUSTOMER_CREDIT`, DECREASE, 2000.00 |
| Line L2 | `CUSTOMER_RECEIVABLE`, DECREASE, 2000.00 (credit companion, Q1) |
| Line L3 | `CASH-DEFAULT`/`BANK-DEFAULT`, INCREASE, 3000.00 (Q3,UQ8) |
| Line L4 | `CUSTOMER_RECEIVABLE`, DECREASE, 3000.00 (cash companion, Q3) |
| SO effect | paid_amount += 3000 (cash); due_amount -= 5000; status recalculated atomically (UQ9) |
| No synthetic cash row for credit | Credit portion has no SalesOrderPayment cash row (N7/D5) |
| Rollback | Any failure rolls back L1-L4 and all projections (UQ9) |
| Unresolved | Confirm whether cash receipt and credit application must always be in same tx for this scenario (UQ5 indicates yes). |

---

## 9. Return Posting Examples

> **Simple Bangla:** রিটার্ন হলে আগে বকেয়া (Due) কমে, বাকি থাকলে Credit হয়। নগদ ফেরত নেই। হিসাব D6-D9 অনুযায়ী হবে। UQ4 অনুযায়ী শূন্য লাইনের এন্ট্রি হবে না।

### 9.1 Sales Return Examples

| Example | SO Due Before | Return Net | Due Reduction (C1) | Credit Grant (C2) | Ledger Lines (positive amounts) |
|---|---:|---:|---:|---:|---|
| SR-E1 Fully offsets due | 2,000.00 | 2,000.00 | 2,000.00 | 0.00 | L1 CUSTOMER_RECEIVABLE DECREASE 2000.00; C2 omitted (UQ4) |
| SR-E2 Partial due, remaining credit | 1,500.00 | 2,000.00 | 1,500.00 | 500.00 | L1 CUSTOMER_RECEIVABLE DECREASE 1500.00; L2 CUSTOMER_CREDIT INCREASE 500.00 |
| SR-E3 Due zero, full credit | 0.00 | 2,000.00 | 0.00 | 2,000.00 | C1 omitted (UQ4); L1 CUSTOMER_CREDIT INCREASE 2000.00 |

### 9.2 Purchase Return Examples

| Example | PO Due Before | Return Net (shipping excluded D6) | Due Reduction (S1) | Credit Grant (S2) | Ledger Lines (positive amounts) |
|---|---:|---:|---:|---:|---|
| PR-E1 Fully offsets due | 2,000.00 | 2,000.00 | 2,000.00 | 0.00 | L1 SUPPLIER_PAYABLE DECREASE 2000.00; S2 omitted (UQ4) |
| PR-E2 Partial due, remaining credit | 1,500.00 | 2,000.00 | 1,500.00 | 500.00 | L1 SUPPLIER_PAYABLE DECREASE 1500.00; L2 SUPPLIER_CREDIT INCREASE 500.00 |
| PR-E3 Due zero, full credit | 0.00 | 2,000.00 | 0.00 | 2,000.00 | S1 omitted (UQ4); L1 SUPPLIER_CREDIT INCREASE 2000.00 |

### 9.3 Return Posting Controls

| Control | Rule | Status |
|---|---|---|
| Due reduction first | D1 policy | FORMALLY BUSINESS-APPROVED (limited) / policy |
| No cash refund | D1 policy | FORMALLY BUSINESS-APPROVED (limited) / policy |
| Purchase return shipping excluded | D6 | USER-SELECTED |
| Tax/discount proportional by original order gross value | D7 | USER-SELECTED |
| Half-even 2dp; final adjustment on largest return line | D8 | USER-SELECTED |
| NUMERIC/deterministic money math | D9 | USER-SELECTED |
| FIFO credit consumption | D10 | USER-SELECTED |
| Credit cannot exceed valid return amount | D1/D10 logic | PROVISIONAL control |
| Atomic posting | UQ9/N6 | USER-SELECTED |

---

## 10. Reversal and Compensating Workflow

> **Simple Bangla:** ভুল সংশোধন বা বাতিল করার সময় মূল হিসাবের ইতিহাস মুছে ফেলা যাবে না। ক্রেডিট ব্যবহৃত হলে ক্যানসেল ব্লক। বাইরের settlement থাকলে অটো রিভার্সাল ব্লক। রিভার্সাল আবার রিভার্স করা যাবে না; দরকার হলে compensating transaction লাগবে।

### 10.1 Reversal/Compensating Rules

| Scenario | Rule | Status |
|---|---|---|
| Draft cancellation | Allowed before financial posting | PROVISIONAL |
| Posted return, unused credit | May be reversed only by approved reversal policy | PROVISIONAL |
| Generated credit used | Entire cancellation blocked (D11) | USER-SELECTED |
| External settlement exists | Automated reversal blocked (N8,Q7) | USER-SELECTED |
| Reversal-of-reversal | Prohibited (N5) | USER-SELECTED |
| Correction after blocked reversal | Separate compensating transaction template (UQ7) | USER-SELECTED / TEMPLATE UNRESOLVED |

### 10.2 Compensating Transaction Template (UNRESOLVED)

| Field | Required/Value | Status |
|---|---|---|
| Transaction type | `COMPENSATING_FINANCIAL_TRANSACTION` (PROVISIONAL name) | UNRESOLVED — USER APPROVAL REQUIRED |
| actor | Mandatory | USER-SELECTED UQ7 |
| reason | Mandatory | USER-SELECTED UQ7 |
| evidence_ref | Mandatory | USER-SELECTED UQ7 |
| original_event_ref | Mandatory | USER-SELECTED UQ7 |
| approval_ref | Mandatory | USER-SELECTED UQ7 |
| FinancialAccount | Per approved compensating template | **UNRESOLVED — USER APPROVAL REQUIRED** |
| Account kind | Per approved template | **UNRESOLVED — USER APPROVAL REQUIRED** |
| Direction | Per approved template; AD-03 INCREASE/DECREASE | **UNRESOLVED — USER APPROVAL REQUIRED** |
| Amount | Positive amount (AD-03,UQ4) | USER-SELECTED |
| Projection effects | Per approved template; atomic (UQ9) | UNRESOLVED |
| Reversal of compensating tx | Prohibited by N5; another compensating tx only if separately approved | USER-SELECTED / UNRESOLVED |
| Audit/history | Original event immutable; compensating tx linked by refs | USER-SELECTED |

### 10.3 Why External Settlement Blocks Automated Reversal

| Reason | Simple Bangla | Status |
|---|---|---|
| External money movement may already exist outside ledger | লেজারের বাইরে টাকা/ব্যাংক/সেটেলমেন্ট হয়ে থাকতে পারে | USER-SELECTED N8/Q7 |
| Automated reversal can create false accounting | অটো রিভার্সাল করলে হিসাব ভুল হতে পারে | USER-SELECTED |
| Manual approval required | মানুষ অনুমোদন দিয়ে compensating tx করবে | USER-SELECTED UQ7 |

---

## 11. System Account Review

| Account | Purpose | Account Kind | Permitted Event Types | Direction (supported) | Mandatory/Conditional | Reconciliation Rule | Direct Posting Possible? | Unresolved Questions |
|---|---|---|---|---|---|---|---|---|
| `CASH-DEFAULT` | Default cash bucket | Cash | Customer cash received; supplier cash paid; cash components | INCREASE receipt; DECREASE payment (Q3,Q4,UQ8) | Mandatory default for Cash method | AD-04 read-only reconciliation; no auto-correct | Yes | Final confirmation for any other cash-like method |
| `BANK-DEFAULT` | Default bank/card/transfer bucket | Bank | Bank transfer/card receipts/payments | INCREASE receipt; DECREASE payment | Mandatory default for Bank Transfer/Card (UQ8) | AD-04 read-only reconciliation | Yes | Final confirmation for other bank-like methods |
| `CLEARING-RETURNS` | Return bridging only when approved template requires | Clearing | Only specific approved return templates (if any) | **UNRESOLVED — USER APPROVAL REQUIRED** | Conditional/Optional (UQ3) | Reconcile by approved template; read-only detection | Yes, direct posting preferred (UQ3) | Which exact return event needs it, if any? |
| `CLEARING-CREDIT` | Credit bridging only when approved template requires | Clearing | Only specific approved credit templates (if any) | **UNRESOLVED — USER APPROVAL REQUIRED** | Conditional/Optional (UQ3) | Reconcile by approved template | Yes, direct posting preferred (UQ3) | Which exact credit event needs it, if any? |

**Payment method mapping (UQ8):** Cash->CASH-DEFAULT; Bank Transfer->BANK-DEFAULT; Card->BANK-DEFAULT; Other/New -> **UNRESOLVED — USER APPROVAL REQUIRED**.

---

## 12. Projection Update Matrix

> **Simple Bangla:** Ledger হলো হিসাবের বিস্তারিত লাইন; Projection হলো অর্ডার/পার্টির দ্রুত দেখা ব্যালেন্স। UQ9 অনুযায়ী ledger event, credit application, এবং order projection একই DB transaction-এ আপডেট হবে। অমিল হলে AD-04 অনুযায়ী শুধু রিপোর্ট হবে, অটো ঠিক নয়।

| Projection | Ledger Source Events | Increase/Decrease Rule | Atomic Tx (UQ9) | Non-negative Validation (N6) | Reconciliation (AD-04) | Status |
|---|---|---|---|---|---|---|
| Customer Receivable/Due | C1,C4,C6,C7,SC2,SC4,SC5,SC7 | Decrease on due reduction/cash/credit application; increase on approved reversal/compensating | Required | Required | Read-only report | PROVISIONAL |
| Customer Credit | C2,C3,C7,SC1,SC3,SC5 | Increase on credit grant; decrease on application; reversal/compensating per approved template | Required | Required; no negative | Read-only report | PROVISIONAL |
| Supplier Payable/Due | S1,S4,S6,S7,P2,P4,P6,P8,P9 companions | Decrease on due reduction/cash/credit application; increase on approved reversal/compensating | Required | Required | Read-only report | PROVISIONAL |
| Supplier Credit | S2,S3,S7,P5,P7,P9 | Increase on grant; decrease on application; reversal/compensating per approved template | Required | Required | Read-only report | PROVISIONAL |
| SalesOrder.paid_amount | Cash receipt events (C5/C6, SC6/SC7) | Increase by cash amount only; credit-only does not create cash paid amount (**UNRESOLVED — USER APPROVAL REQUIRED**) | Required | Non-negative | Read-only report | PROVISIONAL |
| SalesOrder.due_amount | C1,C4,C6,SC2,SC4,SC5,SC7 | Decrease by applied credit/cash/due reduction; never below 0 | Required | Required | Read-only report | PROVISIONAL |
| SalesOrder.payment_status | All SO-affecting events | Recalculate from paid/due by approved rule (**UNRESOLVED — USER APPROVAL REQUIRED**) | Required | N/A | Read-only report | PROVISIONAL |
| PurchaseOrder.paid_amount | P1/P3 cash allocations; credit semantics unresolved | Increase by cash amount; credit-applied paid semantics **UNRESOLVED — USER APPROVAL REQUIRED** | Required | Non-negative | Read-only report | PROVISIONAL |
| PurchaseOrder.due_amount | S1,S4,S6,P2,P4,P6,P8,P9 | Decrease by cash/credit/due reduction | Required | Required | Read-only report | PROVISIONAL |
| PurchaseOrder.payment_status | All PO-affecting events | Recalculate by approved rule (**UNRESOLVED — USER APPROVAL REQUIRED**) | Required | N/A | Read-only report | PROVISIONAL |

---

## 13. Idempotency and Transaction Safety

| Control | Rule | Status | Simple Bangla |
|---|---|---|---|
| Event-level idempotency | Unique FinancialTransaction idempotency key (N4) | USER-SELECTED | একই ইভেন্ট দুইবার নয় |
| Line-level idempotency | Unique line key/line number in event (N4) | USER-SELECTED | একই লাইন দুইবার নয় |
| Atomic DB transaction | Ledger + allocations + projections commit/rollback together (UQ9) | USER-SELECTED | সব একসাথে সফল/ব্যর্থ |
| Tx locks | Lock credit/projection/order rows during apply/allocate (N6) | USER-SELECTED | একই সাথে দুইবার খরচ নয় |
| Non-negative checks | Reject negative credit/due/paid projections (N6) | USER-SELECTED | ব্যালেন্স মাইনাস নয় |
| Reconciliation | Read-only detection; no auto-correct (AD-04) | USER-SELECTED | অমিল রিপোর্ট |
| Append-only history | No delete/edit of posted financial events; compensating only (N5,N8) | USER-SELECTED | ইতিহাস বদল নয় |
| Zero-amount lines | Do not store (UQ4) | USER-SELECTED | শূন্য লাইন নয় |
| Ordinary CHECK limitation | CHECK cannot enforce cross-row SUM invariants | CONFIRMED FACT | CHECK এক row দেখে |

---

## 14. Clearing Account Decision

| Question | Decision | Status | Simple Bangla |
|---|---|---|---|
| Are CLEARING-RETURNS/CLEARING-CREDIT mandatory for every event? | No. Not mandatory for every event. | USER-SELECTED UQ3 | সব ইভেন্টে বাধ্যতামূলক নয় |
| Preferred approach? | Prefer direct account posting when valid. | USER-SELECTED UQ3 | সরাসরি posting অগ্রাধিকার |
| When to use clearing? | Only when a specific approved event template requires it. | USER-SELECTED UQ3 | নির্দিষ্ট অনুমোদিত টেমপ্লেটে দরকার হলে |
| Which event requires it now? | None finally approved. | **UNRESOLVED — USER APPROVAL REQUIRED** | এখন কোনো ইভেন্ট চূড়ান্ত নয় |

---

## 15. Unresolved Questions

| ID | Question | Impact | Status |
|---|---|---|---|
| UQ-R1 | PPA-02/PPA-04/PPA-05 companion lines: confirm FinancialAccount=`SUPPLIER_PAYABLE`, Account Kind=Payable, Direction=DECREASE as final template? | Purchase allocation posting correctness | **UNRESOLVED — USER APPROVAL REQUIRED** |
| UQ-R2 | Does Supplier Credit application increase PurchaseOrder paid_amount, or only decrease due_amount? | PO projection semantics | **UNRESOLVED — USER APPROVAL REQUIRED** |
| UQ-R3 | SalesOrder/PurchaseOrder payment_status recalculation formula/labels for credit-only, partial, full settlement? | UI/reporting consistency | **UNRESOLVED — USER APPROVAL REQUIRED** |
| UQ-R4 | Exact compensating transaction account/direction templates for external settlement and blocked cancellations? | Reversal/compensation safety | **UNRESOLVED — USER APPROVAL REQUIRED** |
| UQ-R5 | Are any CLEARING-RETURNS/CLEARING-CREDIT lines required by a specific approved event template? | Ledger simplicity vs bridging | **UNRESOLVED — USER APPROVAL REQUIRED** |
| UQ-R6 | D2/D14 detailed PurchaseOrder payable model/field behavior finalization before implementation? | Purchase allocation implementation scope | **UNRESOLVED — USER APPROVAL REQUIRED** |
| UQ-R7 | AD-03/AD-04 original repository definition evidence is missing; approve based on restated definitions? | Governance evidence gap | **UNRESOLVED — USER APPROVAL REQUIRED** |
| UQ-R8 | N9-final formal approval of this consolidated matrix? | Implementation gate | **UNRESOLVED — USER APPROVAL REQUIRED** |

---

## 16. Prisma Schema and Technical Blockers

| Blocker | Evidence (Read-only) | Impact | Status |
|---|---|---|---|
| Prisma schema drift | `prisma/schema.prisma` has 24 models; missing SalesOrder/SalesOrderItem/SalesOrderPayment/PurchaseReturn/PurchaseReturnItem/SalesReturn/SalesReturnItem; migrations exist in `20261120_add_sales_orders.sql`, `20261121_p0_purchase_sales_returns.sql` | Unsafe Prisma migrate/generate/db push; R-05 schema work blocked | CONFIRMED BLOCKER |
| PaymentHistory.updated_at mismatch | `prisma/schema.prisma` L233-L244 and `20240101_initial.sql` lack `updated_at`; `services/database.service.ts` writes `updated_at` in payment update (e.g. L3616) | Payment update can fail on DB missing column | CONFIRMED BLOCKER |
| D12 not approved/executed | D12 selected: additive migration + compatibility guard | Cannot change schema/migration now | NOT APPROVED |
| Schema reconciliation approval missing | Separate reconciliation needed before Prisma changes | No schema work allowed | NOT APPROVED |
| R-05 migration authorization missing | No migration approval | No DB schema migration | NOT APPROVED |
| Implementation authorization missing | No implementation approval | No code changes | NOT APPROVED |
| AD-03/AD-04 repo definition evidence missing | No AD-03/AD-04 in repo reports by prior search | Governance gap | UNRESOLVED |
| N9-final not approved | This matrix is preparation only | R-05 accounting mapping not final | NOT APPROVED |

**Simple Bangla:** schema.prisma আর আসল migration/DB-এর মধ্যে গ্যাপ আছে। PaymentHistory-তে updated_at নেই কিন্তু সার্ভিস কোড সেটি লিখতে চায়। এগুলো ঠিক করতে আলাদা অনুমোদন লাগবে; এখন কোনো Prisma migrate/generate/db push করা যাবে না।

---

## 17. Formal Approval Register

| Area | Item | Status | Simple Bangla |
|---|---|---|---|
| Business model | D1 | FORMALLY BUSINESS-APPROVED (limited) | শুধু ব্যবসায়িক মডেল |
| Ledger/architecture decisions | N1-N8, N9 provisional, AD-01-AD-04 | USER-SELECTED | ফর্মাল অনুমোদন বাকি |
| Accounting/business decisions | Q1-Q7, D2-D14 | USER-SELECTED | ফর্মাল অনুমোদন বাকি |
| Template decisions | UQ3-UQ10 | USER-SELECTED | ফর্মাল অনুমোদন বাকি |
| Consolidated mapping matrix | 36 mappings consolidated | PROVISIONAL / MIXED | N9-final অনুমোদন বাকি |
| PPA templates | PPA-01..05 | PROVISIONAL | companion direction/account unresolved |
| Customer credit templates | CCA-01..04 | PROVISIONAL | status semantics unresolved |
| Compensating template | UQ7 metadata selected, accounts/directions unresolved | UNRESOLVED | টেমপ্লেট বাকি |
| Schema reconciliation | Prisma drift/PaymentHistory mismatch | NOT APPROVED | আলাদা অনুমোদন দরকার |
| Migration authorization | D12/R-05 migration | NOT APPROVED | আলাদা অনুমোদন দরকার |
| Implementation authorization | Any R-05 implementation | NOT APPROVED | আলাদা অনুমোদন দরকার |

---

## 18. Exact Next Approval Questions

1. **Approve AD-03 restated definition?** Do you formally approve AD-03 Option A (positive amount + INCREASE/DECREASE) despite missing original repo definition record?
2. **Approve AD-04 restated definition?** Do you formally approve AD-04 Option C (read-only reconciliation + authorized manual correction workflow, never auto-correct)?
3. **Approve N9-final consolidated matrix?** Do you formally approve the 36-mapping consolidation as N9-final baseline, subject to UQ-R1-UQ-R6?
4. **UQ-R1:** Approve PPA companion lines for PPA-02/04/05 as `SUPPLIER_PAYABLE`, Payable, DECREASE?
5. **UQ-R2:** For supplier credit application, should PO paid_amount remain unchanged and only due_amount decrease, or should paid_amount also increase by applied credit? (Business semantics decision)
6. **UQ-R3:** Approve explicit payment_status formulas/labels for SO/PO under cash, credit, mixed, and zero-cash credit settlement?
7. **UQ-R4:** Approve compensating transaction account/direction templates for C8/S8/external-settlement cases before implementation?
8. **UQ-R5:** Confirm no CLEARING-RETURNS/CLEARING-CREDIT lines are required in initial templates; direct posting only unless a future approved template requires clearing?
9. **UQ-R6:** Approve D2/D14 detailed PurchaseOrder payable model/field design as a separate pre-implementation approval artifact?
10. **Schema/migration governance:** Approve separate schema reconciliation task and separate D12/R-05 migration authorization? (No implementation implied)

---

## 19. GO/NO-GO Verdict

| Area | Verdict | Reason | Simple Bangla |
|---|---|---|---|
| Business decision readiness | **PARTIAL** | Many decisions USER-SELECTED; D1 limited formal approval only; AD-03/AD-04/N9-final not formally approved | সিদ্ধান্ত অনেক এগিয়েছে, কিন্তু ফর্মাল অনুমোদন বাকি |
| Accounting mapping readiness | **NO-GO** | N9-final not approved; UQ-R1-UQ-R6 unresolved; compensating templates unresolved | হিসাব ম্যাপিং চূড়ান্ত নয় |
| Technical architecture readiness | **PARTIAL** | N1-N8, AD-01-AD-04, UQ3-UQ10 selected; templates/projections still need approval | কাঠামো বেছে নেওয়া আছে, কিন্তু বিস্তারিত অনুমোদন বাকি |
| Prisma schema readiness | **NO-GO** | Confirmed schema drift; PaymentHistory.updated_at mismatch | schema প্রস্তুত নয় |
| Migration readiness | **NO-GO** | No schema reconciliation approval; no D12/R-05 migration authorization | মাইগ্রেশন অনুমোদিত নয় |
| Implementation readiness | **NO-GO** | No implementation authorization; unresolved mapping/template/governance blockers remain | বাস্তবায়ন এখন নিষেধ |

**Final Verdict: NO-GO for implementation/migration. READY FOR USER APPROVAL REVIEW ONLY.**

---

*End of consolidated read-only approval matrix. No source code, schema, migration, or database was changed.*