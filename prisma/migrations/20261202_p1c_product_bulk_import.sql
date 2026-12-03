-- Phase 1C: Product Bulk Import persistence
-- STATUS: PREPARED ONLY — NOT EXECUTED
--
-- Supports:
--   * Upload / preview persistence
--   * 15-minute preview expiry
--   * Final confirmation and idempotency
--   * Row-level validation and import results
--   * DB-backed worker leasing and recovery
--   * Cancellation requests
--   * Evidence retention metadata and legal hold
--
-- No existing business tables are modified.
CREATE TABLE IF NOT EXISTS "ProductBulkImportBatch" (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  idempotency_key VARCHAR(128) NOT NULL UNIQUE,
  file_name VARCHAR(255) NOT NULL,
  file_sha256 CHAR(64) NOT NULL,
  file_size_bytes INTEGER NOT NULL,
  file_format VARCHAR(10) NOT NULL,
  uploaded_by UUID NOT NULL REFERENCES "User" (id) ON DELETE RESTRICT,
  confirmed_by UUID REFERENCES "User" (id) ON DELETE RESTRICT,
  default_warehouse_id UUID REFERENCES "Warehouse" (id) ON DELETE RESTRICT,
  status VARCHAR(32) NOT NULL DEFAULT 'uploaded' CHECK (
    status IN (
      'uploaded',
      'validating',
      'preview_ready',
      'validation_failed',
      'queued',
      'processing',
      'completed',
      'completed_with_errors',
      'failed',
      'cancelled',
      'expired'
    )
  ),
  total_rows INTEGER NOT NULL DEFAULT 0,
  valid_rows INTEGER NOT NULL DEFAULT 0,
  invalid_rows INTEGER NOT NULL DEFAULT 0,
  review_rows INTEGER NOT NULL DEFAULT 0,
  imported_rows INTEGER NOT NULL DEFAULT 0,
  failed_rows INTEGER NOT NULL DEFAULT 0,
  preview_created_at TIMESTAMPTZ,
  preview_expires_at TIMESTAMPTZ,
  confirmed_at TIMESTAMPTZ,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  cancel_requested_at TIMESTAMPTZ,
  worker_id VARCHAR(128),
  worker_locked_until TIMESTAMPTZ,
  worker_heartbeat_at TIMESTAMPTZ,
  worker_attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  retention_class VARCHAR(32) NOT NULL DEFAULT 'general' CHECK (
    retention_class IN ('general', 'high_risk', 'critical_incident')
  ),
  retention_started_at TIMESTAMPTZ,
  retain_until TIMESTAMPTZ,
  legal_hold BOOLEAN NOT NULL DEFAULT FALSE,
  legal_hold_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT product_bulk_import_file_size_check CHECK (
    file_size_bytes > 0
    AND file_size_bytes <= 5242880
  ),
  CONSTRAINT product_bulk_import_format_check CHECK (file_format IN ('xlsx', 'csv')),
  CONSTRAINT product_bulk_import_rows_check CHECK (
    total_rows BETWEEN 0 AND 1000
    AND valid_rows >= 0
    AND invalid_rows >= 0
    AND review_rows >= 0
    AND imported_rows >= 0
    AND failed_rows >= 0
  ),
  CONSTRAINT product_bulk_import_sha256_check CHECK (file_sha256 ~ '^[a-fA-F0-9]{64}$')
);

CREATE TABLE IF NOT EXISTS "ProductBulkImportRow" (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id UUID NOT NULL REFERENCES "ProductBulkImportBatch" (id) ON DELETE RESTRICT,
  row_number INTEGER NOT NULL,
  row_idempotency_key VARCHAR(128) NOT NULL,
  raw_data JSONB NOT NULL,
  normalized_data JSONB,
  validation_errors JSONB NOT NULL DEFAULT '[]'::jsonb,
  review_flags JSONB NOT NULL DEFAULT '[]'::jsonb,
  status VARCHAR(24) NOT NULL DEFAULT 'pending' CHECK (
    status IN (
      'pending',
      'valid',
      'invalid',
      'needs_review',
      'processing',
      'imported',
      'failed',
      'skipped'
    )
  ),
  matched_by VARCHAR(16) CHECK (
    matched_by IS NULL
    OR matched_by IN ('sku', 'barcode')
  ),
  matched_product_id UUID REFERENCES "Product" (id) ON DELETE RESTRICT,
  warehouse_id UUID REFERENCES "Warehouse" (id) ON DELETE RESTRICT,
  imported_product_id UUID REFERENCES "Product" (id) ON DELETE RESTRICT,
  stock_movement_id UUID REFERENCES "StockMovement" (id) ON DELETE RESTRICT,
  result_data JSONB,
  error_message TEXT,
  attempt_count INTEGER NOT NULL DEFAULT 0,
  processed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT product_bulk_import_row_number_check CHECK (row_number BETWEEN 1 AND 1000),
  CONSTRAINT product_bulk_import_row_attempt_check CHECK (attempt_count >= 0),
  CONSTRAINT product_bulk_import_row_batch_number_unique UNIQUE (batch_id, row_number),
  CONSTRAINT product_bulk_import_row_idempotency_unique UNIQUE (batch_id, row_idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_product_bulk_import_batch_status ON "ProductBulkImportBatch" (status, created_at);

CREATE INDEX IF NOT EXISTS idx_product_bulk_import_batch_worker_lease ON "ProductBulkImportBatch" (status, worker_locked_until)
WHERE
  status IN ('queued', 'processing');

CREATE INDEX IF NOT EXISTS idx_product_bulk_import_batch_uploader ON "ProductBulkImportBatch" (uploaded_by, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_product_bulk_import_batch_retention ON "ProductBulkImportBatch" (retain_until)
WHERE
  legal_hold = FALSE;

CREATE INDEX IF NOT EXISTS idx_product_bulk_import_row_batch_status ON "ProductBulkImportRow" (batch_id, status, row_number);

CREATE INDEX IF NOT EXISTS idx_product_bulk_import_row_product ON "ProductBulkImportRow" (matched_product_id)
WHERE
  matched_product_id IS NOT NULL;

COMMENT ON TABLE "ProductBulkImportBatch" IS 'Persistent Product Bulk Upload batch, preview, confirmation, queue and retention state.';

COMMENT ON TABLE "ProductBulkImportRow" IS 'Persistent row-level validation, review, idempotency and import result state.';

-- PREPARED ONLY — DO NOT EXECUTE WITHOUT SEPARATE MIGRATION APPROVAL.
