import { NextResponse } from "next/server";
import { BarcodeQRFormSchema } from "@/lib/validations";
import { barcodeQrService } from "@/services/database.service";
import { jsonError } from "@/lib/api-helpers";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
  try {
    const item = await barcodeQrService.getById(id);
    if (!item) {
      return NextResponse.json(
        { error: "Barcode/QR item not found" },
        { status: 404 }
      );
    }
    return NextResponse.json({
      success: true,
      item,
    });
  } catch (error: any) {
    console.error("Barcode/QR GET error:", error);
    return jsonError(error);
  }
}

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
  try {
    const body = await request.json();
    
    const result = BarcodeQRFormSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        { error: result.error.issues.map(e => e.message).join(", ") },
        { status: 400 }
      );
    }

    const item = await barcodeQrService.update(id, result.data);
    
    return NextResponse.json({
      success: true,
      item,
    });
  } catch (error: any) {
    console.error("Barcode/QR PUT error:", error);
    return jsonError(error);
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
  try {
    const result = await barcodeQrService.delete(id);
    if (!result) {
      return NextResponse.json(
        { error: "Barcode/QR item not found" },
        { status: 404 }
      );
    }
    return NextResponse.json({
      success: true,
      message: "Barcode/QR item deleted successfully",
    });
  } catch (error: any) {
    console.error("Barcode/QR DELETE error:", error);
    return jsonError(error);
  }
}