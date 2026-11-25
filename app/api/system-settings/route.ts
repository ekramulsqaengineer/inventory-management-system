import { NextResponse } from "next/server";
import { 
  SystemSettingsFormSchema, SystemSettingsSearchSchema 
} from "@/lib/validations";
import { systemSettingsService } from "@/services/database.service";
import { jsonError, requireAuthAndPermission } from "@/lib/api-helpers";

export async function GET(request: Request) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;

    const { searchParams } = new URL(request.url);
    const key = searchParams.get("key");

    const filters = {
      key: key || undefined,
    };

    const validationResult = SystemSettingsSearchSchema.safeParse(filters);
    if (!validationResult.success) {
      return NextResponse.json(
        { error: validationResult.error.issues.map(e => e.message).join(", ") },
        { status: 400 }
      );
    }

    const settings = await systemSettingsService.getAll(filters);
    return NextResponse.json({
      success: true,
      settings,
    });
  } catch (error: any) {
    console.error("System Settings GET error:", error);
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;

    const body = await request.json();
    
    const result = SystemSettingsFormSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        { error: result.error.issues.map(e => e.message).join(", ") },
        { status: 400 }
      );
    }

    const settings = await systemSettingsService.create(result.data, auth.actorUserId);
    
    return NextResponse.json({
      success: true,
      settings,
    });
  } catch (error: any) {
    console.error("System Settings POST error:", error);
    return jsonError(error);
  }
}