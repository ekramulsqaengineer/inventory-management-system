# R-05 COR D01-D30 Business Approval Preparation Audit

## 1. Executive Summary

**Mode:** GOVERNANCE-ONLY / STRICTLY READ-ONLY. No approval, no implementation, no migration, no database writes.  
**Scope:** R05-COR-D01 through R05-COR-D30 (30 Correction Workflow decisions).  
**Purpose:** Prepare a business approval review package. This report does **not** approve, reject, defer, modify, or reinterpret any decision.

**Key finding:** All 30 decisions are recorded as **USER-SELECTED (chat-provided, 2026-11-23)** and **NOT FORMALLY APPROVED**. Repository source-definition register evidence for D1-D30 is **NOT FOUND** (GAP-001). No decision is implementation- or migration-authorized.

| Readiness | Count |
|---|---:|
| READY FOR BUSINESS REVIEW | 0 |
| BUSINESS CLARIFICATION REQUIRED | 7 |
| TECHNICAL CLARIFICATION REQUIRED | 10 |
| FINANCIAL / ACCOUNTING REVIEW REQUIRED | 4 |
| BLOCKED — SOURCE DEFINITION MISSING | 9 |
| **Total** | **30** |

> Counts reflect primary readiness classification; many decisions also require secondary reviews (Finance/Technical/Security). "BLOCKED — SOURCE DEFINITION MISSING" is used where the authoritative repo source definition is missing and the chat-provided record is insufficiently clear for business review without source confirmation.

## 2. Source Documents Reviewed

| Document | Status | Use |
|---|---|---|
| `docs/audits/r05-canonical-decision-register-governance-baseline.md` | FOUND | Canonical IDs, COR register, GAP-001 traceability |
| `docs/audits/r05-governance-baseline-verification-audit.md` | FOUND | Verification of preservation/warnings |
| `docs/audits/r05-p0-approval-evidence-resolution-audit.md` | FOUND | GAP-001 resolution status/evidence |
| `docs/audits/r05-gap-001-resolution-review.md` | FOUND | GAP-001 detailed review |
| `docs/audits/r05-canonical-decision-id-registry.md` | FOUND | COR D1-D30 canonical mapping/source gap |
| `docs/audits/r05-updated-consolidated-decision-register.md` | FOUND | UQ-R/correction context |
| `docs/audits/r05-d1-d30-decision-consistency-gap-audit.md` | FOUND | D1-D30 inventory, conflicts, open questions |
| `docs/audits/r05-decision-evidence-consolidation-approval-boundary-audit.md` | FOUND | Approval boundary/classification |

## 3. Decision Register D01-D30

> **Source-definition warning:** D1-D30 definitions below are recorded as provided in chat (2026-11-23) and captured in audit docs. Repository decision-register source definitions were **NOT FOUND**. All entries are USER-SELECTED, NOT FORMALLY APPROVED.

| Canonical ID | Original ID | Exact Original Question/Problem (chat-provided record) | User-Selected Option | Exact Selected Option Meaning (as recorded) | Business Objective | Financial Impact | Operational Impact | Technical Impact | Related Decisions | Dependencies | Known Ambiguity | Existing Evidence | Formal Approval Status |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| R05-COR-D01 | D1 | PurchaseOrder credit_applied_amount projection? | A | Add separate `credit_applied_amount` projection field to PurchaseOrder. | Track supplier credit applied separately from cash paid. | Affects PO payable/settlement reporting. | AP/ops visibility for credit-applied POs. | PO schema/projection/API change. | UQ-R2,UQ-R3,R05-PAY-D14 | PO payable model, N9-final | Store vs derive; source of truth. | D1-D30 gap audit; chat-provided; SOURCE DEFINITION NOT FOUND IN REPO | NOT FORMALLY APPROVED |
| R05-COR-D02 | D2 | SalesOrder credit_applied_amount projection? | A | Add separate `credit_applied_amount` projection field to SalesOrder. | Track customer credit applied separately from cash. | Affects receivable/settlement reporting. | Sales/AR visibility. | SO schema/projection/API change. | R05-PAY-D04,D05,UQ-R3 | SO settlement model | Alignment with existing paidAmount cash semantics. | Chat-provided; SOURCE DEFINITION NOT FOUND IN REPO | NOT FORMALLY APPROVED |
| R05-COR-D03 | D3 | Zero-value order payment status? | C | Use `NO_PAYMENT_REQUIRED`. | Avoid misleading unpaid/paid status for zero-value orders. | Prevents incorrect AR/AP aging signals. | Ops/reporting edge-case handling. | Status enum/domain change. | R05-COR-D05,D06 | Status model | Zero-total definition; existing title-case statuses. | Chat-provided; SOURCE DEFINITION NOT FOUND IN REPO | NOT FORMALLY APPROVED |
| R05-COR-D04 | D4 | Over-settlement handling? | A | Reject entire transaction; no silent clamping or automatic excess credit creation. | Prevent overpayment/over-credit errors. | Protects cash/credit accuracy. | Users must correct amount; clearer failure. | Validation in payment/settlement flows. | UQ-R2,UQ-R3 | Validation rules | Minor-unit/epsilon tolerance undefined. | Chat-provided; SOURCE DEFINITION NOT FOUND IN REPO | NOT FORMALLY APPROVED |
| R05-COR-D05 | D5 | Zero-value order ledger event? | A | No FinancialTransaction or Ledger Line for zero-value orders. | Avoid meaningless ledger noise. | No ledger impact for zero-value cases. | Simpler ops; audit traceability question. | Posting rule conditionality. | R05-COR-D03,N3 | Audit policy | Non-financial audit event needed? | Chat-provided; SOURCE DEFINITION NOT FOUND IN REPO | NOT FORMALLY APPROVED |
| R05-COR-D06 | D6 | Payment status naming/enum? | A | Uppercase API/database enum: UNPAID, PARTIAL, PAID, NO_PAYMENT_REQUIRED. UI may display human-friendly labels. Existing API compatibility must be reviewed. | Standardize status domain. | Reporting consistency impact. | UI/API consumers affected. | Enum migration, API contract, compatibility. | R05-COR-D03,UQ-R3 | Migration/compat approval | Backward compatibility and mapping. | Chat-provided; SOURCE DEFINITION NOT FOUND IN REPO | NOT FORMALLY APPROVED |
| R05-COR-D07 | D7 | Ledger and projection update atomicity? | A | Same atomic database transaction. Rollback all on failure. | Prevent ledger/projection drift. | Financial integrity protection. | Fewer reconciliation incidents. | Transaction boundary design. | N6,UQ9 | Tx boundaries | Async/external boundaries. | Chat-provided; SOURCE DEFINITION NOT FOUND IN REPO | NOT FORMALLY APPROVED |
| R05-COR-D08 | D8 | Reconciliation mismatch handling? | A | Read-only reconciliation report plus separately authorized manual correction workflow. | Detect mismatches without unsafe auto-fix. | Reduces unauthorized financial mutation risk. | Manual investigation workflow needed. | Recon/reporting/correction tooling. | AD-04,N6 | Correction model | Correction scope/authority. | Chat-provided; SOURCE DEFINITION NOT FOUND IN REPO | NOT FORMALLY APPROVED |
| R05-COR-D09 | D9 | Manual correction approval? | A | Maker-Checker. Request creator cannot approve own request. | Segregation of duties. | Reduces fraud/error risk. | Approval workflow needed. | RBAC/workflow state model. | D22,D24 | RBAC | Role implementation. | Chat-provided; SOURCE DEFINITION NOT FOUND IN REPO | NOT FORMALLY APPROVED |
| R05-COR-D10 | D10 | Correction execution model? | A | Separate compensating/correction FinancialTransaction. Original Ledger Entries remain immutable. | Preserve audit trail. | Ledger integrity; correction traceability. | Correction posting workflow. | Ledger posting model/templates. | N5,N8,UQ-R4 | Ledger templates | Template approval; D17 tension. | Chat-provided; SOURCE DEFINITION NOT FOUND IN REPO | NOT FORMALLY APPROVED |
| R05-COR-D11 | D11 | Correction idempotency? | A | Unique idempotency key per correction request. Duplicate execution must not create duplicate posting. | Prevent duplicate corrections. | Prevents financial duplication. | Safe retries/ops handling. | Idempotency key/storage. | N4,D19 | Idempotency model | Key lineage across retries. | Chat-provided; SOURCE DEFINITION NOT FOUND IN REPO | NOT FORMALLY APPROVED |
| R05-COR-D12 | D12 | Pending correction expiry? | C | No automatic expiry. Pending requests remain pending until action. | Avoid unintended loss of pending work. | No direct ledger impact. | Backlog/stale request management risk. | Queue/state management. | D15,D20 | Ops policy | Stale backlog control. | Chat-provided; SOURCE DEFINITION NOT FOUND IN REPO | NOT FORMALLY APPROVED |
| R05-COR-D13 | D13 | Rejected correction handling? | A | Preserve as REJECTED with reason, checker identity and timestamp. No deletion. | Auditability. | Supports financial audit trail. | Review history visible. | Audit storage/model. | D20 | Audit storage | Retention policy. | Chat-provided; SOURCE DEFINITION NOT FOUND IN REPO | NOT FORMALLY APPROVED |
| R05-COR-D14 | D14 | Correction amount rule? | A | Correction amount must equal verified reconciliation mismatch. No greater or smaller amount accepted. | Prevent arbitrary corrections. | Limits financial adjustment risk. | May require new request if mismatch changes. | Validation against snapshot. | D15,D16 | Reconciliation snapshot | Tolerance/rounding. | Chat-provided; SOURCE DEFINITION NOT FOUND IN REPO | NOT FORMALLY APPROVED |
| R05-COR-D15 | D15 | Stale snapshot handling? | A | Reconcile again before approval. If changed, old request becomes STALE. New request requires new verified snapshot. | Prevent approval on outdated data. | Protects correction accuracy. | Extra rework when data changes. | Snapshot/version workflow. | D14,D16 | Reconciliation engine | Snapshot definition. | Chat-provided; SOURCE DEFINITION NOT FOUND IN REPO | NOT FORMALLY APPROVED |
| R05-COR-D16 | D16 | Correction race condition? | A | Lock + version check + atomic approval, final reconciliation and execution. Rollback if snapshot changes. | Prevent concurrent conflicting corrections. | Financial integrity under concurrency. | Potential contention/delays. | Locking/versioning/tx design. | D7,D17 | Concurrency control | Critical section scope. | Chat-provided; SOURCE DEFINITION NOT FOUND IN REPO | NOT FORMALLY APPROVED |
| R05-COR-D17 | D17 | Execution failure handling? | A | Complete atomic rollback. No partial ledger/projection write. Approved request remains approved with execution failure recorded separately. | No partial financial writes. | Protects ledger/projection consistency. | Needs failure-record persistence model. | Tx boundary + failure persistence. | D18,D19 | Tx boundary | Where failure record persists if rollback complete. | Chat-provided; SOURCE DEFINITION NOT FOUND IN REPO | NOT FORMALLY APPROVED |
| R05-COR-D18 | D18 | Automatic execution retry? | A | Maximum 3 automatic attempts. Then EXECUTION_FAILED and Manual Review. | Limit uncontrolled retries. | Reduces duplicate-posting risk if controlled. | Ops manual review queue. | Retry orchestration/state. | D17,D19 | Retry model | Tension with D17 rollback/failure record. | Chat-provided; SOURCE DEFINITION NOT FOUND IN REPO | NOT FORMALLY APPROVED |
| R05-COR-D19 | D19 | Manual retry after failure? | A | New Maker-Checker approved retry request. Preserve original idempotency and execution history. No duplicate correction posting. | Controlled recovery. | Prevents duplicate correction. | Additional approval workload. | Retry lineage/idempotency model. | D11,D17,D18 | Retry lineage | "Preserve original idempotency" ambiguous. | Chat-provided; SOURCE DEFINITION NOT FOUND IN REPO | NOT FORMALLY APPROVED |
| R05-COR-D20 | D20 | Pending request cancellation? | A | Maker may cancel pending request. Preserve cancellation actor, reason and timestamp. Approved/Executed cannot use this cancellation path. | Allow safe withdrawal of pending work. | Low direct financial impact. | Handles abandoned requests. | Request state machine. | D21,D13 | Request state | Approved-but-not-executed withdrawal gap. | Chat-provided; SOURCE DEFINITION NOT FOUND IN REPO | NOT FORMALLY APPROVED |
| R05-COR-D21 | D21 | Pending request modification? | B | Pending request cannot be edited. Cancel old request and create a new request. | Preserve request integrity. | Audit clarity. | More requests, simpler history. | Immutable request model. | D20 | Request state | UX for cloning/cancel+recreate. | Chat-provided; SOURCE DEFINITION NOT FOUND IN REPO | NOT FORMALLY APPROVED |
| R05-COR-D22 | D22 | Permission boundaries? | A | Maker: Create/Cancel. Checker: Approve/Reject. System: Execute. Admin: Access/config only. Admin no automatic financial approval rights. | Segregation of duties. | Reduces unauthorized financial action risk. | Role assignment/training. | RBAC enforcement. | D23,D24 | RBAC | Role mapping to existing system. | Chat-provided; SOURCE DEFINITION NOT FOUND IN REPO | NOT FORMALLY APPROVED |
| R05-COR-D23 | D23 | Checker delegation? | A | Authorized delegated checker allowed. Delegation must have approval, start/end time and audit history. | Continuity during absence. | Controlled risk if audited. | Delegation admin process. | Delegation model/audit. | D22,D24 | Delegation model | Delegation scope and authority. | Chat-provided; SOURCE DEFINITION NOT FOUND IN REPO | NOT FORMALLY APPROVED |
| R05-COR-D24 | D24 | Self-approval prohibition? | A | Maker cannot approve own request, even when delegated checker. | Strong SoD control. | Prevents self-approval fraud. | May block urgent flows; needs delegation planning. | Identity/role checks. | D22,D23 | RBAC enforcement | Identity proof. | Chat-provided; SOURCE DEFINITION NOT FOUND IN REPO | NOT FORMALLY APPROVED |
| R05-COR-D25 | D25 | Approval/execute/automated verification? | A | Checker approves. System executes. Automated reconciliation verifies. Checker cannot directly change ledger/projection. | Controlled correction lifecycle. | Limits manual financial mutation. | Needs automated verification ops. | Workflow/orchestration. | D26-D29 | Verification model | Timing/consistency windows. | Chat-provided; SOURCE DEFINITION NOT FOUND IN REPO | NOT FORMALLY APPROVED |
| R05-COR-D26 | D26 | Verification mismatch handling? | A | Do not automatically reverse committed correction. Set verification failure and require investigation/manual review. | Avoid unsafe auto-reversal. | Risk of committed wrong state remains. | Investigation queue required. | Verification/investigation workflow. | D27,D28 | Investigation workflow | Committed wrong-state handling. | Chat-provided; SOURCE DEFINITION NOT FOUND IN REPO | NOT FORMALLY APPROVED |
| R05-COR-D27 | D27 | Verification status model? | A | Separate verification status: PENDING_VERIFICATION, VERIFIED, VERIFICATION_FAILED, MANUAL_REVIEW_REQUIRED. | Visibility into verification state. | Supports auditability. | Ops monitoring. | State model separation. | D25,D26,D28 | State model | Domain separation from correction status. | Chat-provided; SOURCE DEFINITION NOT FOUND IN REPO | NOT FORMALLY APPROVED |
| R05-COR-D28 | D28 | Verification retry? | A | Maximum 3 automatic verification attempts. Then MANUAL_REVIEW_REQUIRED. No correction reversal. | Limit retry loops. | Avoids reversal risk; leaves investigation. | Manual review load. | Retry scheduler/state. | D26,D29 | Retry model | Scheduling/backoff undefined. | Chat-provided; SOURCE DEFINITION NOT FOUND IN REPO | NOT FORMALLY APPROVED |
| R05-COR-D29 | D29 | Verification attempt idempotency? | A | Unique idempotency key per verification attempt. No duplicate result for same attempt. | Prevent duplicate verification records. | Audit/reporting integrity. | Cleaner ops evidence. | Idempotency keying. | D28,D30 | Attempt model | Key format. | Chat-provided; SOURCE DEFINITION NOT FOUND IN REPO | NOT FORMALLY APPROVED |
| R05-COR-D30 | D30 | Verification evidence retention? | A | Permanently preserve verification reports, snapshots, results, attempts, errors, references and history. | Strong audit trail. | Supports forensic accounting. | Storage/privacy/retention ops burden. | Evidence storage, access controls. | D27-D29 | Storage/security | Privacy/legal retention conflict; "permanent" policy risk. | Chat-provided; SOURCE DEFINITION NOT FOUND IN REPO | NOT FORMALLY APPROVED |

## 4. Per-Decision Business Impact

| Decision ID | Business Impact | Financial Impact | Operational Impact | Risk if Approved Without Clarification |
|---|---|---|---|---|
| R05-COR-D01 | Clear PO credit-applied visibility | Misstated payable/settlement if wrong | AP confusion if projection drifts | High - projection/source-of-truth ambiguity |
| R05-COR-D02 | Clear SO credit-applied visibility | Misstated receivable/settlement | AR confusion | High - cash vs credit semantics |
| R05-COR-D03 | Correct zero-value status | Prevents false aging signals | Edge-case handling | Medium - status domain migration |
| R05-COR-D04 | Prevents over-settlement | Protects cash/credit accuracy | User correction workload | Medium - tolerance rules undefined |
| R05-COR-D05 | Avoids meaningless ledger lines | No zero-value financial posting | Audit traceability gap | Medium - audit evidence expectations |
| R05-COR-D06 | Standardized status enum | Reporting consistency | API/UI compatibility work | High - breaking contract/migration risk |
| R05-COR-D07 | Atomic ledger/projection integrity | Prevents financial drift | Fewer recon incidents | High - tx boundary complexity |
| R05-COR-D08 | Controlled mismatch handling | Reduces unauthorized mutation | Manual investigation process | High - correction workflow undefined |
| R05-COR-D09 | SoD for corrections | Fraud/error reduction | Approval latency | High - RBAC missing |
| R05-COR-D10 | Immutable correction audit trail | Preserves ledger integrity | Correction operations overhead | High - template/model undefined |
| R05-COR-D11 | Prevents duplicate corrections | Prevents duplicate financial posting | Safer retries | High - idempotency lineage ambiguity |
| R05-COR-D12 | No accidental pending loss | Low direct | Backlog growth/stale items | Medium - ops control gap |
| R05-COR-D13 | Rejected-request audit trail | Audit support | Review traceability | Low/Medium - retention policy |
| R05-COR-D14 | Limits correction amount | Limits adjustment risk | Rework on changed mismatch | Medium - tolerance/rounding |
| R05-COR-D15 | Prevents stale approvals | Protects correction accuracy | Extra rework | Medium - snapshot definition |
| R05-COR-D16 | Concurrency safety | Prevents conflicting financial writes | Possible contention | High - lock/version design |
| R05-COR-D17 | No partial writes | Strong consistency | Failure persistence complexity | Critical - rollback vs persistence tension |
| R05-COR-D18 | Limits auto retries | Reduces runaway retries | Manual review queue | High - retry persistence/duplication risk |
| R05-COR-D19 | Controlled manual retry | Prevents duplicate posting | Approval workload | Critical - idempotency lineage ambiguity |
| R05-COR-D20 | Pending cancellation possible | Low direct | Backlog control | Medium - approved-not-executed gap |
| R05-COR-D21 | Immutable pending requests | Audit clarity | More cancel/recreate ops | Low - UX/process |
| R05-COR-D22 | Clear permission boundaries | Reduces unauthorized action | Role management | High - RBAC mapping missing |
| R05-COR-D23 | Delegation continuity | Controlled if audited | Delegation admin | High - delegation governance |
| R05-COR-D24 | Prevents self-approval | Strong anti-fraud control | Availability constraints | High - identity enforcement |
| R05-COR-D25 | Controlled correction lifecycle | Limits manual mutation | Verification ops dependency | High - orchestration complexity |
| R05-COR-D26 | Avoids unsafe auto-reversal | Committed wrong-state risk remains | Investigation workload | Critical - wrong committed correction handling |
| R05-COR-D27 | Verification visibility | Auditability | Monitoring needed | Medium - state model separation |
| R05-COR-D28 | Limits verification retries | Avoids reversal risk | Manual review | Medium - scheduling/backoff |
| R05-COR-D29 | Verification idempotency | Evidence integrity | Cleaner records | Medium - key format |
| R05-COR-D30 | Permanent evidence retention | Forensic audit support | Storage/privacy/compliance cost | High - legal/retention/privacy conflict |

## 5. Approval Readiness Matrix

| Decision ID | Selected Option | Primary Readiness | Business Review | Finance/Accounting Review | Technical/Architecture Review | Security/RBAC Review | Legal/Compliance Review | Required Approving Authority (Category) | Open Questions |
|---|---|---|---|---|---|---|---|---|---|
| R05-COR-D01 | A | FINANCIAL / ACCOUNTING REVIEW REQUIRED | Required | Required | Required | Not primary | Not primary | Finance/Accounting Authority; Business Owner; Technical Authority | Store vs derive? projection source of truth? |
| R05-COR-D02 | A | FINANCIAL / ACCOUNTING REVIEW REQUIRED | Required | Required | Required | Not primary | Not primary | Finance/Accounting Authority; Business Owner; Technical Authority | SO cash/credit semantics alignment? |
| R05-COR-D03 | C | BUSINESS CLARIFICATION REQUIRED | Required | Required | Required | Not primary | Not primary | Business Owner; Finance/Accounting Authority | Zero-total definition; reporting treatment? |
| R05-COR-D04 | A | FINANCIAL / ACCOUNTING REVIEW REQUIRED | Required | Required | Required | Not primary | Not primary | Finance/Accounting Authority; Business Owner | Tolerance/epsilon/minor-unit policy? |
| R05-COR-D05 | A | BUSINESS CLARIFICATION REQUIRED | Required | Required | Required | Not primary | Optional | Business Owner; Finance/Accounting Authority; Compliance/Audit Authority | Non-financial audit event required? |
| R05-COR-D06 | A | TECHNICAL CLARIFICATION REQUIRED | Required | Optional | Required | Not primary | Not primary | Business Owner; Technical Authority; Finance/Accounting Authority | Backward compatibility/API contract/migration plan? |
| R05-COR-D07 | A | TECHNICAL CLARIFICATION REQUIRED | Required | Required | Required | Not primary | Not primary | Technical Authority; Finance/Accounting Authority; Business Owner | Async/external boundary exceptions? |
| R05-COR-D08 | A | BUSINESS CLARIFICATION REQUIRED | Required | Required | Required | Required | Optional | Business Owner; Finance/Accounting Authority; Security/Governance Authority | Correction scope/authority/SLA? |
| R05-COR-D09 | A | TECHNICAL CLARIFICATION REQUIRED | Required | Optional | Required | Required | Optional | Security/Governance Authority; Business Owner; Technical Authority | Role model and enforcement? |
| R05-COR-D10 | A | FINANCIAL / ACCOUNTING REVIEW REQUIRED | Required | Required | Required | Optional | Optional | Finance/Accounting Authority; Business Owner; Technical Authority | Compensating template approval; D17 interaction? |
| R05-COR-D11 | A | TECHNICAL CLARIFICATION REQUIRED | Required | Required | Required | Not primary | Not primary | Technical Authority; Finance/Accounting Authority | Idempotency key lineage across retries? |
| R05-COR-D12 | C | BUSINESS CLARIFICATION REQUIRED | Required | Optional | Optional | Not primary | Not primary | Business Owner; Operations Authority | Stale backlog control/SLA? |
| R05-COR-D13 | A | BUSINESS CLARIFICATION REQUIRED | Required | Optional | Optional | Optional | Required | Business Owner; Compliance/Audit Authority | Retention/privacy policy? |
| R05-COR-D14 | A | BUSINESS CLARIFICATION REQUIRED | Required | Required | Required | Not primary | Not primary | Business Owner; Finance/Accounting Authority | Rounding/tolerance when mismatch tiny? |
| R05-COR-D15 | A | TECHNICAL CLARIFICATION REQUIRED | Required | Required | Required | Not primary | Not primary | Technical Authority; Finance/Accounting Authority; Business Owner | Snapshot definition/version source? |
| R05-COR-D16 | A | TECHNICAL CLARIFICATION REQUIRED | Required | Required | Required | Not primary | Not primary | Technical Authority; Finance/Accounting Authority | Lock granularity/critical section? |
| R05-COR-D17 | A | BLOCKED — SOURCE DEFINITION MISSING | Required | Required | Required | Required | Optional | Business Owner; Finance/Accounting Authority; Technical Authority; Security/Governance Authority | Failure record persistence vs complete rollback; authoritative source definition not in repo |
| R05-COR-D18 | A | BLOCKED — SOURCE DEFINITION MISSING | Required | Required | Required | Required | Optional | Business Owner; Finance/Accounting Authority; Technical Authority | Retry attempt persistence under D17; authoritative source definition not in repo |
| R05-COR-D19 | A | BLOCKED — SOURCE DEFINITION MISSING | Required | Required | Required | Required | Optional | Business Owner; Finance/Accounting Authority; Technical Authority; Security/Governance Authority | "Preserve original idempotency" meaning; authoritative source definition not in repo |
| R05-COR-D20 | A | BLOCKED — SOURCE DEFINITION MISSING | Required | Optional | Required | Required | Optional | Business Owner; Security/Governance Authority; Technical Authority | Approved-but-not-executed withdrawal gap; authoritative source definition not in repo |
| R05-COR-D21 | B | BUSINESS CLARIFICATION REQUIRED | Required | Optional | Optional | Optional | Not primary | Business Owner; Operations Authority | Cancel/recreate UX and audit linkage? |
| R05-COR-D22 | A | BLOCKED — SOURCE DEFINITION MISSING | Required | Optional | Required | Required | Optional | Security/Governance Authority; Business Owner; Technical Authority | Role mapping to existing system; authoritative source definition not in repo |
| R05-COR-D23 | A | BLOCKED — SOURCE DEFINITION MISSING | Required | Optional | Required | Required | Optional | Security/Governance Authority; Business Owner | Delegation scope/approval/expiry enforcement; authoritative source definition not in repo |
| R05-COR-D24 | A | BLOCKED — SOURCE DEFINITION MISSING | Required | Optional | Required | Required | Optional | Security/Governance Authority; Business Owner | Identity proof in all flows; authoritative source definition not in repo |
| R05-COR-D25 | A | TECHNICAL CLARIFICATION REQUIRED | Required | Required | Required | Required | Optional | Technical Authority; Security/Governance Authority; Finance/Accounting Authority | Verification timing and failure windows? |
| R05-COR-D26 | A | BLOCKED — SOURCE DEFINITION MISSING | Required | Required | Required | Required | Optional | Business Owner; Finance/Accounting Authority; Security/Governance Authority | Committed wrong-state investigation workflow; authoritative source definition not in repo |
| R05-COR-D27 | A | TECHNICAL CLARIFICATION REQUIRED | Required | Optional | Required | Optional | Not primary | Technical Authority; Business Owner | State domain separation from correction status? |
| R05-COR-D28 | A | TECHNICAL CLARIFICATION REQUIRED | Required | Optional | Required | Optional | Not primary | Technical Authority; Operations Authority | Retry scheduling/backoff/alerting? |
| R05-COR-D29 | A | TECHNICAL CLARIFICATION REQUIRED | Required | Optional | Required | Not primary | Not primary | Technical Authority; Finance/Accounting Authority | Idempotency key format/scope? |
| R05-COR-D30 | A | BLOCKED — SOURCE DEFINITION MISSING | Required | Optional | Required | Required | Required | Compliance/Legal Authority; Security/Governance Authority; Business Owner | "Permanent" retention vs privacy/legal; authoritative source definition not in repo |

## 6. Cross-Decision Consistency Findings

| Finding ID | Severity | Decisions | Type | Description | Status | Required Action |
|---|---|---|---|---|---|---|
| CCF-001 | High | D17,D18,D19 | State/Retry conflict | D17 requires complete atomic rollback with no partial write, but also states approved request remains approved with execution failure recorded separately. D18 requires max 3 auto attempts and then EXECUTION_FAILED/Manual Review. D19 requires new retry request preserving original idempotency/execution history. Failure-record persistence and retry lineage are ambiguous. | UNRESOLVED | Define authoritative workflow/state model before approval. |
| CCF-002 | High | D20,D16,D17 | State transition gap | D20 allows maker cancellation only for pending requests; Approved/Executed excluded. No explicit path for approved-but-not-executed withdrawal when execution cannot proceed. | UNRESOLVED | Business/technical decision required. |
| CCF-003 | High | D11,D19 | Idempotency ambiguity | D11 keys correction request; D19 says "preserve original idempotency" for new retry request. Key lineage/reuse rules unclear. | UNRESOLVED | Define idempotency key schema and lineage. |
| CCF-004 | High | D9,D22,D23,D24 | RBAC/SoD dependency | Maker-checker, delegation, and self-approval prohibition require role model, identity proof, and enforcement design not present in repo evidence. | UNRESOLVED | Security/RBAC approval required. |
| CCF-005 | Medium | D5,D13,D30 | Audit/retention tension | D5 avoids ledger lines for zero-value orders; D13/D30 require strong audit preservation. Need non-financial audit event policy for zero-value cases. | UNRESOLVED | Business/compliance clarification. |
| CCF-006 | Medium | D3,D6,UQ-R3 | Status domain compatibility | D3 adds NO_PAYMENT_REQUIRED; D6 moves to uppercase enums; existing SalesOrder uses Unpaid/Partial/Paid. | UNRESOLVED | Compatibility/migration approval required. |
| CCF-007 | High | D10,D26 | Immutability vs wrong committed state | D10 preserves immutable original ledger; D26 forbids auto-reversal on verification mismatch. Committed wrong correction may remain until manual investigation. | UNRESOLVED | Investigation/compensating workflow approval. |
| CCF-008 | Medium | D14,D15,D16 | Snapshot/amount strictness | Exact mismatch amount + stale snapshot + lock/version check is strict; rounding/tolerance and snapshot source undefined. | UNRESOLVED | Finance/technical clarification. |
| CCF-009 | Medium | D30 | Legal/compliance risk | "Permanently preserve" may conflict with privacy/retention/legal obligations. | UNRESOLVED | Legal/compliance review. |
| CCF-010 | Critical | D1-D30 source | Source definition gap | All D1-D30 definitions are chat-provided; repo authoritative decision register source not found. | UNRESOLVED | GAP-001 resolution required. |

## 7. D17-D19 Detailed Review

| Topic | D17 | D18 | D19 | Consistency/Risk | Required Clarification |
|---|---|---|---|---|---|
| Execution failure | Complete atomic rollback; no partial ledger/projection write; approved request remains approved with execution failure recorded separately | Max 3 auto attempts; then EXECUTION_FAILED and Manual Review | Manual retry creates new Maker-Checker approved retry request | **Tension:** D17 rollback implies no persisted financial write, but "failure recorded separately" and D18 attempts require durable attempt/failure persistence model. | Define where failure/attempt records persist (separate non-financial audit/workflow tables) within or outside rollback boundary. |
| Retry limit | N/A | Max 3 automatic attempts | Manual retry after review/approval | **Potential gap:** Are manual retries limited? Can repeated manual retries occur indefinitely? | Define manual retry policy/limits/escalation. |
| Idempotency | Prevents partial write by rollback | Retries must not duplicate posting | "Preserve original idempotency and execution history; no duplicate correction posting" | **Ambiguity:** New retry request may need new request ID but linked idempotency lineage. "Preserve original idempotency" unclear. | Define idempotency key format: original request key, retry-request key, execution attempt key, lineage relation. |
| Approval state | Request remains approved with execution failure recorded separately | After 3 failures, EXECUTION_FAILED and Manual Review | New Maker-Checker approved retry request | **Gap:** Approved-but-not-executed and EXECUTION_FAILED states need explicit state machine. | Define status model: APPROVED, EXECUTION_IN_PROGRESS, EXECUTION_FAILED, MANUAL_REVIEW_REQUIRED, RETRY_REQUESTED etc., with allowed transitions. |
| Audit history | Failure recorded separately | Attempt count/status implied | Preserve original idempotency and execution history | **Dependency:** D13/D30-style audit retention applies. | Confirm immutable audit/event log for attempts and retries. |

**D17-D19 verdict:** **NOT READY FOR APPROVAL.** Critical clarification required before business approval.

## 8. Required Approval Authorities

| Authority Category | Decisions Requiring Review | Role in Approval |
|---|---|---|
| Business Owner / Product Governance Authority | All D01-D30 | Confirms business intent, scope, operational acceptability. |
| Finance / Accounting Authority | D01-D05,D07,D08,D10,D11,D14-D19,D25,D26 | Confirms financial correctness, ledger impact, settlement/reporting treatment. |
| Technical / Architecture Authority | D01-D12,D14-D20,D22-D30 | Confirms feasibility, state model, idempotency, schema/API/tx implications. |
| Security / RBAC / Governance Authority | D08,D09,D17-D20,D22-D26,D30 | Confirms SoD, RBAC, delegation, audit access, evidence protection. |
| Compliance / Legal / Audit Authority | D05,D13,D26,D30 (and as needed) | Confirms retention, privacy, audit evidence, legal defensibility. |
| Operations Authority | D12,D20,D21,D28 | Confirms queue/backlog/manual review operational viability. |

## 9. Required Supporting Evidence

| Evidence Needed | Applies To | Why Required | Current Status |
|---|---|---|---|
| Authoritative repo decision-register source for D1-D30 | All | Resolve GAP-001 source-definition gap | NOT FOUND |
| Formal business approval records per decision/group | All | Required for FORMALLY BUSINESS-APPROVED status | NOT FOUND |
| D17-D19 workflow state machine and idempotency lineage spec | D17-D19,D11 | Resolve critical ambiguity | NOT FOUND |
| RBAC/SoD/delegation model | D9,D22-D24 | Security/governance approval | NOT FOUND |
| Status compatibility plan (title-case -> uppercase + NO_PAYMENT_REQUIRED) | D3,D6 | Prevent breaking change | NOT FOUND |
| Compensating transaction templates | D10,D26 and related | Financial posting control | NOT FOUND |
| Verification/investigation workflow | D25-D29 | Committed wrong-state handling | NOT FOUND |
| Retention/privacy/legal policy for verification evidence | D30,D13 | Compliance | NOT FOUND |
| Reconciliation snapshot definition | D14-D16 | Correction correctness | NOT FOUND |

## 10. Unresolved Questions

| Q ID | Decision(s) | Question | Why It Matters | Required Authority |
|---|---|---|---|---|
| Q-001 | All | Can chat-provided D1-D30 definitions be accepted as authoritative source for business approval, or must they be republished/confirmed in repo first? | GAP-001 source evidence gap | Business/Governance |
| Q-002 | D01-D02 | Are credit_applied_amount projections stored fields or derived views? | Source of truth/drift | Finance/Technical |
| Q-003 | D03,D06 | How will NO_PAYMENT_REQUIRED and uppercase enums map to existing Unpaid/Partial/Paid data and APIs? | Compatibility | Business/Technical |
| Q-004 | D05 | Is a non-financial audit event required when no ledger line is posted for zero-value orders? | Audit traceability | Business/Compliance |
| Q-005 | D17-D19 | Where are execution failure/attempt records persisted if D17 requires complete rollback? | State/audit integrity | Technical/Finance |
| Q-006 | D19 | What does "preserve original idempotency" mean for a new retry request? | Duplicate-posting risk | Technical/Finance |
| Q-007 | D20 | What is the path for approved-but-not-executed requests that must be withdrawn? | Workflow dead-end | Business/Technical |
| Q-008 | D22-D24 | How do maker/checker/admin roles map to current system roles and identity model? | Enforceability | Security/Technical |
| Q-009 | D26 | If a committed correction is wrong, what investigation/compensating workflow is allowed? | Financial integrity | Finance/Business/Security |
| Q-010 | D30 | Is "permanent" retention legally acceptable, or must retention be policy-based with legal hold? | Compliance/privacy | Legal/Compliance/Security |

## 11. Blank Business Approval Templates

### 11.1 Compact Template (use per decision)

| Field | Value |
|---|---|
| Canonical Decision ID | R05-COR-D__ |
| Decision title | |
| Original requirement | |
| Selected option | |
| Business impact | |
| Financial impact | |
| Risk assessment | |
| Dependencies | |
| Approval decision | PENDING / APPROVE / REJECT / DEFER |
| Approving authority category | |
| Approver identity | |
| Approval date | |
| Approval scope | |
| Conditions | |
| Evidence/reference | |
| Comments | |

### 11.2 Template Coverage

Templates required for: R05-COR-D01 through R05-COR-D30 (30 decisions). All approval fields above must remain blank or PENDING until an authorized human approval process completes. This report does not fill them.

## 12. P0 GAP-001 Traceability

| GAP | Requirement | COR Decisions Impacted | Current Status | This Report Contribution | Remaining for GAP-001 Resolution |
|---|---|---|---|---|---|
| GAP-001 | Are D1-D30 correction workflow definitions formally approved and entered into repo decision register? | R05-COR-D01-D30 | MULTIPLE ACTIONS REQUIRED (NOT RESOLVED) | Provides readiness matrix, authority map, evidence checklist, blank approval templates, and unresolved questions | Formal business approval/rejection/deferral by authorized authority + authoritative repo decision register publication with approval evidence |

## 13. Final Preparation Verdict

**VERDICT: PASS WITH OPEN ITEMS (Preparation Package Only)**

The preparation package is complete for governance review: all 30 COR decisions are inventoried, mapped, classified for readiness, and supplied with blank approval templates and authority/evidence checklists. No decision is approved. Critical unresolved items remain (GAP-001 source-definition gap, D17-D19 workflow ambiguity, RBAC/security model, status compatibility, retention/compliance).

## 14. Implementation Authorization Boundary

- **Business approval granted by this report:** **NO**.
- **Implementation authorization granted:** **NO**.
- **Migration authorization granted:** **NO**.
- **Schema/code/database/production change authorized:** **NO**.
- This report is a governance preparation artifact only.

## 15. Safety Confirmation

- **READ-ONLY audit only.** Confirmed.
- **No existing document modified.** Confirmed.
- **Only the specified new report created.** Confirmed (`docs/audits/r05-cor-d01-d30-business-approval-preparation.md`).
- **No source code changed.** Confirmed.
- **No Prisma schema changed.** Confirmed.
- **No migration created or executed.** Confirmed.
- **No database writes.** Confirmed.
- **No remote or production access.** Confirmed.
- **No secrets exposed.** Confirmed.
- **No commit, push, or deployment.** Confirmed.
- **Existing uncommitted changes preserved.** Confirmed.
- **`services/database.service.ts` untouched.** Confirmed.
- **Return migration not reapplied.** Confirmed (`prisma/migrations/20261121_p0_purchase_sales_returns.sql`).
