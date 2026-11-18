import { NextResponse } from "next/server";
import { CustomerFormSchema } from "@/lib/validations";
import { customerService } from "@/services/database.service";

export async function GET(request: Request) {
  try {
    const customers = await customerService.getAll();
    return NextResponse.json({
      success: true,
      customers,
    });
  } catch (error: any) {
    console.error("Customers GET error:", error);
    return NextResponse.json(
      { error: error.message || "Internal server error" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    
    const result = CustomerFormSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        { error: result.error.errors.map(e => e.message).join(", ") },
        { status: 400 }
      );
    }

    const customer = await customerService.create(result.data);
    
    return NextResponse.json({
      success: true,
      customer,
    });
  } catch (error: any) {
    console.error("Customers POST error:", error);
    return NextResponse.json(
      { error: error.message || "Internal server error" },
      { status: 500 }
    );
  }
}