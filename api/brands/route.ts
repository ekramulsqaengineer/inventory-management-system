import { NextResponse } from "next/server";
import { BrandFormSchema } from "@/lib/validations";
import { brandService } from "@/services/database.service";

export async function GET(request: Request) {
  try {
    const brands = await brandService.getAll();
    return NextResponse.json({
      success: true,
      brands,
    });
  } catch (error: any) {
    console.error("Brands GET error:", error);
    return NextResponse.json(
      { error: error.message || "Internal server error" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    
    const result = BrandFormSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        { error: result.error.issues.map(e => e.message).join(", ") },
        { status: 400 }
      );
    }

    const brand = await brandService.create(result.data);
    
    return NextResponse.json({
      success: true,
      brand,
    });
  } catch (error: any) {
    console.error("Brands POST error:", error);
    return NextResponse.json(
      { error: error.message || "Internal server error" },
      { status: 500 }
    );
  }
}