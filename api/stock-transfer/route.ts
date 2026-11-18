import { NextResponse } from "next/server";
import { StockTransferFormSchema, StockTransferItemFormSchema } from "@/lib/validations";
import { stockTransferService } from "@/services/database.service";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");
    const sourceWarehouseId = searchParams.get("sourceWarehouseId");
    const destinationWarehouseId = searchParams.get("destinationWarehouseId");

    const filters = {
      status: status || undefined,
      sourceWarehouseId: sourceWarehouseId || undefined,
      destinationWarehouseId: destinationWarehouseId || undefined,
    };

    const transfers = await stockTransferService.getAll(filters);
    return NextResponse.json({
      success: true,
      transfers,
    });
  } catch (error: any) {
    console.error("Stock Transfers GET error:", error);
    return NextResponse.json(
      { error: error.message || "Internal server error" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    
    const result = StockTransferFormSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        { error: result.error.issues.map(e => e.message).join(", ") },
        { status: 400 }
      );
    }

    // Extract items from body
    const items: any[] = [];
    if (body.items && Array.isArray(body.items)) {
      for (const item of body.items) {
        const itemResult = StockTransferItemFormSchema.safeParse(item);
        if (itemResult.success) {
          items.push(itemResult.data);
        }
      }
    }

    const transfer = await stockTransferService.create(result.data, items);
    
    return NextResponse.json({
      success: true,
      transfer,
    });
  } catch (error: any) {
    console.error("Stock Transfers POST error:", error);
    return NextResponse.json(
      { error: error.message || "Internal server error" },
      { status: 500 }
    );
  }
}