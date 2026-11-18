import { NextResponse } from "next/server";
import { GRNFormSchema, GRNItemFormSchema } from "@/lib/validations";
import { grnService } from "@/services/database.service";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const supplierId = searchParams.get("supplierId");
    const warehouseId = searchParams.get("warehouseId");
    const status = searchParams.get("status");
    const poId = searchParams.get("poId");

    const filters = {
      supplierId: supplierId || undefined,
      warehouseId: warehouseId || undefined,
      status: status || undefined,
      poId: poId || undefined,
    };

    const grns = await grnService.getAll(filters);
    return NextResponse.json({
      success: true,
      grns,
    });
  } catch (error: any) {
    console.error("GRNs GET error:", error);
    return NextResponse.json(
      { error: error.message || "Internal server error" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    
    const result = GRNFormSchema.safeParse(body);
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
        const itemResult = GRNItemFormSchema.safeParse(item);
        if (itemResult.success) {
          items.push(itemResult.data);
        }
      }
    }

    const grn = await grnService.create(result.data, items);
    
    return NextResponse.json({
      success: true,
      grn,
    });
  } catch (error: any) {
    console.error("GRNs POST error:", error);
    return NextResponse.json(
      { error: error.message || "Internal server error" },
      { status: 500 }
    );
  }
}