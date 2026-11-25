import { NextResponse } from "next/server";
import { UserFormSchema, RoleFormSchema } from "@/lib/validations";
import { userService, roleService } from "@/services/database.service";
import { jsonError, requireAuth } from "@/lib/api-helpers";

export async function GET(request: Request) {
  try {
    const auth = await requireAuth(request);
    if (!auth.ok) return auth.response;
    // Endpoint returns both users and roles; require read access to both.
    if (!auth.effectivePerms.has("USER_VIEW") || !auth.effectivePerms.has("ROLE_VIEW")) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const query = searchParams.get("query");
    const roleId = searchParams.get("roleId");
    const status = searchParams.get("status");

    const filters = {
      search: query ?? undefined,
      roleId: roleId || undefined,
      status: status || undefined,
    };

    const usersResult = await userService.getAll(filters);
    const rolesResult = await roleService.getAll({
      search: undefined,
    });
    
    return NextResponse.json({
      success: true,
      users: usersResult,
      roles: rolesResult,
    });
  } catch (error: any) {
    console.error("UserRole GET error:", error);
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuth(request);
    if (!auth.ok) return auth.response;

    const body = await request.json();
    const type = body.type;
    
    if (type === "user") {
      if (!auth.effectivePerms.has("USER_CREATE")) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
      const result = UserFormSchema.safeParse(body);
      if (!result.success) {
        return NextResponse.json(
          { error: result.error.issues.map(e => e.message).join(", ") },
          { status: 400 }
        );
      }
      if (!body.password || typeof body.password !== "string") {
        return NextResponse.json({ error: "Password is required" }, { status: 400 });
      }
      await userService.create(result.data, body.password, auth.actorUserId);
    } else if (type === "role") {
      if (!auth.effectivePerms.has("ROLE_CREATE")) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
      const result = RoleFormSchema.safeParse(body);
      if (!result.success) {
        return NextResponse.json(
          { error: result.error.issues.map(e => e.message).join(", ") },
          { status: 400 }
        );
      }
      await roleService.create(result.data, auth.actorUserId);
    } else {
      return NextResponse.json(
        { error: "Invalid type. Must be 'user' or 'role'" },
        { status: 400 }
      );
    }
    
    return NextResponse.json({
      success: true,
      message: `${type} created successfully`,
    });
  } catch (error: any) {
    console.error("UserRole POST error:", error);
    return jsonError(error);
  }
}
