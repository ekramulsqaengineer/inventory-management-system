import { NextResponse } from "next/server";
import { stockTransferService } from "@/services/database.service";
import { jsonError, parseId, requireAuthAndPermission } from "@/lib/api-helpers";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAuthAndPermission(request, "STOCK_TRANSFER_VIEW");
    if (!auth.ok) return auth.response;
    const { id } = await params;
    const validId = parseId(id);
    if (!validId) return NextResponse.json({ error: "Invalid transfer id" }, { status: 400 });
    const movements = await stockTransferService.getMovements(validId);
    if (movements === null) return NextResponse.json({ error: "Stock transfer not found" }, { status: 404 });
    return NextResponse.json({ success: true, movements });
  } catch (error: any) {
    console.error("Stock Transfer MOVEMENTS error:", error);
    return jsonError(error);
  }
}
