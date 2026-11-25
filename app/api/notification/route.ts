import { NextResponse } from "next/server";
import { 
  NotificationFormSchema, NotificationSearchSchema 
} from "@/lib/validations";
import { notificationService } from "@/services/database.service";
import { jsonError, requireAuthAndPermission } from "@/lib/api-helpers";

export async function GET(request: Request) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;

    const { searchParams } = new URL(request.url);
    const query = searchParams.get("query");
    const type = searchParams.get("type");
    const status = searchParams.get("status"); // "read", "unread"

    const filters = {
      search: query ?? undefined,
      type: type || undefined,
      status: status || undefined,
    };

    const validationResult = NotificationSearchSchema.safeParse(filters);
    if (!validationResult.success) {
      return NextResponse.json(
        { error: validationResult.error.issues.map(e => e.message).join(", ") },
        { status: 400 }
      );
    }

    const notifications = await notificationService.getAll(filters);
    return NextResponse.json({
      success: true,
      notifications,
    });
  } catch (error: any) {
    console.error("Notifications GET error:", error);
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;

    const body = await request.json();
    
    const result = NotificationFormSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        { error: result.error.issues.map(e => e.message).join(", ") },
        { status: 400 }
      );
    }

    const notification = await notificationService.create(result.data, auth.actorUserId);
    
    return NextResponse.json({
      success: true,
      notification,
    });
  } catch (error: any) {
    console.error("Notifications POST error:", error);
    return jsonError(error);
  }
}
