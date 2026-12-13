export type OpeningStockImportRow = {
  rowNumber: number;
  productSku: string;
  warehouseCode?: string;
  /** Original decimal string as provided in CSV (preserved for canonicalization/idempotency). */
  quantity: string;
  /** Original decimal string as provided in CSV (preserved for canonicalization/idempotency). */
  unitCost: string;
  notes?: string | null;
};

export type OpeningStockImportRowError = {
  rowNumber: number;
  errors: string[];
  raw?: Record<string, string>;
};

export type OpeningStockImportPreview = {
  headers: string[];
  rows: OpeningStockImportRow[];
  errors: OpeningStockImportRowError[];
  validCount: number;
  invalidCount: number;
};

const REQUIRED = ["product_sku", "quantity", "unit_cost"] as const;

function parseCsv(text: string): string[][] {
  // Minimal CSV parser (quotes, commas, CRLF). No external deps.
  const rows: string[][] = [];
  let row: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') { cur += '"'; i++; continue; }
      if (ch === '"') { inQuotes = false; continue; }
      cur += ch;
      continue;
    }
    if (ch === '"') { inQuotes = true; continue; }
    if (ch === ",") { row.push(cur); cur = ""; continue; }
    if (ch === "\n") { row.push(cur); rows.push(row); row = []; cur = ""; continue; }
    if (ch === "\r") { if (next === "\n") { i++; } row.push(cur); rows.push(row); row = []; cur = ""; continue; }
    cur += ch;
  }
  // last cell
  if (cur.length > 0 || row.length > 0) { row.push(cur); rows.push(row); }
  return rows;
}

function normalizeHeader(h: string): string {
  return h.trim().toLowerCase().replace(/\s+/g, "_").replace(/[^a-z0-9_]/g, "");
}

export function parseOpeningStockCsv(csvText: string): OpeningStockImportPreview {
  const matrix = parseCsv(csvText).filter((r) => r.some((c) => String(c ?? "").trim() !== ""));
  if (matrix.length === 0) {
    return { headers: [], rows: [], errors: [{ rowNumber: 0, errors: ["CSV file is empty."] }], validCount: 0, invalidCount: 1 };
  }
  const headers = matrix[0].map(normalizeHeader);
  const headerSet = new Set(headers);
  const missing = REQUIRED.filter((h) => !headerSet.has(h));
  if (missing.length > 0) {
    return {
      headers,
      rows: [],
      errors: [{ rowNumber: 1, errors: [`Missing required header(s): ${missing.join(", ")}. Expected: product_sku,quantity,unit_cost,notes (optional warehouse_code)`] }],
      validCount: 0,
      invalidCount: 1,
    };
  }
  const idx = (name: string) => headers.indexOf(name);
  const skuIdx = idx("product_sku");
  const qtyIdx = idx("quantity");
  const costIdx = idx("unit_cost");
  const notesIdx = idx("notes");
  const whIdx = idx("warehouse_code");

  const rows: OpeningStockImportRow[] = [];
  const errors: OpeningStockImportRowError[] = [];
  const seenSku = new Set<string>();

  for (let i = 1; i < matrix.length; i++) {
    const rawRow = matrix[i];
    const rowNumber = i + 1; // 1-based including header
    const raw: Record<string, string> = {};
    headers.forEach((h, hi) => { raw[h] = String(rawRow[hi] ?? ""); });
    const productSku = String(rawRow[skuIdx] ?? "").trim();
    const qtyRaw = String(rawRow[qtyIdx] ?? "").trim();
    const costRaw = String(rawRow[costIdx] ?? "").trim();
    const notes = notesIdx >= 0 ? String(rawRow[notesIdx] ?? "").trim() : "";
    const warehouseCode = whIdx >= 0 ? String(rawRow[whIdx] ?? "").trim() : "";
    const rowErrors: string[] = [];

    if (!productSku) rowErrors.push("product_sku is required.");

    // Preserve original decimal strings (no Number() conversion before canonicalization).
    const isStrictDecimal = (s: string) => /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(s);
    const decimalIsZero = (s: string) => {
      if (!isStrictDecimal(s)) return false;
      const unsigned = s.replace(/^[+-]/, "");
      const [i, f = ""] = unsigned.split(".");
      const intPart = i === "" ? "0" : i;
      return /^0+$/.test(intPart) && (f === "" || /^0+$/.test(f));
    };
    const decimalIsPositive = (s: string) => isStrictDecimal(s) && !s.startsWith("-") && !decimalIsZero(s);
    const decimalIsNonNegative = (s: string) => isStrictDecimal(s) && !s.startsWith("-");

    const quantity = qtyRaw;
    if (!qtyRaw) rowErrors.push("quantity is required.");
    else if (!isStrictDecimal(qtyRaw) || !decimalIsPositive(qtyRaw)) rowErrors.push("quantity must be a decimal number greater than 0.");

    const unitCost = costRaw === "" ? "" : costRaw;
    if (costRaw === "") {
      // Require explicit numeric value >= 0 (do not silently coerce missing value).
      rowErrors.push("unit_cost is required.");
    } else if (!isStrictDecimal(costRaw) || !decimalIsNonNegative(costRaw)) {
      rowErrors.push("unit_cost must be a decimal number >= 0.");
    }

    const skuKey = productSku.toLowerCase();
    if (productSku && seenSku.has(skuKey)) {
      rowErrors.push("Duplicate product_sku in import file.");
    }
    if (productSku) seenSku.add(skuKey);

    if (rowErrors.length > 0) {
      errors.push({ rowNumber, errors: rowErrors, raw });
      continue;
    }
    rows.push({
      rowNumber,
      productSku,
      warehouseCode: warehouseCode || undefined,
      quantity,
      unitCost,
      notes: notes || null,
    });
  }

  return { headers, rows, errors, validCount: rows.length, invalidCount: errors.length };
}

export const OPENING_STOCK_IMPORT_TEMPLATE = "product_sku,quantity,unit_cost,notes\n";
