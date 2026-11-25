import { NextResponse } from "next/server";
import { UserProfileSchema } from "@/lib/validations";
import { authService } from "@/services/database.service";
import { jsonError, requireAuth, requireAuthAndPermission } from "@/lib/api-helpers";

export async function GET(request: Request) {
  try {
    const auth = await requireAuth(request);
    if (!auth.ok) return auth.response;

    const { searchParams } = new URL(request.url);
    const userId = searchParams.get("userId");

    if (!userId) {
      return NextResponse.json(
        { error: "User ID required" },
        { status: 400 }
      );
    }

    // Allow users to view their own profile with USER_PROFILE_VIEW, or others with USER_VIEW.
    const isSelf = auth.actorUserId === userId;
    const canView =
      (isSelf && auth.effectivePerms.has("USER_PROFILE_VIEW")) ||
      auth.effectivePerms.has("USER_VIEW");
    if (!canView) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const user = await authService.getProfile(userId);
    return NextResponse.json({
      success: true,
      user,
    });
  } catch (error: any) {
    console.error("User profile GET error:", error);
    return jsonError(error);
  }
}

export async function PUT(request: Request) {
  try {
    // Mutation route: require authenticated actor (profile edits must be self-authorized or admin-authorized).
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;

    const body = await request.json();

    const result = UserProfileSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        { error: result.error.issues.map(e => e.message).join(", ") },
        { status: 400 }
      );
    }

    // Profile persistence is not implemented in the service layer for this endpoint.
    // Return 501 rather than pretending a mutation succeeded without transactional audit logging.
    return NextResponse.json(
      { error: "User profile update is not implemented. No changes were made." },
      { status: 501 }
    );
  } catch (error: any) {
    console.error("User profile PUT error:", error);
    return jsonError(error);
  }
}
