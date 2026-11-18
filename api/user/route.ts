import { NextResponse } from "next/server";
import { UserProfileSchema } from "@/lib/validations";
import { authService } from "@/services/database.service";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get("userId");
    
    if (!userId) {
      return NextResponse.json(
        { error: "User ID required" },
        { status: 400 }
      );
    }
    
    const user = await authService.getProfile(userId);
    return NextResponse.json({
      success: true,
      user,
    });
  } catch (error: any) {
    console.error("User profile GET error:", error);
    return NextResponse.json(
      { error: error.message || "Internal server error" },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  try {
    const body = await request.json();
    
    const result = UserProfileSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        { error: result.error.errors.map(e => e.message).join(", ") },
        { status: 400 }
      );
    }
    
    // In a real app, would update the user profile
    return NextResponse.json({
      success: true,
      message: "Profile updated successfully",
      user: result.data,
    });
  } catch (error: any) {
    console.error("User profile PUT error:", error);
    return NextResponse.json(
      { error: error.message || "Internal server error" },
      { status: 500 }
    );
  }
}