-- Phase 1 (PREPARED ONLY — NOT EXECUTED)
-- User-wise Permission Feature: additive migration
--
-- AUTHORIZATION STATUS:
-- - Implementation/schema/migration-file preparation authorized by user.
-- - Migration execution, DB writes, seeds, and write-capable tests NOT authorized.
--
-- ASSUMPTIONS / CONFIRM BEFORE EXECUTION:
-- 1) FK deletion behavior follows existing conventions (see prisma/migrations/20240101_initial.sql):
--    - UserPermissionOverride.user_id -> "User"(id) ON DELETE CASCADE
--    - UserPermissionOverride.created_by -> "User"(id) ON DELETE SET NULL
--    If a different policy is required, update this file before any approved execution.
-- 2) permission_effect_enum uses values ALLOW/DENY; INHERIT is represented by absence of row.
-- 3) permission column uses existing permission_enum.
-- 4) Approved reason policy: ALLOW/DENY require non-empty trimmed reason; INHERIT removes row so no reason stored.
--
-- SAFETY:
-- - Additive only. No historical migration modified.
-- - Do not reapply 20261121_p0_purchase_sales_returns.sql.
-- - Do not execute 20261121_p0_system_settings.sql as part of this feature.

BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname = 'public' AND t.typname = 'permission_effect_enum'
  ) THEN
    CREATE TYPE permission_effect_enum AS ENUM ('ALLOW', 'DENY');
  END IF;
END $$;

ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS permission_version INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS "UserPermissionOverride" (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
  permission permission_enum NOT NULL,
  effect permission_effect_enum NOT NULL,
  reason TEXT NOT NULL,
  created_by UUID NULL REFERENCES "User"(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "UserPermissionOverride_user_permission_key" UNIQUE (user_id, permission),
  CONSTRAINT "UserPermissionOverride_reason_not_blank" CHECK (length(btrim(reason)) > 0)
);

CREATE INDEX IF NOT EXISTS "UserPermissionOverride_user_id_idx"
  ON "UserPermissionOverride" (user_id);

CREATE INDEX IF NOT EXISTS "UserPermissionOverride_created_by_idx"
  ON "UserPermissionOverride" (created_by);

COMMIT;