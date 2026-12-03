
import { NextResponse } from "next/server";
import { requireAuthAndPermission } from "@/lib/api-helpers";
import databaseService from "@/services/database.service";
import { parseProductBulkFile } from "@/lib/product-bulk-import/parser";
import { validateProductBulkRows } from "@/lib/product-bulk-import/validator";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const auth = await requireAuthAndPermission(
      request,
      "PRODUCT_CREATE",
    );

    if (!auth.ok) return auth.response;

    const idempotencyKey = request.headers.get("Idempotency-Key");

    if (
      !idempotencyKey ||
      idempotencyKey.length > 128 ||
      !idempotencyKey.trim()
    ) {
      return NextResponse.json(
        { error: "A valid Idempotency-Key header is required." },
        { status: 400 },
      );
    }

    const formData = await request.formData();
    const file = formData.get("file");
    const defaultWarehouseValue = formData.get("defaultWarehouseId");

const defaultWarehouseId =
  typeof defaultWarehouseValue === "string"
    ? defaultWarehouseValue.trim()
    : "";

if (
  defaultWarehouseId &&
  !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    defaultWarehouseId,
  )
) {
  return NextResponse.json(
    { error: "Invalid Default Warehouse ID." },
    { status: 400 },
  );
}

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Please select an XLSX or CSV file." },
        { status: 400 },
      );
    }

    if (file.size === 0 || file.size > 5 * 1024 * 1024) {
      return NextResponse.json(
        { error: "File must be greater than 0 and no larger than 5 MB." },
        { status: 400 },
      );
    }

    const safeFileName = file.name
      .replace(/[\\/\0]/g, "_")
      .slice(0, 255);

    const buffer = Buffer.from(await file.arrayBuffer());

    const parsed = await parseProductBulkFile(
      buffer,
      safeFileName,
    );

    if (parsed.rows.length === 0) {
      return NextResponse.json(
        { error: "The uploaded file contains no data rows." },
        { status: 400 },
      );
    }

    const validation = validateProductBulkRows(parsed.rows);

    const result =
      await databaseService.productBulkImportService.createPreview({
        idempotencyKey,
        fileName: parsed.fileName,
        fileSha256: parsed.sha256,
        fileSizeBytes: parsed.fileSize,
        fileFormat: parsed.format,
    uploadedBy: auth.actorUserId,
    defaultWarehouseId: defaultWarehouseId || null,
    rows: validation.rows.map((row) => ({
          rowNumber: row.rowNumber,
          rawData:
            parsed.rows.find(
              (item) => item.rowNumber === row.rowNumber,
            )?.data ?? {},
          normalizedData: row.normalizedData,
          status: row.status,
          errors: row.errors,
          reviewFlags: row.reviewFlags,
        })),
      });

    return NextResponse.json(
      {
        message: result.reused
          ? "Existing preview retrieved."
          : "Product import preview created.",
        batch: {
          id: result.batch.id,
          status: result.batch.status,
          totalRows: result.batch.total_rows,
          validRows: result.batch.valid_rows,
          invalidRows: result.batch.invalid_rows,
          reviewRows: result.batch.review_rows,
          previewExpiresAt: result.batch.preview_expires_at,
        },
        rows: result.rows.map((row) => ({
          id: row.id,
          rowNumber: row.row_number,
          status: row.status,
          normalizedData: row.normalized_data,
          errors: row.validation_errors,
          reviewFlags: row.review_flags,
        })),
        reused: result.reused,
      },
      { status: result.reused ? 200 : 201 },
    );
  } catch (error) {
    console.error("Product bulk preview error:", error);

    const message =
      error instanceof Error
        ? error.message
        : "Unable to create product import preview.";

    return NextResponse.json(
      { error: message },
      { status: 400 },
    );
  }
}
