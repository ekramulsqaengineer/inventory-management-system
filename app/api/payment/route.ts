import { NextResponse } from "next/server";
import { PaymentFormSchema, PaymentSearchSchema } from "@/lib/validations";
import { paymentService } from "@/services/database.service";
import { jsonError, requireAuthAndPermission } from "@/lib/api-helpers";

export async function GET(request: Request) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;

    const { searchParams } = new URL(request.url);
    const query = searchParams.get("query");
    const type = searchParams.get("type"); // "supplier" or "customer"
    const status = searchParams.get("status"); // "unpaid", "partial", "paid"
    const dateFrom = searchParams.get("dateFrom");
    const dateTo = searchParams.get("dateTo");

    const filters = {
      search: query ?? undefined,
      type: type || undefined,
      status: status || undefined,
      dateFrom: dateFrom ? new Date(dateFrom) : undefined,
      dateTo: dateTo ? new Date(dateTo) : undefined,
    };

    const validationResult = PaymentSearchSchema.safeParse(filters);
    if (!validationResult.success) {
      return NextResponse.json(
        { error: validationResult.error.issues.map(e => e.message).join(", ") },
        { status: 400 }
      );
    }

    const payments = await paymentService.getAll(filters);
    return NextResponse.json({
      success: true,
      payments,
    });
  } catch (error: any) {
    console.error("Payments GET error:", error);
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;

    const body = await request.json();

    const result = PaymentFormSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        { error: result.error.issues.map(e => e.message).join(", ") },
        { status: 400 }
      );
    }

    const payment = await paymentService.create(result.data, auth.actorUserId);

    return NextResponse.json({
      success: true,
      payment,
    });
  } catch (error: any) {
    console.error("Payments POST error:", error);
    return jsonError(error);
  }
}
