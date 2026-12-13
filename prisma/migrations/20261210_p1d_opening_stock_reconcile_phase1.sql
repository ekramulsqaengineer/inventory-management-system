-- Phase 1D: Opening Stock reconciliation (forward-only)
-- STATUS: PREPARED - NOT EXECUTED
-- Purpose: reconcile OpeningStockEntry/Item schema to the current Phase-1 service/Prisma contract
-- without destructive data/type rewrites.
--
-- Supported existing schema states:
--   * Fresh schema created by 20261208_p1d_opening_stock_entry.sql (TEXT IDs/FKs).
--   * Older existing Opening Stock schema (UUID IDs/FKs, including older reversal-era trigger set
--     observed in isolated local test DB).
--
-- Safety/intent:
--   * Forward-only; preserves existing data, existing ID types (TEXT or UUID), existing constraints/indexes.
--   * Does NOT remove Reversed enum value or reversal-era columns.
--   * Retires old reversal-era triggers/functions by actual DB names (IF EXISTS).
--   * Installs Phase-1 transition/immutability/item-rule triggers/functions (Draft/Confirmed/Cancelled only).
--   * Adds import_opening_date_explicit BOOLEAN NULL if missing.
--   * Item-rule trigger function uses %TYPE variable declarations and ::text casts for advisory-lock key
--     construction, so it is compatible with both TEXT and UUID ID column types.
--   * Uses IF NOT EXISTS / IF EXISTS / CREATE OR REPLACE for idempotent object installation.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'opening_stock_entry_status_enum') THEN
    CREATE TYPE opening_stock_entry_status_enum AS ENUM ('Draft', 'Confirmed', 'Cancelled');
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'opening_stock_source_enum') THEN
    CREATE TYPE opening_stock_source_enum AS ENUM ('MANUAL', 'IMPORT');
  END IF;
END $$;

ALTER TABLE "OpeningStockEntry"
  ADD COLUMN IF NOT EXISTS import_opening_date_explicit BOOLEAN NULL;

-- Retire old reversal-era triggers/functions (actual names found in test DB).
DROP TRIGGER IF EXISTS trg_opening_stock_entry_enforce_transitions ON "OpeningStockEntry";
DROP FUNCTION IF EXISTS public.opening_stock_entry_enforce_transitions();

DROP TRIGGER IF EXISTS trg_opening_stock_entry_item_block_modifications ON "OpeningStockEntryItem";
DROP FUNCTION IF EXISTS public.opening_stock_entry_item_block_modifications();

-- Updated-at maintenance (Phase 1 candidate logic).
CREATE OR REPLACE FUNCTION update_opening_stock_entry_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = CURRENT_TIMESTAMP;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_opening_stock_entry_updated_at ON "OpeningStockEntry";
CREATE TRIGGER trg_opening_stock_entry_updated_at
BEFORE UPDATE ON "OpeningStockEntry"
FOR EACH ROW
EXECUTE FUNCTION update_opening_stock_entry_updated_at();

CREATE OR REPLACE FUNCTION update_opening_stock_entry_item_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = CURRENT_TIMESTAMP;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_opening_stock_entry_item_updated_at ON "OpeningStockEntryItem";
CREATE TRIGGER trg_opening_stock_entry_item_updated_at
BEFORE UPDATE ON "OpeningStockEntryItem"
FOR EACH ROW
EXECUTE FUNCTION update_opening_stock_entry_item_updated_at();

-- Transition guard: only Draft->Confirmed, Draft->Cancelled (Phase 1; no reversal).
CREATE OR REPLACE FUNCTION prevent_opening_stock_entry_invalid_transition()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.status = OLD.status THEN
    RETURN NEW;
  END IF;

  IF OLD.status = 'Draft' AND NEW.status IN ('Confirmed', 'Cancelled') THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'Invalid OpeningStockEntry status transition: % -> %', OLD.status, NEW.status;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_opening_stock_entry_status_transition ON "OpeningStockEntry";
CREATE TRIGGER trg_opening_stock_entry_status_transition
BEFORE UPDATE OF status ON "OpeningStockEntry"
FOR EACH ROW
EXECUTE FUNCTION prevent_opening_stock_entry_invalid_transition();

-- Immutability guard: once Confirmed/Cancelled, core fields are immutable.
CREATE OR REPLACE FUNCTION protect_opening_stock_entry_immutable_fields()
RETURNS TRIGGER AS $$
BEGIN
  IF OLD.status IN ('Confirmed', 'Cancelled') THEN
    IF NEW.entry_number IS DISTINCT FROM OLD.entry_number
      OR NEW.warehouse_id IS DISTINCT FROM OLD.warehouse_id
      OR NEW.opening_date IS DISTINCT FROM OLD.opening_date
      OR NEW.source IS DISTINCT FROM OLD.source
      OR NEW.notes IS DISTINCT FROM OLD.notes
      OR NEW.created_by IS DISTINCT FROM OLD.created_by
      OR NEW.created_at IS DISTINCT FROM OLD.created_at
      OR NEW.confirmed_by IS DISTINCT FROM OLD.confirmed_by
      OR NEW.confirmed_at IS DISTINCT FROM OLD.confirmed_at
      OR NEW.cancelled_by IS DISTINCT FROM OLD.cancelled_by
      OR NEW.cancelled_at IS DISTINCT FROM OLD.cancelled_at
      OR NEW.status IS DISTINCT FROM OLD.status
    THEN
      RAISE EXCEPTION 'OpeningStockEntry is immutable once Confirmed/Cancelled';
    END IF;
  END IF;

  IF OLD.status = 'Cancelled' THEN
    IF NEW.cancelled_by IS DISTINCT FROM OLD.cancelled_by
      OR NEW.cancelled_at IS DISTINCT FROM OLD.cancelled_at
    THEN
      RAISE EXCEPTION 'OpeningStockEntry cancellation metadata is immutable once Cancelled';
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_opening_stock_entry_immutable_fields ON "OpeningStockEntry";
CREATE TRIGGER trg_opening_stock_entry_immutable_fields
BEFORE UPDATE ON "OpeningStockEntry"
FOR EACH ROW
EXECUTE FUNCTION protect_opening_stock_entry_immutable_fields();

-- Item guard (Phase 1 candidate logic), ID-type compatible for both supported schema shapes:
--   * Fresh schema from 20261208_p1d_opening_stock_entry.sql (TEXT IDs/FKs)
--   * Older existing Opening Stock schema reconciled in place (UUID IDs/FKs)
-- Uses %TYPE to derive variable types from actual table columns (no hard-coded UUID/TEXT).
-- 1) Items are editable only while parent entry is Draft.
-- 2) A (Product, Warehouse) pair may not be added to an entry when another Confirmed entry
--    already exists for that pair.
CREATE OR REPLACE FUNCTION enforce_opening_stock_item_rules()
RETURNS TRIGGER AS $$
DECLARE
  v_entry_id "OpeningStockEntryItem".entry_id%TYPE;
  v_entry_status opening_stock_entry_status_enum;
  v_warehouse_id "OpeningStockEntry".warehouse_id%TYPE;
  v_existing_confirmed_id "OpeningStockEntry".id%TYPE;
BEGIN
  v_entry_id := CASE WHEN TG_OP = 'DELETE' THEN OLD.entry_id ELSE NEW.entry_id END;

  SELECT status, warehouse_id
    INTO v_entry_status, v_warehouse_id
  FROM "OpeningStockEntry"
  WHERE id = v_entry_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'OpeningStockEntry % not found for OpeningStockEntryItem', v_entry_id;
  END IF;

  IF v_entry_status <> 'Draft' THEN
    RAISE EXCEPTION 'OpeningStockEntry items can only be modified while the entry is Draft (status=%)', v_entry_status;
  END IF;

  IF TG_OP IN ('INSERT', 'UPDATE') THEN
    -- Serialize per (product, warehouse) pair to prevent concurrent confirmed-slot races.
    -- Explicit ::text cast supports both UUID and TEXT column types for hashtext().
    PERFORM pg_advisory_xact_lock(hashtext('OpeningStockPair'), hashtext(NEW.product_id::text || '::' || v_warehouse_id::text));

    SELECT ose.id
      INTO v_existing_confirmed_id
    FROM "OpeningStockEntryItem" osi
    JOIN "OpeningStockEntry" ose ON ose.id = osi.entry_id
    WHERE osi.product_id = NEW.product_id
      AND ose.warehouse_id = v_warehouse_id
      AND ose.status = 'Confirmed'
      AND ose.id <> v_entry_id
    LIMIT 1;

    IF FOUND THEN
      RAISE EXCEPTION 'A Confirmed Opening Stock Entry already exists for product % in warehouse % (entry %)',
        NEW.product_id, v_warehouse_id, v_existing_confirmed_id;
    END IF;
  END IF;

  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_opening_stock_item_rules ON "OpeningStockEntryItem";
CREATE TRIGGER trg_opening_stock_item_rules
BEFORE INSERT OR UPDATE OR DELETE ON "OpeningStockEntryItem"
FOR EACH ROW
EXECUTE FUNCTION enforce_opening_stock_item_rules();
