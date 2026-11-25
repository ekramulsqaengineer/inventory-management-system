-- =============================================================
-- Migration: Purchase Return and Sales Return modules (P0)
-- Forward-only, additive migration. Creates dedicated return tables.
-- Does NOT modify or delete any existing tables or data.
-- Status model: Draft -> Approved -> Posted (stock moves exactly once)
-- or Approved -> Cancelled / Draft -> Cancelled / Posted -> Cancelled (reversal).
-- =============================================================

-- Purchase Return
CREATE TABLE IF NOT EXISTS "PurchaseReturn" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    return_number VARCHAR(100) UNIQUE NOT NULL,
    purchase_id UUID REFERENCES "PurchaseOrder"(id) ON DELETE SET NULL,
    grn_id UUID REFERENCES "GoodsReceivedNote"(id) ON DELETE SET NULL,
    supplier_id UUID NOT NULL REFERENCES "Supplier"(id) ON DELETE RESTRICT,
    warehouse_id UUID NOT NULL REFERENCES "Warehouse"(id) ON DELETE RESTRICT,
    status VARCHAR(50) NOT NULL DEFAULT 'Draft'
        CHECK (status IN ('Draft', 'Approved', 'Posted', 'Cancelled')),
    reason TEXT NOT NULL,
    notes TEXT,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "PurchaseReturnItem" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    return_id UUID NOT NULL REFERENCES "PurchaseReturn"(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES "Product"(id),
    quantity FLOAT NOT NULL CHECK (quantity > 0),
    unit_price FLOAT NOT NULL DEFAULT 0 CHECK (unit_price >= 0),
    total_amount FLOAT NOT NULL DEFAULT 0
);

-- Sales Return
CREATE TABLE IF NOT EXISTS "SalesReturn" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    return_number VARCHAR(100) UNIQUE NOT NULL,
    sale_id UUID REFERENCES "SalesOrder"(id) ON DELETE SET NULL,
    customer_id UUID REFERENCES "Customer"(id) ON DELETE SET NULL,
    customer_name VARCHAR(255),
    warehouse_id UUID NOT NULL REFERENCES "Warehouse"(id) ON DELETE RESTRICT,
    status VARCHAR(50) NOT NULL DEFAULT 'Draft'
        CHECK (status IN ('Draft', 'Approved', 'Posted', 'Cancelled')),
    reason TEXT NOT NULL,
    notes TEXT,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "SalesReturnItem" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    return_id UUID NOT NULL REFERENCES "SalesReturn"(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES "Product"(id),
    quantity FLOAT NOT NULL CHECK (quantity > 0),
    unit_price FLOAT NOT NULL DEFAULT 0 CHECK (unit_price >= 0),
    condition VARCHAR(20) NOT NULL DEFAULT 'resellable'
        CHECK (condition IN ('resellable', 'damaged', 'lost')),
    total_amount FLOAT NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS "PurchaseReturn_status_idx" ON "PurchaseReturn" (status);
CREATE INDEX IF NOT EXISTS "PurchaseReturn_purchase_id_idx" ON "PurchaseReturn" (purchase_id);
CREATE INDEX IF NOT EXISTS "PurchaseReturn_supplier_id_idx" ON "PurchaseReturn" (supplier_id);
CREATE INDEX IF NOT EXISTS "PurchaseReturn_created_at_idx" ON "PurchaseReturn" (created_at DESC);
CREATE INDEX IF NOT EXISTS "PurchaseReturnItem_return_id_idx" ON "PurchaseReturnItem" (return_id);
CREATE INDEX IF NOT EXISTS "PurchaseReturnItem_product_id_idx" ON "PurchaseReturnItem" (product_id);

CREATE INDEX IF NOT EXISTS "SalesReturn_status_idx" ON "SalesReturn" (status);
CREATE INDEX IF NOT EXISTS "SalesReturn_sale_id_idx" ON "SalesReturn" (sale_id);
CREATE INDEX IF NOT EXISTS "SalesReturn_customer_id_idx" ON "SalesReturn" (customer_id);
CREATE INDEX IF NOT EXISTS "SalesReturn_created_at_idx" ON "SalesReturn" (created_at DESC);
CREATE INDEX IF NOT EXISTS "SalesReturnItem_return_id_idx" ON "SalesReturnItem" (return_id);
CREATE INDEX IF NOT EXISTS "SalesReturnItem_product_id_idx" ON "SalesReturnItem" (product_id);
