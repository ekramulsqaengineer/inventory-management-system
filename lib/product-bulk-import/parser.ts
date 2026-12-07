
import ExcelJS from "exceljs";
import { Readable } from "node:stream";
import { createHash } from "node:crypto";

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const MAX_DATA_ROWS = 1000;

const COLUMN_MAP: Record<string, string> = {
  sku: "sku",
  barcode: "barcode",
  name: "name",
  description: "description",
  category: "category",
  brand: "brand",
  unit: "unit",
  "purchase price": "purchasePrice",
  "selling price": "sellingPrice",
  "minimum stock": "minimumStock",
  "maximum stock": "maximumStock",
  // Legacy column accepted but ignored by product-only import (no stock changes).
  "warehouse code": "warehouseCode",
};

// Known legacy columns accepted in uploaded files but intentionally ignored
// (not parsed/mapped/applied) by the product bulk-upload import workflow.
const IGNORED_HEADERS = new Set(["tax rate", "reorder point", "opening stock"]);

const REQUIRED_COLUMNS = [
  "sku",
  "name",
  "unit",
  "purchase price",
  "selling price",
];

export interface ParsedProductRow {
  rowNumber: number;
  data: Record<string, unknown>;
}

export interface ParsedProductFile {
  format: "xlsx" | "csv";
  fileName: string;
  fileSize: number;
  sha256: string;
  rows: ParsedProductRow[];
}

function cellToValue(value: unknown): unknown {
  if (value === null || value === undefined) {
    return null;
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  if (typeof value !== "object") {
    return value;
  }

  const cell = value as Record<string, unknown>;

  if ("formula" in cell || "sharedFormula" in cell) {
    throw new Error("Formula cells are not supported in import files.");
  }

  if (Array.isArray(cell.richText)) {
    return cell.richText
      .map((part) =>
        typeof part === "object" && part !== null
          ? String((part as Record<string, unknown>).text ?? "")
          : ""
      )
      .join("");
  }

  if (typeof cell.text === "string") {
    return cell.text;
  }

  return JSON.stringify(value);
}

function isEmptyRow(values: unknown[]): boolean {
  return values.every(
    (value) =>
      value === null ||
      value === undefined ||
      (typeof value === "string" && value.trim() === "")
  );
}

export async function parseProductBulkFile(
  buffer: Buffer,
  fileName: string
): Promise<ParsedProductFile> {
  if (!buffer || buffer.length === 0) {
    throw new Error("Uploaded file is empty.");
  }

  if (buffer.length > MAX_FILE_SIZE) {
    throw new Error("File size cannot exceed 5 MB.");
  }

  const extension = fileName.split(".").pop()?.toLowerCase();

  if (extension !== "xlsx" && extension !== "csv") {
    throw new Error("Only XLSX and CSV files are supported.");
  }

  const workbook = new ExcelJS.Workbook();

  try {
    if (extension === "xlsx") {
     await workbook.xlsx.load(
  buffer as unknown as Parameters<typeof workbook.xlsx.load>[0]
);
    } else {
      await workbook.csv.read(Readable.from([buffer]));
    }
  } catch {
    throw new Error("Unable to read file. Check whether it is valid or corrupted.");
  }

  const worksheet = workbook.worksheets[0];

  if (!worksheet) {
    throw new Error("The uploaded file does not contain a worksheet.");
  }

  const headerRow = worksheet.getRow(1);
  const headerMap = new Map<number, string>();
  const seenHeaders = new Set<string>();

  for (let column = 1; column <= headerRow.cellCount; column++) {
    const rawHeader = cellToValue(headerRow.getCell(column).value);
    const header =
      typeof rawHeader === "string"
        ? rawHeader.trim().replace(/^\uFEFF/, "").toLowerCase()
        : "";

    if (!header) continue;

    if (seenHeaders.has(header)) {
      throw new Error(`Duplicate column header: ${header}`);
    }

    if (IGNORED_HEADERS.has(header)) {
      // Accept but do not map/apply legacy columns.
      seenHeaders.add(header);
      continue;
    }

    if (!COLUMN_MAP[header]) {
      throw new Error(`Unsupported column header: ${header}`);
    }

    seenHeaders.add(header);
    headerMap.set(column, COLUMN_MAP[header]);
  }

  const missingHeaders = REQUIRED_COLUMNS.filter(
    (header) => !seenHeaders.has(header)
  );

  if (missingHeaders.length > 0) {
    throw new Error(
      `Missing required columns: ${missingHeaders.join(", ")}`
    );
  }

  const rows: ParsedProductRow[] = [];

  for (let rowNumber = 2; rowNumber <= worksheet.rowCount; rowNumber++) {
    const row = worksheet.getRow(rowNumber);
    const values: unknown[] = [];

    for (let column = 1; column <= row.cellCount; column++) {
      try {
        values.push(cellToValue(row.getCell(column).value));
      } catch {
        throw new Error(`Formula found in row ${rowNumber}.`);
      }
    }

    if (isEmptyRow(values)) continue;

    const data: Record<string, unknown> = {};

    for (const [column, key] of headerMap.entries()) {
      try {
        data[key] = cellToValue(row.getCell(column).value);
      } catch {
        throw new Error(`Invalid formula in row ${rowNumber}.`);
      }
    }

    rows.push({ rowNumber, data });

    if (rows.length > MAX_DATA_ROWS) {
      throw new Error("Maximum 1,000 data rows are allowed.");
    }
  }

  return {
    format: extension,
    fileName,
    fileSize: buffer.length,
    sha256: createHash("sha256").update(buffer).digest("hex"),
    rows,
  };
}
