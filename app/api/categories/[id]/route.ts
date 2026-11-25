import { NextResponse } from "next/server";
import { CategoryFormSchema } from "@/lib/validations";
import { categoryService } from "@/services/database.service";
import { jsonError, parseId, requireAuthAndPermission } from "@/lib/api-helpers";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const record = await categoryService.getById(id);
    if (!record) {
      return NextResponse.json({ error: "Category not found" }, { status: 404 });
    }
    return NextResponse.json({ success: true, category: record });
  } catch (error: any) {
    console.error("Category GET by ID error:", error);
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
    const result = CategoryFormSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        { error: result.error.issues.map((e) => e.message).join(", ") },
        { status: 400 }
      );
    }

    const record = await categoryService.update(id, result.data, auth.actorUserId);
    if (!record) {
      return NextResponse.json({ error: "Category not found" }, { status: 404 });
    }
    return NextResponse.json({ success: true, category: record });
  } catch (error: any) {
    console.error("Category PUT error:", error);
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

    const deleted = await categoryService.delete(validId, auth.actorUserId);
    if (!deleted) {
      return NextResponse.json({ error: "Category not found" }, { status: 404 });
    }
    return NextResponse.json({ success: true, message: "Category deleted successfully" });
  } catch (error: any) {
    console.error("Category DELETE error:", error);
    return jsonError(error);
  }
}
