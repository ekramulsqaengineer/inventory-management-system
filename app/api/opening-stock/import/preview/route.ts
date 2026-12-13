import { NextResponse } from "next/server";
import { requireAuthAndPermission, jsonError } from "@/lib/api-helpers";
import { parseOpeningStockCsv } from "@/lib/opening-stock-import";
import { Pool } from "pg";

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

export async function POST(request: Request) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;

    const form = await request.formData();
    const file = form.get("file");
    const warehouseId = String(form.get("warehouseId") || "").trim();
    if (!warehouseId) {
      return NextResponse.json({ error: "warehouseId is required" }, { status: 400 });
    }
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "CSV file is required" }, { status: 400 });
    }
    const text = await file.text();
    const parsed = parseOpeningStockCsv(text);

    // Read-only validation: resolve warehouse and product SKUs.
    const wh = await pool.query('SELECT id, name, code FROM "Warehouse" WHERE id = $1', [warehouseId]);
    if (wh.rows.length === 0) {
      return NextResponse.json({ error: "Selected warehouse does not exist" }, { status: 400 });
    }

    const resolvedRows: Array<{
      rowNumber: number;
      productSku: string;
      productId: string | null;
      productName: string | null;
      quantity: string | number;
      unitCost: string | number;
      notes: string | null;
      errors: string[];
    }> = [];

    // Resolve products by SKU (read-only). Also detect duplicate product IDs.
    const seenProductIds = new Set<string>();
    for (const row of parsed.rows) {
      const errors: string[] = [];
      const p = await pool.query('SELECT id, name, sku FROM "Product" WHERE LOWER(sku) = LOWER($1) LIMIT 1', [row.productSku]);
      const productId = p.rows[0]?.id ? String(p.rows[0].id) : null;
      const productName = p.rows[0]?.name ? String(p.rows[0].name) : null;
      if (!productId) errors.push(`Product SKU not found: ${row.productSku}`);
      if (productId && seenProductIds.has(productId)) errors.push(`Duplicate product in import (same warehouse pair): ${row.productSku}`);
      if (productId) seenProductIds.add(productId);
      resolvedRows.push({
        rowNumber: row.rowNumber,
        productSku: row.productSku,
        productId,
        productName,
        quantity: row.quantity,
        unitCost: row.unitCost,
        notes: row.notes ?? null,
        errors,
      });
    }

    const rowErrors = [
      ...parsed.errors.map((e) => ({ rowNumber: e.rowNumber, errors: e.errors, raw: e.raw ?? null })),
      ...resolvedRows.filter((r) => r.errors.length > 0).map((r) => ({ rowNumber: r.rowNumber, errors: r.errors, raw: null })),
    ];
    const validRows = resolvedRows.filter((r) => r.errors.length === 0);

    return NextResponse.json({
      success: true,
      preview: {
        warehouse: { id: wh.rows[0].id, name: wh.rows[0].name, code: wh.rows[0].code },
        headers: parsed.headers,
        totalRows: parsed.rows.length + parsed.errors.filter(e => e.rowNumber > 0 && e.raw).length,
        validCount: validRows.length,
        invalidCount: rowErrors.length,
        rows: resolvedRows,
        errors: rowErrors,
        canConfirm: validRows.length > 0 && rowErrors.length === 0,
      },
    });
  } catch (error: unknown) {
    console.error("Opening stock import preview error:", error);
    return jsonError(error);
  }
}
