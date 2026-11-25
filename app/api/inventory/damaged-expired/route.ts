import { NextResponse } from "next/server";
import { jsonError, parseId, requireAuthAndPermission } from "@/lib/api-helpers";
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
    const warehouseIdRaw = searchParams.get("warehouseId")?.trim() || undefined;
    const typeRaw = searchParams.get("type")?.trim();
    const type = typeRaw === "damaged" || typeRaw === "expired" || typeRaw === "all" ? typeRaw : undefined;
    const page = toInt(searchParams.get("page"));
    const limit = toInt(searchParams.get("limit"));

    const warehouseId = warehouseIdRaw ? parseId(warehouseIdRaw) ?? undefined : undefined;
    if (warehouseIdRaw && !warehouseId) return NextResponse.json({ error: "Invalid warehouseId" }, { status: 400 });

    const data = await inventoryReadService.getDamagedExpired({ search, warehouseId, type, page, limit });
    return NextResponse.json({ success: true, ...data });
  } catch (error: unknown) {
    console.error("Inventory damaged-expired GET error:", error);
    return jsonError(error);
  }
}
