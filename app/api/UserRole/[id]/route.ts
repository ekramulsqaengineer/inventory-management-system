import { NextResponse } from "next/server";
import { UserFormSchema, RoleFormSchema } from "@/lib/validations";
import { userService, roleService } from "@/services/database.service";
import { jsonError, parseId, requireAuth } from "@/lib/api-helpers";

const UserUpdateSchema = UserFormSchema.partial();
const RoleUpdateSchema = RoleFormSchema.partial();

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireAuth(request);
    if (!auth.ok) return auth.response;

    const { id } = await params;
    const body = await request.json();
    const type = body.type;

    if (type === "user") {
      if (!auth.effectivePerms.has("USER_EDIT")) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
      const result = UserUpdateSchema.safeParse(body);
      if (!result.success) {
        return NextResponse.json(
          { error: result.error.issues.map((e) => e.message).join(", ") },
          { status: 400 }
        );
      }
      const user = await userService.update(id, result.data, auth.actorUserId);
      if (!user) {
        return NextResponse.json({ error: "User not found" }, { status: 404 });
      }
      return NextResponse.json({ success: true, user });
    }

    if (type === "role") {
      if (!auth.effectivePerms.has("ROLE_EDIT")) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
      const result = RoleUpdateSchema.safeParse(body);
      if (!result.success) {
        return NextResponse.json(
          { error: result.error.issues.map((e) => e.message).join(", ") },
          { status: 400 }
        );
      }
      const role = await roleService.update(id, result.data, auth.actorUserId);
      if (!role) {
        return NextResponse.json({ error: "Role not found" }, { status: 404 });
      }
      return NextResponse.json({ success: true, role });
    }

    return NextResponse.json(
      { error: "Invalid type. Must be 'user' or 'role'" },
      { status: 400 }
    );
  } catch (error: any) {
    console.error("UserRole PUT error:", error);
    return jsonError(error);
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireAuth(request);
    if (!auth.ok) return auth.response;

    const { id } = await params;
    const body = await request.json();
    const type = body.type;

    const validId = parseId(id);
    if (!validId) {
      return NextResponse.json({ error: "Invalid id" }, { status: 400 });
    }

    if (type === "user") {
      if (!auth.effectivePerms.has("USER_DELETE")) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
      const deleted = await userService.delete(validId, auth.actorUserId);
      if (!deleted) {
        return NextResponse.json({ error: "User not found" }, { status: 404 });
      }
      return NextResponse.json({ success: true, message: "User deactivated" });
    }

    if (type === "role") {
      if (!auth.effectivePerms.has("ROLE_DELETE")) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
      const deleted = await roleService.delete(validId, auth.actorUserId);
      if (!deleted) {
        return NextResponse.json({ error: "Role not found" }, { status: 404 });
      }
      return NextResponse.json({ success: true, message: "Role deleted" });
    }

    return NextResponse.json(
      { error: "Invalid type. Must be 'user' or 'role'" },
      { status: 400 }
    );
  } catch (error: any) {
    console.error("UserRole DELETE error:", error);
    return jsonError(error);
  }
}
