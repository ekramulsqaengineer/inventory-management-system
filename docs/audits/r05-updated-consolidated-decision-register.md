# R-05 Updated Consolidated Decision Register

**Project:** `D:\OpneAISoftandWeb\InventoryManagementSystem\app`  
**Local Database:** `inventory_management` (audit context only; no DB writes performed)  
**Audit Date:** 2026-11-23  
**Mode:** STRICT READ-ONLY audit and documentation. No implementation. No migration. No schema change. No DB write.

> **Simple Bangla:** এই ডকুমেন্টটি R-05 এর সব আগের সিদ্ধান্ত এবং নতুন UQ-R1 থেকে UQ-R6 নির্বাচনগুলো এক জায়গায় আপডেট করে দেখায়। এগুলো ব্যবহারকারী নির্বাচন করেছেন, কিন্তু D1 ছাড়া অন্য কিছু আনুষ্ঠানিক ব্যবসায়িক অনুমোদন বা বাস্তবায়ন অনুমোদন নয়। কোনো কোড, স্কিমা, মাইগ্রেশন বা ডাটাবেস পরিবর্তন করা হয়নি।

---

## 1. Project and Audit Scope

| Item | Value |
|---|---|
| Project | Inventory Management System (Next.js + Prisma/PostgreSQL) |
| Scope | R-05 Purchase/Sales Return financial integration decision register consolidation; Purchase Order payable model design preparation |
| In scope | Decision documentation, mapping status, blockers, readiness, read-only schema/code evidence |
| Out of scope | Implementation, migration, schema changes, DB writes, remote access, deployment |
| D1 boundary | Business model formally approved only; **NOT** implementation authorization |

---

## 2. Audit Date

- **2026-11-23** (read-only documentation update)

---

## 3. Documents and Source Files Inspected (Read-only)

| Source | Type | Evidence Used |
|---|---|---|
| `docs/audits/r05-updated-decision-register-and-blockers.md` | Prior audit | Prior decisions, blockers, GO/NO-GO |
| `docs/audits/r05-n9-final-account-mapping-approval-matrix.md` | Prior audit | 36 mappings, UQ1-UQ10, unresolved templates |
| `docs/audits/r05-consolidated-final-account-mapping-approval-matrix.md` | Prior audit | Consolidated 36 mappings, PPA/CCA templates, UQ-R gaps |
| `docs/audits/r05-final-accounting-decisions-approval-sheet.md` | Prior audit | AD-03/AD-04/N9-final approval prep |
| `docs/audits/purchase-sales-return-business-logic-audit.md` | Prior audit (referenced by prior reports) | R-05 baseline context |
| `prisma/schema.prisma` | Schema | PurchaseOrder L300-318 has no `paidAmount/dueAmount/paymentStatus`; PaymentHistory L233-244 has no `updatedAt`; SalesOrder missing from schema |
| `prisma/migrations/20240101_initial.sql` | Migration | PurchaseOrder table L254-271 has no paid/due/payment_status; PaymentHistory L197-207 has no `updated_at` |
| `prisma/migrations/20261120_add_sales_orders.sql` | Migration | SalesOrder/SalesOrderItem/SalesOrderPayment exist (file present) |
| `prisma/migrations/20261121_p0_purchase_sales_returns.sql` | Migration | PurchaseReturn/SalesReturn exist (file present) |
| `services/database.service.ts` | Service (read-only) | PO queries map `grand_total` only (L1657,L1720,L1824 etc.); PaymentHistory supplier-only + no customer support message (L3533); `paymentService.update` sets `updated_at = NOW()` (L3616); SalesOrder has `paid_amount/due_amount/payment_status` logic (L4655-L4714,L4883,L5005-L5104) |

**Evidence gap:** I did not execute DB queries or inspect live DB. Schema/migration/code inspection only. Any runtime behavior not visible in these sources is marked UNRESOLVED where relevant.

---

## 4. All Previously Selected Decisions

> **Status rule:** USER-SELECTED means the user selected the option. It is **not** formal business approval and **not** implementation authorization unless explicitly documented otherwise. Only D1 has limited formal business approval.

| ID | Decision | Selected Option (Preserved) | Status | Simple Bangla |
|---|---|---|---|---|
| D1 | Business model | Business model approval only | **FORMALLY BUSINESS-APPROVED (limited)** | শুধু ব্যবসায়িক মডেল অনুমোদিত |
| N1 | FinancialAccount model | A: Lightweight FinancialAccount | USER-SELECTED | হালকা FinancialAccount |
| N2 | Ledger style | B: Single-sided Ledger | USER-SELECTED | একপাক্ষিক লেজার; double-entry জোর নয় |
| N3 | Event granularity | A: FinancialTransaction header + multiple ledger lines | USER-SELECTED | হেডার + একাধিক লাইন |
| N4 | Idempotency | A: Event-level + line-level idempotency | USER-SELECTED | ইভেন্ট/লাইন ডুপ্লিকেট রোধ |
| N5 | Reversal-of-reversal | A: Prohibit reversal-of-reversal; use compensating transaction | USER-SELECTED | রিভার্সাল আবার রিভার্স নয় |
| N6 | Credit safety | A: DB transaction locks + non-negative projection checks + reconciliation | USER-SELECTED | লক + নন-নেগেটিভ + reconciliation |
| N7 | Credit application representation | A: Separate credit application event; no synthetic SalesOrderPayment cash row | USER-SELECTED | ক্রেডিট আলাদা ইভেন্ট; ভুয়া cash row নয় |
| N8 | External settlement reversal | A: Block automated reversal after external settlement; manual compensating workflow | USER-SELECTED | এক্সটার্নাল সেটেলমেন্টে অটো রিভার্সাল নয় |
| N9 | Mapping | A: Provisional mapping now; final approval before implementation | USER-SELECTED / PROVISIONAL | চূড়ান্ত ম্যাপিং অনুমোদন বাকি |
| AD-01 | System accounts | A: Minimal Cash/Bank/Clearing system accounts | USER-SELECTED | ন্যূনতম Cash/Bank/Clearing |
| AD-02 | Currency scope | A: BDT-only initial scope; retain currency field | USER-SELECTED | BDT-only, currency field থাকবে |
| AD-03 | Direction convention | A: Positive amount + explicit INCREASE/DECREASE | USER-SELECTED | ধনাত্মক amount + দিক |
| AD-04 | Reconciliation control | C: Read-only reconciliation report + explicitly authorized manual correction workflow | USER-SELECTED | রিড-অনলি রিপোর্ট + অনুমোদিত ম্যানুয়াল সংশোধন |
| Q1 | Customer credit application | A: decreases Customer Credit and Customer Receivable/Due | USER-SELECTED | কাস্টমার ক্রেডিট ও পাওনা কমে |
| Q2 | Supplier credit application | A: decreases Supplier Credit and Supplier Payable/Due | USER-SELECTED | সাপ্লায়ার ক্রেডিট ও দেনা কমে |
| Q3 | Customer cash received | A: increases Cash/Bank and decreases Customer Receivable | USER-SELECTED | Cash/Bank বাড়ে, পাওনা কমে |
| Q4 | Supplier cash paid | A: decreases Cash/Bank and decreases Supplier Payable | USER-SELECTED | Cash/Bank কমে, দেনা কমে |
| Q5 | Clearing accounts | A: Only necessary Return/Credit clearing accounts | USER-SELECTED | শুধু প্রয়োজনীয় clearing |
| Q6 | Payment method mapping | A: Cash->CASH-DEFAULT; Bank Transfer/Card->BANK-DEFAULT; other/new separate approval | USER-SELECTED | ডিফল্ট পেমেন্ট ম্যাপিং |
| Q7 | External settlement cancellation | A: Block automated reversal; require manual compensating workflow | USER-SELECTED | অটো রিভার্সাল ব্লক |
| D2 | Purchase payment allocation | A: PurchasePaymentAllocation; payment allocatable across one+ POs | USER-SELECTED | মাল্টি-PO allocation |
| D3 | PaymentHistory role | A: Keep legacy-compatible PaymentHistory; preserve existing API/workflow; compatible ledger integration | USER-SELECTED | PaymentHistory আগের মতো থাকবে |
| D4 | Customer credit auto-apply | A: Auto-apply on sale creation paidAmount and recordPayment; credit first, cash second | USER-SELECTED | ক্রেডিট আগে, নগদ পরে |
| D5 | Zero-cash settlement | A: Allow zero-cash settlement when credit fully covers due; separate credit application event; no synthetic SalesOrderPayment cash row | USER-SELECTED | জিরো ক্যাশ সেটেলমেন্ট |
| D6 | Purchase return shipping | A: Exclude PO shipping cost from Purchase Return credit by default | USER-SELECTED | শিপিং বাদ |
| D7 | Discount/tax allocation | A: Proportional by original order gross value | USER-SELECTED | Gross value অনুপাতে |
| D8 | Rounding | A: Half-even rounding to 2 decimals; final penny adjustment to largest return line; recorded in snapshot | USER-SELECTED | Half-even রাউন্ডিং |
| D9 | Money precision | A: PostgreSQL NUMERIC(p,s) for new R-05 DB money fields + deterministic decimal/integer-minor-unit app math; no JS float | USER-SELECTED | NUMERIC, JS float নয় |
| D10 | Credit consumption ordering | A: FIFO by party and currency, oldest first | USER-SELECTED | FIFO |
| D11 | Partial-use cancel behavior | A: Block entire cancellation if any generated credit used; require manual compensating workflow | USER-SELECTED | ক্রেডিট ব্যবহৃত হলে ক্যানসেল ব্লক |
| D12 | PaymentHistory.updated_at | A: Add additive migration + service compatibility guard | USER-SELECTED | updated_at migration অনুমোদন বাকি |
| D13 | Historical cutover/backfill | A: Cutover from implementation date; no authoritative automatic historical backfill; opening balances/reconciliation require business verification | USER-SELECTED | অটো ব্যাকফিল নয় |
| D14 | Purchase payment workflow scope | A: Minimal Purchase Payment Allocation + Supplier Credit Application in R-05 | USER-SELECTED | ন্যূনতম purchase scope |
| UQ3 | Clearing necessity | A: CLEARING-RETURNS/CLEARING-CREDIT not mandatory; prefer direct posting; use only when specific approved template requires | USER-SELECTED | direct posting অগ্রাধিকার |
| UQ4 | Zero-amount lines | A: Do not create zero-amount ledger lines; store only positive-amount lines | USER-SELECTED | শূন্য লাইন নয় |
| UQ5 | Combined cash+credit | A: One FinancialTransaction; cash and credit separate ledger lines; event+line idempotency preserved | USER-SELECTED | এক tx, আলাদা লাইন |
| UQ6 | Multi-PO cash allocation structure | A: One Cash Account Ledger Line for total cash; each PO separate Payable Companion Line; exact companion Account/Direction still require explicit template approval | USER-SELECTED / PARTIALLY UNRESOLVED | companion দিক/অ্যাকাউন্ট অনুমোদন বাকি |
| UQ7 | External settlement compensating | A: Separate Compensating Transaction Template; mandatory audit metadata (actor, reason, evidence_ref, original_event_ref, approval_ref); automated reversal blocked | USER-SELECTED / TEMPLATE UNRESOLVED | compensating template বাকি |
| UQ8 | Payment methods | A: Cash->CASH-DEFAULT; Bank Transfer->BANK-DEFAULT; Card->BANK-DEFAULT; other/new separate business approval | USER-SELECTED | অন্যান্য পদ্ধতি আলাদা অনুমোদন |
| UQ9 | Atomic projection updates | A: Ledger Event, Credit Application, and related Order Projection updates in one DB transaction; any failure rolls back all; paid/due/payment_status updated atomically | USER-SELECTED | এক tx-এ সব আপডেট |
| UQ10 | PPA detailed templates | A: Before implementation, create separate detailed Purchase Payment Allocation templates for 5 scenarios | USER-SELECTED | ডিজাইন টেমপ্লেট প্রস্তুত দরকার |

---

## 5. UQ-R1 through UQ-R6 (Newly Recorded User Selections)

> **Critical:** All UQ-R1..R6 below are **USER-SELECTED** only. They are **NOT** formal business approval and **NOT** implementation authorization.

| ID | Decision | User Selection (Exact Meaning Preserved) | Status | Implication | Simple Bangla |
|---|---|---|---|---|---|
| UQ-R1 | Multi-PO cash payment line structure | Option A: One `CASH-DEFAULT` Ledger Line, Direction DECREASE, Amount = total cash payment. Each PO gets its own `SUPPLIER_PAYABLE` companion line, Account Kind Payable, Direction DECREASE, Amount = allocated amount for that PO. No forced double-entry balancing. | USER-SELECTED | Resolves PPA-02 companion structure ambiguity; still requires N9-final/template approval before implementation | এক Cash line মোট টাকার, প্রতি PO-তে আলাদা Payable companion line |
| UQ-R2 | Supplier Credit Application projection semantics | Option A: `PurchaseOrder.paid_amount` remains unchanged. `paid_amount` represents actual cash paid only. `due_amount` decreases by applied Supplier Credit amount. Supplier Credit balance decreases. Supplier Payable decreases. Credit Application must not be represented as cash payment. | USER-SELECTED | Paid amount stays cash-only; credit affects due/payable/credit, not paid cash. Requires PO payable model design and projection rule approval | paid_amount শুধু নগদ; ক্রেডিট দিলে due কমবে, paid বাড়বে না |
| UQ-R3 | Payment status rules | Option A: No settlement = UNPAID; Partial settlement = PARTIAL; Fully settled = PAID; Full Supplier/Customer Credit settlement = PAID; Combined Cash + Credit full settlement = PAID. Important: paid_amount remains cash-only; Credit Application is separate Financial Ledger event; due_amount reflects both cash and credit settlement. Document exact formulas and identify ambiguity between purchase and sales projections. Do not invent formulas if existing source semantics are unclear. | USER-SELECTED | Status can be PAID even when cash paid is zero if fully settled by credit; formula must be due/total based, not paid-cash-only. Existing sales code semantics need verification before implementation. | পুরো সেটেল হলে PAID, এমনকি পুরোটা ক্রেডিট হলেও |
| UQ-R4 | Compensating transaction templates | Option A: Separate mapping template for each compensating scenario. Explicit Account, Account Kind, Direction, Amount, and line key. Original Event Reference mandatory. Audit fields: actor, reason, evidence_ref, original_event_ref, approval_ref. No compensating transaction until its specific template is approved. Automated reversal remains blocked after external settlement or credit usage, as applicable. Original ledger entries must never be deleted or modified. | USER-SELECTED | C8/S8/external-settlement compensating templates remain unresolved until each specific template is approved | প্রতিটি compensating পরিস্থিতির জন্য আলাদা অনুমোদিত টেমপ্লেট লাগবে |
| UQ-R5 | Clearing accounts initial use | Option A: CLEARING-RETURNS and CLEARING-CREDIT not mandatory in initial templates. Prefer direct Account Posting. Clearing Accounts may only be introduced when a specific approved event template requires them. No unauthorized account or posting rule creation. | USER-SELECTED | Confirms UQ3; clearing remains optional/conditional | শুরুতে clearing বাধ্যতামূলক নয়, direct posting অগ্রাধিকার |
| UQ-R6 | PO payable model design document | Option A: Prepare separate detailed Purchase Order Payable Model Design Document covering cash-only paid_amount, remaining due_amount, Supplier Credit Application tracking, Purchase Payment Allocation, Payment Status calculation, Financial Ledger to Purchase Order projection mapping, Reconciliation rules, Existing API compatibility, Prisma schema and migration impact, Backward compatibility and risks. No implementation authorization implied. | USER-SELECTED | This task creates that design document; design is not approval/implementation | আলাদা PO payable model design ডকুমেন্ট দরকার; এটা বাস্তবায়ন অনুমোদন নয় |

### UQ-R1–R6 Verification

| Check | Result | Evidence |
|---|---|---|
| UQ-R1 recorded exactly | PASS | One CASH-DEFAULT DECREASE total cash line; per-PO SUPPLIER_PAYABLE Payable DECREASE allocated amount; no forced double-entry balancing |
| UQ-R2 recorded exactly | PASS | paid_amount unchanged/cash-only; due_amount decreases by applied Supplier Credit; Supplier Credit balance decreases; Supplier Payable decreases; not cash payment |
| UQ-R3 recorded exactly | PASS | UNPAID/PARTIAL/PAID rules recorded; full credit settlement = PAID; combined cash+credit full settlement = PAID; paid_amount cash-only; credit separate ledger event; due reflects both cash and credit settlement; ambiguity must be documented |
| UQ-R4 recorded exactly | PASS | Separate template per scenario; explicit account/kind/direction/amount/line key; original event ref mandatory; audit fields listed; no compensating until specific template approved; automated reversal blocked as applicable; original ledger immutable |
| UQ-R5 recorded exactly | PASS | Clearing not mandatory initially; prefer direct posting; only specific approved event template may introduce; no unauthorized account/posting rule creation |
| UQ-R6 recorded exactly | PASS | Separate detailed PO payable model design doc required with listed coverage; no implementation authorization implied |

---

## 6. Decision Descriptions and Implications

| Area | Description | Key Implication | Status |
|---|---|---|---|
| Single-sided ledger | N2 + AD-03: positive amount, explicit INCREASE/DECREASE, no forced double-entry | Every line must be explicitly mapped; no silent balancing lines | USER-SELECTED |
| Credit application | Q1/Q2/N7/D4/D5/UQ-R2: separate event, affects credit and receivable/payable; for PO credit does not increase paid_amount | Projection semantics must separate cash paid vs credit settled | USER-SELECTED |
| Purchase allocation | D2/D14/UQ-R1: PurchasePaymentAllocation supports multi-PO; multi-PO cash uses one total cash line + per-PO payable companion lines | PPA-02 template now has selected structure; account/kind/direction selected by UQ-R1 | USER-SELECTED |
| Payment status | UQ-R3: status based on settlement; PAID when fully settled including full credit | Cannot compute PAID using `paid_amount == grand_total` where paid_amount is cash-only | USER-SELECTED |
| Compensating tx | N5/N8/UQ-R4/UQ7: no reversal-of-reversal; compensating requires approved template and audit metadata | No compensating template is final until specifically approved | USER-SELECTED / TEMPLATE UNRESOLVED |
| Reconciliation | AD-04/N6: read-only report + authorized manual correction; never auto-correct | Detection and correction are separate controlled workflows | USER-SELECTED |
| Historical data | D13: cutover from implementation date; no authoritative automatic backfill | Existing POs/payments need verified opening balances/reconciliation plan | USER-SELECTED |

---

## 7. User-selected vs Formally Business-approved Status

| Classification | Count | Items | Notes |
|---|---:|---|---|
| Formally business-approved (limited) | 1 | D1 | Business model only. Not implementation authorization. |
| USER-SELECTED | 38 | N1-N8, N9 (provisional selection), AD-01-AD-04, Q1-Q7, D2-D14, UQ3-UQ10, UQ-R1-UQ-R6 | Selected by user; not formal approval; not implementation authorization |
| USER-SELECTED / PROVISIONAL | 1+ | N9 provisional mapping; UQ6/UQ7 had partial template gaps; UQ-R1 resolves PPA-02 companion structure but templates remain provisional pending N9-final | Needs final approval |
| UNRESOLVED / NOT APPROVED | multiple | N9-final, compensating account/direction templates, PO paid-semantics for credit in reporting beyond UQ-R2 rule, payment status formula details per existing code semantics, schema reconciliation, D12 migration, R-05 migration, implementation | See sections 8-16 |

**Simple Bangla:** D1 ছাড়া সব সিদ্ধান্ত এখন USER-SELECTED। এগুলো গুরুত্বপূর্ণ, কিন্তু এগুলোকে formal business approval বা implementation authorization বলা যাবে না।

---

## 8. Provisional Decisions

| ID | Provisional Item | Why Provisional | Required Before Implementation |
|---|---|---|---|
| N9 | Final account mapping | Provisional mapping selected; N9-final not approved | Formal N9-final approval |
| UQ6/PPA templates | PPA-02/PPA-04/PPA-05 line templates | UQ-R1 resolves multi-PO cash companion structure; other template details still need approval | N9-final/template approval |
| UQ7/UQ-R4 | Compensating transaction templates | Metadata/structure selected; account/direction/amount/line key per scenario not approved | Specific approved compensating template per scenario |
| Q6 | Other payment methods | Non-default payment methods need separate business approval | Separate approval |
| UQ-R3 formulas | Exact status formulas against existing sales/purchase semantics | UQ-R3 gives rules; existing source semantics may differ | Verify existing behavior; approve exact formula |

---

## 9. Unresolved Decisions

| ID | Unresolved Item | Why Unresolved | Status |
|---|---|---|---|
| N9-final | Final account mapping approval | No explicit formal approval evidence | UNRESOLVED / NOT APPROVED |
| AD-03 original definition | Original repo question/options not found | Repo evidence gap; restated option selected | UNRESOLVED evidence gap / USER-SELECTED restated option |
| AD-04 original definition | Original repo question/options not found | Repo evidence gap; restated option selected | UNRESOLVED evidence gap / USER-SELECTED restated option |
| UQ-R4 templates | Specific compensating account/direction/amount/line-key templates | No scenario template approved | UNRESOLVED — USER APPROVAL REQUIRED |
| UQ-R3 formula detail | Exact formula for existing PurchaseOrder/SalesOrder projections and edge cases | UQ-R3 gives settlement rules; existing code/schema semantics incomplete for purchase side | UNRESOLVED — USER APPROVAL REQUIRED |
| PO credit-applied reporting | Whether to add credit_applied projection field(s) | UQ-R2 defines semantics; storage/projection field not approved | UNRESOLVED — USER APPROVAL REQUIRED |
| Schema reconciliation | Prisma schema drift resolution plan approval | Drift confirmed; no approval | UNRESOLVED / BLOCKED |
| D12 execution | PaymentHistory.updated_at additive migration approval/execution | Selected but not approved/executed | UNRESOLVED / BLOCKED |
| Migration authorization | Any R-05 migration | No authorization | NOT APPROVED |
| Implementation authorization | Any R-05 implementation | No authorization | NOT APPROVED |

---

## 10. Mapping Status

### 10.1 Summary (from consolidated matrix, updated by UQ-R1-R6)

| Group | Total | Supported by selected decisions | Provisional | Unresolved | UQ-R impact |
|---|---:|---:|---:|---:|---|
| Customer Events C1-C8 | 8 | 4 | 3 | 1 | UQ-R3/R4 affect status/compensating templates |
| Supplier Events S1-S8 | 8 | 4 | 3 | 1 | UQ-R2/R3/R4 affect payable/status/compensating |
| Purchase Payment Allocation P1-P9 | 9 | 6 | 2 | 1 | UQ-R1 resolves PPA-02 companion structure; UQ-R2/R3 affect projections/status |
| Sales Credit Application SC1-SC7 | 7 | 6 | 1 | 0 | UQ-R3 affects status semantics |
| System Accounts SYS-1..4 | 4 | 2 | 2 | 0 | UQ-R5 confirms clearing optional |
| **Total** | **36** | **22** | **11** | **3** | Counts adjusted conservatively; final approval still required |

> **Counting note:** "Supported by selected decisions" increased where UQ-R1/R2/R3/R5 directly resolved structure/semantics. Items remain **not formally approved** and **not implementation-ready**. C8/S8 compensating templates and some PPA projection semantics remain unresolved.

### 10.2 UQ-R1 Impact on PPA-02

| Line | FinancialAccount | Account Kind | Direction | Amount | Status |
|---|---|---|---|---:|---|
| L1 | CASH-DEFAULT | Cash/Bank | DECREASE | Total cash payment | USER-SELECTED (UQ-R1) |
| L2..Ln | SUPPLIER_PAYABLE (per PO) | Payable | DECREASE | Allocated amount for that PO | USER-SELECTED (UQ-R1) |
| Balancing | None | None | None | N/A | No forced double-entry balancing (N2, UQ-R1) |

---

## 11. Formal Approval Requirements

| Approval Needed | Why | Status |
|---|---|---|
| N9-final account mapping | Finalize ledger mapping/templates | NOT APPROVED |
| UQ-R4 compensating templates per scenario | Compensating tx cannot be posted without specific approved template | NOT APPROVED |
| UQ-R3 exact formula approval | Ensure consistency with existing sales/purchase semantics and cash-only paid_amount | NOT APPROVED |
| PurchaseOrder payable projection field/model approval | UQ-R2/R3/D2/D14 require design approval | NOT APPROVED |
| Schema reconciliation approval | Prisma drift/mismatch must be resolved by approved plan | NOT APPROVED |
| D12 migration approval | PaymentHistory.updated_at additive migration + compatibility guard | NOT APPROVED |
| R-05 migration authorization | Any schema change requires explicit authorization | NOT APPROVED |
| Implementation authorization | Any code change requires explicit authorization | NOT APPROVED |

---

## 12. Schema Reconciliation Blockers

| Blocker | Evidence | Impact | Status |
|---|---|---|---|
| Prisma schema drift | `prisma/schema.prisma` missing SalesOrder/SalesOrderItem/SalesOrderPayment/PurchaseReturn/PurchaseReturnItem/SalesReturn/SalesReturnItem; migrations exist (`20261120_add_sales_orders.sql`, `20261121_p0_purchase_sales_returns.sql`) | Prisma migrate/generate/db push unsafe | BLOCKED |
| PurchaseOrder missing payable/payment fields in schema/migration | `schema.prisma` PurchaseOrder L300-318 and initial migration L254-271 have no paid_amount/due_amount/payment_status | PO payable projection cannot be implemented without approved additive schema design | BLOCKED pending approval |
| PaymentHistory legacy shape | PaymentHistory supplier-only, no customer_id, no PO allocation link in current schema/migration | D2/D14 require additive compatible design | BLOCKED pending approval |

---

## 13. PaymentHistory.updated_at Mismatch

| Item | Evidence | Status |
|---|---|---|
| Schema | `prisma/schema.prisma` PaymentHistory L233-244: no `updatedAt` | CONFIRMED |
| Initial migration | `20240101_initial.sql` PaymentHistory L197-207: no `updated_at` | CONFIRMED |
| Service behavior | `services/database.service.ts` L3616 sets `updated_at = NOW()` in payment update; L3620 updates PaymentHistory | CONFIRMED |
| Selected decision | D12 Option A: additive migration + compatibility guard | USER-SELECTED |
| Approval/execution | No migration approval, no execution | NOT APPROVED / BLOCKED |

---

## 14. Prisma Schema Drift

| Area | schema.prisma | Migration/DB evidence | Status |
|---|---|---|---|
| Sales models | Missing | `20261120_add_sales_orders.sql` present | CONFIRMED DRIFT |
| Return models | Missing | `20261121_p0_purchase_sales_returns.sql` present | CONFIRMED DRIFT |
| PaymentHistory.updated_at | Missing | Service expects/writes updated_at | CONFIRMED MISMATCH |
| PurchaseOrder payable fields | Missing | UQ-R2/R3 require design; not currently present | CONFIRMED GAP / DESIGN PENDING |

**Rule:** No Prisma migrate dev/db push/generate from drifted state. Separate approved schema reconciliation required.

---

## 15. Migration Authorization Status

| Migration Area | Status | Note |
|---|---|---|
| D12 PaymentHistory.updated_at additive migration | NOT APPROVED | USER-SELECTED only |
| Prisma schema reconciliation migration/steps | NOT APPROVED | Separate approval required |
| R-05 FinancialAccount/Ledger/Allocation schema | NOT APPROVED | No schema authorization |
| Any production/remote migration | NOT APPROVED / OUT OF SCOPE | Local-only constraints apply |

---

## 16. Implementation Authorization Status

| Area | Status | Note |
|---|---|---|
| R-05 ledger implementation | NOT APPROVED | Documentation only |
| PurchaseOrder payable model implementation | NOT APPROVED | Design doc only |
| PaymentHistory compatibility code changes | NOT APPROVED | No code changes |
| Migration execution | NOT APPROVED | No DB changes |
| Production/remote deployment | NOT APPROVED | Out of scope |

---

## 17. Final Readiness Verdict

| Area | Verdict | Reason |
|---|---|---|
| Decision register readiness | **READY FOR REVIEW** | UQ-R1-R6 and prior decisions consolidated; statuses preserved |
| Formal business approval readiness | **PARTIAL / NO-GO** | D1 limited only; all others USER-SELECTED/not formally approved |
| N9-final mapping readiness | **NO-GO** | N9-final not approved; compensating templates unresolved |
| Purchase Order payable model design readiness | **READY FOR REVIEW (DESIGN ONLY)** | Separate design doc created; not approved/implemented |
| Schema reconciliation readiness | **NO-GO** | Drift and PaymentHistory mismatch confirmed; no approval |
| Migration readiness | **NO-GO** | No migration authorization |
| Implementation readiness | **NO-GO** | No implementation authorization |

**Final verdict:** **NO-GO for implementation/migration. READY FOR USER REVIEW/APPROVAL.**