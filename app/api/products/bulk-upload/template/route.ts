
import ExcelJS from "exceljs";
import { NextResponse } from "next/server";
import { requireAuthAndPermission } from "@/lib/api-helpers";

export const runtime = "nodejs";

const columns = [
  { header: "SKU", key: "sku", width: 20 },
  { header: "Barcode", key: "barcode", width: 20 },
  { header: "Name", key: "name", width: 30 },
  { header: "Description", key: "description", width: 35 },
  { header: "Category", key: "category", width: 22 },
  { header: "Brand", key: "brand", width: 22 },
  { header: "Unit", key: "unit", width: 16 },
  { header: "Purchase Price", key: "purchasePrice", width: 18 },
  { header: "Selling Price", key: "sellingPrice", width: 18 },
  { header: "Minimum Stock", key: "minimumStock", width: 18 },
  { header: "Maximum Stock", key: "maximumStock", width: 18 },
];

export async function GET(request: Request) {
  try {
    const auth = await requireAuthAndPermission(
      request,
      "PRODUCT_CREATE"
    );

    if (!auth.ok) return auth.response;

    const { searchParams } = new URL(request.url);
    const format = searchParams.get("format") ?? "xlsx";

    if (!["xlsx", "csv"].includes(format)) {
      return NextResponse.json(
        { error: "Unsupported format. Use xlsx or csv." },
        { status: 400 }
      );
    }

    const workbook = new ExcelJS.Workbook();
    workbook.creator = "Inventory Management System";
    workbook.created = new Date();

    const worksheet = workbook.addWorksheet("Product Import");

    worksheet.columns = columns;
    worksheet.views = [{ state: "frozen", ySplit: 1 }];
    worksheet.autoFilter = {
      from: "A1",
      to: "K1",
    };

    const header = worksheet.getRow(1);
    header.font = { bold: true };
    header.alignment = { vertical: "middle" };
    header.height = 24;

    worksheet.addRows([
      {
        sku: "SKU-1001",
        barcode: "8901234567890",
        name: "Wireless Mouse",
        description: "Example product (no stock created by import)",
        category: "Electronics",
        brand: "Logitech",
        unit: "Piece",
        purchasePrice: 12.5,
        sellingPrice: 19.99,
        minimumStock: 5,
        maximumStock: 100,
      },
      {
        sku: "SKU-1002",
        barcode: "8901234567891",
        name: "Office Chair",
        description: "Second example row (optional fields can be blank)",
        category: "",
        brand: "",
        unit: "Piece",
        purchasePrice: 45,
        sellingPrice: 79.99,
        minimumStock: 0,
        maximumStock: "",
      },
    ]);

    const buffer =
      format === "xlsx"
        ? await workbook.xlsx.writeBuffer()
        : await workbook.csv.writeBuffer();

    const contentType =
      format === "xlsx"
        ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        : "text/csv; charset=utf-8";

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `attachment; filename="product-bulk-upload-template.${format}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("Product bulk template error:", error);

    return NextResponse.json(
      { error: "Unable to generate product import template." },
      { status: 500 }
    );
  }
}
