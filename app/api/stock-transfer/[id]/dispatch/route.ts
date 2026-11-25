import { NextResponse } from "next/server";
import { stockTransferService } from "@/services/database.service";
import { StockTransferDispatchSchema } from "@/lib/validations";
import { jsonError, parseId, requireAuthAndPermission } from "@/lib/api-helpers";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAuthAndPermission(request, "STOCK_TRANSFER_DISPATCH");
    if (!auth.ok) return auth.response;
    const { id } = await params;
    const validId = parseId(id);
    if (!validId) return NextResponse.json({ error: "Invalid transfer id" }, { status: 400 });
    const body = await request.json().catch(() => ({}));
    const parsed = StockTransferDispatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues.map((e) => e.message).join(", ") }, { status: 400 });
    }
    const transfer = await stockTransferService.dispatch(validId, parsed.data.items, auth.actorUserId, parsed.data.reason ?? null);
    if (!transfer) return NextResponse.json({ error: "Stock transfer not found" }, { status: 404 });
    return NextResponse.json({ success: true, transfer });
  } catch (error: any) {
    console.error("Stock Transfer DISPATCH error:", error);
    return jsonError(error);
  }
}
