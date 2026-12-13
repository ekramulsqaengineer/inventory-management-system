-- Opening Stock durable import idempotency (Phase 1)
-- STATUS: PREPARED - NOT EXECUTED
-- Forward-only, additive. Do not run against production/Neon without explicit authorization.
--
-- Purpose:
--   * Persist full SHA-256 idempotency key hash (not raw key) and versioned canonical payload hash
--     for new IMPORT Opening Stock entries.
--   * Preserve legacy rows (NULL new fields) and existing entry_number uniqueness/lookup.
--   * Enforce DB-level uniqueness for new-format import idempotency key hashes.
--
-- Safety:
--   * No data backfill. No updates to existing rows.
--   * No stock/movement/audit data changes.
--   * Nullable new columns; legacy-compatible CHECK constraints.

ALTER TABLE "OpeningStockEntry"
  ADD COLUMN IF NOT EXISTS import_idempotency_key_hash TEXT NULL,
  ADD COLUMN IF NOT EXISTS import_payload_hash TEXT NULL,
  ADD COLUMN IF NOT EXISTS import_payload_hash_version SMALLINT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'OpeningStockEntry_import_idempotency_format_check'
  ) THEN
    ALTER TABLE "OpeningStockEntry"
      ADD CONSTRAINT "OpeningStockEntry_import_idempotency_format_check"
      CHECK (
        (
          source = 'MANUAL'
          AND import_idempotency_key_hash IS NULL
          AND import_payload_hash IS NULL
          AND import_payload_hash_version IS NULL
        )
        OR
        (
          source = 'IMPORT'
          AND (
            (
              import_idempotency_key_hash IS NULL
              AND import_payload_hash IS NULL
              AND import_payload_hash_version IS NULL
            )
            OR
            (
              import_idempotency_key_hash IS NOT NULL
              AND import_payload_hash IS NOT NULL
              AND import_payload_hash_version IS NOT NULL
            )
          )
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'OpeningStockEntry_import_idempotency_hash_shape_check'
  ) THEN
    ALTER TABLE "OpeningStockEntry"
      ADD CONSTRAINT "OpeningStockEntry_import_idempotency_hash_shape_check"
      CHECK (
        (import_idempotency_key_hash IS NULL OR import_idempotency_key_hash ~ '^[0-9a-f]{64}$')
        AND (import_payload_hash IS NULL OR import_payload_hash ~ '^[0-9a-f]{64}$')
        AND (import_payload_hash_version IS NULL OR import_payload_hash_version > 0)
      );
  END IF;
END $$;

-- DB-level uniqueness backstop for new-format import idempotency keys (full key hash).
-- Partial index keeps legacy NULL rows valid and does not affect MANUAL rows.
CREATE UNIQUE INDEX IF NOT EXISTS "OpeningStockEntry_import_idempotency_key_hash_uidx"
  ON "OpeningStockEntry" (import_idempotency_key_hash)
  WHERE source = 'IMPORT' AND import_idempotency_key_hash IS NOT NULL;

COMMENT ON COLUMN "OpeningStockEntry".import_idempotency_key_hash IS 'Full lowercase SHA-256 hex of trimmed import idempotency key; NULL for legacy/manual rows. Raw key is never stored.';
COMMENT ON COLUMN "OpeningStockEntry".import_payload_hash IS 'Lowercase SHA-256 hex of canonical import payload (versioned); NULL for legacy/manual rows.';
COMMENT ON COLUMN "OpeningStockEntry".import_payload_hash_version IS 'Canonical import payload hash version; NULL for legacy/manual rows.';
