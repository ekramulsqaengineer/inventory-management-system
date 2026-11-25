import { NextResponse } from "next/server";
import { 
  DeliveryOrderFormSchema, DeliveryOrderSearchSchema 
} from "@/lib/validations";
import { deliveryService } from "@/services/database.service";
import { jsonError, requireAuthAndPermission } from "@/lib/api-helpers";

export async function GET(request: Request) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;

    const { searchParams } = new URL(request.url);
    const query = searchParams.get("query");
    const salesOrderId = searchParams.get("salesOrderId");
    const status = searchParams.get("status");

    const filters = {
      search: query ?? undefined,
      salesOrderId: salesOrderId || undefined,
      status: status || undefined,
    };

    const validationResult = DeliveryOrderSearchSchema.safeParse(filters);
    if (!validationResult.success) {
      return NextResponse.json(
        { error: validationResult.error.issues.map(e => e.message).join(", ") },
        { status: 400 }
      );
    }

    const deliveries = await deliveryService.getAll(filters);
    return NextResponse.json({
      success: true,
      deliveries,
    });
  } catch (error: any) {
    console.error("Delivery Orders GET error:", error);
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;

    const body = await request.json();
    
    const result = DeliveryOrderFormSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        { error: result.error.issues.map(e => e.message).join(", ") },
        { status: 400 }
      );
    }

    const deliveryOrder = await deliveryService.create(result.data, body.items || [], auth.actorUserId);
    
    return NextResponse.json({
      success: true,
      deliveryOrder,
    });
  } catch (error: any) {
    console.error("Delivery Orders POST error:", error);
    return jsonError(error);
  }
}
