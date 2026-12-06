import { NextResponse } from "next/server";
import { requireAuthAndPermission } from "@/lib/api-helpers";
import databaseService from "@/services/database.service";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const auth = await requireAuthAndPermission(request, "PRODUCT_CREATE");
    if (!auth.ok) return auth.response;

    const body = await request.json().catch(() => null);
    const batchId = typeof body?.batchId === "string" ? body.batchId.trim() : "";

    if (!batchId) {
      return NextResponse.json({ error: "batchId is required." }, { status: 400 });
    }

    const result = await databaseService.productBulkImportService.confirmImport({
      batchId,
      actorUserId: auth.actorUserId,
    });

    return NextResponse.json({
      message: result.reused ? "Import already completed." : "Product import completed.",
      batch: {
        id: result.batch.id,
        status: result.batch.status,
        totalRows: result.batch.total_rows,
        validRows: result.batch.valid_rows,
        invalidRows: result.batch.invalid_rows,
        reviewRows: result.batch.review_rows,
        importedRows: result.batch.imported_rows,
        failedRows: result.batch.failed_rows,
        completedAt: result.batch.completed_at,
      },
      summary: result.summary ?? null,
      rows: result.rows.map((row: Record<string, unknown>) => ({
        id: row.id,
        rowNumber: row.row_number,
        status: row.status,
        normalizedData: row.normalized_data,
        errors: row.validation_errors,
        reviewFlags: row.review_flags,
        errorMessage: row.error_message,
        importedProductId: row.imported_product_id,
        stockMovementId: row.stock_movement_id,
      })),
      reused: result.reused,
    });
  } catch (error) {
    console.error("Product bulk confirm error:", error);
    const message = error instanceof Error ? error.message : "Unable to confirm product import.";
    const status =
      message.includes("not found") ? 404 :
      message.includes("expired") ? 409 :
      message.includes("cannot be confirmed") ? 409 :
      message.includes("already being processed") ? 409 :
      400;
    return NextResponse.json({ error: message }, { status });
  }
}
