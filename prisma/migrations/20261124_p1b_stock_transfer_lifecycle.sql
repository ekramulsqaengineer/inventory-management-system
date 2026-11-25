-- Phase 1B.1 (PREPARED ONLY — NOT EXECUTED)
-- Stock Transfer Lifecycle: additive schema for dispatch/receive/physical-return tracking.
--
-- AUTHORIZATION STATUS:
-- - Local code implementation + schema/migration file preparation authorized.
-- - Migration execution, DB writes, seeds, write-capable tests NOT authorized.
--
-- SAFETY / SCOPE:
-- - Additive, forward-only. No existing migration edited/reapplied.
-- - Does NOT modify StockBalance quantities or StockBalance schema.
-- - Does NOT modify 20261121_p0_purchase_sales_returns.sql or any historical migration.
-- - Legacy backfill is idempotent and evidence-gated; ambiguous legacy transfers are marked
--   LEGACY_RECONCILIATION_REQUIRED and blocked from lifecycle transitions in service layer.
--
-- IMPORTANT BEFORE EXECUTION:
-- 1) Verify column/table naming conventions against live DB (initial.sql uses snake_case).
-- 2) Review legacy backfill classification against real transfer/StockMovement data.
-- 3) Confirm permission_enum additions are compatible with application catalogs and RolePermission data.
-- 4) H-02: transfer_status_enum compatibility
--    Source evidence: prisma/migrations/20240101_initial.sql creates
--    transfer_status_enum AS ENUM('Draft','Pending','Approved','InTransit','Received','Rejected','Cancelled')
--    and StockTransfer.status uses transfer_status_enum DEFAULT 'Draft'.
--    Current service writes: Draft, Pending, Approved, InTransit, PartiallyReceived, Received, Rejected, Cancelled.
--    Missing enum value required by service: PartiallyReceived.
--    PostgreSQL note: ALTER TYPE ... ADD VALUE cannot run inside a transaction block on some PG versions/configurations;
--    IF NOT EXISTS for ADD VALUE requires PostgreSQL 12+. Enum additions are placed BEFORE BEGIN.
--    If target DB is < PG12 or uses non-enum status type, STOP and verify before execution.
-- 5) Take/verify backup and run on intended local dev DB only after explicit authorization.

-- 1) Enum additions (must be outside transaction for PostgreSQL enum safety)
ALTER TYPE permission_enum ADD VALUE IF NOT EXISTS 'STOCK_TRANSFER_DISPATCH';
ALTER TYPE permission_enum ADD VALUE IF NOT EXISTS 'STOCK_TRANSFER_RETURN';
ALTER TYPE transfer_status_enum ADD VALUE IF NOT EXISTS 'PartiallyReceived';

BEGIN;

-- 2) StockTransferItem lifecycle counters (safe defaults, additive)
ALTER TABLE "StockTransferItem"
  ADD COLUMN IF NOT EXISTS dispatched_quantity DOUBLE PRECISION NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS received_quantity   DOUBLE PRECISION NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS returned_quantity   DOUBLE PRECISION NOT NULL DEFAULT 0;

-- 3) StockTransfer lifecycle metadata (additive)
ALTER TABLE "StockTransfer"
  ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS approved_by UUID NULL REFERENCES "User"(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS dispatched_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS dispatched_by UUID NULL REFERENCES "User"(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS received_completed_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS received_completed_by UUID NULL REFERENCES "User"(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS cancelled_by UUID NULL REFERENCES "User"(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS rejected_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS rejected_by UUID NULL REFERENCES "User"(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS legacy_reconciliation_required BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS legacy_reconciliation_note TEXT NULL;

-- 4) Immutable StockTransferMovement history
CREATE TABLE IF NOT EXISTS "StockTransferMovement" (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transfer_id UUID NOT NULL REFERENCES "StockTransfer"(id) ON DELETE RESTRICT,
  transfer_item_id UUID NOT NULL REFERENCES "StockTransferItem"(id) ON DELETE RESTRICT,
  product_id UUID NOT NULL REFERENCES "Product"(id) ON DELETE RESTRICT,
  source_warehouse_id UUID NOT NULL REFERENCES "Warehouse"(id) ON DELETE RESTRICT,
  destination_warehouse_id UUID NOT NULL REFERENCES "Warehouse"(id) ON DELETE RESTRICT,
  movement_type VARCHAR(30) NOT NULL CHECK (movement_type IN ('DISPATCH','RECEIVE','RETURN')),
  quantity DOUBLE PRECISION NOT NULL CHECK (quantity > 0),
  reason TEXT NULL,
  reference_id UUID NULL,
  reference_type VARCHAR(100) NULL,
  actor_user_id UUID NOT NULL REFERENCES "User"(id) ON DELETE RESTRICT,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS "StockTransferMovement_transfer_id_idx" ON "StockTransferMovement"(transfer_id);
CREATE INDEX IF NOT EXISTS "StockTransferMovement_transfer_item_id_idx" ON "StockTransferMovement"(transfer_item_id);
CREATE INDEX IF NOT EXISTS "StockTransferMovement_product_id_idx" ON "StockTransferMovement"(product_id);
CREATE INDEX IF NOT EXISTS "StockTransferMovement_actor_user_id_idx" ON "StockTransferMovement"(actor_user_id);
CREATE INDEX IF NOT EXISTS "StockTransferMovement_occurred_at_idx" ON "StockTransferMovement"(occurred_at);
CREATE INDEX IF NOT EXISTS "StockTransferMovement_type_idx" ON "StockTransferMovement"(movement_type);

-- 5) Quantity integrity checks on counters (additive, only if not already present)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'StockTransferItem_qty_non_negative_chk') THEN
    ALTER TABLE "StockTransferItem"
      ADD CONSTRAINT "StockTransferItem_qty_non_negative_chk"
      CHECK (
        quantity >= 0
        AND dispatched_quantity >= 0
        AND received_quantity >= 0
        AND returned_quantity >= 0
      );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'StockTransferItem_dispatch_le_qty_chk') THEN
    ALTER TABLE "StockTransferItem"
      ADD CONSTRAINT "StockTransferItem_dispatch_le_qty_chk"
      CHECK (dispatched_quantity <= quantity);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'StockTransferItem_recv_return_le_dispatch_chk') THEN
    ALTER TABLE "StockTransferItem"
      ADD CONSTRAINT "StockTransferItem_recv_return_le_dispatch_chk"
      CHECK ((received_quantity + returned_quantity) <= dispatched_quantity);
  END IF;
END $$;

-- 6) Legacy data backfill (EVIDENCE-GATED, IDEMPOTENT, NO STOCKBALANCE MUTATION)
-- Phase 1B.1.4 false-positive prevention rules:
--   R1. Item-level evidence ONLY. A transfer-level StockMovement is NEVER proof that every item was fully transferred.
--   R2. Exact quantity match required: qualifying movement quantity must equal item.quantity_transferred exactly.
--       Do NOT accept larger movement quantities as proof. Do NOT infer receipt from source deduction alone;
--       destination TRANSFER_IN evidence with exact quantity is required for receipt.
--   R3. Unique evidence required per item: exactly one qualifying source TRANSFER_OUT and exactly one qualifying
--       destination TRANSFER_IN. Multiple qualifying rows => ambiguous => reconciliation-required.
--   R4. Prevent movement-row reuse: a StockMovement row must not justify multiple StockTransferItem records.
--       If the same movement id qualifies for more than one item candidate in the same transfer, affected transfer is reconciliation-required.
--       StockMovement has no item/line reference in legacy schema, so same-product duplicate transfer lines or overlapping candidates
--       cannot be safely attributed; they remain reconciliation-required.
--   R5. Conservative behavior: any uncertain/inconsistent item remains reconciliation-required. A transfer is safe only if every
--       item independently satisfies all evidence requirements. Returned quantity behavior preserved. No StockBalance mutation.
--       No synthetic StockTransferMovement history. Existing lifecycle status/unrelated migration behavior preserved.
--   R6. Idempotent: rerunning sets same values or leaves reconciliation flags set.

-- 6a. Mark transfers as reconciliation-required when no item has strong unique item-level evidence.
UPDATE "StockTransfer" st
SET legacy_reconciliation_required = TRUE,
    legacy_reconciliation_note = COALESCE(
      legacy_reconciliation_note,
      'Legacy transfer created before Phase 1B lifecycle; no reliable unique item-level StockMovement/quantity_transferred evidence found. Manual reconciliation required before dispatch/receive/return.'
    )
WHERE st.legacy_reconciliation_required = FALSE
  AND NOT EXISTS (
    SELECT 1
    FROM "StockTransferItem" sti
    WHERE sti.transfer_id = st.id
      AND COALESCE(sti.quantity_transferred, 0) > 0
      AND COALESCE(sti.quantity_transferred, 0) <= COALESCE(sti.quantity, 0)
      -- exactly one source OUT with exact qty
      AND (
        SELECT COUNT(*) FROM "StockMovement" sm_out
        WHERE sm_out.reference_id = st.id
          AND sm_out.reference_type = 'STOCK_TRANSFER'
          AND sm_out.product_id = sti.product_id
          AND sm_out.warehouse_id = st.source_warehouse_id
          AND sm_out.transaction_type = 'TRANSFER_OUT'
          AND COALESCE(sm_out.quantity, 0) = COALESCE(sti.quantity_transferred, 0)
      ) = 1
      -- exactly one destination IN with exact qty
      AND (
        SELECT COUNT(*) FROM "StockMovement" sm_in
        WHERE sm_in.reference_id = st.id
          AND sm_in.reference_type = 'STOCK_TRANSFER'
          AND sm_in.product_id = sti.product_id
          AND sm_in.warehouse_id = st.destination_warehouse_id
          AND sm_in.transaction_type = 'TRANSFER_IN'
          AND COALESCE(sm_in.quantity, 0) = COALESCE(sti.quantity_transferred, 0)
      ) = 1
      -- source movement not reusable by another item candidate
      AND NOT EXISTS (
        SELECT 1
        FROM "StockMovement" sm_out
        JOIN "StockTransferItem" sti2 ON sti2.transfer_id = st.id AND sti2.id <> sti.id
        WHERE sm_out.reference_id = st.id
          AND sm_out.reference_type = 'STOCK_TRANSFER'
          AND sm_out.product_id = sti.product_id
          AND sm_out.warehouse_id = st.source_warehouse_id
          AND sm_out.transaction_type = 'TRANSFER_OUT'
          AND COALESCE(sm_out.quantity, 0) = COALESCE(sti.quantity_transferred, 0)
          AND sm_out.product_id = sti2.product_id
          AND sm_out.warehouse_id = st.source_warehouse_id
          AND sm_out.transaction_type = 'TRANSFER_OUT'
          AND COALESCE(sm_out.quantity, 0) = COALESCE(sti2.quantity_transferred, 0)
          AND COALESCE(sti2.quantity_transferred, 0) > 0
          AND COALESCE(sti2.quantity_transferred, 0) <= COALESCE(sti2.quantity, 0)
      )
      -- destination movement not reusable by another item candidate
      AND NOT EXISTS (
        SELECT 1
        FROM "StockMovement" sm_in
        JOIN "StockTransferItem" sti2 ON sti2.transfer_id = st.id AND sti2.id <> sti.id
        WHERE sm_in.reference_id = st.id
          AND sm_in.reference_type = 'STOCK_TRANSFER'
          AND sm_in.product_id = sti.product_id
          AND sm_in.warehouse_id = st.destination_warehouse_id
          AND sm_in.transaction_type = 'TRANSFER_IN'
          AND COALESCE(sm_in.quantity, 0) = COALESCE(sti.quantity_transferred, 0)
          AND sm_in.product_id = sti2.product_id
          AND sm_in.warehouse_id = st.destination_warehouse_id
          AND sm_in.transaction_type = 'TRANSFER_IN'
          AND COALESCE(sm_in.quantity, 0) = COALESCE(sti2.quantity_transferred, 0)
          AND COALESCE(sti2.quantity_transferred, 0) > 0
          AND COALESCE(sti2.quantity_transferred, 0) <= COALESCE(sti2.quantity, 0)
      )
  );

-- 6b. Backfill only items with strong unique item-level evidence and no movement reuse.
UPDATE "StockTransferItem" sti
SET dispatched_quantity = COALESCE(sti.quantity_transferred, 0),
    received_quantity   = COALESCE(sti.quantity_transferred, 0),
    returned_quantity   = COALESCE(sti.returned_quantity, 0)
FROM "StockTransfer" st
WHERE st.id = sti.transfer_id
  AND st.legacy_reconciliation_required = FALSE
  AND COALESCE(sti.quantity_transferred, 0) > 0
  AND COALESCE(sti.quantity_transferred, 0) <= COALESCE(sti.quantity, 0)
  AND (
    SELECT COUNT(*) FROM "StockMovement" sm_out
    WHERE sm_out.reference_id = st.id
      AND sm_out.reference_type = 'STOCK_TRANSFER'
      AND sm_out.product_id = sti.product_id
      AND sm_out.warehouse_id = st.source_warehouse_id
      AND sm_out.transaction_type = 'TRANSFER_OUT'
      AND COALESCE(sm_out.quantity, 0) = COALESCE(sti.quantity_transferred, 0)
  ) = 1
  AND (
    SELECT COUNT(*) FROM "StockMovement" sm_in
    WHERE sm_in.reference_id = st.id
      AND sm_in.reference_type = 'STOCK_TRANSFER'
      AND sm_in.product_id = sti.product_id
      AND sm_in.warehouse_id = st.destination_warehouse_id
      AND sm_in.transaction_type = 'TRANSFER_IN'
      AND COALESCE(sm_in.quantity, 0) = COALESCE(sti.quantity_transferred, 0)
  ) = 1
  AND NOT EXISTS (
    SELECT 1
    FROM "StockMovement" sm_out
    JOIN "StockTransferItem" sti2 ON sti2.transfer_id = st.id AND sti2.id <> sti.id
    WHERE sm_out.reference_id = st.id
      AND sm_out.reference_type = 'STOCK_TRANSFER'
      AND sm_out.product_id = sti.product_id
      AND sm_out.warehouse_id = st.source_warehouse_id
      AND sm_out.transaction_type = 'TRANSFER_OUT'
      AND COALESCE(sm_out.quantity, 0) = COALESCE(sti.quantity_transferred, 0)
      AND sm_out.product_id = sti2.product_id
      AND sm_out.warehouse_id = st.source_warehouse_id
      AND sm_out.transaction_type = 'TRANSFER_OUT'
      AND COALESCE(sm_out.quantity, 0) = COALESCE(sti2.quantity_transferred, 0)
      AND COALESCE(sti2.quantity_transferred, 0) > 0
      AND COALESCE(sti2.quantity_transferred, 0) <= COALESCE(sti2.quantity, 0)
  )
  AND NOT EXISTS (
    SELECT 1
    FROM "StockMovement" sm_in
    JOIN "StockTransferItem" sti2 ON sti2.transfer_id = st.id AND sti2.id <> sti.id
    WHERE sm_in.reference_id = st.id
      AND sm_in.reference_type = 'STOCK_TRANSFER'
      AND sm_in.product_id = sti.product_id
      AND sm_in.warehouse_id = st.destination_warehouse_id
      AND sm_in.transaction_type = 'TRANSFER_IN'
      AND COALESCE(sm_in.quantity, 0) = COALESCE(sti.quantity_transferred, 0)
      AND sm_in.product_id = sti2.product_id
      AND sm_in.warehouse_id = st.destination_warehouse_id
      AND sm_in.transaction_type = 'TRANSFER_IN'
      AND COALESCE(sm_in.quantity, 0) = COALESCE(sti2.quantity_transferred, 0)
      AND COALESCE(sti2.quantity_transferred, 0) > 0
      AND COALESCE(sti2.quantity_transferred, 0) <= COALESCE(sti2.quantity, 0)
  );

-- 6c. Any transfer with ambiguous/unbackfilled/reused-evidence item remains reconciliation-required.
UPDATE "StockTransfer" st
SET legacy_reconciliation_required = TRUE,
    legacy_reconciliation_note = COALESCE(
      legacy_reconciliation_note,
      'Legacy transfer has ambiguous, duplicate, reused, or incomplete item-level evidence; manual reconciliation required before dispatch/receive/return.'
    )
WHERE st.legacy_reconciliation_required = FALSE
  AND EXISTS (
    SELECT 1
    FROM "StockTransferItem" sti
    WHERE sti.transfer_id = st.id
      AND NOT (
        COALESCE(sti.quantity_transferred, 0) > 0
        AND COALESCE(sti.quantity_transferred, 0) <= COALESCE(sti.quantity, 0)
        AND COALESCE(sti.dispatched_quantity, 0) = COALESCE(sti.quantity_transferred, 0)
        AND COALESCE(sti.received_quantity, 0) = COALESCE(sti.quantity_transferred, 0)
        AND COALESCE(sti.returned_quantity, 0) = 0
        AND (
          SELECT COUNT(*) FROM "StockMovement" sm_out
          WHERE sm_out.reference_id = st.id
            AND sm_out.reference_type = 'STOCK_TRANSFER'
            AND sm_out.product_id = sti.product_id
            AND sm_out.warehouse_id = st.source_warehouse_id
            AND sm_out.transaction_type = 'TRANSFER_OUT'
            AND COALESCE(sm_out.quantity, 0) = COALESCE(sti.quantity_transferred, 0)
        ) = 1
        AND (
          SELECT COUNT(*) FROM "StockMovement" sm_in
          WHERE sm_in.reference_id = st.id
            AND sm_in.reference_type = 'STOCK_TRANSFER'
            AND sm_in.product_id = sti.product_id
            AND sm_in.warehouse_id = st.destination_warehouse_id
            AND sm_in.transaction_type = 'TRANSFER_IN'
            AND COALESCE(sm_in.quantity, 0) = COALESCE(sti.quantity_transferred, 0)
        ) = 1
        AND NOT EXISTS (
          SELECT 1
          FROM "StockMovement" sm_out
          JOIN "StockTransferItem" sti2 ON sti2.transfer_id = st.id AND sti2.id <> sti.id
          WHERE sm_out.reference_id = st.id
            AND sm_out.reference_type = 'STOCK_TRANSFER'
            AND sm_out.product_id = sti.product_id
            AND sm_out.warehouse_id = st.source_warehouse_id
            AND sm_out.transaction_type = 'TRANSFER_OUT'
            AND COALESCE(sm_out.quantity, 0) = COALESCE(sti.quantity_transferred, 0)
            AND sm_out.product_id = sti2.product_id
            AND sm_out.warehouse_id = st.source_warehouse_id
            AND sm_out.transaction_type = 'TRANSFER_OUT'
            AND COALESCE(sm_out.quantity, 0) = COALESCE(sti2.quantity_transferred, 0)
            AND COALESCE(sti2.quantity_transferred, 0) > 0
            AND COALESCE(sti2.quantity_transferred, 0) <= COALESCE(sti2.quantity, 0)
        )
        AND NOT EXISTS (
          SELECT 1
          FROM "StockMovement" sm_in
          JOIN "StockTransferItem" sti2 ON sti2.transfer_id = st.id AND sti2.id <> sti.id
          WHERE sm_in.reference_id = st.id
            AND sm_in.reference_type = 'STOCK_TRANSFER'
            AND sm_in.product_id = sti.product_id
            AND sm_in.warehouse_id = st.destination_warehouse_id
            AND sm_in.transaction_type = 'TRANSFER_IN'
            AND COALESCE(sm_in.quantity, 0) = COALESCE(sti.quantity_transferred, 0)
            AND sm_in.product_id = sti2.product_id
            AND sm_in.warehouse_id = st.destination_warehouse_id
            AND sm_in.transaction_type = 'TRANSFER_IN'
            AND COALESCE(sm_in.quantity, 0) = COALESCE(sti2.quantity_transferred, 0)
            AND COALESCE(sti2.quantity_transferred, 0) > 0
            AND COALESCE(sti2.quantity_transferred, 0) <= COALESCE(sti2.quantity, 0)
        )
      )
  );

-- 6d. Evidence-backed legacy transfers with inconsistent counter state remain blocked.
UPDATE "StockTransfer" st
SET legacy_reconciliation_required = TRUE,
    legacy_reconciliation_note = COALESCE(
      legacy_reconciliation_note,
      'Legacy transfer has inconsistent counter evidence; manual reconciliation required before lifecycle transitions.'
    )
WHERE st.legacy_reconciliation_required = FALSE
  AND EXISTS (
    SELECT 1 FROM "StockTransferItem" sti
    WHERE sti.transfer_id = st.id
      AND (
        sti.dispatched_quantity < 0 OR sti.received_quantity < 0 OR sti.returned_quantity < 0
        OR (sti.received_quantity + sti.returned_quantity) > sti.dispatched_quantity
        OR sti.dispatched_quantity > sti.quantity
      )
  );

-- 6d. Documented legacy status normalization note (no StockBalance mutation):
-- - Legacy rows that were fully moved/received by evidence keep their current status unless business review decides otherwise.
-- - Service layer must block lifecycle transitions for legacy_reconciliation_required=TRUE.

COMMIT;
