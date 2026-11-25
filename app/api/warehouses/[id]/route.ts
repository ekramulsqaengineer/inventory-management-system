import { NextResponse } from "next/server";
import { WarehouseFormSchema } from "@/lib/validations";
import { warehouseService } from "@/services/database.service";
import { jsonError, parseId, requireAuthAndPermission } from "@/lib/api-helpers";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;

    const { id } = await params;
    const record = await warehouseService.getById(id);
    if (!record) {
      return NextResponse.json({ error: "Warehouse not found" }, { status: 404 });
    }
    return NextResponse.json({ success: true, warehouse: record });
  } catch (error: any) {
    console.error("Warehouse GET by ID error:", error);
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
    const body = await request.json();
    const result = WarehouseFormSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        { error: result.error.issues.map((e) => e.message).join(", ") },
        { status: 400 }
      );
    }

    const record = await warehouseService.update(id, result.data, auth.actorUserId);
    if (!record) {
      return NextResponse.json({ error: "Warehouse not found" }, { status: 404 });
    }
    return NextResponse.json({ success: true, warehouse: record });
  } catch (error: any) {
    console.error("Warehouse PUT error:", error);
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
      return NextResponse.json({ error: "Invalid id" }, { status: 400 });
    }

    const deleted = await warehouseService.delete(validId, auth.actorUserId);
    if (!deleted) {
      return NextResponse.json({ error: "Warehouse not found" }, { status: 404 });
    }
    return NextResponse.json({ success: true, message: "Warehouse deleted successfully" });
  } catch (error: any) {
    console.error("Warehouse DELETE error:", error);
    return jsonError(error);
  }
}
