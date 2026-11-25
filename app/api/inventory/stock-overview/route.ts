import { NextResponse } from "next/server";
import { jsonError, requireAuthAndPermission } from "@/lib/api-helpers";
import { inventoryReadService } from "@/services/database.service";

export async function GET(request: Request) {
  try {
    const auth = await requireAuthAndPermission(request, "INVENTORY_VIEW");
    if (!auth.ok) return auth.response;

    const data = await inventoryReadService.getStockOverview();
    return NextResponse.json({ success: true, data });
  } catch (error: unknown) {
    console.error("Inventory stock-overview GET error:", error);
    return jsonError(error);
  }
}
