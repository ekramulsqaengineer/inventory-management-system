import { NextResponse } from "next/server";
import { UnitFormSchema } from "@/lib/validations";
import { unitService } from "@/services/database.service";
import { jsonError, requireAuthAndPermission } from "@/lib/api-helpers";

export async function GET(request: Request) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;
    const units = await unitService.getAll();
    return NextResponse.json({ success: true, units });
  } catch (error: any) {
    console.error("Units GET error:", error);
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;
    const body = await request.json();
    const result = UnitFormSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        { error: result.error.issues.map(e => e.message).join(", ") },
        { status: 400 }
      );
    }
    const unit = await unitService.create(result.data, auth.actorUserId);
    return NextResponse.json({ success: true, unit });
  } catch (error: any) {
    console.error("Units POST error:", error);
    return jsonError(error);
  }
}
