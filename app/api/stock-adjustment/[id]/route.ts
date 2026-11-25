import { NextResponse } from "next/server";
import { stockAdjustmentService } from "@/services/database.service";
import { jsonError, parseId, requireAuthAndPermission } from "@/lib/api-helpers";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;

    const { id } = await params;
    const adjustment = await stockAdjustmentService.getById(id);
    if (!adjustment) {
      return NextResponse.json({ error: "Stock adjustment not found" }, { status: 404 });
    }
    return NextResponse.json({ success: true, adjustment });
  } catch (error: any) {
    console.error("Stock Adjustment GET by ID error:", error);
    return jsonError(error);
  }
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;

    const { id } = await params;
    const validId = parseId(id);
    if (!validId) {
      return NextResponse.json({ error: "Invalid adjustment id" }, { status: 400 });
    }

    const body = await request.json();
    const adjustment = await stockAdjustmentService.update(validId, body, auth.actorUserId);
    if (!adjustment) {
      return NextResponse.json({ error: "Stock adjustment not found" }, { status: 404 });
    }
    return NextResponse.json({ success: true, adjustment });
  } catch (error: any) {
    console.error("Stock Adjustment PUT error:", error);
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
      return NextResponse.json({ error: "Invalid adjustment id" }, { status: 400 });
    }

    const deleted = await stockAdjustmentService.delete(validId, auth.actorUserId);
    if (!deleted) {
      return NextResponse.json({ error: "Stock adjustment not found" }, { status: 404 });
    }
    return NextResponse.json({ success: true, message: "Stock adjustment deleted and stock reversed" });
  } catch (error: any) {
    console.error("Stock Adjustment DELETE error:", error);
    return jsonError(error);
  }
}
