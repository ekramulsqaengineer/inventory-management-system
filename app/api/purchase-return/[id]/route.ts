import { NextResponse } from "next/server";
import { PurchaseReturnFormSchema } from "@/lib/validations";
import { purchaseReturnService } from "@/services/database.service";
import { jsonError } from "@/lib/api-helpers";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
  try {
    const purchaseReturn = await purchaseReturnService.getById(id);
    if (!purchaseReturn) {
      return NextResponse.json(
        { error: "Purchase Return not found" },
        { status: 404 }
      );
    }
    return NextResponse.json({
      success: true,
      purchaseReturn,
    });
  } catch (error: any) {
    console.error("Purchase Return GET error:", error);
    return jsonError(error);
  }
}

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
  try {
    const body = await request.json();
    
    const result = PurchaseReturnFormSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        { error: result.error.issues.map(e => e.message).join(", ") },
        { status: 400 }
      );
    }

    const purchaseReturn = await purchaseReturnService.update(id, result.data, body.items || []);
    
    return NextResponse.json({
      success: true,
      purchaseReturn,
    });
  } catch (error: any) {
    console.error("Purchase Return PUT error:", error);
    return jsonError(error);
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
  try {
    const result = await purchaseReturnService.delete(id);
    if (!result) {
      return NextResponse.json(
        { error: "Purchase Return not found" },
        { status: 404 }
      );
    }
    return NextResponse.json({
      success: true,
      message: "Purchase Return deleted successfully",
    });
  } catch (error: any) {
    console.error("Purchase Return DELETE error:", error);
    return jsonError(error);
  }
}