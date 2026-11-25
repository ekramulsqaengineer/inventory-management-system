import { NextResponse } from "next/server";
import { PaymentFormSchema } from "@/lib/validations";
import { paymentService } from "@/services/database.service";
import { jsonError, requireAuthAndPermission } from "@/lib/api-helpers";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;

    const { id } = await params;
    const payment = await paymentService.getById(id);
    if (!payment) {
      return NextResponse.json(
        { error: "Payment not found" },
        { status: 404 }
      );
    }
    return NextResponse.json({
      success: true,
      payment,
    });
  } catch (error: any) {
    console.error("Payment GET error:", error);
    return jsonError(error);
  }
}

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;

    const { id } = await params;
    const body = await request.json();

    const result = PaymentFormSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        { error: result.error.issues.map(e => e.message).join(", ") },
        { status: 400 }
      );
    }

    const payment = await paymentService.update(id, result.data, auth.actorUserId);

    return NextResponse.json({
      success: true,
      payment,
    });
  } catch (error: any) {
    console.error("Payment PUT error:", error);
    return jsonError(error);
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;

    const { id } = await params;
    const result = await paymentService.delete(id, auth.actorUserId);
    if (!result) {
      return NextResponse.json(
        { error: "Payment not found" },
        { status: 404 }
      );
    }
    return NextResponse.json({
      success: true,
      message: "Payment deleted successfully",
    });
  } catch (error: any) {
    console.error("Payment DELETE error:", error);
    return jsonError(error);
  }
}
