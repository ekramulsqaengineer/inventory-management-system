import { NextResponse } from "next/server";
import { stockTransferService } from "@/services/database.service";
import { jsonError, parseId, requireAuthAndPermission } from "@/lib/api-helpers";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;

    const { id } = await params;
    const transfer = await stockTransferService.getById(id);
    if (!transfer) {
      return NextResponse.json({ error: "Stock transfer not found" }, { status: 404 });
    }
    return NextResponse.json({ success: true, transfer });
  } catch (error: any) {
    console.error("Stock Transfer GET by ID error:", error);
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
      return NextResponse.json({ error: "Invalid transfer id" }, { status: 400 });
    }

    const deleted = await stockTransferService.delete(validId, auth.actorUserId);
    if (!deleted) {
      return NextResponse.json({ error: "Stock transfer not found" }, { status: 404 });
    }
    return NextResponse.json({ success: true, message: "Stock transfer deleted. No stock was reversed because only no-movement transfers can be deleted." });
  } catch (error: any) {
    console.error("Stock Transfer DELETE error:", error);
    return jsonError(error);
  }
}
