import { NextResponse } from "next/server";
import { StockTransferFormSchema, StockTransferItemFormSchema } from "@/lib/validations";
import { stockTransferService } from "@/services/database.service";
import { jsonError, requireAuthAndPermission } from "@/lib/api-helpers";

export async function GET(request: Request) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;

    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");
    const sourceWarehouseId = searchParams.get("sourceWarehouseId");
    const destinationWarehouseId = searchParams.get("destinationWarehouseId");

    const filters = {
      status: status || undefined,
      sourceWarehouseId: sourceWarehouseId || undefined,
      destinationWarehouseId: destinationWarehouseId || undefined,
    };

    const transfers = await stockTransferService.getAll(filters);
    return NextResponse.json({
      success: true,
      transfers,
    });
  } catch (error: any) {
    console.error("Stock Transfers GET error:", error);
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;

    const body = await request.json();

    if (body?.status && !["Draft", "Pending"].includes(String(body.status))) {
      return NextResponse.json(
        { error: "Client-supplied lifecycle status is not allowed. Transfers are created as Draft or Pending only." },
        { status: 400 }
      );
    }

    const result = StockTransferFormSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        { error: result.error.issues.map(e => e.message).join(", ") },
        { status: 400 }
      );
    }

    // Extract items from body
    const items: any[] = [];
    if (body.items && Array.isArray(body.items)) {
      for (const item of body.items) {
        const itemResult = StockTransferItemFormSchema.safeParse(item);
        if (itemResult.success) {
          items.push(itemResult.data);
        }
      }
    }

    const transfer = await stockTransferService.create(result.data, items, auth.actorUserId);

    return NextResponse.json({
      success: true,
      transfer,
    });
  } catch (error: any) {
    console.error("Stock Transfers POST error:", error);
    return jsonError(error);
  }
}
