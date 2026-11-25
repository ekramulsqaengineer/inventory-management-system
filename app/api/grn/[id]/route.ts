import { NextResponse } from "next/server";
import { z } from "zod";
import { grnService } from "@/services/database.service";
import { jsonError, parseId, requireAuthAndPermission } from "@/lib/api-helpers";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;

    const { id } = await params;
    const grn = await grnService.getById(id);
    if (!grn) {
      return NextResponse.json({ error: "Goods receiving note not found" }, { status: 404 });
    }
    return NextResponse.json({ success: true, grn });
  } catch (error: any) {
    console.error("GRN GET by ID error:", error);
    return jsonError(error);
  }
}

const GrnNotesSchema = z.object({
  notes: z.string().max(1000).nullable(),
});

// Notes-only edit. Quantities and stock are immutable once a GRN is posted -
// deleting (with stock reversal) is the supported way to undo a receipt.
export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;

    const { id } = await params;
    const body = await request.json();
    const result = GrnNotesSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        { error: result.error.issues.map((e) => e.message).join(", ") },
        { status: 400 }
      );
    }

    const grn = await grnService.updateNotes(id, result.data.notes, auth.actorUserId);
    if (!grn) {
      return NextResponse.json({ error: "Goods receiving note not found" }, { status: 404 });
    }
    return NextResponse.json({ success: true, grn });
  } catch (error: any) {
    console.error("GRN PUT error:", error);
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
      return NextResponse.json({ error: "Invalid GRN id" }, { status: 400 });
    }

    const deleted = await grnService.delete(validId, auth.actorUserId);
    if (!deleted) {
      return NextResponse.json({ error: "Goods receiving note not found" }, { status: 404 });
    }
    return NextResponse.json({ success: true, message: "Goods receiving note deleted and stock reversed" });
  } catch (error: any) {
    console.error("GRN DELETE error:", error);
    return jsonError(error);
  }
}
