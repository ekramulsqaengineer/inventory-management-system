import { NextResponse } from "next/server";
import { UserFormSchema, RoleFormSchema } from "@/lib/validations";
import { userService, roleService } from "@/services/database.service";
import { jsonError, parseId } from "@/lib/api-helpers";

const UserUpdateSchema = UserFormSchema.partial();
const RoleUpdateSchema = RoleFormSchema.partial();

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const type = body.type;

    if (type === "user") {
      const result = UserUpdateSchema.safeParse(body);
      if (!result.success) {
        return NextResponse.json(
          { error: result.error.issues.map((e) => e.message).join(", ") },
          { status: 400 }
        );
      }
      const user = await userService.update(id, result.data);
      if (!user) {
        return NextResponse.json({ error: "User not found" }, { status: 404 });
      }
      return NextResponse.json({ success: true, user });
    }

    if (type === "role") {
      const result = RoleUpdateSchema.safeParse(body);
      if (!result.success) {
        return NextResponse.json(
          { error: result.error.issues.map((e) => e.message).join(", ") },
          { status: 400 }
        );
      }
      const role = await roleService.update(id, result.data);
      if (!role) {
        return NextResponse.json({ error: "Role not found" }, { status: 404 });
      }
      return NextResponse.json({ success: true, role });
    }

    return NextResponse.json({ error: "Invalid type. Use 'user' or 'role'." }, { status: 400 });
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
    const { id } = await params;
    const validId = parseId(id);
    if (!validId) {
      return NextResponse.json({ error: "Invalid id" }, { status: 400 });
    }

    const { searchParams } = new URL(request.url);
    const type = searchParams.get("type");

    if (type === "user") {
      const deleted = await userService.delete(validId);
      if (!deleted) {
        return NextResponse.json({ error: "User not found" }, { status: 404 });
      }
      return NextResponse.json({ success: true, message: "User deactivated successfully" });
    }

    if (type === "role") {
      const deleted = await roleService.delete(validId);
      if (!deleted) {
        return NextResponse.json({ error: "Role not found" }, { status: 404 });
      }
      return NextResponse.json({ success: true, message: "Role deleted successfully" });
    }

    return NextResponse.json({ error: "Invalid type. Use 'user' or 'role'." }, { status: 400 });
  } catch (error: any) {
    console.error("UserRole DELETE error:", error);
    return jsonError(error);
  }
}
