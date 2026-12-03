
import type { ParsedProductRow } from "./parser";

export type ValidationStatus =
  | "VALID"
  | "INVALID"
  | "NEEDS_REVIEW";

export interface ProductImportValidationError {
  field: string;
  message: string;
}

export interface ValidatedProductRow {
  rowNumber: number;
  status: ValidationStatus;
  normalizedData: Record<string, unknown>;
  errors: ProductImportValidationError[];
  reviewFlags: string[];
}

export interface ProductImportValidationResult {
  rows: ValidatedProductRow[];
  totalRows: number;
  validRows: number;
  invalidRows: number;
  reviewRows: number;
}

function textValue(value: unknown): string {
  if (value === null || value === undefined) return "";
  return String(value).trim();
}

function numberValue(
  value: unknown,
  field: string,
  errors: ProductImportValidationError[],
  options: { required?: boolean; integer?: boolean; positive?: boolean } = {},
): number | null {
  const raw = textValue(value);

  if (!raw) {
    if (options.required) {
      errors.push({ field, message: `${field} is required.` });
    }
    return null;
  }

  const parsed = Number(raw);

  if (!Number.isFinite(parsed)) {
    errors.push({ field, message: `${field} must be a valid number.` });
    return null;
  }

  if (parsed < 0 || (options.positive && parsed <= 0)) {
    errors.push({
      field,
      message: options.positive
        ? `${field} must be greater than zero.`
        : `${field} cannot be negative.`,
    });
    return null;
  }

  if (options.integer && !Number.isInteger(parsed)) {
    errors.push({ field, message: `${field} must be a whole number.` });
    return null;
  }

  return parsed;
}

export function validateProductBulkRows(
  rows: ParsedProductRow[],
): ProductImportValidationResult {
  const skuCounts = new Map<string, number>();
  const barcodeCounts = new Map<string, number>();

  // First pass: count duplicate SKU and Barcode values.
  for (const row of rows) {
    const sku = textValue(row.data.sku);
    const barcode = textValue(row.data.barcode);

    if (sku) {
      skuCounts.set(sku, (skuCounts.get(sku) ?? 0) + 1);
    }

    if (barcode) {
      barcodeCounts.set(
        barcode,
        (barcodeCounts.get(barcode) ?? 0) + 1,
      );
    }
  }

  const validatedRows: ValidatedProductRow[] = rows.map((row) => {
    const data = row.data;
    const errors: ProductImportValidationError[] = [];
    const reviewFlags: string[] = [];

    const sku = textValue(data.sku);
    const barcode = textValue(data.barcode);
    const name = textValue(data.name);
    const description = textValue(data.description);
    const category = textValue(data.category);
    const brand = textValue(data.brand);
    const unit = textValue(data.unit);
    const warehouseCode = textValue(data.warehouseCode);

    if (!sku) {
      errors.push({ field: "sku", message: "SKU is required." });
    } else if ((skuCounts.get(sku) ?? 0) > 1) {
      errors.push({
        field: "sku",
        message: "Duplicate SKU found in this file.",
      });
    }

    if (barcode && (barcodeCounts.get(barcode) ?? 0) > 1) {
      errors.push({
        field: "barcode",
        message: "Duplicate Barcode found in this file.",
      });
    }

    if (!name) {
      errors.push({ field: "name", message: "Product Name is required." });
    }

    if (!unit) {
      errors.push({ field: "unit", message: "Unit is required." });
    }

    const purchasePrice = numberValue(
      data.purchasePrice,
      "purchasePrice",
      errors,
      { required: true, positive: true },
    );

    const sellingPrice = numberValue(
      data.sellingPrice,
      "sellingPrice",
      errors,
      { required: true, positive: true },
    );

    const openingStock = numberValue(
      data.openingStock,
      "openingStock",
      errors,
      { required: true },
    );

    const minimumStock = numberValue(
      data.minimumStock,
      "minimumStock",
      errors,
      { integer: true },
    );

    const maximumStock = numberValue(
      data.maximumStock,
      "maximumStock",
      errors,
    );

    const taxRate = numberValue(
      data.taxRate,
      "taxRate",
      errors,
    );

    const reorderPoint = numberValue(
      data.reorderPoint,
      "reorderPoint",
      errors,
      { integer: true },
    );

    if (
      minimumStock !== null &&
      maximumStock !== null &&
      maximumStock < minimumStock
    ) {
      errors.push({
        field: "maximumStock",
        message: "Maximum Stock cannot be less than Minimum Stock.",
      });
    }

// if (!warehouseCode) {
//   errors.push({
//     field: "warehouseCode",
//     message: "Warehouse Code is required.",
//   });
// }

    if (data.batchNumber || data.expiryDate) {
      reviewFlags.push("BATCH_EXPIRY_REQUIRES_MANUAL_REVIEW");
    }

    const normalizedData: Record<string, unknown> = {
      sku,
      barcode: barcode || null,
      name,
      description: description || null,
      category: category || null,
      brand: brand || null,
      unit,
      purchasePrice,
      sellingPrice,
      minimumStock: minimumStock ?? 0,
      maximumStock,
      taxRate: taxRate ?? 0,
      reorderPoint: reorderPoint ?? 0,
      warehouseCode: warehouseCode || null,
      openingStock,
    };

    const status: ValidationStatus =
      errors.length > 0
        ? "INVALID"
        : reviewFlags.length > 0
          ? "NEEDS_REVIEW"
          : "VALID";

    return {
      rowNumber: row.rowNumber,
      status,
      normalizedData,
      errors,
      reviewFlags,
    };
  });

  return {
    rows: validatedRows,
    totalRows: validatedRows.length,
    validRows: validatedRows.filter((row) => row.status === "VALID").length,
    invalidRows: validatedRows.filter((row) => row.status === "INVALID").length,
    reviewRows: validatedRows.filter(
      (row) => row.status === "NEEDS_REVIEW",
    ).length,
  };
}
