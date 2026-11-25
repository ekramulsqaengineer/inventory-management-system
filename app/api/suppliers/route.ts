import { NextResponse } from "next/server";
import { SupplierFormSchema } from "@/lib/validations";
import { supplierService } from "@/services/database.service";
import { jsonError, requireAuthAndPermission } from "@/lib/api-helpers";

export async function GET(request: Request) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;

    const suppliers = await supplierService.getAll();
    return NextResponse.json({
      success: true,
      suppliers,
    });
  } catch (error: any) {
    console.error("Suppliers GET error:", error);
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;

    const body = await request.json();
    
    const result = SupplierFormSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        { error: result.error.issues.map(e => e.message).join(", ") },
        { status: 400 }
      );
    }

    const supplier = await supplierService.create(result.data, auth.actorUserId);
    
    return NextResponse.json({
      success: true,
      supplier,
    });
  } catch (error: any) {
    console.error("Suppliers POST error:", error);
    return jsonError(error);
  }
}