import { NextResponse } from "next/server";
import { StockAdjustmentFormSchema } from "@/lib/validations";
import { stockAdjustmentService } from "@/services/database.service";

export async function GET(request: Request) {
  try {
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
    return NextResponse.json(
      { error: error.message || "Internal server error" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    
    const result = StockAdjustmentFormSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        { error: result.error.errors.map(e => e.message).join(", ") },
        { status: 400 }
      );
    }

    const adjustment = await stockAdjustmentService.create(result.data);
    
    return NextResponse.json({
      success: true,
      adjustment,
    });
  } catch (error: any) {
    console.error("Stock Adjustments POST error:", error);
    return NextResponse.json(
      { error: error.message || "Internal server error" },
      { status: 500 }
    );
  }
}