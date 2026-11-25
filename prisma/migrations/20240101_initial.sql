-- Initial migration for Inventory Management System
-- This migration creates all the database tables for the ERP system

-- Create enum types
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'role_enum') THEN
        CREATE TYPE role_enum AS ENUM('SUPER_ADMIN', 'ADMIN', 'INVENTORY_MANAGER', 'WAREHOUSE_MANAGER', 'PURCHASE_MANAGER', 'SALES_MANAGER', 'ACCOUNTANT', 'STAFF');
    END IF;
    
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'permission_enum') THEN
        CREATE TYPE permission_enum AS ENUM(
            'USER_VIEW', 'USER_CREATE', 'USER_EDIT', 'USER_DELETE', 'USER_PROFILE_VIEW', 'USER_PASSWORD_CHANGE',
            'ROLE_VIEW', 'ROLE_CREATE', 'ROLE_EDIT', 'ROLE_DELETE',
            'PRODUCT_VIEW', 'PRODUCT_CREATE', 'PRODUCT_EDIT', 'PRODUCT_DELETE',
            'CATEGORY_VIEW', 'CATEGORY_CREATE', 'CATEGORY_EDIT', 'CATEGORY_DELETE',
            'BRAND_VIEW', 'BRAND_CREATE', 'BRAND_EDIT', 'BRAND_DELETE',
            'UNIT_VIEW', 'UNIT_CREATE', 'UNIT_EDIT', 'UNIT_DELETE',
            'SUPPLIER_VIEW', 'SUPPLIER_CREATE', 'SUPPLIER_EDIT', 'SUPPLIER_DELETE',
            'CUSTOMER_VIEW', 'CUSTOMER_CREATE', 'CUSTOMER_EDIT', 'CUSTOMER_DELETE',
            'WAREHOUSE_VIEW', 'WAREHOUSE_CREATE', 'WAREHOUSE_EDIT', 'WAREHOUSE_DELETE',
            'PURCHASE_VIEW', 'PURCHASE_CREATE', 'PURCHASE_EDIT', 'PURCHASE_APPROVE', 'PURCHASE_CANCEL',
            'GRN_VIEW', 'GRN_CREATE', 'GRN_EDIT',
            'INVENTORY_VIEW', 'INVENTORY_STOCK_IN', 'INVENTORY_STOCK_OUT', 'INVENTORY_ADJUSTMENT', 'INVENTORY_RECONCILIATION',
            'STOCK_TRANSFER_VIEW', 'STOCK_TRANSFER_CREATE', 'STOCK_TRANSFER_APPROVE', 'STOCK_TRANSFER_RECEIVE',
            'REPORT_VIEW', 'REPORT_EXPORT',
            'NOTIFICATION_VIEW', 'NOTIFICATION_SEND',
            'SETTINGS_VIEW', 'SETTINGS_EDIT'
        );
    END IF;
    
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'product_status_enum') THEN
        CREATE TYPE product_status_enum AS ENUM('ACTIVE', 'INACTIVE', 'DISCONTINUED');
    END IF;
    
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'purchase_order_status_enum') THEN
        CREATE TYPE purchase_order_status_enum AS ENUM('Draft', 'Pending', 'Approved', 'PartiallyReceived', 'Received', 'Cancelled');
    END IF;
    
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'grn_status_enum') THEN
        CREATE TYPE grn_status_enum AS ENUM('Pending', 'Partial', 'Complete', 'Cancelled');
    END IF;
    
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'stock_movement_type_enum') THEN
        CREATE TYPE stock_movement_type_enum AS ENUM('STOCK_IN', 'STOCK_OUT', 'ADJUSTMENT', 'TRANSFER_IN', 'TRANSFER_OUT');
    END IF;
    
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'transfer_status_enum') THEN
        CREATE TYPE transfer_status_enum AS ENUM('Draft', 'Pending', 'Approved', 'InTransit', 'Received', 'Rejected', 'Cancelled');
    END IF;
    
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'adjustment_type_enum') THEN
        CREATE TYPE adjustment_type_enum AS ENUM('INCREASE', 'DECREASE', 'DAMAGED', 'LOST', 'EXPIRED');
    END IF;
    
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'payment_type_enum') THEN
        CREATE TYPE payment_type_enum AS ENUM('Payment', 'Refund');
    END IF;
    
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'transaction_type_enum') THEN
        CREATE TYPE transaction_type_enum AS ENUM('PURCHASE', 'SALE', 'TRANSFER_IN', 'TRANSFER_OUT', 'ADJUSTMENT', 'RECEIVE_GRN', 'ISSUE_GRN');
    END IF;
    
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'payment_history_type_enum') THEN
        CREATE TYPE payment_history_type_enum AS ENUM('Payment', 'Refund');
    END IF;
END
$$;

-- Create enum types for warehouse location
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'warehouse_location_type_enum') THEN
        CREATE TYPE warehouse_location_type_enum AS ENUM('RACK', 'SHELF', 'BIN');
    END IF;
END
$$;

-- Create extensions if not exist
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Create tables

-- Users table
CREATE TABLE IF NOT EXISTS "User" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255),
    email VARCHAR(255) UNIQUE NOT NULL,
    email_verified TIMESTAMP,
    password VARCHAR(255) NOT NULL,
    role role_enum DEFAULT 'STAFF',
    is_active BOOLEAN DEFAULT true,
    last_login TIMESTAMP,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Roles table
CREATE TABLE IF NOT EXISTS "Role" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name role_enum UNIQUE NOT NULL,
    description TEXT,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- RolePermissions junction table
CREATE TABLE IF NOT EXISTS "RolePermission" (
    role_id UUID NOT NULL REFERENCES "Role"(id) ON DELETE CASCADE,
    permission permission_enum NOT NULL,
    PRIMARY KEY (role_id, permission)
);

-- AuditLog table
CREATE TABLE IF NOT EXISTS "AuditLog" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    action VARCHAR(255) NOT NULL,
    entity_type VARCHAR(100) NOT NULL,
    entity_id UUID NOT NULL,
    user_id UUID NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
    details JSONB,
    created_at TIMESTAMP DEFAULT NOW()
);

-- Categories table
CREATE TABLE IF NOT EXISTS "Category" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) UNIQUE NOT NULL,
    description TEXT,
    parent_id UUID REFERENCES "Category"(id),
    image_url VARCHAR(500),
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Self-referencing constraint for Category parent
ALTER TABLE "Category" ADD CONSTRAINT "Category_parent_id_fkey" FOREIGN KEY (parent_id) REFERENCES "Category"(id) ON DELETE SET NULL;

-- Brands table
CREATE TABLE IF NOT EXISTS "Brand" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) UNIQUE NOT NULL,
    description TEXT,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Units table
CREATE TABLE IF NOT EXISTS "Unit" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(50) UNIQUE NOT NULL,
    symbol VARCHAR(20),
    conversion_factor FLOAT DEFAULT 1.0,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- ProductBatches table (FK to Product added after Product is created)
CREATE TABLE IF NOT EXISTS "ProductBatch" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID NOT NULL,
    batch_number VARCHAR(100) UNIQUE NOT NULL,
    expiry_date TIMESTAMP,
    manufacturing_date TIMESTAMP,
    quantity FLOAT DEFAULT 0,
    current_stock FLOAT DEFAULT 0,
    min_stock_level FLOAT,
    max_stock_level FLOAT,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Suppliers table
CREATE TABLE IF NOT EXISTS "Supplier" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    company_name VARCHAR(255),
    contact_person VARCHAR(255),
    email VARCHAR(255),
    phone VARCHAR(50),
    address TEXT,
    city VARCHAR(100),
    country VARCHAR(100),
    tax_id VARCHAR(50),
    payment_terms VARCHAR(50),
    opening_balance FLOAT DEFAULT 0,
    outstanding_balance FLOAT DEFAULT 0,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- PaymentHistory table
CREATE TABLE IF NOT EXISTS "PaymentHistory" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    supplier_id UUID NOT NULL REFERENCES "Supplier"(id) ON DELETE CASCADE,
    amount FLOAT NOT NULL,
    date TIMESTAMP NOT NULL,
    type payment_type_enum NOT NULL,
    reference_number VARCHAR(100),
    notes TEXT,
    created_at TIMESTAMP DEFAULT NOW()
);

-- Customers table
CREATE TABLE IF NOT EXISTS "Customer" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    contact_person VARCHAR(255),
    email VARCHAR(255),
    phone VARCHAR(50),
    address TEXT,
    customer_type VARCHAR(100),
    credit_limit FLOAT DEFAULT 0,
    opening_balance FLOAT DEFAULT 0,
    outstanding_balance FLOAT DEFAULT 0,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Warehouses table
CREATE TABLE IF NOT EXISTS "Warehouse" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    code VARCHAR(50) UNIQUE NOT NULL,
    address TEXT,
    contact_person VARCHAR(255),
    phone VARCHAR(50),
    capacity FLOAT,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- WarehouseLocations table
CREATE TABLE IF NOT EXISTS "WarehouseLocation" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    warehouse_id UUID NOT NULL REFERENCES "Warehouse"(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    type warehouse_location_type_enum NOT NULL,
    code VARCHAR(50),
    capacity FLOAT DEFAULT 0,
    current_stock FLOAT DEFAULT 0,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- PurchaseOrders table
CREATE TABLE IF NOT EXISTS "PurchaseOrder" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    po_number VARCHAR(100) UNIQUE NOT NULL,
    supplier_id UUID NOT NULL REFERENCES "Supplier"(id) ON DELETE RESTRICT,
    status purchase_order_status_enum DEFAULT 'Draft',
    total_amount FLOAT DEFAULT 0,
    discount FLOAT DEFAULT 0,
    tax FLOAT DEFAULT 0,
    shipping_cost FLOAT DEFAULT 0,
    grand_total FLOAT DEFAULT 0,
    receiving_status VARCHAR(50) DEFAULT 'None',
    expected_delivery_date TIMESTAMP,
    received_at TIMESTAMP,
    notes TEXT,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- PurchaseItems table (FK to Product added after Product is created)
CREATE TABLE IF NOT EXISTS "PurchaseItem" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    purchase_order_id UUID NOT NULL REFERENCES "PurchaseOrder"(id) ON DELETE CASCADE,
    product_id UUID NOT NULL,
    quantity FLOAT NOT NULL,
    unit_price FLOAT NOT NULL,
    discount FLOAT DEFAULT 0,
    tax FLOAT DEFAULT 0,
    total_amount FLOAT,
    received_quantity FLOAT DEFAULT 0,
    accepted_quantity FLOAT DEFAULT 0,
    batch_number VARCHAR(100),
    expiry_date TIMESTAMP,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- GoodsReceivedNotes table
CREATE TABLE IF NOT EXISTS "GoodsReceivedNote" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    grn_number VARCHAR(100) UNIQUE NOT NULL,
    purchase_order_id UUID REFERENCES "PurchaseOrder"(id) ON DELETE SET NULL,
    supplier_id UUID NOT NULL REFERENCES "Supplier"(id),
    warehouse_id UUID NOT NULL REFERENCES "Warehouse"(id),
    status grn_status_enum DEFAULT 'Pending',
    received_date TIMESTAMP DEFAULT NOW(),
    notes TEXT,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- GoodsReceivedItems table (FK to Product added after Product is created)
CREATE TABLE IF NOT EXISTS "GoodsReceivedItem" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    grn_id UUID NOT NULL REFERENCES "GoodsReceivedNote"(id) ON DELETE CASCADE,
    product_id UUID NOT NULL,
    purchase_item_id UUID REFERENCES "PurchaseItem"(id) ON DELETE SET NULL,
    quantity FLOAT NOT NULL,
    received_quantity FLOAT,
    accepted_quantity FLOAT,
    batch_number VARCHAR(100),
    expiry_date TIMESTAMP,
    unit_price FLOAT,
    total_amount FLOAT,
    damaged_quantity FLOAT DEFAULT 0,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- StockBalance table (FK to Product added after Product is created)
CREATE TABLE IF NOT EXISTS "StockBalance" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID NOT NULL,
    warehouse_id UUID NOT NULL REFERENCES "Warehouse"(id),
    total_stock FLOAT DEFAULT 0,
    available_stock FLOAT DEFAULT 0,
    reserved_stock FLOAT DEFAULT 0,
    damaged_stock FLOAT DEFAULT 0,
    expired_stock FLOAT DEFAULT 0,
    last_updated TIMESTAMP DEFAULT NOW(),
    UNIQUE(product_id, warehouse_id)
);

-- StockMovement table (immutable ledger, FK to Product added after Product is created)
CREATE TABLE IF NOT EXISTS "StockMovement" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID NOT NULL,
    warehouse_id UUID NOT NULL REFERENCES "Warehouse"(id),
    transaction_type stock_movement_type_enum NOT NULL,
    quantity FLOAT NOT NULL,
    previous_stock FLOAT NOT NULL,
    new_stock FLOAT NOT NULL,
    reference_id UUID,
    reference_type VARCHAR(100),
    user_id UUID NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
    created_at TIMESTAMP DEFAULT NOW()
);

-- StockTransfers table
CREATE TABLE IF NOT EXISTS "StockTransfer" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    transfer_number VARCHAR(100) UNIQUE NOT NULL,
    source_warehouse_id UUID NOT NULL REFERENCES "Warehouse"(id),
    destination_warehouse_id UUID NOT NULL REFERENCES "Warehouse"(id),
    status transfer_status_enum DEFAULT 'Draft',
    transfer_date TIMESTAMP DEFAULT NOW(),
    expected_delivery_date TIMESTAMP,
    actual_delivery_date TIMESTAMP,
    notes TEXT,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- StockTransferItems table (FK to Product added after Product is created)
CREATE TABLE IF NOT EXISTS "StockTransferItem" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    transfer_id UUID NOT NULL REFERENCES "StockTransfer"(id) ON DELETE CASCADE,
    product_id UUID NOT NULL,
    quantity FLOAT NOT NULL,
    quantity_transferred FLOAT DEFAULT 0,
    unit_price FLOAT,
    total_amount FLOAT,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- StockAdjustments table (FK to Product added after Product is created)
CREATE TABLE IF NOT EXISTS "StockAdjustment" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    adjustment_number VARCHAR(100) UNIQUE NOT NULL,
    product_id UUID NOT NULL,
    warehouse_id UUID REFERENCES "Warehouse"(id),
    adjustment_type adjustment_type_enum NOT NULL,
    quantity FLOAT NOT NULL,
    previous_stock FLOAT NOT NULL,
    new_stock FLOAT NOT NULL,
    reason TEXT,
    approved_by UUID REFERENCES "User"(id),
    approved_at TIMESTAMP,
    status VARCHAR(50) DEFAULT 'Pending',
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Products table
CREATE TABLE IF NOT EXISTS "Product" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sku VARCHAR(100) UNIQUE NOT NULL,
    barcode VARCHAR(100) UNIQUE,
    qr_code TEXT,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    category_id UUID REFERENCES "Category"(id),
    brand_id UUID REFERENCES "Brand"(id),
    unit_id UUID REFERENCES "Unit"(id),
    purchase_price FLOAT NOT NULL,
    selling_price FLOAT NOT NULL,
    minimum_stock FLOAT DEFAULT 0,
    maximum_stock FLOAT,
    tax_rate FLOAT DEFAULT 0.0,
    is_active BOOLEAN DEFAULT true,
    track_batch BOOLEAN DEFAULT false,
    track_serial BOOLEAN DEFAULT false,
    track_expiry BOOLEAN DEFAULT false,
    reorder_point FLOAT DEFAULT 0,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Add foreign key constraints for Product (idempotent for re-runs/existing DBs)
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Product_category_id_fkey') THEN
        ALTER TABLE "Product" ADD CONSTRAINT "Product_category_id_fkey" FOREIGN KEY (category_id) REFERENCES "Category"(id) ON DELETE SET NULL;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Product_brand_id_fkey') THEN
        ALTER TABLE "Product" ADD CONSTRAINT "Product_brand_id_fkey" FOREIGN KEY (brand_id) REFERENCES "Brand"(id) ON DELETE SET NULL;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Product_unit_id_fkey') THEN
        ALTER TABLE "Product" ADD CONSTRAINT "Product_unit_id_fkey" FOREIGN KEY (unit_id) REFERENCES "Unit"(id) ON DELETE SET NULL;
    END IF;
END $$;

-- Deferred foreign keys to Product (tables created before Product for fresh-install ordering safety)
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ProductBatch_product_id_fkey') THEN
        ALTER TABLE "ProductBatch" ADD CONSTRAINT "ProductBatch_product_id_fkey" FOREIGN KEY (product_id) REFERENCES "Product"(id) ON DELETE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'PurchaseItem_product_id_fkey') THEN
        ALTER TABLE "PurchaseItem" ADD CONSTRAINT "PurchaseItem_product_id_fkey" FOREIGN KEY (product_id) REFERENCES "Product"(id);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'GoodsReceivedItem_product_id_fkey') THEN
        ALTER TABLE "GoodsReceivedItem" ADD CONSTRAINT "GoodsReceivedItem_product_id_fkey" FOREIGN KEY (product_id) REFERENCES "Product"(id);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'StockBalance_product_id_fkey') THEN
        ALTER TABLE "StockBalance" ADD CONSTRAINT "StockBalance_product_id_fkey" FOREIGN KEY (product_id) REFERENCES "Product"(id) ON DELETE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'StockMovement_product_id_fkey') THEN
        ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_product_id_fkey" FOREIGN KEY (product_id) REFERENCES "Product"(id) ON DELETE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'StockTransferItem_product_id_fkey') THEN
        ALTER TABLE "StockTransferItem" ADD CONSTRAINT "StockTransferItem_product_id_fkey" FOREIGN KEY (product_id) REFERENCES "Product"(id);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'StockAdjustment_product_id_fkey') THEN
        ALTER TABLE "StockAdjustment" ADD CONSTRAINT "StockAdjustment_product_id_fkey" FOREIGN KEY (product_id) REFERENCES "Product"(id);
    END IF;
END $$;

-- Indexes for performance
CREATE INDEX IF NOT EXISTS "Idx_User_email" ON "User"(email);
CREATE INDEX IF NOT EXISTS "Idx_User_role" ON "User"(role);
CREATE INDEX IF NOT EXISTS "Idx_Category_parent" ON "Category"(parent_id);
CREATE INDEX IF NOT EXISTS "Idx_Category_active" ON "Category"(is_active);
CREATE INDEX IF NOT EXISTS "Idx_Brand_active" ON "Brand"(is_active);
CREATE INDEX IF NOT EXISTS "Idx_Unit_active" ON "Unit"(is_active);
CREATE INDEX IF NOT EXISTS "Idx_Supplier_active" ON "Supplier"(is_active);
CREATE INDEX IF NOT EXISTS "Idx_Customer_active" ON "Customer"(is_active);
CREATE INDEX IF NOT EXISTS "Idx_Warehouse_active" ON "Warehouse"(is_active);
CREATE INDEX IF NOT EXISTS "Idx_Warehouse_code" ON "Warehouse"(code);
CREATE INDEX IF NOT EXISTS "Idx_WarehouseLocation_warehouse" ON "WarehouseLocation"(warehouse_id);
CREATE INDEX IF NOT EXISTS "Idx_PurchaseOrder_supplier" ON "PurchaseOrder"(supplier_id);
CREATE INDEX IF NOT EXISTS "Idx_PurchaseOrder_status" ON "PurchaseOrder"(status);
CREATE INDEX IF NOT EXISTS "Idx_GRN_supplier" ON "GoodsReceivedNote"(supplier_id);
CREATE INDEX IF NOT EXISTS "Idx_GRN_warehouse" ON "GoodsReceivedNote"(warehouse_id);
CREATE INDEX IF NOT EXISTS "Idx_StockBalance_product" ON "StockBalance"(product_id);
CREATE INDEX IF NOT EXISTS "Idx_StockBalance_warehouse" ON "StockBalance"(warehouse_id);
CREATE INDEX IF NOT EXISTS "Idx_StockMovement_product" ON "StockMovement"(product_id);
CREATE INDEX IF NOT EXISTS "Idx_StockMovement_warehouse" ON "StockMovement"(warehouse_id);
CREATE INDEX IF NOT EXISTS "Idx_StockMovement_created" ON "StockMovement"(created_at);
CREATE INDEX IF NOT EXISTS "Idx_StockTransfer_status" ON "StockTransfer"(status);
CREATE INDEX IF NOT EXISTS "Idx_StockTransfer_source" ON "StockTransfer"(source_warehouse_id);
CREATE INDEX IF NOT EXISTS "Idx_StockTransfer_destination" ON "StockTransfer"(destination_warehouse_id);
CREATE INDEX IF NOT EXISTS "Idx_StockTransferItem_transfer" ON "StockTransferItem"(transfer_id);
CREATE INDEX IF NOT EXISTS "Idx_StockAdjustment_product" ON "StockAdjustment"(product_id);
CREATE INDEX IF NOT EXISTS "Idx_StockAdjustment_warehouse" ON "StockAdjustment"(warehouse_id);
CREATE INDEX IF NOT EXISTS "Idx_Product_sku" ON "Product"(sku);
CREATE INDEX IF NOT EXISTS "Idx_Product_active" ON "Product"(is_active);
CREATE INDEX IF NOT EXISTS "Idx_Product_category" ON "Product"(category_id);
CREATE INDEX IF NOT EXISTS "Idx_Product_brand" ON "Product"(brand_id);
CREATE INDEX IF NOT EXISTS "Idx_Product_unit" ON "Product"(unit_id);

-- Default roles
INSERT INTO "Role" (name, description) VALUES
('SUPER_ADMIN', 'Super Administrator with all permissions'),
('ADMIN', 'Administrator with full management permissions'),
('INVENTORY_MANAGER', 'Inventory Manager with stock management permissions'),
('WAREHOUSE_MANAGER', 'Warehouse Manager with warehouse operations permissions'),
('PURCHASE_MANAGER', 'Purchase Manager with purchase order permissions'),
('SALES_MANAGER', 'Sales Manager with sales and customer permissions'),
('ACCOUNTANT', 'Accountant with financial reporting permissions'),
('STAFF', 'Staff with basic view and operation permissions')
ON CONFLICT (name) DO NOTHING;

-- Default permissions for Super Admin
INSERT INTO "RolePermission" (role_id, permission)
SELECT r.id, p.permission FROM "Role" r, LATERAL (
    SELECT unnest(ARRAY[
        'USER_VIEW', 'USER_CREATE', 'USER_EDIT', 'USER_DELETE', 'USER_PROFILE_VIEW', 'USER_PASSWORD_CHANGE',
        'ROLE_VIEW', 'ROLE_CREATE', 'ROLE_EDIT', 'ROLE_DELETE',
        'PRODUCT_VIEW', 'PRODUCT_CREATE', 'PRODUCT_EDIT', 'PRODUCT_DELETE',
        'CATEGORY_VIEW', 'CATEGORY_CREATE', 'CATEGORY_EDIT', 'CATEGORY_DELETE',
        'BRAND_VIEW', 'BRAND_CREATE', 'BRAND_EDIT', 'BRAND_DELETE',
        'UNIT_VIEW', 'UNIT_CREATE', 'UNIT_EDIT', 'UNIT_DELETE',
        'SUPPLIER_VIEW', 'SUPPLIER_CREATE', 'SUPPLIER_EDIT', 'SUPPLIER_DELETE',
        'CUSTOMER_VIEW', 'CUSTOMER_CREATE', 'CUSTOMER_EDIT', 'CUSTOMER_DELETE',
        'WAREHOUSE_VIEW', 'WAREHOUSE_CREATE', 'WAREHOUSE_EDIT', 'WAREHOUSE_DELETE',
        'PURCHASE_VIEW', 'PURCHASE_CREATE', 'PURCHASE_EDIT', 'PURCHASE_APPROVE', 'PURCHASE_CANCEL',
        'GRN_VIEW', 'GRN_CREATE', 'GRN_EDIT',
        'INVENTORY_VIEW', 'INVENTORY_STOCK_IN', 'INVENTORY_STOCK_OUT', 'INVENTORY_ADJUSTMENT', 'INVENTORY_RECONCILIATION',
        'STOCK_TRANSFER_VIEW', 'STOCK_TRANSFER_CREATE', 'STOCK_TRANSFER_APPROVE', 'STOCK_TRANSFER_RECEIVE',
        'REPORT_VIEW', 'REPORT_EXPORT',
        'NOTIFICATION_VIEW', 'NOTIFICATION_SEND',
        'SETTINGS_VIEW', 'SETTINGS_EDIT'
    ]::permission_enum[]) AS p(permission)
) AS p WHERE r.name = 'SUPER_ADMIN'
ON CONFLICT (role_id, permission) DO NOTHING;

-- Default permissions for Admin (most permissions except user/role management)
INSERT INTO "RolePermission" (role_id, permission)
SELECT r.id, p.permission FROM "Role" r, LATERAL (
    SELECT unnest(ARRAY[
        'PRODUCT_VIEW', 'PRODUCT_CREATE', 'PRODUCT_EDIT', 'PRODUCT_DELETE',
        'CATEGORY_VIEW', 'CATEGORY_CREATE', 'CATEGORY_EDIT', 'CATEGORY_DELETE',
        'BRAND_VIEW', 'BRAND_CREATE', 'BRAND_EDIT', 'BRAND_DELETE',
        'UNIT_VIEW', 'UNIT_CREATE', 'UNIT_EDIT', 'UNIT_DELETE',
        'SUPPLIER_VIEW', 'SUPPLIER_CREATE', 'SUPPLIER_EDIT', 'SUPPLIER_DELETE',
        'CUSTOMER_VIEW', 'CUSTOMER_CREATE', 'CUSTOMER_EDIT', 'CUSTOMER_DELETE',
        'WAREHOUSE_VIEW', 'WAREHOUSE_CREATE', 'WAREHOUSE_EDIT', 'WAREHOUSE_DELETE',
        'PURCHASE_VIEW', 'PURCHASE_CREATE', 'PURCHASE_EDIT', 'PURCHASE_APPROVE', 'PURCHASE_CANCEL',
        'GRN_VIEW', 'GRN_CREATE', 'GRN_EDIT',
        'INVENTORY_VIEW', 'INVENTORY_STOCK_IN', 'INVENTORY_STOCK_OUT', 'INVENTORY_ADJUSTMENT', 'INVENTORY_RECONCILIATION',
        'STOCK_TRANSFER_VIEW', 'STOCK_TRANSFER_CREATE', 'STOCK_TRANSFER_APPROVE', 'STOCK_TRANSFER_RECEIVE',
        'REPORT_VIEW', 'REPORT_EXPORT',
        'NOTIFICATION_VIEW', 'NOTIFICATION_SEND',
        'SETTINGS_VIEW', 'SETTINGS_EDIT'
    ]::permission_enum[]) AS p(permission)
) AS p WHERE r.name = 'ADMIN'
ON CONFLICT (role_id, permission) DO NOTHING;

-- Grant permissions to PUBLIC for development (remove in production)
GRANT ALL ON ALL TABLES TO PUBLIC;
GRANT ALL ON ALL SEQUENCES TO PUBLIC;

COMMENT ON TABLE "User" IS 'User account for system authentication and authorization';
COMMENT ON TABLE "Role" IS 'Role definition for access control';
COMMENT ON TABLE "AuditLog" IS 'Audit trail for all system actions';
COMMENT ON TABLE "Category" IS 'Product categories with parent/child relationships';
COMMENT ON TABLE "Brand" IS 'Product brands';
COMMENT ON TABLE "Unit" IS 'Measurement units with conversion factors';
COMMENT ON TABLE "ProductBatch" IS 'Product batch tracking with expiry dates';
COMMENT ON TABLE "Supplier" IS 'Supplier/vendor information';
COMMENT ON TABLE "PaymentHistory" IS 'Payment history for suppliers';
COMMENT ON TABLE "Customer" IS 'Customer information and credit management';
COMMENT ON TABLE "Warehouse" IS 'Warehouse facilities';
COMMENT ON TABLE "WarehouseLocation" IS 'Warehouse rack/shelf/bin locations';
COMMENT ON TABLE "PurchaseOrder" IS 'Purchase orders for procuring goods';
COMMENT ON TABLE "PurchaseItem" IS 'Individual items within purchase orders';
COMMENT ON TABLE "GoodsReceivedNote" IS 'Goods received notes for incoming stock';
COMMENT ON TABLE "GoodsReceivedItem" IS 'Individual items within GRNs';
COMMENT ON TABLE "StockBalance" IS 'Current stock levels per product per warehouse';
COMMENT ON TABLE "StockMovement" IS 'Immutable ledger of all stock movements';
COMMENT ON TABLE "StockTransfer" IS 'Stock transfers between warehouses';
COMMENT ON TABLE "StockTransferItem" IS 'Individual items within stock transfers';
COMMENT ON TABLE "StockAdjustment" IS 'Stock adjustments for damages, losses, expiry';
COMMENT ON TABLE "Product" IS 'Product catalog with SKU, barcode, and pricing';