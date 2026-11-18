import { NextResponse } from "next/server";
import { CategoryFormSchema } from "@/lib/validations";
import { categoryService } from "@/services/database.service";

export async function GET(request: Request) {
  try {
    const categories = await categoryService.getAll();
    return NextResponse.json({
      success: true,
      categories,
    });
  } catch (error: any) {
    console.error("Categories GET error:", error);
    return NextResponse.json(
      { error: error.message || "Internal server error" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    
    const result = CategoryFormSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        { error: result.error.issues.map(e => e.message).join(", ") },
        { status: 400 }
      );
    }

    const category = await categoryService.create(result.data);
    
    return NextResponse.json({
      success: true,
      category,
    });
  } catch (error: any) {
    console.error("Categories POST error:", error);
    return NextResponse.json(
      { error: error.message || "Internal server error" },
      { status: 500 }
    );
  }
}