-- =============================================================
-- Migration: Sales Orders
-- Creates the sales module tables: SalesOrder, SalesOrderItem,
-- SalesOrderPayment. Mirrors the PurchaseOrder/PurchaseItem pattern,
-- adds warehouse-scoped stock deduction support, walk-in customers
-- (nullable customer_id + customer_name) and payment tracking
-- (paid/due amounts, payment status, payment history).
-- =============================================================

-- Enum for sales order lifecycle
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'sales_order_status_enum') THEN
        CREATE TYPE sales_order_status_enum AS ENUM('Draft', 'Confirmed', 'Completed', 'Cancelled');
    END IF;
END $$;

CREATE TABLE IF NOT EXISTS "SalesOrder" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sale_number VARCHAR(100) UNIQUE NOT NULL,
    customer_id UUID REFERENCES "Customer"(id) ON DELETE RESTRICT,
    customer_name VARCHAR(255),
    warehouse_id UUID NOT NULL REFERENCES "Warehouse"(id) ON DELETE RESTRICT,
    status sales_order_status_enum DEFAULT 'Completed',
    total_amount FLOAT DEFAULT 0,
    discount FLOAT DEFAULT 0,
    tax FLOAT DEFAULT 0,
    grand_total FLOAT DEFAULT 0,
    paid_amount FLOAT DEFAULT 0,
    due_amount FLOAT DEFAULT 0,
    payment_status VARCHAR(50) DEFAULT 'Unpaid',
    payment_method VARCHAR(50) DEFAULT 'Cash',
    notes TEXT,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "SalesOrderItem" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sale_id UUID NOT NULL REFERENCES "SalesOrder"(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES "Product"(id),
    quantity FLOAT NOT NULL,
    unit_price FLOAT NOT NULL,
    discount FLOAT DEFAULT 0,
    tax FLOAT DEFAULT 0,
    total_amount FLOAT NOT NULL
);

CREATE TABLE IF NOT EXISTS "SalesOrderPayment" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sale_id UUID NOT NULL REFERENCES "SalesOrder"(id) ON DELETE CASCADE,
    amount FLOAT NOT NULL,
    method VARCHAR(50) DEFAULT 'Cash',
    paid_at TIMESTAMP DEFAULT NOW(),
    notes TEXT
);

CREATE INDEX IF NOT EXISTS "SalesOrder_created_at_idx" ON "SalesOrder" (created_at DESC);
CREATE INDEX IF NOT EXISTS "SalesOrder_customer_id_idx" ON "SalesOrder" (customer_id);
CREATE INDEX IF NOT EXISTS "SalesOrder_status_idx" ON "SalesOrder" (status);
CREATE INDEX IF NOT EXISTS "SalesOrderItem_sale_id_idx" ON "SalesOrderItem" (sale_id);
CREATE INDEX IF NOT EXISTS "SalesOrderPayment_sale_id_idx" ON "SalesOrderPayment" (sale_id);
