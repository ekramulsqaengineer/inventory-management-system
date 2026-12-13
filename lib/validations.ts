import { z } from "zod";
import { Role, ProductStatus, PurchaseOrderStatus, GRNStatus, StockMovementType, TransferStatus, AdjustmentType, WarehouseLocationType } from "./types";

// ============ LOGIN VALIDATION ============

export const LoginSchema = z.object({
  email: z.string().email("Invalid email address"),
  password: z.string().min(6, "Password must be at least 6 characters"),
});

export type LoginValues = z.infer<typeof LoginSchema>;

// ============ REGISTER VALIDATION ============

export const RegisterSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters"),
  email: z.string().email("Invalid email address"),
  password: z.string().min(6, "Password must be at least 6 characters"),
  role: z.enum(["SUPER_ADMIN", "ADMIN", "INVENTORY_MANAGER", "WAREHOUSE_MANAGER", "PURCHASE_MANAGER", "SALES_MANAGER", "ACCOUNTANT", "STAFF"]),
});

// ============ USER PROFILE VALIDATION ============

export const UserProfileSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters").optional(),
  email: z.string().email("Invalid email address"),
  role: z.enum(["SUPER_ADMIN", "ADMIN", "INVENTORY_MANAGER", "WAREHOUSE_MANAGER", "PURCHASE_MANAGER", "SALES_MANAGER", "ACCOUNTANT", "STAFF"]),
});

export type UserProfileFormValues = z.infer<typeof UserProfileSchema>;

// ============ PRODUCT VALIDATION ============

export const ProductFormSchema = z.object({
  name: z.string().min(1, "Product name is required").max(255),
  description: z.string().nullable().optional(),
  categoryId: z.string().uuid().nullish(),
  brandId: z.string().uuid().nullish(),
  unitId: z.string().uuid(),
  purchasePrice: z.number().positive("Purchase price must be positive"),
  sellingPrice: z.number().positive("Selling price must be positive"),
  minimumStock: z.number().int().default(0),
  maximumStock: z.number().int().nullable().optional(),
  taxRate: z.number().min(0).default(0),
  isActive: z.boolean().default(true),
  trackBatch: z.boolean().default(false),
  trackSerial: z.boolean().default(false),
  trackExpiry: z.boolean().default(false),
  reorderPoint: z.number().int().default(0),
  sku: z.string().min(1, "SKU is required").max(100),
  barcode: z.string().max(100).nullable().optional(),
  qrCode: z.string().nullable().optional(),
});

export type ProductFormValues = z.infer<typeof ProductFormSchema>;

// ============ CATEGORY VALIDATION ============

export const CategoryFormSchema = z.object({
  name: z.string().min(1, "Category name is required").max(255),
  description: z.string().nullable().optional(),
  parentId: z.string().uuid().nullable().optional(),
  imageUrl: z.string().nullable().optional(),
  isActive: z.boolean().default(true),
});

export type CategoryFormValues = z.infer<typeof CategoryFormSchema>;

// ============ BRAND VALIDATION ============

export const BrandFormSchema = z.object({
  name: z.string().min(1, "Brand name is required").max(255),
  description: z.string().nullable().optional(),
  isActive: z.boolean().default(true),
});

export type BrandFormValues = z.infer<typeof BrandFormSchema>;

// ============ UNIT VALIDATION ============

export const UnitFormSchema = z.object({
  name: z.string().min(1, "Unit name is required").max(50),
  symbol: z.string().max(20).nullable().optional(),
  conversionFactor: z.number().default(1),
  isActive: z.boolean().default(true),
});

export type UnitFormValues = z.infer<typeof UnitFormSchema>;

// ============ SUPPLIER VALIDATION ============

export const SupplierFormSchema = z.object({
  name: z.string().min(1, "Supplier name is required").max(255),
  companyName: z.string().max(255).nullable().optional(),
  contactPerson: z.string().max(255).nullable().optional(),
  email: z.string().email("Invalid email").nullable().optional(),
  phone: z.string().max(50).nullable().optional(),
  address: z.string().max(500).nullable().optional(),
  city: z.string().max(100).nullable().optional(),
  country: z.string().max(100).nullable().optional(),
  taxId: z.string().max(50).nullable().optional(),
  paymentTerms: z.string().max(50).nullable().optional(),
  openingBalance: z.number().default(0),
  outstandingBalance: z.number().default(0),
  isActive: z.boolean().default(true),
});

export type SupplierFormValues = z.infer<typeof SupplierFormSchema>;

// ============ CUSTOMER VALIDATION ============

export const CustomerFormSchema = z.object({
  name: z.string().min(1, "Customer name is required").max(255),
  contactPerson: z.string().max(255).nullable().optional(),
  email: z.string().email("Invalid email").nullable().optional(),
  phone: z.string().max(50).nullable().optional(),
  address: z.string().max(500).nullable().optional(),
  customerType: z.string().max(100).nullable().optional(),
  creditLimit: z.number().default(0),
  openingBalance: z.number().default(0),
  outstandingBalance: z.number().default(0),
  isActive: z.boolean().default(true),
});

export type CustomerFormValues = z.infer<typeof CustomerFormSchema>;

// ============ WAREHOUSE VALIDATION ============

export const WarehouseFormSchema = z.object({
  name: z.string().min(1, "Warehouse name is required").max(255),
  code: z.string().min(1, "Warehouse code is required").max(50),
  address: z.string().max(500).nullable().optional(),
  contactPerson: z.string().max(255).nullable().optional(),
  phone: z.string().max(50).nullable().optional(),
  capacity: z.number().nullable().optional(),
  isActive: z.boolean().default(true),
});

export type WarehouseFormValues = z.infer<typeof WarehouseFormSchema>;

// ============ WAREHOUSE LOCATION VALIDATION ============

export const WarehouseLocationFormSchema = z.object({
  warehouseId: z.string().uuid(),
  name: z.string().min(1, "Location name is required").max(255),
  type: z.enum(["RACK", "SHELF", "BIN"]),
  code: z.string().max(50).nullable().optional(),
  capacity: z.number().nullable().optional(),
});

export type WarehouseLocationFormValues = z.infer<typeof WarehouseLocationFormSchema>;

// ============ PURCHASE ORDER VALIDATION ============

export const MANUAL_PURCHASE_ORDER_STATUSES = ["Draft", "Pending", "Approved", "Cancelled"] as const;

export const PurchaseOrderFormSchema = z.object({
  poNumber: z.string().min(1, "PO number is required").max(100),
  supplierId: z.string().uuid(),
  status: z.enum(MANUAL_PURCHASE_ORDER_STATUSES),
  totalAmount: z.number().default(0),
  discount: z.number().default(0),
  tax: z.number().default(0),
  shippingCost: z.number().default(0),
  grandTotal: z.number().default(0),
  receivingStatus: z.string().default("None"),
  expectedDeliveryDate: z.preprocess(
    (value) => (value === null || value === "" ? null : value),
    z.coerce.date().nullable().optional()
  ),
  notes: z.string().nullable().optional(),
});

export type PurchaseOrderFormValues = z.infer<typeof PurchaseOrderFormSchema>;

// ============ PURCHASE ITEM VALIDATION ============

export const PurchaseItemFormSchema = z.object({
  productId: z.string().uuid(),
  quantity: z.number().int().positive("Quantity must be positive"),
  unitPrice: z.number().positive("Unit price must be positive"),
  discount: z.number().default(0),
  tax: z.number().default(0),
});

export type PurchaseItemFormValues = z.infer<typeof PurchaseItemFormSchema>;

// ============ GOODS RECEIVED NOTE VALIDATION ============

export const GRNFormSchema = z.object({
  grnNumber: z.string().min(1, "GRN number is required").max(100),
  purchaseOrderId: z.string().uuid().nullable().optional(),
  supplierId: z.string().uuid(),
  warehouseId: z.string().uuid(),
  status: z.enum(["Pending", "Partial", "Complete", "Cancelled"]),
  notes: z.string().nullable().optional(),
});

export type GRNFormValues = z.infer<typeof GRNFormSchema>;

// ============ GOODS RECEIVED ITEM VALIDATION ============

export const GRNItemFormSchema = z.object({
  productId: z.string().uuid(),
  quantity: z.number().int().positive("Quantity must be positive"),
  receivedQuantity: z.number().int().default(0),
  acceptedQuantity: z.number().int().default(0),
  batchNumber: z.string().max(100).nullable().optional(),
  expiryDate: z.preprocess(
    (v) => (v === null || v === "" ? null : v),
    z.coerce.date().nullable().optional()
  ),
  unitPrice: z.number().positive("Unit price must be positive"),
  totalAmount: z.number(),
  damagedQuantity: z.number().int().default(0),
});

export type GRNItemFormValues = z.infer<typeof GRNItemFormSchema>;

// ============ STOCK TRANSFER VALIDATION ============

export const StockTransferCreateSchema = z.object({
  transferNumber: z.string().min(1, "Transfer number is required").max(100),
  sourceWarehouseId: z.string().uuid(),
  destinationWarehouseId: z.string().uuid(),
  // Server controls initial status; client-supplied lifecycle status is ignored by route/service.
  status: z.enum(["Draft", "Pending"]).optional(),
  transferDate: z.coerce.date().optional(),
  expectedDeliveryDate: z.coerce.date().nullable().optional(),
  actualDeliveryDate: z.coerce.date().nullable().optional(),
  notes: z.string().nullable().optional(),
});

export type StockTransferCreateValues = z.infer<typeof StockTransferCreateSchema>;

// Backward-compatible exports
export const StockTransferFormSchema = StockTransferCreateSchema;
export type StockTransferFormValues = StockTransferCreateValues;

// ============ STOCK TRANSFER ITEM VALIDATION ============

export const StockTransferItemFormSchema = z.object({
  productId: z.string().uuid(),
  quantity: z.number().positive("Quantity must be positive"),
  unitPrice: z.number().min(0, "Unit price cannot be negative").optional(),
});

export type StockTransferItemFormValues = z.infer<typeof StockTransferItemFormSchema>;

export const StockTransferActionItemSchema = z.object({
  transferItemId: z.string().uuid().optional(),
  productId: z.string().uuid().optional(),
  quantity: z.number().positive("Quantity must be positive"),
}).refine((v) => Boolean(v.transferItemId || v.productId), {
  message: "transferItemId or productId is required",
});

export const StockTransferApproveSchema = z.object({
  reason: z.string().trim().max(500).nullable().optional(),
});

export const StockTransferDispatchSchema = z.object({
  items: z.array(StockTransferActionItemSchema).min(1, "At least one dispatch item is required"),
  reason: z.string().trim().max(500).nullable().optional(),
});

export const StockTransferReceiveSchema = z.object({
  items: z.array(StockTransferActionItemSchema).min(1, "At least one receive item is required"),
  reason: z.string().trim().max(500).nullable().optional(),
});

export const StockTransferReturnSchema = z.object({
  items: z.array(StockTransferActionItemSchema).min(1, "At least one return item is required"),
  reason: z.string().trim().min(1, "Return reason is required").max(500),
});

export const StockTransferCancelSchema = z.object({
  reason: z.string().trim().min(1, "Cancel/reject reason is required").max(500),
});

// ============ STOCK ADJUSTMENT VALIDATION ============

export const StockAdjustmentFormSchema = z.object({
  adjustmentNumber: z.string().min(1, "Adjustment number is required").max(100).optional(),
  productId: z.string().uuid(),
  warehouseId: z.string().uuid().nullable().optional(),
  adjustmentType: z.enum(["INCREASE", "DECREASE", "DAMAGED", "LOST", "EXPIRED"]),
  quantity: z.number().int().positive("Quantity must be positive"),
  // Server computes these authoritatively inside a transaction; clients must not be required to send them.
  previousStock: z.number().int().optional(),
  newStock: z.number().int().optional(),
  reason: z.string().min(1, "Reason is required"),
  approvedBy: z.string().nullable().optional(),
  approvedAt: z.date().nullable().optional(),
  status: z.string().default("Pending"),
});

export type StockAdjustmentFormValues = z.infer<typeof StockAdjustmentFormSchema>;

// ============ OPENING STOCK VALIDATION (Phase 1D UI/Service contract) ============

export const OpeningStockItemSchema = z.object({
  productId: z.string().uuid(),
  quantity: z.number().positive("Quantity must be greater than 0"),
  unitCost: z.number().min(0, "Unit cost must be >= 0"),
  notes: z.string().max(500).nullable().optional(),
});

export const OpeningStockFormSchema = z.object({
  warehouseId: z.string().uuid(),
  openingDate: z.coerce.date().optional(),
  source: z.enum(["MANUAL", "IMPORT"]).default("MANUAL"),
  notes: z.string().max(1000).nullable().optional(),
  items: z.array(OpeningStockItemSchema).min(1, "At least one item is required"),
});

export type OpeningStockFormValues = z.infer<typeof OpeningStockFormSchema>;
export type OpeningStockItemInput = z.infer<typeof OpeningStockItemSchema>;

// ============ PASSWORD CHANGE VALIDATION ============

export const ChangePasswordSchema = z.object({
  currentPassword: z.string().min(6, "Current password must be at least 6 characters"),
  newPassword: z.string().min(6, "New password must be at least 6 characters"),
  confirmPassword: z.string().min(6, "Confirm password must be at least 6 characters"),
}).refine((data) => data.newPassword === data.confirmPassword, {
  message: "Passwords don't match",
  path: ["confirmPassword"],
});

export type ChangePasswordValues = z.infer<typeof ChangePasswordSchema>;

// ============ LOGIN SCHEMA ============

export const ForgotPasswordSchema = z.object({
  email: z.string().email("Invalid email address"),
});

export type ForgotPasswordValues = z.infer<typeof ForgotPasswordSchema>;

// ============ SETTINGS VALIDATION ============

export const CompanySettingsSchema = z.object({
  companyName: z.string().min(2, "Company name is required").max(255),
  taxRate: z.number().min(0).max(100).default(0),
  currency: z.string().max(10).default("USD"),
  timezone: z.string().default("UTC"),
});

export type CompanySettingsFormValues = z.infer<typeof CompanySettingsSchema>;

// ============ USER ROLE & PERMISSION ============

export const UserRoleSchema = z.object({
  role: z.enum(["SUPER_ADMIN", "ADMIN", "INVENTORY_MANAGER", "WAREHOUSE_MANAGER", "PURCHASE_MANAGER", "SALES_MANAGER", "ACCOUNTANT", "STAFF"]),
});

export type UserRoleFormValues = z.infer<typeof UserRoleSchema>;

export const PermissionSchema = z.enum([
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

export type PermissionValues = z.infer<typeof PermissionSchema>;

// ============ SEARCH & FILTER ============

export const ProductSearchSchema = z.object({
  query: z.string().optional(),
  categoryId: z.string().uuid().nullish(),
  brandId: z.string().uuid().nullish(),
  unitId: z.string().uuid().nullish(),
  isActive: z.boolean().optional(),
  minPrice: z.number().default(0),
  maxPrice: z.number().default(999999),
  searchIn: z.enum(["name", "sku", "barcode"]).default("name"),
});

export type ProductSearchValues = z.infer<typeof ProductSearchSchema>;

export const PurchaseOrderSearchSchema = z.object({
  query: z.string().optional(),
  supplierId: z.string().uuid().nullish(),
  status: z.enum(["Draft", "Pending", "Approved", "PartiallyReceived", "Received", "Cancelled"]).optional(),
  dateFrom: z.date().optional(),
  dateTo: z.date().optional(),
});

export type PurchaseOrderSearchValues = z.infer<typeof PurchaseOrderSearchSchema>;

// ============ PAYMENT VALIDATION ============

export const PaymentFormSchema = z.object({
  supplierId: z.string().uuid().nullish(),
  customerId: z.string().uuid().nullish(),
  amount: z.number().positive("Amount must be positive"),
  type: z.enum(["Payment", "Refund"]),
  referenceNumber: z.string().max(100).nullable().optional(),
  notes: z.string().nullable().optional(),
  date: z.date(),
});

export type PaymentFormValues = z.infer<typeof PaymentFormSchema>;

export const PaymentSearchSchema = z.object({
  search: z.string().optional(),
  type: z.enum(["supplier", "customer"]).optional(),
  status: z.enum(["unpaid", "partial", "paid"]).optional(),
  dateFrom: z.date().optional(),
  dateTo: z.date().optional(),
});

export type PaymentSearchValues = z.infer<typeof PaymentSearchSchema>;

// ============ DELIVERY ORDER VALIDATION ============

export const DeliveryOrderFormSchema = z.object({
  salesOrderId: z.string().uuid(),
  status: z.string().default("Pending"),
  notes: z.string().nullable().optional(),
});

export type DeliveryOrderFormValues = z.infer<typeof DeliveryOrderFormSchema>;

export const DeliveryOrderSearchSchema = z.object({
  search: z.string().optional(),
  salesOrderId: z.string().uuid().nullish(),
  status: z.string().optional(),
});

export type DeliveryOrderSearchValues = z.infer<typeof DeliveryOrderSearchSchema>;

// ============ BATCH EXPIRY VALIDATION ============

export const BatchExpiryFormSchema = z.object({
  productId: z.string().uuid(),
  batchNumber: z.string().min(1, "Batch number is required").max(100),
  expiryDate: z.date(),
  quantity: z.number().positive("Quantity must be positive"),
  warehouseId: z.string().uuid().nullish(),
});

export type BatchExpiryFormValues = z.infer<typeof BatchExpiryFormSchema>;

export const BatchExpirySearchSchema = z.object({
  search: z.string().optional(),
  productId: z.string().uuid().nullish(),
  warehouseId: z.string().uuid().nullish(),
  status: z.enum(["active", "expired", "alert"]).optional(),
});

export type BatchExpirySearchValues = z.infer<typeof BatchExpirySearchSchema>;

// ============ SALES ORDER VALIDATION ============

export const SalesOrderFormSchema = z.object({
  customerId: z.string().uuid().nullable().optional(), // null/omitted = walk-in customer
  customerName: z.string().max(255).nullable().optional(), // walk-in customer display name
  warehouseId: z.string().uuid(),
  saleNumber: z.string().max(100).optional(),
  status: z.string().default("Completed"),
  totalAmount: z.number().default(0),
  discount: z.number().default(0),
  tax: z.number().default(0),
  grandTotal: z.number(),
  paidAmount: z.number().default(0),
  paymentMethod: z.string().max(50).default("Cash"),
  notes: z.string().nullable().optional(),
});

export type SalesOrderFormValues = z.infer<typeof SalesOrderFormSchema>;

/** Record an additional payment against an existing sale. */
export const SalePaymentSchema = z.object({
  amount: z.number().positive("Payment amount must be positive"),
  method: z.string().min(1, "Payment method is required").max(50).default("Cash"),
  notes: z.string().nullable().optional(),
});

export type SalePaymentValues = z.infer<typeof SalePaymentSchema>;

export const SalesOrderSearchSchema = z.object({
  search: z.string().optional(),
  customerId: z.string().uuid().nullish(),
  status: z.string().optional(),
  paymentStatus: z.string().optional(),
  dateFrom: z.date().optional(),
  dateTo: z.date().optional(),
});

export type SalesOrderSearchValues = z.infer<typeof SalesOrderSearchSchema>;

// ============ PURCHASE RETURN VALIDATION ============

export const PurchaseReturnItemFormSchema = z.object({
  productId: z.string().uuid(),
  quantity: z.number().positive("Return quantity must be positive"),
  unitPrice: z.number().min(0).default(0),
});

export const PurchaseReturnFormSchema = z.object({
  purchaseId: z.string().uuid().nullable().optional(),
  grnId: z.string().uuid().nullable().optional(),
  supplierId: z.string().uuid(),
  warehouseId: z.string().uuid(),
  status: z.string().default("Draft"),
  reason: z.string().min(1, "Return reason is required"),
  notes: z.string().nullable().optional(),
  items: z.array(PurchaseReturnItemFormSchema).min(1, "At least one return item is required").optional(),
});

export type PurchaseReturnFormValues = z.infer<typeof PurchaseReturnFormSchema>;

/** Partial update allowed for lifecycle transitions (Draft→Approved→Posted→Cancelled). */
export const PurchaseReturnUpdateSchema = z.object({
  warehouseId: z.string().uuid().optional(),
  purchaseId: z.string().uuid().nullable().optional(),
  grnId: z.string().uuid().nullable().optional(),
  supplierId: z.string().uuid().optional(),
  status: z.string().optional(),
  reason: z.string().optional(),
  notes: z.string().nullable().optional(),
  items: z.array(PurchaseReturnItemFormSchema).optional(),
});

export type PurchaseReturnUpdateValues = z.infer<typeof PurchaseReturnUpdateSchema>;

export const PurchaseReturnSearchSchema = z.object({
  search: z.string().optional(),
  supplierId: z.string().uuid().nullish(),
  warehouseId: z.string().uuid().nullish(),
  purchaseId: z.string().uuid().nullish(),
  status: z.string().optional(),
  dateFrom: z.date().optional(),
  dateTo: z.date().optional(),
});

export type PurchaseReturnSearchValues = z.infer<typeof PurchaseReturnSearchSchema>;

// ============ SYSTEM SETTINGS VALIDATION ============

export const SystemSettingsFormSchema = z.object({
  key: z.string().min(1, "Key is required").max(100),
  value: z.string(),
});

export type SystemSettingsFormValues = z.infer<typeof SystemSettingsFormSchema>;

export const SystemSettingsSearchSchema = z.object({
  key: z.string().optional(),
});

export type SystemSettingsSearchValues = z.infer<typeof SystemSettingsSearchSchema>;

// ============ AUDIT LOG VALIDATION ============

export const AuditLogFormSchema = z.object({
  action: z.string().min(1, "Action is required"),
  entityType: z.string().min(1, "Entity type is required"),
  entityId: z.string().min(1, "Entity ID is required"),
  userId: z.string().uuid("Invalid user ID"),
  details: z.string().nullable().optional(),
});

export type AuditLogFormValues = z.infer<typeof AuditLogFormSchema>;

export const AuditLogSearchSchema = z.object({
  search: z.string().optional(),
  module: z.string().optional(),
  action: z.string().optional(),
});

export type AuditLogSearchValues = z.infer<typeof AuditLogSearchSchema>;

// ============ USER ROLE & USER VALIDATION ============

export const UserFormSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters").optional(),
  email: z.string().email("Invalid email address"),
  role: z.enum(["SUPER_ADMIN", "ADMIN", "INVENTORY_MANAGER", "WAREHOUSE_MANAGER", "PURCHASE_MANAGER", "SALES_MANAGER", "ACCOUNTANT", "STAFF"]),
  isActive: z.boolean().default(true),
});

export type UserFormValues = z.infer<typeof UserFormSchema>;

export const UserSearchSchema = z.object({
  search: z.string().optional(),
  roleId: z.string().uuid().nullish(),
  status: z.string().optional(),
});

export type UserSearchValues = z.infer<typeof UserSearchSchema>;

export const RoleFormSchema = z.object({
  name: z.enum(["SUPER_ADMIN", "ADMIN", "INVENTORY_MANAGER", "WAREHOUSE_MANAGER", "PURCHASE_MANAGER", "SALES_MANAGER", "ACCOUNTANT", "STAFF"]),
  description: z.string().nullable().optional(),
});

export type RoleFormValues = z.infer<typeof RoleFormSchema>;

export const RoleSearchSchema = z.object({
  search: z.string().optional(),
  status: z.string().optional(),
});

export type RoleSearchValues = z.infer<typeof RoleSearchSchema>;

// ============ SALES RETURN VALIDATION ============

export const SalesReturnItemFormSchema = z.object({
  productId: z.string().uuid(),
  quantity: z.number().positive("Return quantity must be positive"),
  unitPrice: z.number().min(0).default(0),
  condition: z.enum(["resellable", "damaged", "lost"]).default("resellable"),
});

export const SalesReturnFormSchema = z.object({
  saleId: z.string().uuid().nullable().optional(),
  customerId: z.string().uuid().nullable().optional(),
  customerName: z.string().max(255).nullable().optional(), // denormalized from sale (walk-in)
  warehouseId: z.string().uuid(),
  status: z.string().default("Draft"),
  reason: z.string().min(1, "Return reason is required"),
  notes: z.string().nullable().optional(),
  items: z.array(SalesReturnItemFormSchema).min(1, "At least one return item is required").optional(),
});

export type SalesReturnFormValues = z.infer<typeof SalesReturnFormSchema>;

/** Partial update allowed for lifecycle transitions (Draft→Approved→Posted→Cancelled). */
export const SalesReturnUpdateSchema = z.object({
  warehouseId: z.string().uuid().optional(),
  saleId: z.string().uuid().nullable().optional(),
  customerId: z.string().uuid().nullable().optional(),
  customerName: z.string().nullable().optional(),
  status: z.string().optional(),
  reason: z.string().optional(),
  notes: z.string().nullable().optional(),
  items: z.array(SalesReturnItemFormSchema).optional(),
});

export type SalesReturnUpdateValues = z.infer<typeof SalesReturnUpdateSchema>;

export const SalesReturnSearchSchema = z.object({
  search: z.string().optional(),
  customerId: z.string().uuid().nullish(),
  saleId: z.string().uuid().nullish(),
  warehouseId: z.string().uuid().nullish(),
  status: z.string().optional(),
  dateFrom: z.date().optional(),
  dateTo: z.date().optional(),
});

export type SalesReturnSearchValues = z.infer<typeof SalesReturnSearchSchema>;

// ============ NOTIFICATION VALIDATION ============

export const NotificationFormSchema = z.object({
  title: z.string().min(1, "Title is required").max(255),
  message: z.string().min(1, "Message is required"),
  type: z.string().default("info"),
  status: z.enum(["read", "unread"]).default("unread"),
  userId: z.string().uuid().nullish(),
});

export type NotificationFormValues = z.infer<typeof NotificationFormSchema>;

export const NotificationSearchSchema = z.object({
  search: z.string().optional(),
  type: z.string().optional(),
  status: z.enum(["read", "unread"]).optional(),
});

export type NotificationSearchValues = z.infer<typeof NotificationSearchSchema>;

// ============ BARCODE QR VALIDATION ============

export const BarcodeQRFormSchema = z.object({
  productId: z.string().uuid(),
  type: z.enum(["barcode", "qr"]),
  value: z.string().min(1, "Value is required"),
});

export type BarcodeQRFormValues = z.infer<typeof BarcodeQRFormSchema>;

export const BarcodeQRSearchSchema = z.object({
  search: z.string().optional(),
  productId: z.string().uuid().nullish(),
  type: z.enum(["barcode", "qr"]).optional(),
});

export type BarcodeQRSearchValues = z.infer<typeof BarcodeQRSearchSchema>;
// ============ COMPANY SETTINGS VALIDATION ============

export const CompanySettingsUpdateSchema = z.object({
  companyName: z.string().min(1, "Company name is required").max(255),
  companyLegalName: z.string().max(255).nullable().optional(),
  companyEmail: z.string().email("Invalid company email").max(255).nullable().optional().or(z.literal("").transform(() => null)),
  contactPerson: z.string().max(255).nullable().optional(),
  businessRegistrationNumber: z.string().max(100).nullable().optional(),
  taxRegistrationNumber: z.string().max(100).nullable().optional(),
  website: z.string().url("Invalid website URL").max(255).nullable().optional().or(z.literal("").transform(() => null)),

  phone: z.string().max(50).nullable().optional(),
  altPhone: z.string().max(50).nullable().optional(),

  address: z.string().max(2000).nullable().optional(),
  city: z.string().max(100).nullable().optional(),
  state: z.string().max(100).nullable().optional(),
  country: z.string().max(100).optional().default("Bangladesh"),
  postalCode: z.string().max(20).nullable().optional(),

  taxRate: z.number().min(0, "Tax rate must be 0 or greater").max(100, "Tax rate cannot exceed 100").optional().default(0),
  currency: z.enum(["BDT", "USD", "INR", "EUR", "GBP"]).optional().default("BDT"),
  timezone: z.string().max(60).optional().default("Asia/Dhaka"),
  dateFormat: z.enum(["DD/MM/YYYY", "MM/DD/YYYY", "YYYY-MM-DD"]).optional().default("DD/MM/YYYY"),
  numberFormat: z.string().max(10).optional().default("en-BD"),
  financialYearStart: z.string().regex(/^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/, "Use MM-DD, e.g. 04-01").optional().default("04-01"),

  invoicePrefix: z.string().min(1).max(20).optional().default("INV-"),
  purchaseOrderPrefix: z.string().min(1).max(20).optional().default("PO-"),
  grnPrefix: z.string().min(1).max(20).optional().default("GRN-"),
  invoiceFooter: z.string().max(2000).nullable().optional(),
  termsConditions: z.string().max(5000).nullable().optional(),
  signatoryName: z.string().max(255).nullable().optional(),
  signatoryDesignation: z.string().max(255).nullable().optional(),

  copyrightText: z.string().max(500).nullable().optional(),
  copyrightYear: z.number().int().min(1970).max(9999).optional().default(new Date().getFullYear()),
  footerMessage: z.string().max(1000).nullable().optional(),
  footerLink: z.string().url("Invalid footer link").max(500).nullable().optional().or(z.literal("").transform(() => null)),
  showLogoInFooter: z.boolean().optional().default(true),
  showCopyright: z.boolean().optional().default(true),
});

export type CompanySettingsUpdateValues = z.infer<typeof CompanySettingsUpdateSchema>;
