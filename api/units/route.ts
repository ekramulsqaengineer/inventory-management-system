import { NextResponse } from "next/server";
import { UnitFormSchema } from "@/lib/validations";
import { unitService } from "@/services/database.service";

export async function GET(request: Request) {
  try {
    const units = await unitService.getAll();
    return NextResponse.json({
      success: true,
      units,
    });
  } catch (error: any) {
    console.error("Units GET error:", error);
    return NextResponse.json(
      { error: error.message || "Internal server error" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    
    const result = UnitFormSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        { error: result.error.issues.map(e => e.message).join(", ") },
        { status: 400 }
      );
    }

    const unit = await unitService.create(result.data);
    
    return NextResponse.json({
      success: true,
      unit,
    });
  } catch (error: any) {
    console.error("Units POST error:", error);
    return NextResponse.json(
      { error: error.message || "Internal server error" },
      { status: 500 }
    );
  }
}