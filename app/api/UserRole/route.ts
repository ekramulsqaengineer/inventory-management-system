import { NextResponse } from "next/server";
import { 
  UserFormSchema, UserSearchSchema, 
  RoleFormSchema, RoleSearchSchema 
} from "@/lib/validations";
import { userService, roleService } from "@/services/database.service";
import { jsonError } from "@/lib/api-helpers";

export async function GET(request: Request) {
  try {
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
    const body = await request.json();
    const { type, ...rest } = body;
    
    let result;
    if (type === "user") {
      result = UserFormSchema.safeParse(rest);
      if (!result.success) {
        return NextResponse.json(
          { error: result.error.issues.map(e => e.message).join(", ") },
          { status: 400 }
        );
      }
      await userService.create(result.data, body.password);
    } else if (type === "role") {
      result = RoleFormSchema.safeParse(rest);
      if (!result.success) {
        return NextResponse.json(
          { error: result.error.issues.map(e => e.message).join(", ") },
          { status: 400 }
        );
      }
      await roleService.create(result.data);
    } else {
      return NextResponse.json(
        { error: "Invalid type specified" },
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