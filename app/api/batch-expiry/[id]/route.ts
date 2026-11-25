import { NextResponse } from "next/server";
import { BatchExpiryFormSchema } from "@/lib/validations";
import { batchExpiryService } from "@/services/database.service";
import { jsonError, requireAuthAndPermission } from "@/lib/api-helpers";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;

    const { id } = await params;
    const item = await batchExpiryService.getById(id);
    if (!item) {
      return NextResponse.json(
        { error: "Batch/Expiry item not found" },
        { status: 404 }
      );
    }
    return NextResponse.json({
      success: true,
      item,
    });
  } catch (error: any) {
    console.error("Batch/Expiry GET error:", error);
    return jsonError(error);
  }
}

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;

    const { id } = await params;
    const body = await request.json();
    
    const result = BatchExpiryFormSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        { error: result.error.issues.map(e => e.message).join(", ") },
        { status: 400 }
      );
    }

    const item = await batchExpiryService.update(id, result.data, auth.actorUserId);
    
    return NextResponse.json({
      success: true,
      item,
    });
  } catch (error: any) {
    console.error("Batch/Expiry PUT error:", error);
    return jsonError(error);
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;

    const { id } = await params;
    const result = await batchExpiryService.delete(id, auth.actorUserId);
    if (!result) {
      return NextResponse.json(
        { error: "Batch/Expiry item not found" },
        { status: 404 }
      );
    }
    return NextResponse.json({
      success: true,
      message: "Batch/Expiry item deleted successfully",
    });
  } catch (error: any) {
    console.error("Batch/Expiry DELETE error:", error);
    return jsonError(error);
  }
}
