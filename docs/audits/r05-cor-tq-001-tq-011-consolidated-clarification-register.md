# R-05 COR D17-D20 Consolidated Technical Clarification Register (TQ-001–TQ-011)

## A. Governance Header

| Field | Value |
|---|---|
| Project | `D:\OpneAISoftandWeb\InventoryManagementSystem\app` |
| Decision Family | R05-COR (Correction Workflow) |
| Scope | R05-COR D17-D20 (primary clarification focus: D17-D19; D20 included for withdrawal/state dependency context) |
| Register Scope | TQ-001 through TQ-011 |
| Classification | **USER-SELECTED — NOT FORMALLY APPROVED** |
| Formal business approval | **NOT GRANTED / NOT IMPLIED** |
| Technical approval | **NOT GRANTED / NOT IMPLIED** |
| Implementation authorization | **NOT GRANTED** |
| Migration authorization | **NOT GRANTED** |
| Document Mode | DOCUMENTATION-ONLY / READ-ONLY governance record |

> This register records user-selected technical clarification choices as provided. It does not grant approval, implementation authorization, or migration authorization. It does not modify or reinterpret any user-selected decision.

## B. Consolidated Selection Register

| TQ ID | Selected Option | Recorded Selection (exact) |
|---|---|---|
| TQ-001 | Option A | Atomic financial execution transaction containing: FinancialTransaction header, ledger lines, projections, success status, idempotency completion record, and outbox/event. Failure audit is persisted separately. |
| TQ-002 | Option A | Separate durable database transaction/table for failure audit. External operational logging may supplement it. |
| TQ-003 | Option A | Verify commit outcome and original idempotency identity before retry. Never repost when outcome is unknown. |
| TQ-004 | Option A | Hierarchical idempotency identities: original correction, individual execution attempts, automatic retry lineage, and linked manual retry request. |
| TQ-005 | Option A | PostgreSQL row locking and atomic attempt claiming, combined with uniqueness and idempotency controls. |
| TQ-006 | Option A | Durable PostgreSQL attempt history and retry counters. Automatic and manual attempts must be distinguishable. |
| TQ-007 | Option A | Create a new Maker-Checker-approved Manual Retry Request linked to the original correction. Do not create a new financial correction. |
| TQ-008 | Option A | Database locking and atomic state transitions to serialize withdrawal against execution. D20 business policy remains open. |
| TQ-009 | Option A | Complete structured, immutable failure audit with actor, timestamps, attempt, error class/code, idempotency key, snapshot/version, correlation ID, and failure stage. No sensitive data. |
| TQ-010 | Option A | Linked verification reports and investigation cases. No automatic reversal of committed financial entries. |
| TQ-011 | Option A | Strict state machine and controlled transitions. Candidate statuses are not approved system statuses. |

## C. Per-TQ Detail Register

### TQ-001
| Field | Value |
|---|---|
| Exact original question wording | "Which operations are inside the atomic execution transaction (ledger lines, projections, status, failure record, outbox/events)?" |
| Related Decision IDs | D17 |
| Selected Option | Option A |
| Selected technical approach | Atomic financial execution transaction containing: FinancialTransaction header, ledger lines, projections, success status, idempotency completion record, and outbox/event. Failure audit is persisted separately. |
| Reason for selection | USER-SELECTED (as provided in task input). No additional rationale invented. |
| Remaining technical questions | Define exact transaction boundary scope in implementation design; confirm which projections/events are in-scope; align with D17 rollback semantics and TQ-002 failure-audit persistence. |
| Required authority category | Technical Authority; Finance/Accounting Authority |
| Approval classification | USER-SELECTED — NOT FORMALLY APPROVED |

### TQ-002
| Field | Value |
|---|---|
| Exact original question wording | "Where is \"execution failure recorded separately\" persisted if the main transaction rolls back?" |
| Related Decision IDs | D17 |
| Selected Option | Option A |
| Selected technical approach | Separate durable database transaction/table for failure audit. External operational logging may supplement it. |
| Reason for selection | USER-SELECTED (as provided in task input). No additional rationale invented. |
| Remaining technical questions | Define failure-audit schema, retention, immutability guarantees, and relationship to rolled-back execution transaction. |
| Required authority category | Technical Authority; Compliance Authority |
| Approval classification | USER-SELECTED — NOT FORMALLY APPROVED |

### TQ-003
| Field | Value |
|---|---|
| Exact original question wording | "How is commit-outcome uncertainty handled before retry?" |
| Related Decision IDs | D17, D18 |
| Selected Option | Option A |
| Selected technical approach | Verify commit outcome and original idempotency identity before retry. Never repost when outcome is unknown. |
| Reason for selection | USER-SELECTED (as provided in task input). No additional rationale invented. |
| Remaining technical questions | Define commit-outcome verification mechanism, reconciliation window, and blocking behavior when outcome cannot be determined. |
| Required authority category | Technical Authority |
| Approval classification | USER-SELECTED — NOT FORMALLY APPROVED |

### TQ-004
| Field | Value |
|---|---|
| Exact original question wording | "What is the idempotency key schema for correction request, execution attempt, auto retry, and manual retry lineage?" |
| Related Decision IDs | D11, D18, D19 |
| Selected Option | Option A |
| Selected technical approach | Hierarchical idempotency identities: original correction, individual execution attempts, automatic retry lineage, and linked manual retry request. |
| Reason for selection | USER-SELECTED (as provided in task input). No additional rationale invented. |
| Remaining technical questions | Define exact key format, uniqueness constraints, lineage linkage fields, and collision/rotation policy. |
| Required authority category | Technical Authority; Finance/Accounting Authority |
| Approval classification | USER-SELECTED — NOT FORMALLY APPROVED |

### TQ-005
| Field | Value |
|---|---|
| Exact original question wording | "How are retry attempts claimed/locked to prevent duplicate workers executing the same attempt?" |
| Related Decision IDs | D18 |
| Selected Option | Option A |
| Selected technical approach | PostgreSQL row locking and atomic attempt claiming, combined with uniqueness and idempotency controls. |
| Reason for selection | USER-SELECTED (as provided in task input). No additional rationale invented. |
| Remaining technical questions | Define lock scope, claim timeout/staleness, worker crash recovery, and interaction with TQ-006 attempt history. |
| Required authority category | Technical Authority |
| Approval classification | USER-SELECTED — NOT FORMALLY APPROVED |

### TQ-006
| Field | Value |
|---|---|
| Exact original question wording | "What durable store tracks attempt count/status across process restarts?" |
| Related Decision IDs | D18 |
| Selected Option | Option A |
| Selected technical approach | Durable PostgreSQL attempt history and retry counters. Automatic and manual attempts must be distinguishable. |
| Reason for selection | USER-SELECTED (as provided in task input). No additional rationale invented. |
| Remaining technical questions | Define attempt-history schema, counter source of truth, restart recovery, and reconciliation with TQ-011 status model. |
| Required authority category | Technical Authority |
| Approval classification | USER-SELECTED — NOT FORMALLY APPROVED |

### TQ-007
| Field | Value |
|---|---|
| Exact original question wording | "Does manual retry create a new correction request entity linked to original, or reuse original request?" |
| Related Decision IDs | D19 |
| Selected Option | Option A |
| Selected technical approach | Create a new Maker-Checker-approved Manual Retry Request linked to the original correction. Do not create a new financial correction. |
| Reason for selection | USER-SELECTED (as provided in task input). No additional rationale invented. |
| Remaining technical questions | Define entity schema/linkage, approval workflow, and how "no new financial correction" interacts with posting lineage and idempotency. |
| Required authority category | Technical Authority; Business Owner |
| Approval classification | USER-SELECTED — NOT FORMALLY APPROVED |

### TQ-008
| Field | Value |
|---|---|
| Exact original question wording | "What state/lock model prevents execution after an approved withdrawal (if policy allows)?" |
| Related Decision IDs | D20, D17 |
| Selected Option | Option A |
| Selected technical approach | Database locking and atomic state transitions to serialize withdrawal against execution. D20 business policy remains open. |
| Reason for selection | USER-SELECTED (as provided in task input). No additional rationale invented. |
| Remaining technical questions | Define allowed withdrawal states, lock ordering, race handling, and behavior when execution already committed; D20 policy decision remains open. |
| Required authority category | Technical Authority; Security Authority |
| Approval classification | USER-SELECTED — NOT FORMALLY APPROVED |

### TQ-009
| Field | Value |
|---|---|
| Exact original question wording | "What minimum failure audit fields are required (actor/system, timestamp, attempt, error class, idempotency key, snapshot/version)?" |
| Related Decision IDs | D17 |
| Selected Option | Option A |
| Selected technical approach | Complete structured, immutable failure audit with actor, timestamps, attempt, error class/code, idempotency key, snapshot/version, correlation ID, and failure stage. No sensitive data. |
| Reason for selection | USER-SELECTED (as provided in task input). No additional rationale invented. |
| Remaining technical questions | Define immutability mechanism, sensitive-data redaction rules, storage retention, and minimum required vs optional fields. |
| Required authority category | Compliance Authority; Technical Authority |
| Approval classification | USER-SELECTED — NOT FORMALLY APPROVED |

### TQ-010
| Field | Value |
|---|---|
| Exact original question wording | "How is verification failure linked to correction execution and investigation case without auto-reversal?" |
| Related Decision IDs | D26 |
| Selected Option | Option A |
| Selected technical approach | Linked verification reports and investigation cases. No automatic reversal of committed financial entries. |
| Reason for selection | USER-SELECTED (as provided in task input). No additional rationale invented. |
| Remaining technical questions | Define investigation case lifecycle, linkage keys, escalation SLA, and manual compensating-correction path (separately approved). |
| Required authority category | Technical Authority; Finance/Accounting Authority |
| Approval classification | USER-SELECTED — NOT FORMALLY APPROVED |

### TQ-011
| Field | Value |
|---|---|
| Exact original question wording | "What statuses/transitions are authoritative for APPROVED, EXECUTING, EXECUTION_FAILED, EXECUTION_FAILED_FINAL, MANUAL_REVIEW_REQUIRED, RETRY_PENDING?" |
| Related Decision IDs | D18, D19 |
| Selected Option | Option A |
| Selected technical approach | Strict state machine and controlled transitions. Candidate statuses are not approved system statuses. |
| Reason for selection | USER-SELECTED (as provided in task input). No additional rationale invented. |
| Remaining technical questions | Define authoritative status names, transition guards, separation of correction-request vs execution-attempt status, and reconciliation with D17/D20. |
| Required authority category | Business Owner; Technical Authority |
| Approval classification | USER-SELECTED — NOT FORMALLY APPROVED |

## D. Open Issues (OI-001–OI-009)

> **Recovery method (documentation-only):** Searched target and related R-05 audit documents for `OI-001`–`OI-009` identifiers and clue keywords. Repository search returned no `OI-\d{3}` matches outside the target register itself. The task-provided summaries below were treated as **search clues only, NOT automatically verified original OI definitions**. No OI description was invented.

### Evidence Locations Searched
- `docs/audits/r05-cor-tq-001-tq-011-consolidated-clarification-register.md`
- `docs/audits/r05-cor-d17-d19-source-recovery-clarification.md`
- `docs/audits/r05-cor-d01-d30-business-approval-preparation.md`
- `docs/audits/r05-d1-d30-decision-consistency-gap-audit.md`
- `docs/audits/r05-canonical-decision-register-governance-baseline.md`
- `docs/audits/r05-governance-baseline-verification-audit.md`
- `docs/audits/r05-p0-approval-evidence-resolution-audit.md`
- `docs/audits/r05-gap-001-resolution-review.md`
- Repo-wide `*.md` search for `OI-001`/`OI-\d{3}`

### OI Register

| OI ID | Full Description | Related TQ ID(s) | Related Decision(s) | Technical/Business Concern | Why It Matters | Remaining Clarification Required | Required Authority | Current Status | Evidence Source File and Relevant Section |
|---|---|---|---|---|---|---|---|---|---|
| OI-001 | ORIGINAL OI DESCRIPTION NOT RECOVERED. Task-provided search clue (NOT verified original definition): "Correction Request Status versus Execution Attempt Status consistency." | TQ-011 (clue mapping); NOT VERIFIED | D17,D18,D19 (clue mapping); NOT VERIFIED | Potential state-model inconsistency | May cause conflicting status semantics if unresolved | Recover original OI wording; resolve request-status vs attempt-status model through approved decision | Business Owner; Technical Authority | ORIGINAL OI DESCRIPTION NOT RECOVERED | Searched files listed above; no `OI-001` definition found. Related context: `r05-cor-d17-d19-source-recovery-clarification.md` Sec 10/18; target register Sec E. |
| OI-002 | ORIGINAL OI DESCRIPTION NOT RECOVERED. Task-provided search clue (NOT verified original definition): "Commit outcome unknown when the database is unavailable." | TQ-003 (clue mapping); NOT VERIFIED | D17,D18 (clue mapping); NOT VERIFIED | Commit-outcome uncertainty / duplicate-posting risk | Blind retry may duplicate financial posting | Recover original OI wording; define commit verification/blocking policy | Technical Authority; Finance/Accounting Authority | ORIGINAL OI DESCRIPTION NOT RECOVERED | No `OI-002` definition found. Related context: `r05-cor-d17-d19-source-recovery-clarification.md` Sec 11 scenarios 3-4, TQ-003. |
| OI-003 | ORIGINAL OI DESCRIPTION NOT RECOVERED. Task-provided search clue (NOT verified original definition): "Worker crash and stuck EXECUTING recovery." | TQ-005,TQ-006 (clue mapping); NOT VERIFIED | D17,D18 (clue mapping); NOT VERIFIED | Worker crash / stuck execution attempt | May block progress or cause duplicate claim | Recover original OI wording; define claim timeout/recovery policy | Technical Authority; Operations Authority | ORIGINAL OI DESCRIPTION NOT RECOVERED | No `OI-003` definition found. Related context: D17-D19 report TQ-005/TQ-006 ambiguity. |
| OI-004 | ORIGINAL OI DESCRIPTION NOT RECOVERED. Task-provided search clue (NOT verified original definition): "Exact automatic retry counting rules." | TQ-006,TQ-011 (clue mapping); NOT VERIFIED | D18 (clue mapping); NOT VERIFIED | Retry count semantics | Off-by-one or inconsistent attempt counting | Recover original OI wording; define initial attempt vs retry counting | Business Owner; Technical Authority | ORIGINAL OI DESCRIPTION NOT RECOVERED | No `OI-004` definition found. Related context: D17-D19 report BQ-002, TQ-006. |
| OI-005 | ORIGINAL OI DESCRIPTION NOT RECOVERED. Task-provided search clue (NOT verified original definition): "Manual retry request lineage and relationships." | TQ-004,TQ-007 (clue mapping); NOT VERIFIED | D19,D11 (clue mapping); NOT VERIFIED | Idempotency/lineage traceability | Duplicate posting or broken audit lineage | Recover original OI wording; define retry-request lineage model | Technical Authority; Finance/Accounting Authority; Business Owner | ORIGINAL OI DESCRIPTION NOT RECOVERED | No `OI-005` definition found. Related context: D17-D19 report TQ-004/TQ-007, CCF-003. |
| OI-006 | ORIGINAL OI DESCRIPTION NOT RECOVERED. Task-provided search clue (NOT verified original definition): "Withdrawal policy when execution has already been claimed or started." | TQ-008 (clue mapping); NOT VERIFIED | D20,D17 (clue mapping); NOT VERIFIED | Withdrawal/execution race | Unsafe withdrawal or stuck approved correction | Recover original OI wording; resolve D20 policy and execution-claim race | Business Owner; Security/Governance Authority; Technical Authority | ORIGINAL OI DESCRIPTION NOT RECOVERED | No `OI-006` definition found. Related context: D17-D19 report BQ-007, TQ-008, scenario 13. |
| OI-007 | ORIGINAL OI DESCRIPTION NOT RECOVERED. Task-provided search clue (NOT verified original definition): "Failure audit durability and external logging when the database is unavailable." | TQ-002,TQ-009 (clue mapping); NOT VERIFIED | D17 (clue mapping); NOT VERIFIED | Failure-audit durability | Lost audit evidence | Recover original OI wording; define durable failure-audit fallback policy | Technical Authority; Compliance Authority | ORIGINAL OI DESCRIPTION NOT RECOVERED | No `OI-007` definition found. Related context: D17-D19 report TQ-002/TQ-009, scenario 14. |
| OI-008 | ORIGINAL OI DESCRIPTION NOT RECOVERED. Task-provided search clue (NOT verified original definition): "Durable creation and linking of Verification Reports and Investigation Cases." | TQ-010 (clue mapping); NOT VERIFIED | D26 (clue mapping); NOT VERIFIED | Verification/investigation linkage durability | Broken investigation trail | Recover original OI wording; define durable linkage and case creation | Technical Authority; Finance/Accounting Authority | ORIGINAL OI DESCRIPTION NOT RECOVERED | No `OI-008` definition found. Related context: D17-D19 report TQ-010. |
| OI-009 | ORIGINAL OI DESCRIPTION NOT RECOVERED. Task-provided search clue (NOT verified original definition): "Verification failure handling and investigation workflow without automatic reversal." | TQ-010 (clue mapping); NOT VERIFIED | D26 (clue mapping); NOT VERIFIED | Committed wrong-state investigation workflow | Financial misstatement may persist without controlled process | Recover original OI wording; define investigation/escalation workflow | Business Owner; Finance/Accounting Authority; Compliance Authority | ORIGINAL OI DESCRIPTION NOT RECOVERED | No `OI-009` definition found. Related context: D17-D19 report BQ-008, TQ-010, scenario 12. |

> **Recovery verdict for OIs:** No OI-001–OI-009 original definition was recovered from repository evidence. Task-provided clues were used only as search clues and are explicitly labeled NOT verified original definitions. No OI description was invented.

## E. Critical Consistency Warning

**Warning:** D17 Option A says the approved request remains approved while failure is recorded separately. TQ-011 candidate statuses include `EXECUTION_FAILED`. This creates a potential state-model inconsistency.

**Do not silently resolve this.**

| Item | Status |
|---|---|
| Proposed separation between (1) Correction Request Status and (2) Execution Attempt Status | **PROPOSED TECHNICAL RESOLUTION — NOT USER-SELECTED and NOT APPROVED** |
| Rationale (documentation-only) | Separating request lifecycle from attempt outcome may reconcile D17's "approved request remains approved" with TQ-011's candidate `EXECUTION_FAILED` attempt/status concept; however, this is only a proposed technical resolution and requires explicit business/technical approval. |
| Approval | NOT APPROVED |
| Implementation | NOT AUTHORIZED |

## F. State Model

**Candidate status list (CANDIDATE ONLY — NOT APPROVED):**

- `PENDING`
- `APPROVED`
- `EXECUTING`
- `EXECUTION_FAILED`
- `RETRY_PENDING`
- `EXECUTED`
- `EXECUTION_FAILED_FINAL`
- `MANUAL_REVIEW_REQUIRED`
- `CANCELLED`

> **CANDIDATE ONLY — NOT APPROVED.** These statuses are not approved system statuses. No state transition is approved by this register. TQ-011 selects strict state machine/controlled transitions as a technical approach (USER-SELECTED, NOT FORMALLY APPROVED), but the specific status model requires formal review and approval.

## G. Approval Boundary

- All 11 TQ selections are **USER-SELECTED only**.
- **No formal business approval is implied.**
- **No technical approval is implied.**
- **No implementation authorization.**
- **No migration authorization.**
- Any implementation/migration requires separate explicit authorization after required approvals.

## H. Final Verdict

**C. INCOMPLETE — insufficient reliable evidence to complete the OI register.**

Supporting status: TQ-001–TQ-011 register remains intact (11 records, all Option A, USER-SELECTED — NOT FORMALLY APPROVED). OI-001–OI-009 IDs are present but original OI descriptions were not recovered from repository evidence; task-provided clues were not verified as original definitions and no OI description was invented. GAP-001 and GAP-005 remain NOT RESOLVED. Implementation authorization NOT GRANTED. Migration authorization NOT GRANTED.