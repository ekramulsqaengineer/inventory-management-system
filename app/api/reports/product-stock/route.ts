import { NextResponse } from "next/server";
import { reportService } from "@/services/database.service";
import { jsonError, requireAuthAndPermission } from "@/lib/api-helpers";

function toInt(v: string | null): number | undefined {
  if (v == null || v === "") return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? Math.floor(n) : undefined;
}

function toBool(v: string | null): boolean {
  if (!v) return false;
  const s = v.toLowerCase();
  return s === "1" || s === "true" || s === "yes";
}

export async function GET(request: Request) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;

    const { searchParams } = new URL(request.url);
    const search = searchParams.get("search")?.trim() || undefined;
    const categoryId = searchParams.get("categoryId")?.trim() || undefined;
    const brandId = searchParams.get("brandId")?.trim() || undefined;
    const warehouseId = searchParams.get("warehouseId")?.trim() || undefined;
    const lowStock = toBool(searchParams.get("lowStock"));
    const outOfStock = toBool(searchParams.get("outOfStock"));
    const sortBy = searchParams.get("sortBy")?.trim() || undefined;
    const sortDir = (searchParams.get("sortDir")?.trim().toLowerCase() === "desc" ? "desc" : "asc") as "asc" | "desc";
    const page = toInt(searchParams.get("page"));
    const limit = toInt(searchParams.get("limit"));

    const data = await reportService.getProductWiseStock({
      search,
      categoryId,
      brandId,
      warehouseId,
      lowStock,
      outOfStock,
      sortBy,
      sortDir,
      page,
      limit,
    });

    return NextResponse.json({ success: true, ...data });
  } catch (error: unknown) {
    console.error("Product-wise stock report GET error:", error);
    return jsonError(error);
  }
}
