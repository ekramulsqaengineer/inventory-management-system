import { NextResponse } from "next/server";
import { PurchaseOrderFormSchema, PurchaseOrderSearchSchema } from "@/lib/validations";
import { purchaseOrderService } from "@/services/database.service";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const query = searchParams.get("query");
    const supplierId = searchParams.get("supplierId");
    const status = searchParams.get("status");
    const dateFrom = searchParams.get("dateFrom");
    const dateTo = searchParams.get("dateTo");

    const filters = {
      query: query || undefined,
      supplierId: supplierId || undefined,
      status: status || undefined,
      dateFrom: dateFrom ? new Date(dateFrom) : undefined,
      dateTo: dateTo ? new Date(dateTo) : undefined,
    };

    const validationResult = PurchaseOrderSearchSchema.safeParse(filters);
    if (!validationResult.success) {
      return NextResponse.json(
        { error: validationResult.error.issues.map(e => e.message).join(", ") },
        { status: 400 }
      );
    }

    const pos = await purchaseOrderService.getAll(filters);
    return NextResponse.json({
      success: true,
      pos,
    });
  } catch (error: any) {
    console.error("Purchase Orders GET error:", error);
    return NextResponse.json(
      { error: error.message || "Internal server error" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    
    const result = PurchaseOrderFormSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        { error: result.error.issues.map(e => e.message).join(", ") },
        { status: 400 }
      );
    }

    const po = await purchaseOrderService.create(result.data, body.items || []);
    
    return NextResponse.json({
      success: true,
      po,
    });
  } catch (error: any) {
    console.error("Purchase Orders POST error:", error);
    return NextResponse.json(
      { error: error.message || "Internal server error" },
      { status: 500 }
    );
  }
}