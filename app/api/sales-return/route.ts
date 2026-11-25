import { NextResponse } from "next/server";
import { SalesReturnFormSchema, SalesReturnSearchSchema } from "@/lib/validations";
import { salesReturnService } from "@/services/database.service";
import { jsonError, requireAuthAndPermission } from "@/lib/api-helpers";

export async function GET(request: Request) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;

    const { searchParams } = new URL(request.url);
    const query = searchParams.get("query");
    const customerId = searchParams.get("customerId");
    const saleId = searchParams.get("saleId");
    const warehouseId = searchParams.get("warehouseId");
    const status = searchParams.get("status");

    const filters = {
      search: query ?? undefined,
      customerId: customerId || undefined,
      saleId: saleId || undefined,
      warehouseId: warehouseId || undefined,
      status: status || undefined,
    };

    const validationResult = SalesReturnSearchSchema.safeParse(filters);
    if (!validationResult.success) {
      return NextResponse.json(
        { error: validationResult.error.issues.map((e) => e.message).join(", ") },
        { status: 400 }
      );
    }

    const returns = await salesReturnService.getAll(filters);
    return NextResponse.json({
      success: true,
      returns,
    });
  } catch (error: any) {
    console.error("Sales Returns GET error:", error);
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;

    const body = await request.json();

    const result = SalesReturnFormSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        { error: result.error.issues.map((e) => e.message).join(", ") },
        { status: 400 }
      );
    }

    const salesReturn = await salesReturnService.create(result.data, body.items || [], auth.actorUserId);

    return NextResponse.json({
      success: true,
      salesReturn,
    });
  } catch (error: any) {
    console.error("Sales Returns POST error:", error);
    return jsonError(error);
  }
}
