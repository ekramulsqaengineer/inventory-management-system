import { NextResponse } from "next/server";
import { 
  PurchaseReturnFormSchema, PurchaseReturnSearchSchema 
} from "@/lib/validations";
import { purchaseReturnService } from "@/services/database.service";
import { jsonError } from "@/lib/api-helpers";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const query = searchParams.get("query");
    const supplierId = searchParams.get("supplierId");
    const status = searchParams.get("status");

    const filters = {
      search: query ?? undefined,
      supplierId: supplierId || undefined,
      status: status || undefined,
    };

    const validationResult = PurchaseReturnSearchSchema.safeParse(filters);
    if (!validationResult.success) {
      return NextResponse.json(
        { error: validationResult.error.issues.map(e => e.message).join(", ") },
        { status: 400 }
      );
    }

    const returns = await purchaseReturnService.getAll(filters);
    return NextResponse.json({
      success: true,
      returns,
    });
  } catch (error: any) {
    console.error("Purchase Returns GET error:", error);
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    
    const result = PurchaseReturnFormSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        { error: result.error.issues.map(e => e.message).join(", ") },
        { status: 400 }
      );
    }

    const purchaseReturn = await purchaseReturnService.create(result.data, body.items || []);
    
    return NextResponse.json({
      success: true,
      purchaseReturn,
    });
  } catch (error: any) {
    console.error("Purchase Returns POST error:", error);
    return jsonError(error);
  }
}