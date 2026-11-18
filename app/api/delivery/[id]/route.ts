import { NextResponse } from "next/server";
import { DeliveryOrderFormSchema } from "@/lib/validations";
import { deliveryService } from "@/services/database.service";
import { jsonError } from "@/lib/api-helpers";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
  try {
    const deliveryOrder = await deliveryService.getById(id);
    if (!deliveryOrder) {
      return NextResponse.json(
        { error: "Delivery Order not found" },
        { status: 404 }
      );
    }
    return NextResponse.json({
      success: true,
      deliveryOrder,
    });
  } catch (error: any) {
    console.error("Delivery Order GET error:", error);
    return jsonError(error);
  }
}

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
  try {
    const body = await request.json();
    
    const result = DeliveryOrderFormSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        { error: result.error.issues.map(e => e.message).join(", ") },
        { status: 400 }
      );
    }

    const deliveryOrder = await deliveryService.update(id, result.data, body.items || []);
    
    return NextResponse.json({
      success: true,
      deliveryOrder,
    });
  } catch (error: any) {
    console.error("Delivery Order PUT error:", error);
    return jsonError(error);
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
  try {
    const result = await deliveryService.delete(id);
    if (!result) {
      return NextResponse.json(
        { error: "Delivery Order not found" },
        { status: 404 }
      );
    }
    return NextResponse.json({
      success: true,
      message: "Delivery Order deleted successfully",
    });
  } catch (error: any) {
    console.error("Delivery Order DELETE error:", error);
    return jsonError(error);
  }
}