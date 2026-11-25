import { NextResponse } from "next/server";
import { ProductFormSchema, ProductSearchSchema } from "@/lib/validations";
import { productService } from "@/services/database.service";
import { jsonError, requireAuthAndPermission } from "@/lib/api-helpers";

export async function GET(request: Request) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;

    const { searchParams } = new URL(request.url);
    const query = searchParams.get("query");
    const categoryId = searchParams.get("categoryId");
    const brandId = searchParams.get("brandId");
    const unitId = searchParams.get("unitId");
    const minPrice = searchParams.get("minPrice");
    const maxPrice = searchParams.get("maxPrice");
    const isActive = searchParams.get("isActive");

    const filters = {
      search: query ?? undefined,
      categoryId: categoryId ? categoryId : undefined,
      brandId: brandId ? brandId : undefined,
      unitId: unitId ? unitId : undefined,
      minPrice: minPrice ? parseFloat(minPrice) : undefined,
      maxPrice: maxPrice ? parseFloat(maxPrice) : undefined,
      isActive: isActive ? isActive === "true" : undefined,
    };

    const validationResult = ProductSearchSchema.safeParse(filters);
    if (!validationResult.success) {
      return NextResponse.json(
        { error: validationResult.error.issues.map(e => e.message).join(", ") },
        { status: 400 }
      );
    }

    const products = await productService.getAll(filters);
    return NextResponse.json({
      success: true,
      products,
    });
  } catch (error: any) {
    console.error("Products GET error:", error);
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;

    const body = await request.json();
    
    const result = ProductFormSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        { error: result.error.issues.map(e => e.message).join(", ") },
        { status: 400 }
      );
    }

    const product = await productService.create(result.data, auth.actorUserId);
    
    return NextResponse.json({
      success: true,
      product,
    });
  } catch (error: any) {
    console.error("Products POST error:", error);
    return jsonError(error);
  }
}