import { NextResponse } from "next/server";
import { stockTransferService } from "@/services/database.service";
import { StockTransferCancelSchema } from "@/lib/validations";
import { jsonError, parseId, requireAuth } from "@/lib/api-helpers";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    // No dedicated cancel permission invented. Use existing transfer permissions:
    // APPROVE or CREATE allowed; service enforces lifecycle and no-stock-restore rule.
    const auth = await requireAuth(request);
    if (!auth.ok) return auth.response;
    const canCancel = auth.effectivePerms.has("STOCK_TRANSFER_APPROVE") || auth.effectivePerms.has("STOCK_TRANSFER_CREATE");
    if (!canCancel) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { id } = await params;
    const validId = parseId(id);
    if (!validId) return NextResponse.json({ error: "Invalid transfer id" }, { status: 400 });
    const body = await request.json().catch(() => ({}));
    const parsed = StockTransferCancelSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues.map((e) => e.message).join(", ") }, { status: 400 });
    }
    const transfer = await stockTransferService.cancel(validId, auth.actorUserId, parsed.data.reason);
    if (!transfer) return NextResponse.json({ error: "Stock transfer not found" }, { status: 404 });
    return NextResponse.json({ success: true, transfer });
  } catch (error: any) {
    console.error("Stock Transfer CANCEL error:", error);
    return jsonError(error);
  }
}
