import { NextResponse } from "next/server";
import { requireAuthAndPermission } from "@/lib/api-helpers";
import { OPENING_STOCK_IMPORT_TEMPLATE } from "@/lib/opening-stock-import";

export async function GET(request: Request) {
  const auth = await requireAuthAndPermission(request);
  if (!auth.ok) return auth.response;
  return new NextResponse(OPENING_STOCK_IMPORT_TEMPLATE, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="opening-stock-import-template.csv"',
    },
  });
}
