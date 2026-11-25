import { NextResponse } from "next/server";
import { SalesOrderFormSchema, SalesOrderSearchSchema } from "@/lib/validations";
import { salesOrderService } from "@/services/database.service";
import { jsonError, requireAuthAndPermission } from "@/lib/api-helpers";

export async function GET(request: Request) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;

    const { searchParams } = new URL(request.url);
    const query = searchParams.get("query");
    const customerId = searchParams.get("customerId");
    const status = searchParams.get("status");
    const paymentStatus = searchParams.get("paymentStatus");
    const dateFrom = searchParams.get("dateFrom");
    const dateTo = searchParams.get("dateTo");

    const filters = {
      search: query ?? undefined,
      customerId: customerId || undefined,
      status: status || undefined,
      paymentStatus: paymentStatus || undefined,
      dateFrom: dateFrom ? new Date(dateFrom) : undefined,
      dateTo: dateTo ? new Date(dateTo) : undefined,
    };

    const validationResult = SalesOrderSearchSchema.safeParse(filters);
    if (!validationResult.success) {
      return NextResponse.json(
        { error: validationResult.error.issues.map(e => e.message).join(", ") },
        { status: 400 }
      );
    }

    const pos = await salesOrderService.getAll(filters);
    return NextResponse.json({
      success: true,
      pos,
    });
  } catch (error: any) {
    console.error("Sales Orders GET error:", error);
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;

    const body = await request.json();

    const result = SalesOrderFormSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        { error: result.error.issues.map(e => e.message).join(", ") },
        { status: 400 }
      );
    }

    const salesOrder = await salesOrderService.create(result.data, body.items || [], auth.actorUserId);

    return NextResponse.json({
      success: true,
      salesOrder,
    });
  } catch (error: any) {
    console.error("Sales Orders POST error:", error);
    return jsonError(error);
  }
}
