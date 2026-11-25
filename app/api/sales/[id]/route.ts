import { NextResponse } from "next/server";
import { SalesOrderFormSchema } from "@/lib/validations";
import { salesOrderService } from "@/services/database.service";
import { jsonError, requireAuthAndPermission } from "@/lib/api-helpers";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;

    const { id } = await params;
    const salesOrder = await salesOrderService.getById(id);
    if (!salesOrder) {
      return NextResponse.json(
        { error: "Sales Order not found" },
        { status: 404 }
      );
    }
    return NextResponse.json({
      success: true,
      salesOrder,
    });
  } catch (error: any) {
    console.error("Sales Order GET error:", error);
    return jsonError(error);
  }
}

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;

    const { id } = await params;
    const body = await request.json();

    const result = SalesOrderFormSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        { error: result.error.issues.map(e => e.message).join(", ") },
        { status: 400 }
      );
    }

    const salesOrder = await salesOrderService.update(id, result.data, body.items || [], auth.actorUserId);

    return NextResponse.json({
      success: true,
      salesOrder,
    });
  } catch (error: any) {
    console.error("Sales Order PUT error:", error);
    return jsonError(error);
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;

    const { id } = await params;
    const result = await salesOrderService.delete(id, auth.actorUserId);
    if (!result) {
      return NextResponse.json(
        { error: "Sales Order not found" },
        { status: 404 }
      );
    }
    return NextResponse.json({
      success: true,
      message: "Sales Order deleted successfully",
    });
  } catch (error: any) {
    console.error("Sales Order DELETE error:", error);
    return jsonError(error);
  }
}
