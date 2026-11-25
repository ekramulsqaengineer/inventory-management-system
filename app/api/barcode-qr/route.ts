import { NextResponse } from "next/server";
import { 
  BarcodeQRFormSchema, BarcodeQRSearchSchema 
} from "@/lib/validations";
import { barcodeQrService } from "@/services/database.service";
import { jsonError, requireAuthAndPermission } from "@/lib/api-helpers";

export async function GET(request: Request) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;

    const { searchParams } = new URL(request.url);
    const query = searchParams.get("query");
    const productId = searchParams.get("productId");
    const type = searchParams.get("type"); // "barcode" or "qr"

    const filters = {
      search: query ?? undefined,
      productId: productId || undefined,
      type: type || undefined,
    };

    const validationResult = BarcodeQRSearchSchema.safeParse(filters);
    if (!validationResult.success) {
      return NextResponse.json(
        { error: validationResult.error.issues.map(e => e.message).join(", ") },
        { status: 400 }
      );
    }

    const items = await barcodeQrService.getAll(filters);
    return NextResponse.json({
      success: true,
      items,
    });
  } catch (error: any) {
    console.error("Barcode/QR GET error:", error);
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;

    const body = await request.json();
    
    const result = BarcodeQRFormSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        { error: result.error.issues.map(e => e.message).join(", ") },
        { status: 400 }
      );
    }

    const item = await barcodeQrService.create(result.data, auth.actorUserId);
    
    return NextResponse.json({
      success: true,
      item,
    });
  } catch (error: any) {
    console.error("Barcode/QR POST error:", error);
    return jsonError(error);
  }
}
