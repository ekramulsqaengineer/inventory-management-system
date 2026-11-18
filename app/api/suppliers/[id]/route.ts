import { NextResponse } from "next/server";
import { SupplierFormSchema } from "@/lib/validations";
import { supplierService } from "@/services/database.service";
import { jsonError, parseId } from "@/lib/api-helpers";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const record = await supplierService.getById(id);
    if (!record) {
      return NextResponse.json({ error: "Supplier not found" }, { status: 404 });
    }
    return NextResponse.json({ success: true, supplier: record });
  } catch (error: any) {
    console.error("Supplier GET by ID error:", error);
    return jsonError(error);
  }
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const result = SupplierFormSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        { error: result.error.issues.map((e) => e.message).join(", ") },
        { status: 400 }
      );
    }

    const record = await supplierService.update(id, result.data);
    if (!record) {
      return NextResponse.json({ error: "Supplier not found" }, { status: 404 });
    }
    return NextResponse.json({ success: true, supplier: record });
  } catch (error: any) {
    console.error("Supplier PUT error:", error);
    return jsonError(error);
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const validId = parseId(id);
    if (!validId) {
      return NextResponse.json({ error: "Invalid id" }, { status: 400 });
    }

    const deleted = await supplierService.delete(validId);
    if (!deleted) {
      return NextResponse.json({ error: "Supplier not found" }, { status: 404 });
    }
    return NextResponse.json({ success: true, message: "Supplier deleted successfully" });
  } catch (error: any) {
    console.error("Supplier DELETE error:", error);
    return jsonError(error);
  }
}
