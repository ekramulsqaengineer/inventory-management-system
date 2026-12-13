import { NextResponse } from "next/server";
import { requireAuthAndPermission, jsonError } from "@/lib/api-helpers";
import { parseOpeningStockCsv } from "@/lib/opening-stock-import";
import { openingStockService } from "@/services/opening-stock.service";
import { Pool } from "pg";

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

export async function POST(request: Request) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;

    const form = await request.formData();
    const file = form.get("file");
    const warehouseId = String(form.get("warehouseId") || "").trim();
    const notes = form.get("notes") == null ? null : String(form.get("notes"));
    const openingDateRaw = form.get("openingDate") == null ? undefined : String(form.get("openingDate"));
    const idempotencyKey = (request.headers.get("idempotency-key") || String(form.get("idempotencyKey") || "")).trim();

    if (!idempotencyKey) {
      return NextResponse.json({ error: "Idempotency-Key header is required" }, { status: 400 });
    }
    if (!warehouseId) {
      return NextResponse.json({ error: "warehouseId is required" }, { status: 400 });
    }
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "CSV file is required" }, { status: 400 });
    }

    const text = await file.text();
    const parsed = parseOpeningStockCsv(text);
    if (parsed.errors.length > 0 || parsed.rows.length === 0) {
      return NextResponse.json({
        error: "Import file has validation errors. Fix errors and preview again before confirming.",
        errors: parsed.errors,
      }, { status: 400 });
    }

    // Server-side revalidation: resolve warehouse and products (no client-trusted IDs/quantities).
    const wh = await pool.query('SELECT id FROM "Warehouse" WHERE id = $1', [warehouseId]);
    if (wh.rows.length === 0) {
      return NextResponse.json({ error: "Selected warehouse does not exist" }, { status: 400 });
    }

    const items: Array<{ productId: string; quantity: string | number; unitCost: string | number; notes: string | null }> = [];
    const seenProductIds = new Set<string>();
    const errors: Array<{ rowNumber: number; errors: string[] }> = [];
    for (const row of parsed.rows) {
      const rowErrors: string[] = [];
      const p = await pool.query('SELECT id FROM "Product" WHERE LOWER(sku) = LOWER($1) LIMIT 1', [row.productSku]);
      const productId = p.rows[0]?.id ? String(p.rows[0].id) : null;
      if (!productId) rowErrors.push(`Product SKU not found: ${row.productSku}`);
      if (productId && seenProductIds.has(productId)) rowErrors.push(`Duplicate product in import (same warehouse pair): ${row.productSku}`);
      if (rowErrors.length > 0) {
        errors.push({ rowNumber: row.rowNumber, errors: rowErrors });
        continue;
      }
      seenProductIds.add(productId!);
      items.push({
        productId: productId!,
        quantity: row.quantity,
        unitCost: row.unitCost,
        notes: row.notes ?? null,
      });
    }
    if (errors.length > 0) {
      return NextResponse.json({ error: "Import file has validation errors.", errors }, { status: 400 });
    }

    const result = await openingStockService.confirmImport(
      {
        warehouseId,
        source: "IMPORT",
        notes,
        openingDate: openingDateRaw || undefined,
        items,
        idempotencyKey,
      },
      auth.actorUserId
    );

    return NextResponse.json({
      success: true,
      idempotent: result.idempotent,
      openingStock: result.openingStock,
    });
  } catch (error: unknown) {
    console.error("Opening stock import confirm error:", error);
    const code = (error as { code?: string } | null | undefined)?.code;
    if (code === "IDEMPOTENCY_PAYLOAD_MISMATCH" || code === "IDEMPOTENCY_CONFLICT") {
      const message = error instanceof Error ? error.message : "Import idempotency conflict";
      return NextResponse.json({ error: message, code }, { status: 409 });
    }
    return jsonError(error);
  }
}
