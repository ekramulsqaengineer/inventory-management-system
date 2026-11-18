import { NextResponse } from "next/server";
import { WarehouseFormSchema } from "@/lib/validations";
import { warehouseService } from "@/services/database.service";

export async function GET(request: Request) {
  try {
    const warehouses = await warehouseService.getAll();
    return NextResponse.json({
      success: true,
      warehouses,
    });
  } catch (error: any) {
    console.error("Warehouses GET error:", error);
    return NextResponse.json(
      { error: error.message || "Internal server error" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    
    const result = WarehouseFormSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        { error: result.error.issues.map(e => e.message).join(", ") },
        { status: 400 }
      );
    }

    const warehouse = await warehouseService.create(result.data);
    
    return NextResponse.json({
      success: true,
      warehouse,
    });
  } catch (error: any) {
    console.error("Warehouses POST error:", error);
    return NextResponse.json(
      { error: error.message || "Internal server error" },
      { status: 500 }
    );
  }
}