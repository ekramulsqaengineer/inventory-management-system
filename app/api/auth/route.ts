import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { LoginSchema, RegisterSchema, ChangePasswordSchema, ForgotPasswordSchema } from "@/lib/validations";
import { authService } from "@/services/database.service";
import { jsonError } from "@/lib/api-helpers";
import { Role } from "@/lib/types";
import {
  SESSION_COOKIE,
  SESSION_TTL_SECONDS,
  createSessionToken,
  verifySessionToken,
  isAdminRole,
} from "@/lib/session";

function buildSessionCookie(token: string) {
  const secure = process.env.NODE_ENV === "production";
  return {
    name: SESSION_COOKIE,
    value: token,
    httpOnly: true,
    sameSite: "lax" as const,
    secure,
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  };
}

async function getSession() {
  const cookieStore = await cookies();
  return verifySessionToken(cookieStore.get(SESSION_COOKIE)?.value);
}

export async function POST(request: Request) {
  try {
    const body = await request.json();

    // Handle different action types
    const action = body.action;

    if (action === "login") {
      const result = LoginSchema.safeParse(body);
      if (!result.success) {
        return NextResponse.json(
          { error: result.error.issues[0].message },
          { status: 400 }
        );
      }

      const { email, password } = result.data;
      let user;
      try {
        user = await authService.login(email, password);
      } catch (error: any) {
        const deactivated = error?.message === "Account is deactivated";
        return NextResponse.json(
          { error: deactivated ? "This account has been deactivated." : "Invalid email or password" },
          { status: deactivated ? 403 : 401 }
        );
      }

      const token = createSessionToken(user);
      const response = NextResponse.json({
        success: true,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
        },
      });
      response.cookies.set(buildSessionCookie(token));
      return response;
    }

    if (action === "logout") {
      const response = NextResponse.json({ success: true, message: "Signed out" });
      const cookieStore = await cookies();
      // Clear the cookie both via API and via the response header for belt and braces
      response.cookies.set({
        name: SESSION_COOKIE,
        value: "",
        httpOnly: true,
        sameSite: "lax" as const,
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 0,
        expires: new Date(0),
      });
      cookieStore.delete(SESSION_COOKIE);
      return response;
    }

    if (action === "register") {
      // Registration creates privileged users — admin only.
      const session = await getSession();
      if (!session || !isAdminRole(session.role)) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }

      const result = RegisterSchema.safeParse(body);
      if (!result.success) {
        return NextResponse.json(
          { error: result.error.issues.map(e => e.message).join(", ") },
          { status: 400 }
        );
      }

      const { name, email, password, role } = result.data;
      const newUser = await authService.register(name, email, password, role as Role);

      return NextResponse.json({
        success: true,
        user: {
          id: newUser.id,
          name: newUser.name,
          email: newUser.email,
          role: newUser.role,
        },
      });
    }

    if (action === "change-password") {
      const session = await getSession();
      if (!session) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
      // Users can only change their own password unless they are an admin.
      if (session.sub !== body.userId && !isAdminRole(session.role)) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }

      const result = ChangePasswordSchema.safeParse(body);
      if (!result.success) {
        return NextResponse.json(
          { error: result.error.issues.map(e => e.message).join(", ") },
          { status: 400 }
        );
      }

      const { currentPassword, newPassword } = result.data;
      const success = await authService.changePassword(
        body.userId as string,
        currentPassword,
        newPassword
      );

      return NextResponse.json({
        success,
        message: success ? "Password changed successfully" : "Failed to change password",
      });
    }

    if (action === "forgot-password") {
      const result = ForgotPasswordSchema.safeParse(body);
      if (!result.success) {
        return NextResponse.json(
          { error: result.error.issues[0].message },
          { status: 400 }
        );
      }

      const { email } = result.data;
      // In a real app, send reset password email
      return NextResponse.json({
        success: true,
        message: "Password reset instructions sent to your email",
      });
    }

    return NextResponse.json(
      { error: "Invalid action" },
      { status: 400 }
    );
  } catch (error: any) {
    console.error("Auth error:", error);
    return jsonError(error);
  }
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const action = searchParams.get("action");

    if (action === "profile") {
      const session = await getSession();
      if (!session) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
      const userId = searchParams.get("userId");
      if (!userId) {
        return NextResponse.json(
          { error: "User ID required" },
          { status: 400 }
        );
      }
      // Profiles are visible to their owner and to admins only
      if (userId !== session.sub && !isAdminRole(session.role)) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }

      const user = await authService.getProfile(userId);
      return NextResponse.json({
        success: true,
        user,
      });
    }

    return NextResponse.json(
      { error: "Invalid action" },
      { status: 400 }
    );
  } catch (error: any) {
    console.error("Auth GET error:", error);
    return jsonError(error);
  }
}
