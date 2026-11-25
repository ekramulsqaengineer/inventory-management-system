import { NextResponse } from "next/server";
import { StockAdjustmentFormSchema } from "@/lib/validations";
import { stockAdjustmentService } from "@/services/database.service";
import { jsonError, requireAuthAndPermission } from "@/lib/api-helpers";

export async function GET(request: Request) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;

    const { searchParams } = new URL(request.url);
    const productId = searchParams.get("productId");
    const warehouseId = searchParams.get("warehouseId");
    const adjustmentType = searchParams.get("adjustmentType");
    const status = searchParams.get("status");

    const filters = {
      productId: productId || undefined,
      warehouseId: warehouseId || undefined,
      adjustmentType: adjustmentType || undefined,
      status: status || undefined,
    };

    const adjustments = await stockAdjustmentService.getAll(filters);
    return NextResponse.json({
      success: true,
      adjustments,
    });
  } catch (error: any) {
    console.error("Stock Adjustments GET error:", error);
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;

    const body = await request.json();

    const result = StockAdjustmentFormSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        { error: result.error.issues.map(e => e.message).join(", ") },
        { status: 400 }
      );
    }

    const adjustment = await stockAdjustmentService.create(result.data, auth.actorUserId);

    return NextResponse.json({
      success: true,
      adjustment,
    });
  } catch (error: any) {
    console.error("Stock Adjustments POST error:", error);
    return jsonError(error);
  }
}
