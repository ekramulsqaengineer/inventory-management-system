import { NextResponse } from "next/server";
import { WarehouseFormSchema } from "@/lib/validations";
import { warehouseService } from "@/services/database.service";
import { jsonError, requireAuthAndPermission } from "@/lib/api-helpers";

export async function GET(request: Request) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;

    const warehouses = await warehouseService.getAll();
    return NextResponse.json({
      success: true,
      warehouses,
    });
  } catch (error: any) {
    console.error("Warehouses GET error:", error);
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;

    const body = await request.json();
    
    const result = WarehouseFormSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        { error: result.error.issues.map(e => e.message).join(", ") },
        { status: 400 }
      );
    }

    const warehouse = await warehouseService.create(result.data, auth.actorUserId);
    
    return NextResponse.json({
      success: true,
      warehouse,
    });
  } catch (error: any) {
    console.error("Warehouses POST error:", error);
    return jsonError(error);
  }
}