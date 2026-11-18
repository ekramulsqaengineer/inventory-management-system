import { NextResponse } from "next/server";
import { SalesReturnFormSchema } from "@/lib/validations";
import { salesReturnService } from "@/services/database.service";
import { jsonError } from "@/lib/api-helpers";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
  try {
    const salesReturn = await salesReturnService.getById(id);
    if (!salesReturn) {
      return NextResponse.json(
        { error: "Sales Return not found" },
        { status: 404 }
      );
    }
    return NextResponse.json({
      success: true,
      salesReturn,
    });
  } catch (error: any) {
    console.error("Sales Return GET error:", error);
    return jsonError(error);
  }
}

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
  try {
    const body = await request.json();
    
    const result = SalesReturnFormSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        { error: result.error.issues.map(e => e.message).join(", ") },
        { status: 400 }
      );
    }

    const salesReturn = await salesReturnService.update(id, result.data, body.items || []);
    
    return NextResponse.json({
      success: true,
      salesReturn,
    });
  } catch (error: any) {
    console.error("Sales Return PUT error:", error);
    return jsonError(error);
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
  try {
    const result = await salesReturnService.delete(id);
    if (!result) {
      return NextResponse.json(
        { error: "Sales Return not found" },
        { status: 404 }
      );
    }
    return NextResponse.json({
      success: true,
      message: "Sales Return deleted successfully",
    });
  } catch (error: any) {
    console.error("Sales Return DELETE error:", error);
    return jsonError(error);
  }
}