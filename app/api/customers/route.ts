import { NextResponse } from "next/server";
import { CustomerFormSchema } from "@/lib/validations";
import { customerService } from "@/services/database.service";
import { jsonError, requireAuthAndPermission } from "@/lib/api-helpers";

export async function GET(request: Request) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;

    const customers = await customerService.getAll();
    return NextResponse.json({
      success: true,
      customers,
    });
  } catch (error: any) {
    console.error("Customers GET error:", error);
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;

    const body = await request.json();
    
    const result = CustomerFormSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        { error: result.error.issues.map(e => e.message).join(", ") },
        { status: 400 }
      );
    }

    const customer = await customerService.create(result.data, auth.actorUserId);
    
    return NextResponse.json({
      success: true,
      customer,
    });
  } catch (error: any) {
    console.error("Customers POST error:", error);
    return jsonError(error);
  }
}