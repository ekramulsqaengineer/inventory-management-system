-- Phase 1D: Opening Stock Entry (schema only)
-- STATUS: PREPARED - NOT EXECUTED
--
-- Rules (enforced here where possible):
--   * One confirmed Opening Stock per (Product, Warehouse) via trigger + advisory locks.
--   * Allowed transitions only: Draft -> Confirmed, Draft -> Cancelled (others rejected).
--   * Confirmed/Cancelled entries: core immutable fields protected; items editable only while parent Draft.
--   * Confirmed slot is never reused by status transition in Phase 1 (no reversal implementation).
--   * Stock posting is performed by service + governed stock engine (not in this migration).
--   * Phase 1 excludes reversal implementation entirely (no partial reversal).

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

CREATE TABLE IF NOT EXISTS "OpeningStockEntry" (
  id                  UUID NOT NULL DEFAULT gen_random_uuid(),
  entry_number        TEXT NOT NULL,
  warehouse_id        UUID NOT NULL,
  status              opening_stock_entry_status_enum NOT NULL DEFAULT 'Draft',
  opening_date        TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  import_opening_date_explicit BOOLEAN NULL,
  source              opening_stock_source_enum NOT NULL DEFAULT 'MANUAL',
  notes               TEXT NULL,
  created_by          UUID NOT NULL,
  confirmed_by        UUID NULL,
  confirmed_at        TIMESTAMP(3) NULL,
  cancelled_by        UUID NULL,
  cancelled_at        TIMESTAMP(3) NULL,
  created_at          TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at          TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "OpeningStockEntry_pkey" PRIMARY KEY (id),
  CONSTRAINT "OpeningStockEntry_entry_number_key" UNIQUE (entry_number),
  CONSTRAINT "OpeningStockEntry_status_check" CHECK (status IN ('Draft', 'Confirmed', 'Cancelled')),
  CONSTRAINT "OpeningStockEntry_warehouse_id_fkey" FOREIGN KEY (warehouse_id) REFERENCES "Warehouse"(id) ON DELETE RESTRICT,
  CONSTRAINT "OpeningStockEntry_created_by_fkey" FOREIGN KEY (created_by) REFERENCES "User"(id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS "OpeningStockEntry_warehouse_id_idx" ON "OpeningStockEntry"(warehouse_id);
CREATE INDEX IF NOT EXISTS "OpeningStockEntry_status_idx" ON "OpeningStockEntry"(status);
CREATE INDEX IF NOT EXISTS "OpeningStockEntry_created_at_idx" ON "OpeningStockEntry"(created_at);

CREATE TABLE IF NOT EXISTS "OpeningStockEntryItem" (
  id          UUID NOT NULL DEFAULT gen_random_uuid(),
  entry_id    UUID NOT NULL,
  product_id  UUID NOT NULL,
  quantity    DOUBLE PRECISION NOT NULL,
  unit_cost   DOUBLE PRECISION NOT NULL,
  notes       TEXT NULL,
  created_at  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "OpeningStockEntryItem_pkey" PRIMARY KEY (id),
  CONSTRAINT "OpeningStockEntryItem_entry_product_key" UNIQUE (entry_id, product_id),
  CONSTRAINT "OpeningStockEntryItem_quantity_positive" CHECK (quantity > 0),
  CONSTRAINT "OpeningStockEntryItem_unit_cost_non_negative" CHECK (unit_cost >= 0),
  CONSTRAINT "OpeningStockEntryItem_entry_id_fkey" FOREIGN KEY (entry_id) REFERENCES "OpeningStockEntry"(id) ON DELETE RESTRICT,
  CONSTRAINT "OpeningStockEntryItem_product_id_fkey" FOREIGN KEY (product_id) REFERENCES "Product"(id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS "OpeningStockEntryItem_entry_id_idx" ON "OpeningStockEntryItem"(entry_id);
CREATE INDEX IF NOT EXISTS "OpeningStockEntryItem_product_id_idx" ON "OpeningStockEntryItem"(product_id);

-- updated_at maintenance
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

-- Transition guard: only Draft->Confirmed, Draft->Cancelled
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

-- Item guard:
-- 1) Items are editable only while parent entry is Draft.
-- 2) A (Product, Warehouse) pair may not be added to an entry when another Confirmed entry
--    already exists for that pair (enforced at item insert; service must also validate at confirm).
-- Uses %TYPE for ID columns to stay compatible with referenced master ID types.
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
    -- Explicit ::text cast supports UUID/TEXT representations for hashtext().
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
