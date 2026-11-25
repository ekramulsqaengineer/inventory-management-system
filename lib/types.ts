import z from "zod";

// ============ ENUMS ============

export enum Role {
  SUPER_ADMIN = "SUPER_ADMIN",
  ADMIN = "ADMIN",
  INVENTORY_MANAGER = "INVENTORY_MANAGER",
  WAREHOUSE_MANAGER = "WAREHOUSE_MANAGER",
  PURCHASE_MANAGER = "PURCHASE_MANAGER",
  SALES_MANAGER = "SALES_MANAGER",
  ACCOUNTANT = "ACCOUNTANT",
  STAFF = "STAFF",
}

// Permission enum exported as Zod for validation
export const Permission = z.enum([
  "USER_VIEW",
  "USER_CREATE",
  "USER_EDIT",
  "USER_DELETE",
  "USER_PROFILE_VIEW",
  "USER_PASSWORD_CHANGE",
  "ROLE_VIEW",
  "ROLE_CREATE",
  "ROLE_EDIT",
  "ROLE_DELETE",
  "PRODUCT_VIEW",
  "PRODUCT_CREATE",
  "PRODUCT_EDIT",
  "PRODUCT_DELETE",
  "CATEGORY_VIEW",
  "CATEGORY_CREATE",
  "CATEGORY_EDIT",
  "CATEGORY_DELETE",
  "BRAND_VIEW",
  "BRAND_CREATE",
  "BRAND_EDIT",
  "BRAND_DELETE",
  "UNIT_VIEW",
  "UNIT_CREATE",
  "UNIT_EDIT",
  "UNIT_DELETE",
  "SUPPLIER_VIEW",
  "SUPPLIER_CREATE",
  "SUPPLIER_EDIT",
  "SUPPLIER_DELETE",
  "CUSTOMER_VIEW",
  "CUSTOMER_CREATE",
  "CUSTOMER_EDIT",
  "CUSTOMER_DELETE",
  "WAREHOUSE_VIEW",
  "WAREHOUSE_CREATE",
  "WAREHOUSE_EDIT",
  "WAREHOUSE_DELETE",
  "PURCHASE_VIEW",
  "PURCHASE_CREATE",
  "PURCHASE_EDIT",
  "PURCHASE_APPROVE",
  "PURCHASE_CANCEL",
  "GRN_VIEW",
  "GRN_CREATE",
  "GRN_EDIT",
  "INVENTORY_VIEW",
  "INVENTORY_STOCK_IN",
  "INVENTORY_STOCK_OUT",
  "INVENTORY_ADJUSTMENT",
  "INVENTORY_RECONCILIATION",
  "STOCK_TRANSFER_VIEW",
  "STOCK_TRANSFER_CREATE",
  "STOCK_TRANSFER_APPROVE",
  "STOCK_TRANSFER_DISPATCH",
  "STOCK_TRANSFER_RECEIVE",
  "STOCK_TRANSFER_RETURN",
  "REPORT_VIEW",
  "REPORT_EXPORT",
  "NOTIFICATION_VIEW",
  "NOTIFICATION_SEND",
  "SETTINGS_VIEW",
  "SETTINGS_EDIT",
]);

export enum ProductStatus {
  ACTIVE = "ACTIVE",
  INACTIVE = "INACTIVE",
  DISCONTINUED = "DISCONTINUED",
}

export enum PurchaseOrderStatus {
  DRAFT = "Draft",
  PENDING = "Pending",
  APPROVED = "Approved",
  PARTIALLY_RECEIVED = "PartiallyReceived",
  RECEIVED = "Received",
  CANCELLED = "Cancelled",
}

export enum GRNStatus {
  PENDING = "Pending",
  PARTIAL = "Partial",
  COMPLETE = "Complete",
  CANCELLED = "Cancelled",
}

export enum StockMovementType {
  STOCK_IN = "STOCK_IN",
  STOCK_OUT = "STOCK_OUT",
  ADJUSTMENT = "ADJUSTMENT",
  TRANSFER_IN = "TRANSFER_IN",
  TRANSFER_OUT = "TRANSFER_OUT",
}

export enum TransferStatus {
  DRAFT = "Draft",
  PENDING = "Pending",
  APPROVED = "Approved",
  IN_TRANSIT = "InTransit",
  PARTIALLY_RECEIVED = "PartiallyReceived",
  RECEIVED = "Received",
  REJECTED = "Rejected",
  CANCELLED = "Cancelled",
  LEGACY_RECONCILIATION_REQUIRED = "LegacyReconciliationRequired",
}

export enum AdjustmentType {
  INCREASE = "INCREASE",
  DECREASE = "DECREASE",
  DAMAGED = "DAMAGED",
  LOST = "LOST",
  EXPIRED = "EXPIRED",
}

// ============ INTERFACES ============

export interface User {
  id: string;
  name: string | null;
  email: string;
  role: Role;
  isActive: boolean;
  lastLogin: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface RoleItem {
  id: string;
  name: Role;
  description: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface PermissionItem {
  id: string;
  name: z.infer<typeof Permission>;
  description: string | null;
  createdAt: Date;
}

// ============ CATEGORY ============

export interface Category {
  id: string;
  name: string;
  description: string | null;
  parentId: string | null;
  parent: Category | null;
  children: Category[];
  imageUrl: string | null;
  isActive: boolean;
  /** Nesting level in the tree-ordered API response (0 = top-level parent). */
  depth?: number;
  createdAt: Date;
  updatedAt: Date;
}

export const CategorySchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1).max(255),
  description: z.string().nullable(),
  parentId: z.string().uuid().nullable(),
  imageUrl: z.string().nullable(),
  isActive: z.boolean().default(true),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export type CategoryFormValues = z.infer<typeof CategorySchema>;

// ============ BRAND ============

export interface Brand {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export const BrandSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1).max(255),
  description: z.string().nullable(),
  isActive: z.boolean().default(true),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export type BrandFormValues = z.infer<typeof BrandSchema>;

// ============ UNIT ============

export interface Unit {
  id: string;
  name: string;
  symbol: string | null;
  conversionFactor: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export const UnitSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1).max(50),
  symbol: z.string().nullable(),
  conversionFactor: z.number().default(1),
  isActive: z.boolean().default(true),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export type UnitFormValues = z.infer<typeof UnitSchema>;

// ============ PRODUCT ============

export interface Product {
  id: string;
  sku: string;
  barcode: string | null;
  qrCode: string | null;
  name: string;
  description: string | null;
  categoryId: string | null;
  brandId: string | null;
  unitId: string;
  purchasePrice: number;
  sellingPrice: number;
  minimumStock: number;
  maximumStock: number | null;
  taxRate: number;
  isActive: boolean;
  trackBatch: boolean;
  trackSerial: boolean;
  trackExpiry: boolean;
  reorderPoint: number;
  createdAt: Date;
  updatedAt: Date;
  category: Category | null;
  brand: Brand | null;
  unit: Unit;
}

export const ProductSchema = z.object({
  id: z.string().uuid(),
  sku: z.string().min(1).max(100),
  barcode: z.string().nullable().refine((val) => !val || val.length <= 100, "Barcode must be maximum 100 characters"),
  qrCode: z.string().nullable(),
  name: z.string().min(1).max(255),
  description: z.string().nullable(),
  categoryId: z.string().uuid().nullable(),
  brandId: z.string().uuid().nullable(),
  unitId: z.string().uuid(),
  purchasePrice: z.number().positive("Purchase price must be positive"),
  sellingPrice: z.number().positive("Selling price must be positive"),
  minimumStock: z.number().int().default(0),
  maximumStock: z.number().int().nullable(),
  taxRate: z.number().min(0).default(0),
  isActive: z.boolean().default(true),
  trackBatch: z.boolean().default(false),
  trackSerial: z.boolean().default(false),
  trackExpiry: z.boolean().default(false),
  reorderPoint: z.number().int().default(0),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export type ProductFormValues = z.infer<typeof ProductSchema>;

// ============ SUPPLIER ============

export interface Supplier {
  id: string;
  name: string;
  companyName: string | null;
  contactPerson: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  city: string | null;
  country: string | null;
  taxId: string | null;
  paymentTerms: string | null;
  openingBalance: number;
  outstandingBalance: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export const SupplierSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1).max(255),
  companyName: z.string().nullable(),
  contactPerson: z.string().nullable(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  address: z.string().nullable(),
  city: z.string().nullable(),
  country: z.string().nullable(),
  taxId: z.string().nullable(),
  paymentTerms: z.string().nullable(),
  openingBalance: z.number().default(0),
  outstandingBalance: z.number().default(0),
  isActive: z.boolean().default(true),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export type SupplierFormValues = z.infer<typeof SupplierSchema>;

// ============ CUSTOMER ============

export interface Customer {
  id: string;
  name: string;
  contactPerson: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  customerType: string | null;
  creditLimit: number;
  openingBalance: number;
  outstandingBalance: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export const CustomerSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1).max(255),
  contactPerson: z.string().nullable(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  address: z.string().nullable(),
  customerType: z.string().nullable(),
  creditLimit: z.number().default(0),
  openingBalance: z.number().default(0),
  outstandingBalance: z.number().default(0),
  isActive: z.boolean().default(true),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export type CustomerFormValues = z.infer<typeof CustomerSchema>;

// ============ WAREHOUSE ============

export interface Warehouse {
  id: string;
  name: string;
  code: string;
  address: string | null;
  contactPerson: string | null;
  phone: string | null;
  capacity: number | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export const WarehouseSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1).max(255),
  code: z.string().min(1).max(50),
  address: z.string().nullable(),
  contactPerson: z.string().nullable(),
  phone: z.string().nullable(),
  capacity: z.number().nullable(),
  isActive: z.boolean().default(true),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export type WarehouseFormValues = z.infer<typeof WarehouseSchema>;

// ============ WAREHOUSE LOCATION ============

export enum WarehouseLocationType {
  RACK = "RACK",
  SHELF = "SHELF",
  BIN = "BIN",
}

export interface WarehouseLocation {
  id: string;
  warehouseId: string;
  name: string;
  type: WarehouseLocationType;
  code: string | null;
  capacity: number | null;
  currentStock: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export const WarehouseLocationSchema = z.object({
  id: z.string().uuid(),
  warehouseId: z.string().uuid(),
  name: z.string().min(1).max(255),
  type: z.enum(["RACK", "SHELF", "BIN"]),
  code: z.string().nullable(),
  capacity: z.number().nullable(),
  currentStock: z.number().default(0),
  isActive: z.boolean().default(true),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export type WarehouseLocationFormValues = z.infer<typeof WarehouseLocationSchema>;

// ============ PURCHASE ORDER ============

export interface PurchaseOrder {
  id: string;
  poNumber: string;
  supplierId: string;
  status: PurchaseOrderStatus;
  totalAmount: number;
  discount: number;
  tax: number;
  shippingCost: number;
  grandTotal: number;
  receivingStatus: string;
  expectedDeliveryDate: Date | null;
  receivedAt: Date | null;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
  supplier: Supplier;
  items: PurchaseOrderItem[];
}

export interface PurchaseOrderItem {
  id: string;
  productId: string;
  product: Product;
  quantity: number;
  unitPrice: number;
  discount: number;
  tax: number;
  totalAmount: number;
  receivedQuantity: number;
  acceptedQuantity: number;
  batchNumber: string | null;
  expiryDate: Date | null;
}

export const PurchaseOrderSchema = z.object({
  id: z.string().uuid(),
  poNumber: z.string().min(1).max(100),
  supplierId: z.string().uuid(),
  status: z.enum([
    "Draft",
    "Pending",
    "Approved",
    "PartiallyReceived",
    "Received",
    "Cancelled",
  ]),
  totalAmount: z.number().default(0),
  discount: z.number().default(0),
  tax: z.number().default(0),
  shippingCost: z.number().default(0),
  grandTotal: z.number(),
  receivingStatus: z.string().default("None"),
  expectedDeliveryDate: z.date().nullable(),
  receivedAt: z.date().nullable(),
  notes: z.string().nullable(),
  createdAt: z.date(),
  updatedAt: z.date(),
  items: z.array(
    z.object({
      id: z.string().uuid(),
      productId: z.string().uuid(),
      quantity: z.number().int().positive(),
      unitPrice: z.number().positive(),
      discount: z.number().default(0),
      tax: z.number().default(0),
      totalAmount: z.number(),
      receivedQuantity: z.number().int().default(0),
      acceptedQuantity: z.number().int().default(0),
      batchNumber: z.string().nullable(),
      expiryDate: z.date().nullable(),
    })
  ),
});

export type PurchaseOrderFormValues = z.infer<typeof PurchaseOrderSchema>;

// ============ GOODS RECEIVED NOTE ============

export interface GoodsReceivedNote {
  id: string;
  grnNumber: string;
  purchaseOrderId: string | null;
  supplierId: string;
  warehouseId: string;
  status: GRNStatus;
  receivedDate: Date;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
  supplier: Supplier;
  warehouse: Warehouse;
  items: GoodsReceivedItem[];
}

export interface GoodsReceivedItem {
  id: string;
  grnId: string;
  productId: string;
  product: Product;
  quantity: number;
  receivedQuantity: number;
  acceptedQuantity: number;
  batchNumber: string | null;
  expiryDate: Date | null;
  unitPrice: number;
  totalAmount: number;
  damagedQuantity: number;
}

export const GoodsReceivedNoteSchema = z.object({
  id: z.string().uuid(),
  grnNumber: z.string().min(1).max(100),
  purchaseOrderId: z.string().uuid().nullable(),
  supplierId: z.string().uuid(),
  warehouseId: z.string().uuid(),
  status: z.enum(["Pending", "Partial", "Complete", "Cancelled"]),
  receivedDate: z.date(),
  notes: z.string().nullable(),
  createdAt: z.date(),
  updatedAt: z.date(),
  items: z.array(
    z.object({
      id: z.string().uuid(),
      grnId: z.string().uuid(),
      productId: z.string().uuid(),
      quantity: z.number().int().positive(),
      receivedQuantity: z.number().int(),
      acceptedQuantity: z.number().int(),
      batchNumber: z.string().nullable(),
      expiryDate: z.date().nullable(),
      unitPrice: z.number().positive(),
      totalAmount: z.number(),
      damagedQuantity: z.number().int().default(0),
    })
  ),
});

export type GRNFormValues = z.infer<typeof GoodsReceivedNoteSchema>;

// ============ STOCK TRANSFER ============

export interface StockTransferMovement {
  id: string;
  transferId: string;
  transferItemId: string;
  productId: string;
  sourceWarehouseId: string;
  destinationWarehouseId: string;
  movementType: "DISPATCH" | "RECEIVE" | "RETURN";
  quantity: number;
  reason: string | null;
  referenceId: string | null;
  referenceType: string | null;
  actorUserId: string;
  occurredAt: Date;
  createdAt: Date;
}

export interface StockTransfer {
  id: string;
  transferNumber: string;
  sourceWarehouseId: string;
  destinationWarehouseId: string;
  status: TransferStatus | string;
  transferDate: Date;
  expectedDeliveryDate: Date | null;
  actualDeliveryDate: Date | null;
  notes: string | null;
  approvedAt?: Date | null;
  approvedBy?: string | null;
  dispatchedAt?: Date | null;
  dispatchedBy?: string | null;
  receivedCompletedAt?: Date | null;
  receivedCompletedBy?: string | null;
  cancelledAt?: Date | null;
  cancelledBy?: string | null;
  rejectedAt?: Date | null;
  rejectedBy?: string | null;
  legacyReconciliationRequired?: boolean;
  legacyReconciliationNote?: string | null;
  createdAt: Date;
  updatedAt: Date;
  sourceWarehouse: Warehouse;
  destinationWarehouse: Warehouse;
  items: StockTransferItem[];
  movements?: StockTransferMovement[];
}

export interface StockTransferItem {
  id: string;
  transferId: string;
  productId: string;
  product: Product;
  quantity: number;
  quantityTransferred: number; // legacy
  dispatchedQuantity: number;
  receivedQuantity: number;
  returnedQuantity: number;
  inTransitQuantity?: number;
  unitPrice: number;
  totalAmount: number;
}

export const StockTransferSchema = z.object({
  id: z.string().uuid(),
  transferNumber: z.string().min(1).max(100),
  sourceWarehouseId: z.string().uuid(),
  destinationWarehouseId: z.string().uuid(),
  status: z.enum(["Draft", "Pending", "Approved", "InTransit", "PartiallyReceived", "Received", "Rejected", "Cancelled", "LegacyReconciliationRequired"]),
  transferDate: z.date(),
  expectedDeliveryDate: z.date().nullable(),
  actualDeliveryDate: z.date().nullable(),
  notes: z.string().nullable(),
  createdAt: z.date(),
  updatedAt: z.date(),
  items: z.array(
    z.object({
      id: z.string().uuid(),
      transferId: z.string().uuid(),
      productId: z.string().uuid(),
      quantity: z.number().positive(),
      quantityTransferred: z.number().default(0),
      dispatchedQuantity: z.number().default(0),
      receivedQuantity: z.number().default(0),
      returnedQuantity: z.number().default(0),
      unitPrice: z.number().min(0),
      totalAmount: z.number(),
    })
  ),
});

export type StockTransferFormValues = z.infer<typeof StockTransferSchema>;

// ============ STOCK ADJUSTMENT ============

export interface StockAdjustment {
  id: string;
  adjustmentNumber: string;
  productId: string | null;
  warehouseId: string | null;
  adjustmentType: AdjustmentType;
  quantity: number;
  previousStock: number;
  newStock: number;
  reason: string;
  approvedBy: string | null;
  approvedAt: Date | null;
  status: string;
  createdAt: Date;
  updatedAt: Date;
  product: Product;
  warehouse: Warehouse | null;
}

export const StockAdjustmentSchema = z.object({
  id: z.string().uuid(),
  adjustmentNumber: z.string().min(1).max(100),
  productId: z.string().uuid().nullable(),
  warehouseId: z.string().uuid().nullable(),
  adjustmentType: z.enum(["INCREASE", "DECREASE", "DAMAGED", "LOST", "EXPIRED"]),
  quantity: z.number().int().positive(),
  previousStock: z.number().int(),
  newStock: z.number().int(),
  reason: z.string().min(1),
  approvedBy: z.string().nullable(),
  approvedAt: z.date().nullable(),
  status: z.string().default("Pending"),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export type StockAdjustmentFormValues = z.infer<typeof StockAdjustmentSchema>;

// ============ STOCK BALANCE ============

export interface StockBalance {
  id: string;
  productId: string;
  warehouseId: string;
  totalStock: number;
  availableStock: number;
  reservedStock: number;
  damagedStock: number;
  expiredStock: number;
  lastUpdated: Date;
}

export const StockBalanceSchema = z.object({
  id: z.string().uuid(),
  productId: z.string().uuid(),
  warehouseId: z.string().uuid(),
  totalStock: z.number().default(0),
  availableStock: z.number().default(0),
  reservedStock: z.number().default(0),
  damagedStock: z.number().default(0),
  expiredStock: z.number().default(0),
  lastUpdated: z.date(),
});

export type StockBalanceFormValues = z.infer<typeof StockBalanceSchema>;

// ============ STOCK MOVEMENT ============

export interface StockMovement {
  id: string;
  productId: string;
  warehouseId: string;
  transactionType: StockMovementType;
  quantity: number;
  previousStock: number;
  newStock: number;
  referenceId: string | null;
  referenceType: string | null;
  userId: string;
  createdAt: Date;
}

export const StockMovementSchema = z.object({
  id: z.string().uuid(),
  productId: z.string().uuid(),
  warehouseId: z.string().uuid(),
  transactionType: z.enum(["STOCK_IN", "STOCK_OUT", "ADJUSTMENT", "TRANSFER_IN", "TRANSFER_OUT"]),
  quantity: z.number().int(),
  previousStock: z.number().int(),
  newStock: z.number().int(),
  referenceId: z.string().nullable(),
  referenceType: z.string().nullable(),
  userId: z.string(),
  createdAt: z.date(),
});

export type StockMovementFormValues = z.infer<typeof StockMovementSchema>;

// ============ USER PROFILE ============

export interface UserProfile {
  id: string;
  name: string | null;
  email: string;
  role: Role;
  isActive: boolean;
}

// ============ SETTINGS ============

export interface CompanySettings {
  id: string;
  companyName: string;
  taxRate: number;
  currency: string;
  timezone: string;
  createdAt: Date;
  updatedAt: Date;
}

// ============ AUDIT LOG ============

export interface AuditLog {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  userId: string;
  details?: any;
  createdAt: Date;
  userName?: string;
}

export const AuditLogSchema = z.object({
  action: z.string().min(1, "Action is required"),
  entityType: z.string().min(1, "Entity type is required"),
  entityId: z.string().min(1, "Entity ID is required"),
  userId: z.string().uuid("Invalid user ID"),
  details: z.string().nullable().optional(),
});

export type AuditLogFormValues = z.infer<typeof AuditLogSchema>;

// ============ PAYMENT ============

export interface Payment {
  id: string;
  supplierId: string;
  amount: number;
  date: Date;
  type: string;
  referenceNumber?: string | null;
  notes?: string | null;
  createdAt: Date;
  supplierName?: string;
}

export const PaymentSchema = z.object({
  supplierId: z.string().uuid().optional(),
  customerId: z.string().uuid().optional(),
  amount: z.number().positive("Amount must be positive"),
  type: z.enum(["Payment", "Refund"]),
  referenceNumber: z.string().max(100).nullable().optional(),
  notes: z.string().nullable().optional(),
  date: z.date(),
});

export type PaymentFormValues = z.infer<typeof PaymentSchema>;

// ============ USER FORM ============

export const UserFormSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters").optional(),
  email: z.string().email("Invalid email address"),
  role: z.enum(["SUPER_ADMIN", "ADMIN", "INVENTORY_MANAGER", "WAREHOUSE_MANAGER", "PURCHASE_MANAGER", "SALES_MANAGER", "ACCOUNTANT", "STAFF"]),
  isActive: z.boolean().default(true),
});

export type UserFormValues = z.infer<typeof UserFormSchema>;

// ============ ROLE FORM ============

export const RoleFormSchema = z.object({
  name: z.enum(["SUPER_ADMIN", "ADMIN", "INVENTORY_MANAGER", "WAREHOUSE_MANAGER", "PURCHASE_MANAGER", "SALES_MANAGER", "ACCOUNTANT", "STAFF"]),
  description: z.string().nullable().optional(),
});

export type RoleFormValues = z.infer<typeof RoleFormSchema>;

// ============ KPI DATA ============

export interface KPIData {
  totalProducts: number;
  totalCategories: number;
  totalStock: number;
  totalInventoryValue: number;
  lowStockProducts: number;
  outOfStockProducts: number;
  totalSuppliers: number;
  totalCustomers: number;
  totalPurchase: number;
  totalSales: number;
}

// ============ CHART DATA ============

export interface MonthlyPurchaseChartData {
  month: string;
  purchaseAmount: number;
}

export interface MonthlySalesChartData {
  month: string;
  salesAmount: number;
}

export interface StockMovementChartData {
  date: string;
  openingStock: number;
  closingStock: number;
  inflow: number;
  outflow: number;
}

export interface CategoryStockChartData {
  category: string;
  stock: number;
  /** Number of active products in this category. */
  productCount?: number;
}

export interface WarehouseStockChartData {
  warehouse: string;
  stock: number;
}

// ============ TRANSACTION TABLE TYPES ============

export interface StockLedgerEntry {
  transactionId: string;
  productId: string;
  warehouseId: string;
  transactionType: string;
  quantity: number;
  previousStock: number;
  newStock: number;
  referenceNumber: string;
  productName?: string;
  warehouseName?: string;
  userName?: string;
  userId: string;
  date: Date;
  remarks: string;
}