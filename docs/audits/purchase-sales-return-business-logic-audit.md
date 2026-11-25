# Purchase & Sales Return — Business Logic Audit (Read-Only)

**Project:** `D:\OpneAISoftandWeb\InventoryManagementSystem\app`  
**Database:** LOCAL `inventory_management` (not modified)  
**Audit type:** Read-only code audit (no DB writes, no test return creation, no schema/app code changes, no migrations)  
**Date:** 2026-11-23

## Scope / Evidence Reviewed

- `services/database.service.ts` — `purchaseReturnService` (L5198-L5649), `salesReturnService` (L5653-L6145), helpers `upsertStockBalance` (L149-L172), `insertStockMovement` (L175-L207), `writeAuditLog` (L214-L232)
- `app/api/purchase-return/route.ts` (GET/POST), `app/api/purchase-return/[id]/route.ts` (GET/PUT/DELETE)
- `app/api/sales-return/route.ts` (GET/POST), `app/api/sales-return/[id]/route.ts` (GET/PUT/DELETE)
- `lib/validations.ts` — PurchaseReturn schemas (L491-L534), SalesReturn schemas (L606-L650)
- `lib/permissions.ts` — route permission rules (L141-L178)
- `lib/api-helpers.ts` — `requireAuthAndPermission` (L74-L86)
- `prisma/migrations/20261121_p0_purchase_sales_returns.sql` — table/index/FK definitions
- Prior smoke verification: pages return 307 unauth, APIs return 401 unauth, direct read-only SQL `SELECT` on `PurchaseReturn`/`SalesReturn` succeeded (0 rows), no missing-relation errors.

## Executive Summary

The return modules have a reasonable Draft→Approved→Posted→Cancelled lifecycle, transaction usage, row locking for status transitions, basic stock movement/audit logging, and server-side eligibility checks on create. However, there are **critical gaps**: Draft item edits bypass eligibility revalidation; Sales Return damaged/lost posting has stock-integrity defects; no payable/receivable/ledger/refund adjustments; no concurrency/idempotency protection for duplicate submissions; and return creation without source reference is effectively blocked by cap logic while schema allows null references.

## 1. Purchase Return Audit

| Area | Status | Evidence | Notes |
|---|---:|---|---|
| Return creation | **PASS (partial)** | `purchaseReturnService.create` L5341-L5463 | Creates Draft in transaction; validates actor, items, supplier, warehouse, GRN/PO existence, product existence, eligibility. |
| Original GRN/Purchase reference | **FAIL / GAP** | Schema L498-L499 allows nullable; create L5390-L5420 sets received=0 when neither GRN nor PO provided | Any positive quantity fails eligibility when no source reference. Either enforce required reference or define standalone-return business rule. |
| Supplier selection | **PASS** | L5351, L5359-L5360 | Required and existence-checked in tx. |
| Product and quantity validation | **PASS (partial)** | L5346-L5349, L5382-L5386, L5495-L5497 | Positive quantity, non-negative price, product existence on create. Draft edit validates product/qty but not product existence/eligibility (see bugs). |
| Warehouse validation | **PASS** | L5352, L5361-L5362, L5372-L5374 | Existence checked; if GRN provided, return warehouse must match GRN warehouse. |
| Return qty cannot exceed eligible received qty | **FAIL** | Create checks L5388-L5420; update Draft item edit L5489-L5505 has **no eligibility recheck** | Create enforces cap. Draft edit can replace items with quantities exceeding eligible received. Also no recheck at post time. |
| Stock deduction timing | **PASS (with caveats)** | `isPosting` L5522-L5567 | Stock deducted only on transition to Posted (Approved→Posted), not on create/approve. Uses `FOR UPDATE` on StockBalance and `upsertStockBalance` delta -qty. |
| Return approval/status lifecycle | **PASS** | L5476-L5487, L5507-L5618 | Allowed: Draft→Approved, Draft edit, Approved→Posted, Draft/Approved→Cancelled, Posted→Cancelled. Invalid transitions rejected. |
| Purchase payable/due adjustment | **NOT IMPLEMENTED** | No references in purchaseReturnService to supplier outstanding/payable/payment/ledger/journal | Posting/cancelling a purchase return does not adjust supplier payable/outstanding balance, PO due, or create financial ledger entries. |
| Duplicate return prevention | **FAIL** | L5422 generates `PR-${Date.now()}`; no idempotency key/unique business key beyond `return_number` DB unique | Concurrent or double-submit requests can create duplicate business returns (different numbers). Same-number collision possible under concurrency. |
| Cancellation/deletion and stock restoration | **PASS (partial)** | Posted cancel L5569-L5601 restores stock via STOCK_IN `PURCHASE_RETURN_CANCEL`; Draft/Approved cancel no stock effect; delete only Draft/Cancelled L5622-L5648 | Stock restoration on posted cancel is present. No payable/ledger reversal. Delete is hard delete (audit logged before delete). |
| Transaction safety and rollback | **PASS** | `withTransaction` used in create L5357, update L5472, delete L5625; `writeAuditLog` uses same client | Major mutations are transactional. |

## 2. Sales Return Audit

| Area | Status | Evidence | Notes |
|---|---:|---|---|
| Return creation | **PASS (partial)** | `salesReturnService.create` L5783-L5909 | Validates actor, items, warehouse, sale/customer/product existence, eligibility, condition. |
| Original Sales Order reference | **FAIL / GAP** | Schema L614-L616 allows nullable saleId; create L5835-L5859 sets sold=0 when no saleId | Any positive quantity fails eligibility when no sale reference. Walk-in/non-referenced returns blocked by current logic. |
| Customer selection | **PASS (partial)** | L5821-L5825 | Customer existence checked when provided; customer name denormalized from sale/customer. No requirement that customer matches sale customer. |
| Product and quantity validation | **PASS (partial)** | L5788-L5796, L5828-L5832, L5940-L5949 | Positive qty, condition enum, product existence on create. Draft edit lacks product existence/eligibility revalidation. |
| Return qty cannot exceed eligible sold qty | **FAIL** | Create checks L5834-L5859; Draft edit L5935-L5955 has **no eligibility recheck** | Same as purchase return: create enforces cap, Draft edit bypasses it. |
| Warehouse validation | **PASS** | L5797, L5804-L5805, L5815-L5817 | Existence checked; if sale provided, return warehouse must match sale warehouse. |
| Stock restoration timing | **FAIL (partial)** | Post L5972-L6030; resellable restocks on Approved→Posted; damaged increments `damaged_stock` only; lost has no handling | Resellable timing is correct. Damaged path has integrity defects (see P0 bug). Lost condition silently posts with no stock/audit movement effect. |
| Return approval/status lifecycle | **PASS** | L5922-L5932, L5957-L6114 | Same lifecycle as Purchase Return. |
| Customer due/refund adjustment | **NOT IMPLEMENTED** | No customer outstanding/due/refund/ledger/payment adjustment in salesReturnService | Posted/cancelled sales return does not adjust customer outstanding balance, sales order due/paid/refund, or financial ledger. |
| Duplicate return prevention | **FAIL** | L5861 `SR-${Date.now()}`; no idempotency key | Same duplicate-submission/collision risk as Purchase Return. |
| Cancellation/deletion and stock restoration reversal | **PASS (partial)** | Posted cancel L6032-L6097 reverses resellable stock with FOR UPDATE+cap check; damaged reverses damaged_stock; Draft/Approved cancel no stock; delete Draft/Cancelled only L6118-L6144 | Resellable reversal is guarded. Damaged reversal lacks row lock/existence check. Lost has no reversal (and no posting effect). No customer ledger reversal. |
| Transaction safety and rollback | **PASS** | `withTransaction` used in create L5802, update L5918, delete L6121 | Mutations transactional. |

## 3. Cross-Module Consistency

| Area | Status | Evidence | Notes |
|---|---:|---|---|
| StockBalance | **FAIL (partial)** | Purchase post/cancel uses `upsertStockBalance` (L5542, L5576). Sales resellable uses `upsertStockBalance` (L5983, L6050). Sales damaged uses raw `UPDATE ... damaged_stock` (L5996-L5999, L6063-L6066) | Resellable paths OK. Damaged posting/cancel does not lock row, does not ensure row exists, does not update `available_stock` consistently. `upsertStockBalance` sets `available_stock = total_stock` always (L165-L168), which can conflict with damaged/reserved semantics. |
| StockMovement | **PASS (partial)** | `insertStockMovement` requires userId (L189-L191); used for stock-affecting transitions | Movements written for posted/cancelled stock changes. Lost sales return posts status but writes no movement. Damaged movement uses ADJUSTMENT with previousStock==newStock==total_stock (L6004-L6015) — ambiguous semantics. |
| Purchase/Sales records | **FAIL** | No updates to `PurchaseOrder`, `GoodsReceivedNote` status/totals, `SalesOrder` paid/due/paymentStatus | Returns do not reconcile source document totals/statuses. |
| Supplier/Customer ledger | **NOT IMPLEMENTED** | No `Supplier`/`Customer` outstandingBalance updates in return services | Purchase return should normally credit supplier payable; sales return should credit customer receivable/refund due. |
| Payment/Due Management | **NOT IMPLEMENTED** | No `Payment`/refund/due adjustment logic | No refund record, no due reduction, no payment status recalculation. |
| AuditLog | **PASS** | `writeAuditLog` used on create/approve/update/post/cancel/delete; same tx client (L5444, L5512, L5559, L5593, L5608, L5635, etc.) | Audit entries present for lifecycle actions. Details could include before/after amounts for financial reconciliation (not applicable since financials not implemented). |
| Return number uniqueness | **PASS (partial)** | DB unique constraint on `return_number` in migration (L12, L37); service generates `PR-${Date.now()}` / `SR-${Date.now()}` (L5422, L5861) | DB enforces uniqueness, but app-generated numbers are collision-prone under concurrency and no retry on unique violation. |
| Concurrent requests / duplicate submissions | **FAIL** | No idempotency key, no request dedupe, no business unique constraint besides return_number | Double-click/double-submit or concurrent API calls can create duplicate Draft returns. Concurrent create eligibility checks are race-prone (no lock on source received/sold aggregate). |

## 4. Security and Validation

| Area | Status | Evidence | Notes |
|---|---:|---|---|
| Authentication and authorization | **PASS** | All route handlers call `requireAuthAndPermission(request)` before action (purchase-return route.ts L8/L47, [id] L11/L37/L68; sales-return route.ts L8/L47, [id] L11/L37/L68). `requireAuthAndPermission` enforces session + route permission mapping (api-helpers.ts L74-L86). | Unauthenticated requests return 401 (smoke verified). |
| Server-side validation | **PASS (partial)** | Zod schemas used in routes; service revalidates key fields (actor, items, qty>0, reason, references). | Update schema allows broad partial fields; service enforces status transitions. Draft item edit lacks full revalidation. |
| Permission checks on every mutation endpoint | **PASS** | POST/PUT/DELETE all gated by `requireAuthAndPermission`. permissions.ts maps purchase-return mutations to `PURCHASE_EDIT` (L152-L154), sales-return mutations to `INVENTORY_STOCK_IN` (L172-L174). | Coarse-grained: no separate approve/post/cancel/delete permission. Sales-return uses inventory permission, not sales/return-specific permission. |
| Ownership and reference validation | **PASS (partial)** | Supplier/warehouse/GRN/PO/sale/customer/product existence checked on create; GRN-PO and warehouse-source consistency checked. | No tenant/ownership model beyond auth; OK for current app. Draft edit does not revalidate references if changed. |
| Negative/zero quantity prevention | **PASS** | Zod `quantity: z.number().positive(...)` (L493, L608); service checks `!(Number(item.quantity) > 0)` (L5348, L5496, L5790, L5941). | Good. |
| Invalid product/warehouse rejection | **PASS** | Existence checks on create (L5359-L5362, L5382-L5386, L5804-L5805, L5828-L5832). | Draft edit item replacement does not re-check product existence. |
| SQL transaction boundaries | **PASS** | Create/update/delete wrapped in `withTransaction`; status row locked `FOR UPDATE` (L5473, L5626, L5919, L6122). StockBalance locked in `upsertStockBalance` and manual FOR UPDATE where used. | Eligibility reads on create are not locked against concurrent creates; race possible. |

## 5. Identified Bugs / Gaps (Severity)

| ID | Severity | Area | Finding | Evidence |
|---|---:|---|---|---|
| R-01 | **P0** | Sales Return posting | **Damaged return posting does not ensure StockBalance row exists and does not lock row.** If no StockBalance row, `UPDATE ... damaged_stock = ... + $1` affects 0 rows silently; no row created; movement logs ADJUSTMENT with previousStock=newStock=total_stock while damaged stock was not actually recorded. | `salesReturnService.update` L5996-L6016 |
| R-02 | **P0** | Sales Return cancel | **Damaged posted-return cancellation has same row-existence/lock gap.** `UPDATE damaged_stock = GREATEST(...-qty,0)` not locked; missing row means silent no-op; movement logged anyway. | L6063-L6083 |
| R-03 | **P1** | Both returns, Draft edit | **Draft item edit bypasses eligibility/cap revalidation and product existence checks.** User can edit Draft items to exceed received/sold eligible quantity, or insert non-existent product IDs. | PurchaseReturn L5489-L5505; SalesReturn L5935-L5955 |
| R-04 | **P1** | Sales Return posting | **`lost` condition is accepted but not handled on post/cancel.** Posting a lost item makes return Posted with no stock movement and no damaged/lost accounting effect; cancellation also no-op for lost. | Validation allows lost L610; post handles only resellable/damaged L5982-L6017; cancel L6039-L6084. |
| R-05 | **P1** | Both returns | **No payable/receivable/due/refund adjustment on post/cancel.** Purchase return does not reduce supplier outstanding/payable; sales return does not reduce customer outstanding/due or create refund/credit. | Absence in `purchaseReturnService`/`salesReturnService`; sales create updates `Customer.outstanding_balance` and sets dueAmount (services/database.service.ts L4934-L4939, L4877-L4897) but returns do not mirror. |
| R-06 | **P1** | Both returns | **Duplicate submission / concurrent create race.** No idempotency key; eligibility check not locked against concurrent create; returnNumber uses `Date.now()` with DB unique constraint but no retry. | L5388-L5422, L5834-L5861 |
| R-07 | **P2** | Both returns | **Source reference optional in schema but effectively required by cap logic.** With no GRN/PO (purchase) or no saleId (sales), received/sold=0 so any qty>0 rejected. | Schema L498-L499, L614; create L5390-L5420, L5835-L5859 |
| R-08 | **P2** | Authorization granularity | **No separate approve/post/cancel/delete permissions.** Mutations mapped to broad permissions (`PURCHASE_EDIT`, `INVENTORY_STOCK_IN`); DELETE uses same permission as edit/post. | `lib/permissions.ts` L152-L154, L172-L174 |
| R-09 | **P2** | Data integrity | **Draft edit can change reason/notes but cannot safely change warehouse/supplier/source references with full revalidation.** Update schema allows some fields (L511-L519, L627-L635) but update service only applies status/reason/notes on edit/approve (L5509-L5511, L5959-L5961), ignoring warehouse/supplier/reference changes silently. | Mismatch between schema and service behavior. |
| R-10 | **P2** | StockBalance consistency | **`upsertStockBalance` forces `available_stock = total_stock`**; damaged flows manipulate `damaged_stock` separately. Can desync `available_stock` from `total_stock - damaged/reserved` semantics. | `upsertStockBalance` L165-L168; damaged updates L5996-L5999 |
| R-11 | **P3** | Observability | **Damaged movement records previousStock/newStock as total_stock (unchanged)**, making movement audit ambiguous. | L6004-L6015, L6071-L6082 |
| R-12 | **P3** | API/validation | **Update endpoints accept `items` but `PurchaseReturnUpdateSchema`/`SalesReturnUpdateSchema` allow items; route passes `body.items || []` to service.** For non-edit transitions, passing empty array is harmless due service behavior, but contract is fuzzy. | routes [id] L51; schemas L519/L635 |

## 6. Missing Business Rules

1. **Financial reconciliation:** no supplier payable/credit note, no customer receivable/refund/credit note, no payment status/due recalculation on source documents.
2. **Source-document reconciliation:** no update to PO/GRN/SalesOrder return status/totals/returned quantities.
3. **Standalone return policy:** schema allows null source refs but business logic rejects them; policy must be explicit.
4. **Approval/post permission separation:** posting stock and financial impact should require dedicated permission/role.
5. **Idempotency / duplicate-submit guard:** no idempotency key or server-side dedupe.
6. **Concurrency-safe eligibility:** create eligibility should lock relevant source rows or use a serializable check to prevent over-return under concurrent requests.
7. **Draft edit revalidation:** re-check product existence, warehouse/reference consistency, and eligibility on item replacement.
8. **Lost-item policy:** define and implement explicit stock/financial handling for `lost` sales returns.
9. **Damaged stock row safety:** ensure StockBalance row exists and lock before damaged_stock mutation; keep available_stock consistent.
10. **Return number generation:** use DB-safe sequence/document-number generator with collision retry, not `Date.now()`.

## 7. Potential Stock/Accounting Inconsistency

- **P0 Stock integrity:** Sales return damaged post/cancel can silently fail to update damaged stock when StockBalance row is missing; movement/audit may still be written, causing audit trail vs actual balance mismatch.
- **P1 Accounting integrity:** Posted purchase/sales returns move stock but do not adjust supplier/customer balances, PO/SO due amounts, or create refund/credit/payment records. Financial reports and ledgers will diverge from physical stock events.
- **P1 Over-return risk:** Draft edits bypass eligibility cap; concurrent creates can exceed eligible quantities.
- **P2 Available-stock drift:** `upsertStockBalance` sets `available_stock=total_stock`; damaged bucket updates do not recalculate available_stock.
- **P2 Lost return ambiguity:** lost sales return can be Posted with no inventory effect.

## 8. Recommended Fixes (Priority Order)

1. **P0 - Fix Sales Return damaged/lost stock handling.** In `salesReturnService.update` post/cancel (L5972-L6084), ensure StockBalance row exists (`INSERT ... ON CONFLICT DO NOTHING` or upsert), lock row `FOR UPDATE`, update `damaged_stock` and recalculate `available_stock` consistently with project stock model. Define explicit behavior for `lost` (no restock, but record movement/audit with clear reference type) or reject it until implemented.
2. **P1 - Revalidate Draft edits.** On item replacement in Draft (PurchaseReturn L5489-L5505, SalesReturn L5935-L5955), revalidate product existence, positive qty, condition, and eligibility cap inside the same transaction. Also validate that edited items belong to the selected source reference where required.
3. **P1 - Add financial/ledger adjustments.** On Posted purchase return, create supplier credit/payable adjustment and reconcile PO/GRN payable impact; reverse on Posted cancel. On Posted sales return, create customer credit/refund/due adjustment and reconcile SO paid/due/paymentStatus; reverse on cancel. All in same DB transaction with audit log.
4. **P1 - Add duplicate-submission/concurrency protection.** Introduce idempotency key (client token) or server-side dedupe constraint for create; replace `Date.now()` return numbers with transactional document-number generator; lock source eligibility rows/aggregates or enforce DB constraint for over-return.
5. **P2 - Clarify source-reference policy.** Either require GRN/PO for purchase returns and saleId for sales returns at schema+service+UI level, or implement a controlled standalone-return flow with explicit authorization and accounting rules.
6. **P2 - Tighten permissions.** Split approve/post/cancel/delete into dedicated permissions (e.g., `PURCHASE_RETURN_APPROVE/POST/CANCEL/DELETE`, `SALES_RETURN_*`) and map routes accordingly.
7. **P2 - Align schema/service update contract.** Reject or fully handle warehouse/supplier/source reference changes in Draft updates; do not silently ignore fields accepted by Zod.
8. **P3 - Improve movement semantics.** For damaged/lost adjustments, record clear movement type/reference and include damaged-stock before/after in details or dedicated columns; ensure audit details capture financial before/after once implemented.

## Audit Limitations

- Read-only code inspection; no live authenticated mutation tests executed.
- No DB writes or test return records created.
- Runtime behavior inferred from code and existing smoke checks; concurrency/race conditions reported as code risks.
- User-reported PASS for page loading was accepted as reported; authenticated page data-load was not re-verified by the agent.

## Confirmation

- **Database writes:** none performed.
- **Test return creation:** none.
- **Schema changes:** none.
- **Application source-code edits:** none (this report file created only at user request).
- **Migrations:** none.
- **Production/Neon/Netlify/remote access:** none. Local project only.