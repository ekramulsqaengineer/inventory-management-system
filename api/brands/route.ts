import { NextResponse } from "next/server";
import { BrandFormSchema } from "@/lib/validations";
import { brandService } from "@/services/database.service";
import { jsonError, requireAuthAndPermission } from "@/lib/api-helpers";

export async function GET(request: Request) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;
    const brands = await brandService.getAll();
    return NextResponse.json({ success: true, brands });
  } catch (error: any) {
    console.error("Brands GET error:", error);
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;
    const body = await request.json();
    const result = BrandFormSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        { error: result.error.issues.map(e => e.message).join(", ") },
        { status: 400 }
      );
    }
    const brand = await brandService.create(result.data, auth.actorUserId);
    return NextResponse.json({ success: true, brand });
  } catch (error: any) {
    console.error("Brands POST error:", error);
    return jsonError(error);
  }
}
