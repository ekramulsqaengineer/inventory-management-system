-- Phase 0: SystemSettings key-value table (fix system-settings API stub)
CREATE TABLE IF NOT EXISTS "SystemSettings" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    key VARCHAR(100) UNIQUE NOT NULL,
    value TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS "Idx_SystemSettings_key" ON "SystemSettings"(key);
