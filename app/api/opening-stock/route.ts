import { NextResponse } from "next/server";
import { OpeningStockFormSchema } from "@/lib/validations";
import { openingStockService } from "@/services/opening-stock.service";
import { jsonError, requireAuthAndPermission } from "@/lib/api-helpers";

export async function GET(request: Request) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;
    const { searchParams } = new URL(request.url);
    const warehouseId = searchParams.get("warehouseId") || undefined;
    const status = searchParams.get("status") || undefined;
    const rows = await openingStockService.getAll({ warehouseId, status });
    return NextResponse.json({ success: true, openingStocks: rows });
  } catch (error: unknown) {
    console.error("Opening stock GET error:", error);
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;
    const body: unknown = await request.json();
    const parsed = OpeningStockFormSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues.map((e) => e.message).join(", ") },
        { status: 400 }
      );
    }
    const created = await openingStockService.create(
      {
        warehouseId: parsed.data.warehouseId,
        openingDate: parsed.data.openingDate,
        source: parsed.data.source,
        notes: parsed.data.notes ?? null,
        items: parsed.data.items.map((i) => ({
          productId: i.productId,
          quantity: i.quantity,
          unitCost: i.unitCost,
          notes: i.notes ?? null,
        })),
      },
      auth.actorUserId
    );
    return NextResponse.json({ success: true, openingStock: created }, { status: 201 });
  } catch (error: unknown) {
    console.error("Opening stock POST error:", error);
    return jsonError(error);
  }
}
