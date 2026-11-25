import { NextResponse } from "next/server";
import { SalePaymentSchema } from "@/lib/validations";
import { salesOrderService } from "@/services/database.service";
import { jsonError, parseId, requireAuthAndPermission } from "@/lib/api-helpers";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;

    const { id } = await params;
    const validId = parseId(id);
    if (!validId) {
      return NextResponse.json({ error: "Invalid sale id" }, { status: 400 });
    }

    const body = await request.json();
    const result = SalePaymentSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        { error: result.error.issues.map((issue) => issue.message).join(", ") },
        { status: 400 }
      );
    }

    const salesOrder = await salesOrderService.recordPayment(
      validId,
      result.data.amount,
      result.data.method,
      result.data.notes ?? null,
      auth.actorUserId
    );
    if (!salesOrder) {
      return NextResponse.json({ error: "Sale not found" }, { status: 404 });
    }

    return NextResponse.json({ success: true, salesOrder });
  } catch (error: any) {
    console.error("Sale payment POST error:", error);
    return jsonError(error);
  }
}
