import { NextResponse } from "next/server";
import { jsonError, requireAuthAndPermission } from "@/lib/api-helpers";
import { inventoryReadService } from "@/services/database.service";

function toInt(v: string | null): number | undefined {
  if (v == null || v === "") return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? Math.floor(n) : undefined;
}

export async function GET(request: Request) {
  try {
    const auth = await requireAuthAndPermission(request, "INVENTORY_VIEW");
    if (!auth.ok) return auth.response;

    const { searchParams } = new URL(request.url);
    const search = searchParams.get("search")?.trim() || undefined;
    const page = toInt(searchParams.get("page"));
    const limit = toInt(searchParams.get("limit"));

    const data = await inventoryReadService.getWarehouseStock({ search, page, limit });
    return NextResponse.json({ success: true, ...data });
  } catch (error: unknown) {
    console.error("Inventory warehouse-stock GET error:", error);
    return jsonError(error);
  }
}
