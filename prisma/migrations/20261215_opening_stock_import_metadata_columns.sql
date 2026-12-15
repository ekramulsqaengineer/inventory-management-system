-- Opening Stock import idempotency metadata columns (additive follow-up)
-- STATUS: PREPARED - NOT EXECUTED
--
-- Purpose:
--   Align DB schema with Opening Stock import service/idempotency behavior.
--   The service already reads/writes these columns for import replay/conflict checks.
--   Existing migration 20261208_p1d_opening_stock_entry.sql created OpeningStockEntry
--   but did not include these metadata columns.
--
-- Safety:
--   * Additive only (nullable columns). No backfill.
--   * No uniqueness constraint added (service uses advisory lock + lookup logic).
--   * No trigger changes.
--   * No Reservation Ledger / Stock Governance / unrelated schema changes.

ALTER TABLE "OpeningStockEntry"
  ADD COLUMN IF NOT EXISTS import_idempotency_key_hash TEXT NULL,
  ADD COLUMN IF NOT EXISTS import_payload_hash TEXT NULL,
  ADD COLUMN IF NOT EXISTS import_payload_hash_version SMALLINT NULL;
