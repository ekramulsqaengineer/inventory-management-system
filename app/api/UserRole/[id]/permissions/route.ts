import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, parseId, requireAuth } from "@/lib/api-helpers";
import { ALL_PERMISSIONS, resolveEffectivePermissions } from "@/lib/permissions";
import { authService, userPermissionOverrideService } from "@/services/database.service";

const OverrideItemSchema = z.object({
  permission: z.enum([...ALL_PERMISSIONS] as [string, ...string[]]),
  effect: z.enum(["INHERIT", "ALLOW", "DENY"]),
  reason: z.string().trim().max(500).optional().nullable(),
}).superRefine((value, ctx) => {
  const reason = typeof value.reason === "string" ? value.reason.trim() : "";
  if ((value.effect === "ALLOW" || value.effect === "DENY") && reason.length === 0) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["reason"],
      message: `Reason is required for ${value.effect} overrides.`,
    });
  }
});

const UpdateOverridesSchema = z.object({
  overrides: z.array(OverrideItemSchema).min(1),
});

async function assertSuperAdmin(request: Request) {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth;
  if (auth.session.role !== "SUPER_ADMIN") {
    return { ok: false as const, response: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  }
  return auth;
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await assertSuperAdmin(request);
    if (!auth.ok) return auth.response;

    const { id } = await params;
    const userId = parseId(id);
    if (!userId) {
      return NextResponse.json({ error: "Invalid user ID" }, { status: 400 });
    }

    const snapshot = await authService.getAuthorizationSnapshot(userId);
    if (!snapshot) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const effective = resolveEffectivePermissions({
      role: snapshot.role,
      rolePermissions: snapshot.rolePermissions,
      overrides: snapshot.overrides,
    });

    const overrideMap = new Map(snapshot.overrides.map((o) => [o.permission, o]));
    const permissions = ALL_PERMISSIONS.map((permission) => {
      const override = overrideMap.get(permission);
      const overrideEffect = override?.effect ?? "INHERIT";
      return {
        permission,
        effect: overrideEffect,
        reason: overrideEffect === "INHERIT" ? "" : (override?.reason ?? ""),
        effective: effective.has(permission),
        roleHasPermission: snapshot.rolePermissions.includes(permission),
      };
    });

    return NextResponse.json({
      userId,
      role: snapshot.role,
      permissionVersion: snapshot.permissionVersion,
      isActive: snapshot.isActive,
      overrides: snapshot.overrides,
      permissions,
      effectivePermissions: Array.from(effective),
    });
  } catch (error) {
    console.error("User permission overrides GET error:", error);
    return jsonError(error);
  }
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await assertSuperAdmin(request);
    if (!auth.ok) return auth.response;

    const { id } = await params;
    const userId = parseId(id);
    if (!userId) {
      return NextResponse.json({ error: "Invalid user ID" }, { status: 400 });
    }

    // Self-modification is prohibited.
    if (userId === auth.actorUserId) {
      return NextResponse.json(
        { error: "You cannot modify your own permission overrides." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = UpdateOverridesSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues.map((i) => i.message).join(", ") },
        { status: 400 }
      );
    }

    // Target existence is enforced in service transaction; this gives a clean 404.
    const existing = await authService.getSessionSecurityState(userId);
    if (!existing) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const bulk = await userPermissionOverrideService.setOverridesBulk({
      targetUserId: userId,
      overrides: parsed.data.overrides.map((item) => {
        const trimmedReason = typeof item.reason === "string" ? item.reason.trim() : "";
        return {
          permission: item.permission,
          effect: item.effect,
          reason: item.effect === "INHERIT" ? null : trimmedReason,
        };
      }),
      actorUserId: auth.actorUserId,
    });

    const snapshot = await authService.getAuthorizationSnapshot(userId);
    const effective = snapshot
      ? resolveEffectivePermissions({
          role: snapshot.role,
          rolePermissions: snapshot.rolePermissions,
          overrides: snapshot.overrides,
        })
      : new Set<string>();

    return NextResponse.json({
      success: true,
      userId,
      permissionVersion: snapshot?.permissionVersion ?? bulk.permissionVersion,
      changed: bulk.changed,
      overrides: snapshot?.overrides ?? [],
      effectivePermissions: Array.from(effective),
    });
  } catch (error) {
    console.error("User permission overrides PUT error:", error);
    return jsonError(error);
  }
}