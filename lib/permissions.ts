/**
 * Central route -> permission map and role baselines (R1).
 *
 * Design notes:
 * - The database `RolePermission` table is authoritative when a role has rows.
 * - Roles with zero rows fall back to the baseline below. The initial migration
 *   only seeds SUPER_ADMIN and ADMIN, so without a fallback the other six roles
 *   would lose all access.
 * - `lib/permissions.ts` is intentionally dependency-free so it can run in the
 *   proxy (which must not rely on shared server modules) and in unit tests.
 */

export const ALL_PERMISSIONS = [
  "USER_VIEW", "USER_CREATE", "USER_EDIT", "USER_DELETE", "USER_PROFILE_VIEW", "USER_PASSWORD_CHANGE",
  "ROLE_VIEW", "ROLE_CREATE", "ROLE_EDIT", "ROLE_DELETE",
  "PRODUCT_VIEW", "PRODUCT_CREATE", "PRODUCT_EDIT", "PRODUCT_DELETE",
  "CATEGORY_VIEW", "CATEGORY_CREATE", "CATEGORY_EDIT", "CATEGORY_DELETE",
  "BRAND_VIEW", "BRAND_CREATE", "BRAND_EDIT", "BRAND_DELETE",
  "UNIT_VIEW", "UNIT_CREATE", "UNIT_EDIT", "UNIT_DELETE",
  "SUPPLIER_VIEW", "SUPPLIER_CREATE", "SUPPLIER_EDIT", "SUPPLIER_DELETE",
  "CUSTOMER_VIEW", "CUSTOMER_CREATE", "CUSTOMER_EDIT", "CUSTOMER_DELETE",
  "WAREHOUSE_VIEW", "WAREHOUSE_CREATE", "WAREHOUSE_EDIT", "WAREHOUSE_DELETE",
  "PURCHASE_VIEW", "PURCHASE_CREATE", "PURCHASE_EDIT", "PURCHASE_APPROVE", "PURCHASE_CANCEL",
  "GRN_VIEW", "GRN_CREATE", "GRN_EDIT",
  "INVENTORY_VIEW", "INVENTORY_STOCK_IN", "INVENTORY_STOCK_OUT", "INVENTORY_ADJUSTMENT", "INVENTORY_RECONCILIATION",
  "STOCK_TRANSFER_VIEW", "STOCK_TRANSFER_CREATE", "STOCK_TRANSFER_APPROVE", "STOCK_TRANSFER_DISPATCH", "STOCK_TRANSFER_RECEIVE", "STOCK_TRANSFER_RETURN",
  "REPORT_VIEW", "REPORT_EXPORT",
  "NOTIFICATION_VIEW", "NOTIFICATION_SEND",
  "SETTINGS_VIEW", "SETTINGS_EDIT",
] as const;

export type PermissionName = (typeof ALL_PERMISSIONS)[number];

export function isPermissionName(value: string | null | undefined): value is PermissionName {
  return typeof value === "string" && (ALL_PERMISSIONS as readonly string[]).includes(value);
}

export const ROLE_NAMES = [
  "SUPER_ADMIN", "ADMIN", "INVENTORY_MANAGER", "WAREHOUSE_MANAGER",
  "PURCHASE_MANAGER", "SALES_MANAGER", "ACCOUNTANT", "STAFF",
] as const;

export type RoleName = (typeof ROLE_NAMES)[number];

const COMMON_VIEW: PermissionName[] = [
  "PRODUCT_VIEW", "CATEGORY_VIEW", "BRAND_VIEW", "UNIT_VIEW",
  "SUPPLIER_VIEW", "CUSTOMER_VIEW", "WAREHOUSE_VIEW",
  "PURCHASE_VIEW", "GRN_VIEW", "INVENTORY_VIEW",
  "STOCK_TRANSFER_VIEW", "REPORT_VIEW", "NOTIFICATION_VIEW", "SETTINGS_VIEW",
];

/**
 * Baseline used only when `RolePermission` has no rows for the role.
 * Mirrors the role descriptions seeded in the initial migration.
 */
export const DEFAULT_ROLE_PERMISSIONS: Record<RoleName, PermissionName[]> = {
  SUPER_ADMIN: [...ALL_PERMISSIONS],
  ADMIN: [...ALL_PERMISSIONS],
  INVENTORY_MANAGER: [
    ...COMMON_VIEW,
    "PRODUCT_CREATE", "PRODUCT_EDIT", "PRODUCT_DELETE",
    "CATEGORY_CREATE", "CATEGORY_EDIT", "CATEGORY_DELETE",
    "BRAND_CREATE", "BRAND_EDIT", "BRAND_DELETE",
    "UNIT_CREATE", "UNIT_EDIT", "UNIT_DELETE",
    "GRN_CREATE", "GRN_EDIT",
    "INVENTORY_STOCK_IN", "INVENTORY_STOCK_OUT", "INVENTORY_ADJUSTMENT", "INVENTORY_RECONCILIATION",
    "STOCK_TRANSFER_CREATE", "STOCK_TRANSFER_APPROVE", "STOCK_TRANSFER_DISPATCH", "STOCK_TRANSFER_RECEIVE", "STOCK_TRANSFER_RETURN",
    "REPORT_EXPORT",
  ],
  WAREHOUSE_MANAGER: [
    ...COMMON_VIEW,
    "WAREHOUSE_EDIT",
    "GRN_CREATE", "GRN_EDIT",
    "INVENTORY_STOCK_IN", "INVENTORY_STOCK_OUT", "INVENTORY_ADJUSTMENT", "INVENTORY_RECONCILIATION",
    "STOCK_TRANSFER_CREATE", "STOCK_TRANSFER_APPROVE", "STOCK_TRANSFER_DISPATCH", "STOCK_TRANSFER_RECEIVE", "STOCK_TRANSFER_RETURN",
    "REPORT_EXPORT",
  ],
  PURCHASE_MANAGER: [
    ...COMMON_VIEW,
    "SUPPLIER_CREATE", "SUPPLIER_EDIT", "SUPPLIER_DELETE",
    "PURCHASE_CREATE", "PURCHASE_EDIT", "PURCHASE_APPROVE", "PURCHASE_CANCEL",
    "GRN_CREATE", "GRN_EDIT",
    "INVENTORY_STOCK_IN",
    "REPORT_EXPORT",
  ],
  SALES_MANAGER: [
    ...COMMON_VIEW,
    "CUSTOMER_CREATE", "CUSTOMER_EDIT", "CUSTOMER_DELETE",
    "INVENTORY_STOCK_OUT",
    "REPORT_EXPORT",
  ],
  ACCOUNTANT: [
    ...COMMON_VIEW,
    "REPORT_EXPORT",
  ],
  STAFF: [
    ...COMMON_VIEW,
    "INVENTORY_STOCK_IN", "INVENTORY_STOCK_OUT",
    "STOCK_TRANSFER_CREATE", "STOCK_TRANSFER_RECEIVE",
  ],
};

const VALID_PERMISSIONS = new Set<string>(ALL_PERMISSIONS);

function isRoleName(role: string): role is RoleName {
  return (ROLE_NAMES as readonly string[]).includes(role);
}

/** DB permissions win when present; otherwise use the documented baseline. */
export function effectivePermissions(
  role: string,
  dbPermissions?: readonly string[] | null
): PermissionName[] {
  if (dbPermissions && dbPermissions.length > 0) {
    return dbPermissions.filter((p): p is PermissionName => VALID_PERMISSIONS.has(p));
  }
  return isRoleName(role) ? [...DEFAULT_ROLE_PERMISSIONS[role]] : [];
}

export function hasPermission(
  role: string,
  granted: readonly string[] | null | undefined,
  required: PermissionName
): boolean {
  return effectivePermissions(role, granted).includes(required);
}

export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "HEAD" | "OPTIONS";

type MethodPermissions = Partial<Record<HttpMethod, PermissionName>>;

interface RouteRule {
  /** Path prefix, matched longest-first. */
  prefix: string;
  permissions: MethodPermissions;
}

const CRUD = (read: PermissionName, create: PermissionName, edit: PermissionName, remove: PermissionName): MethodPermissions => ({
  GET: read, HEAD: read, OPTIONS: read,
  POST: create, PUT: edit, PATCH: edit, DELETE: remove,
});

/**
 * Ordered by specificity at lookup time (longest prefix wins), so
 * `/api/sales-return` is matched before `/api/sales`.
 */
export const API_PERMISSION_RULES: RouteRule[] = [
  { prefix: "/api/products", permissions: CRUD("PRODUCT_VIEW", "PRODUCT_CREATE", "PRODUCT_EDIT", "PRODUCT_DELETE") },
  { prefix: "/api/categories", permissions: CRUD("CATEGORY_VIEW", "CATEGORY_CREATE", "CATEGORY_EDIT", "CATEGORY_DELETE") },
  { prefix: "/api/brands", permissions: CRUD("BRAND_VIEW", "BRAND_CREATE", "BRAND_EDIT", "BRAND_DELETE") },
  { prefix: "/api/units", permissions: CRUD("UNIT_VIEW", "UNIT_CREATE", "UNIT_EDIT", "UNIT_DELETE") },
  { prefix: "/api/suppliers", permissions: CRUD("SUPPLIER_VIEW", "SUPPLIER_CREATE", "SUPPLIER_EDIT", "SUPPLIER_DELETE") },
  { prefix: "/api/customers", permissions: CRUD("CUSTOMER_VIEW", "CUSTOMER_CREATE", "CUSTOMER_EDIT", "CUSTOMER_DELETE") },
  { prefix: "/api/warehouses", permissions: CRUD("WAREHOUSE_VIEW", "WAREHOUSE_CREATE", "WAREHOUSE_EDIT", "WAREHOUSE_DELETE") },
  {
    prefix: "/api/purchase-return",
    permissions: { GET: "PURCHASE_VIEW", HEAD: "PURCHASE_VIEW", OPTIONS: "PURCHASE_VIEW", POST: "PURCHASE_EDIT", PUT: "PURCHASE_EDIT", PATCH: "PURCHASE_EDIT", DELETE: "PURCHASE_EDIT" },
  },
  {
    prefix: "/api/purchase",
    permissions: { GET: "PURCHASE_VIEW", HEAD: "PURCHASE_VIEW", OPTIONS: "PURCHASE_VIEW", POST: "PURCHASE_CREATE", PUT: "PURCHASE_EDIT", PATCH: "PURCHASE_EDIT", DELETE: "PURCHASE_CANCEL" },
  },
  {
    prefix: "/api/grn",
    permissions: { GET: "GRN_VIEW", HEAD: "GRN_VIEW", OPTIONS: "GRN_VIEW", POST: "GRN_CREATE", PUT: "GRN_EDIT", PATCH: "GRN_EDIT", DELETE: "GRN_EDIT" },
  },
  {
    prefix: "/api/stock-adjustment",
    permissions: { GET: "INVENTORY_VIEW", HEAD: "INVENTORY_VIEW", OPTIONS: "INVENTORY_VIEW", POST: "INVENTORY_ADJUSTMENT", PUT: "INVENTORY_ADJUSTMENT", PATCH: "INVENTORY_ADJUSTMENT", DELETE: "INVENTORY_ADJUSTMENT" },
  },
  {
    prefix: "/api/stock-transfer",
    permissions: {
      GET: "STOCK_TRANSFER_VIEW", HEAD: "STOCK_TRANSFER_VIEW", OPTIONS: "STOCK_TRANSFER_VIEW",
      POST: "STOCK_TRANSFER_CREATE",
      PUT: "STOCK_TRANSFER_APPROVE", PATCH: "STOCK_TRANSFER_APPROVE",
      DELETE: "STOCK_TRANSFER_CREATE",
    },
  },
  {
    prefix: "/api/sales-return",
    permissions: { GET: "INVENTORY_VIEW", HEAD: "INVENTORY_VIEW", OPTIONS: "INVENTORY_VIEW", POST: "INVENTORY_STOCK_IN", PUT: "INVENTORY_STOCK_IN", PATCH: "INVENTORY_STOCK_IN", DELETE: "INVENTORY_STOCK_IN" },
  },
  {
    prefix: "/api/sales",
    permissions: { GET: "INVENTORY_VIEW", HEAD: "INVENTORY_VIEW", OPTIONS: "INVENTORY_VIEW", POST: "INVENTORY_STOCK_OUT", PUT: "INVENTORY_STOCK_OUT", PATCH: "INVENTORY_STOCK_OUT", DELETE: "INVENTORY_STOCK_OUT" },
  },
  {
    prefix: "/api/payment",
    permissions: { GET: "REPORT_VIEW", HEAD: "REPORT_VIEW", OPTIONS: "REPORT_VIEW", POST: "REPORT_EXPORT", PUT: "REPORT_EXPORT", PATCH: "REPORT_EXPORT", DELETE: "REPORT_EXPORT" },
  },
  { prefix: "/api/reports", permissions: { GET: "REPORT_VIEW", HEAD: "REPORT_VIEW", OPTIONS: "REPORT_VIEW" } },
  { prefix: "/api/dashboard", permissions: { GET: "REPORT_VIEW", HEAD: "REPORT_VIEW", OPTIONS: "REPORT_VIEW" } },
  {
    prefix: "/api/audit-log",
    permissions: { GET: "USER_VIEW", HEAD: "USER_VIEW", OPTIONS: "USER_VIEW", POST: "USER_EDIT" },
  },
  {
    prefix: "/api/batch-expiry",
    permissions: { GET: "INVENTORY_VIEW", HEAD: "INVENTORY_VIEW", OPTIONS: "INVENTORY_VIEW", POST: "INVENTORY_ADJUSTMENT", PUT: "INVENTORY_ADJUSTMENT", PATCH: "INVENTORY_ADJUSTMENT", DELETE: "INVENTORY_ADJUSTMENT" },
  },
  {
    prefix: "/api/inventory",
    permissions: { GET: "INVENTORY_VIEW", HEAD: "INVENTORY_VIEW", OPTIONS: "INVENTORY_VIEW" },
  },
  {
    prefix: "/api/barcode-qr",
    permissions: { GET: "PRODUCT_VIEW", HEAD: "PRODUCT_VIEW", OPTIONS: "PRODUCT_VIEW", POST: "PRODUCT_EDIT", PUT: "PRODUCT_EDIT", PATCH: "PRODUCT_EDIT", DELETE: "PRODUCT_EDIT" },
  },
  {
    prefix: "/api/delivery",
    permissions: { GET: "INVENTORY_VIEW", HEAD: "INVENTORY_VIEW", OPTIONS: "INVENTORY_VIEW", POST: "INVENTORY_STOCK_OUT", PUT: "INVENTORY_STOCK_OUT", PATCH: "INVENTORY_STOCK_OUT", DELETE: "INVENTORY_STOCK_OUT" },
  },
  {
    prefix: "/api/notification",
    permissions: { GET: "NOTIFICATION_VIEW", HEAD: "NOTIFICATION_VIEW", OPTIONS: "NOTIFICATION_VIEW", POST: "NOTIFICATION_SEND", PUT: "NOTIFICATION_SEND", PATCH: "NOTIFICATION_SEND", DELETE: "NOTIFICATION_SEND" },
  },
  {
    prefix: "/api/settings",
    permissions: { GET: "SETTINGS_VIEW", HEAD: "SETTINGS_VIEW", OPTIONS: "SETTINGS_VIEW", POST: "SETTINGS_EDIT", PUT: "SETTINGS_EDIT", PATCH: "SETTINGS_EDIT", DELETE: "SETTINGS_EDIT" },
  },
  {
    prefix: "/api/system-settings",
    permissions: { GET: "SETTINGS_VIEW", HEAD: "SETTINGS_VIEW", OPTIONS: "SETTINGS_VIEW", POST: "SETTINGS_EDIT", PUT: "SETTINGS_EDIT", PATCH: "SETTINGS_EDIT", DELETE: "SETTINGS_EDIT" },
  },
  {
    prefix: "/api/UserRole",
    permissions: { GET: "ROLE_VIEW", HEAD: "ROLE_VIEW", OPTIONS: "ROLE_VIEW", POST: "USER_CREATE", PUT: "USER_EDIT", PATCH: "USER_EDIT", DELETE: "USER_DELETE" },
  },
  {
    prefix: "/api/user",
    permissions: { GET: "USER_VIEW", HEAD: "USER_VIEW", OPTIONS: "USER_VIEW", POST: "USER_CREATE", PUT: "USER_EDIT", PATCH: "USER_EDIT", DELETE: "USER_DELETE" },
  },
  // Global search is read-only and safe for any authenticated user.
  { prefix: "/api/global-search", permissions: {} },
];

/** Longest-prefix match so nested resources cannot fall through to a parent rule. */
export function requiredApiPermission(pathname: string, method: string): PermissionName | null {
  const upper = method.toUpperCase() as HttpMethod;
  let best: RouteRule | null = null;
  for (const rule of API_PERMISSION_RULES) {
    if (pathname === rule.prefix || pathname.startsWith(`${rule.prefix}/`)) {
      if (!best || rule.prefix.length > best.prefix.length) best = rule;
    }
  }
  if (!best) return null;
  return best.permissions[upper] ?? null;
}

// ============ USER PERMISSION OVERRIDES (Phase 1) ============
// INHERIT = absence of override row. Effective precedence: DENY > ALLOW > ROLE for all users, including SUPER_ADMIN.
// SUPER_ADMIN management authority remains a separate role-based rule: only SUPER_ADMIN can manage overrides; self-modification is prohibited.

export type PermissionEffectName = "ALLOW" | "DENY";

export interface UserPermissionOverrideRecord {
  permission: string;
  effect: PermissionEffectName;
}

export function resolveEffectivePermissions(args: {
  role: string | null | undefined;
  rolePermissions: string[] | null | undefined;
  overrides?: UserPermissionOverrideRecord[] | null | undefined;
}): Set<PermissionName> {
  const role = typeof args.role === "string" ? args.role : "";
  const base = new Set<PermissionName>(effectivePermissions(role, args.rolePermissions ?? undefined));
  const overrides = Array.isArray(args.overrides) ? args.overrides : [];
  // Apply ALLOW first, then DENY so DENY always wins.
  for (const o of overrides) {
    if (o?.effect === "ALLOW" && isPermissionName(o.permission)) base.add(o.permission);
  }
  for (const o of overrides) {
    if (o?.effect === "DENY" && isPermissionName(o.permission)) base.delete(o.permission);
  }
  return base;
}

export function hasEffectivePermission(
  role: string | null | undefined,
  rolePermissions: string[] | null | undefined,
  overrides: UserPermissionOverrideRecord[] | null | undefined,
  required: PermissionName,
): boolean {
  return resolveEffectivePermissions({ role, rolePermissions, overrides }).has(required);
}
