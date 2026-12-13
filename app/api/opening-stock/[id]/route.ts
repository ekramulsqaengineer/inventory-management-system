import { NextResponse } from "next/server";
import { OpeningStockFormSchema } from "@/lib/validations";
import { openingStockService } from "@/services/opening-stock.service";
import { jsonError, parseId, requireAuthAndPermission } from "@/lib/api-helpers";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;
    const { id } = await params;
    const validId = parseId(id);
    if (!validId) {
      return NextResponse.json({ error: "Invalid opening stock id" }, { status: 400 });
    }
    const row = await openingStockService.getById(validId);
    if (!row) {
      return NextResponse.json({ error: "Opening stock entry not found" }, { status: 404 });
    }
    return NextResponse.json({ success: true, openingStock: row });
  } catch (error: unknown) {
    console.error("Opening stock GET by id error:", error);
    return jsonError(error);
  }
}

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;
    const { id } = await params;
    const validId = parseId(id);
    if (!validId) {
      return NextResponse.json({ error: "Invalid opening stock id" }, { status: 400 });
    }
    const body = (await request.json()) as Record<string, unknown>;
    const action = typeof body?.action === "string" ? body.action : undefined;
    if (action === "confirm") {
      const confirmed = await openingStockService.confirm(validId, auth.actorUserId);
      if (!confirmed) {
        return NextResponse.json({ error: "Opening stock entry not found" }, { status: 404 });
      }
      return NextResponse.json({ success: true, openingStock: confirmed });
    }
    const parsed = OpeningStockFormSchema.omit({ warehouseId: true }).partial().safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues.map((e) => e.message).join(", ") },
        { status: 400 }
      );
    }
    const updated = await openingStockService.updateDraft(
      validId,
      {
        notes: parsed.data.notes !== undefined ? parsed.data.notes ?? null : undefined,
        openingDate: parsed.data.openingDate,
        source: parsed.data.source,
        items: parsed.data.items?.map((i) => ({
          productId: i.productId,
          quantity: i.quantity,
          unitCost: i.unitCost,
          notes: i.notes ?? null,
        })),
      },
      auth.actorUserId
    );
    if (!updated) {
      return NextResponse.json({ error: "Opening stock entry not found" }, { status: 404 });
    }
    return NextResponse.json({ success: true, openingStock: updated });
  } catch (error: unknown) {
    console.error("Opening stock PUT error:", error);
    return jsonError(error);
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;
    const { id } = await params;
    const validId = parseId(id);
    if (!validId) {
      return NextResponse.json({ error: "Invalid opening stock id" }, { status: 400 });
    }
    const deleted = await openingStockService.deleteDraft(validId, auth.actorUserId);
    if (!deleted) {
      return NextResponse.json({ error: "Opening stock entry not found or not deletable" }, { status: 404 });
    }
    return NextResponse.json({ success: true, message: "Opening stock draft deleted" });
  } catch (error: unknown) {
    console.error("Opening stock DELETE error:", error);
    return jsonError(error);
  }
}
