import { NextResponse } from "next/server";
import { PurchaseOrderFormSchema, PurchaseItemFormSchema } from "@/lib/validations";
import { purchaseOrderService } from "@/services/database.service";
import { jsonError, parseId, requireAuthAndPermission } from "@/lib/api-helpers";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;

    const { id } = await params;
    const po = await purchaseOrderService.getById(id);
    if (!po) {
      return NextResponse.json({ error: "Purchase order not found" }, { status: 404 });
    }
    return NextResponse.json({ success: true, po });
  } catch (error: any) {
    console.error("Purchase GET by ID error:", error);
    return jsonError(error);
  }
}

const PurchaseOrderUpdateSchema = PurchaseOrderFormSchema.partial().extend({
  items: PurchaseItemFormSchema.array().optional(),
});

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;

    const { id } = await params;
    const body = await request.json();
    const result = PurchaseOrderUpdateSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        { error: result.error.issues.map((e) => e.message).join(", ") },
        { status: 400 }
      );
    }

    const po = await purchaseOrderService.update(id, result.data, auth.actorUserId);
    if (!po) {
      return NextResponse.json({ error: "Purchase order not found" }, { status: 404 });
    }
    return NextResponse.json({ success: true, po });
  } catch (error: any) {
    console.error("Purchase PUT error:", error);
    return jsonError(error);
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;

    const { id } = await params;
    const validId = parseId(id);
    if (!validId) {
      return NextResponse.json({ error: "Invalid purchase order id" }, { status: 400 });
    }

    const deleted = await purchaseOrderService.delete(validId, auth.actorUserId);
    if (!deleted) {
      return NextResponse.json({ error: "Purchase order not found" }, { status: 404 });
    }
    return NextResponse.json({ success: true, message: "Purchase order deleted successfully" });
  } catch (error: any) {
    console.error("Purchase DELETE error:", error);
    return jsonError(error);
  }
}
