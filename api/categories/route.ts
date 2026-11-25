import { NextResponse } from "next/server";
import { CategoryFormSchema } from "@/lib/validations";
import { categoryService } from "@/services/database.service";
import { jsonError, requireAuthAndPermission } from "@/lib/api-helpers";

export async function GET(request: Request) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;
    const categories = await categoryService.getAll();
    return NextResponse.json({ success: true, categories });
  } catch (error: any) {
    console.error("Categories GET error:", error);
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;
    const body = await request.json();
    const result = CategoryFormSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        { error: result.error.issues.map(e => e.message).join(", ") },
        { status: 400 }
      );
    }
    const category = await categoryService.create(result.data, auth.actorUserId);
    return NextResponse.json({ success: true, category });
  } catch (error: any) {
    console.error("Categories POST error:", error);
    return jsonError(error);
  }
}
