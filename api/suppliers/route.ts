import { NextResponse } from "next/server";
import { SupplierFormSchema } from "@/lib/validations";
import { supplierService } from "@/services/database.service";

export async function GET(request: Request) {
  try {
    const suppliers = await supplierService.getAll();
    return NextResponse.json({
      success: true,
      suppliers,
    });
  } catch (error: any) {
    console.error("Suppliers GET error:", error);
    return NextResponse.json(
      { error: error.message || "Internal server error" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    
    const result = SupplierFormSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        { error: result.error.errors.map(e => e.message).join(", ") },
        { status: 400 }
      );
    }

    const supplier = await supplierService.create(result.data);
    
    return NextResponse.json({
      success: true,
      supplier,
    });
  } catch (error: any) {
    console.error("Suppliers POST error:", error);
    return NextResponse.json(
      { error: error.message || "Internal server error" },
      { status: 500 }
    );
  }
}