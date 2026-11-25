import { NextResponse } from "next/server";
import { 
  BatchExpiryFormSchema, BatchExpirySearchSchema 
} from "@/lib/validations";
import { batchExpiryService } from "@/services/database.service";
import { jsonError, requireAuthAndPermission } from "@/lib/api-helpers";

export async function GET(request: Request) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;

    const { searchParams } = new URL(request.url);
    const query = searchParams.get("query");
    const productId = searchParams.get("productId");
    const warehouseId = searchParams.get("warehouseId");
    const status = searchParams.get("status"); // "active", "expired", "alert"

    const filters = {
      search: query ?? undefined,
      productId: productId || undefined,
      warehouseId: warehouseId || undefined,
      status: status || undefined,
    };

    const validationResult = BatchExpirySearchSchema.safeParse(filters);
    if (!validationResult.success) {
      return NextResponse.json(
        { error: validationResult.error.issues.map(e => e.message).join(", ") },
        { status: 400 }
      );
    }

    const items = await batchExpiryService.getAll(filters);
    return NextResponse.json({
      success: true,
      items,
    });
  } catch (error: any) {
    console.error("Batch/Expiry GET error:", error);
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;

    const body = await request.json();
    
    const result = BatchExpiryFormSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        { error: result.error.issues.map(e => e.message).join(", ") },
        { status: 400 }
      );
    }

    const item = await batchExpiryService.create(result.data, auth.actorUserId);
    
    return NextResponse.json({
      success: true,
      item,
    });
  } catch (error: any) {
    console.error("Batch/Expiry POST error:", error);
    return jsonError(error);
  }
}
