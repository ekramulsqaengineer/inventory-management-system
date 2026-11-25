import { NextResponse } from "next/server";
import { 
  AuditLogFormSchema, AuditLogSearchSchema 
} from "@/lib/validations";
import { auditLogService } from "@/services/database.service";
import { jsonError, requireAuthAndPermission } from "@/lib/api-helpers";

/**
 * NOTE: Generic audit-log write endpoint retained for compatibility/admin tooling.
 * Normal domain mutations must write audit records in the same DB transaction as the
 * business mutation (not via this endpoint). This endpoint is authenticated,
 * permission-restricted, and always binds actor identity to the server session.
 */

export async function GET(request: Request) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;

    const { searchParams } = new URL(request.url);
    const query = searchParams.get("query");
    const module = searchParams.get("module");
    const action = searchParams.get("action");

    const filters = {
      search: query ?? undefined,
      module: module || undefined,
      action: action || undefined,
    };

    const validationResult = AuditLogSearchSchema.safeParse(filters);
    if (!validationResult.success) {
      return NextResponse.json(
        { error: validationResult.error.issues.map(e => e.message).join(", ") },
        { status: 400 }
      );
    }

    const logs = await auditLogService.getAll(filters);
    return NextResponse.json({
      success: true,
      logs,
    });
  } catch (error: any) {
    console.error("Audit Log GET error:", error);
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;

    const body = await request.json();
    
    const result = AuditLogFormSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        { error: result.error.issues.map(e => e.message).join(", ") },
        { status: 400 }
      );
    }

    // Ignore client-supplied actor IDs; bind to authenticated session.
    const log = await auditLogService.create({ ...result.data, userId: auth.actorUserId }, auth.actorUserId);
    
    return NextResponse.json({
      success: true,
      log,
    });
  } catch (error: any) {
    console.error("Audit Log POST error:", error);
    return jsonError(error);
  }
}