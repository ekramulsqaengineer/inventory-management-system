import { NextResponse } from "next/server";
import { CompanySettingsSchema } from "@/lib/validations";
import { jsonError, requireAuthAndPermission } from "@/lib/api-helpers";

export async function GET(request: Request) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;
    // In a real app, would fetch actual company settings from DB
    const defaultSettings = {
      companyName: "Inventory Management System",
      taxRate: 0,
      currency: "USD",
      timezone: "UTC",
    };
    return NextResponse.json({ success: true, settings: defaultSettings });
  } catch (error: any) {
    console.error("Settings GET error:", error);
    return jsonError(error);
  }
}

export async function PUT(request: Request) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;
    const body = await request.json();
    const result = CompanySettingsSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        { error: result.error.issues.map(e => e.message).join(", ") },
        { status: 400 }
      );
    }
    // Legacy endpoint does not persist settings; do not claim success without transactional audit.
    return NextResponse.json(
      { error: "Settings update is not implemented in this legacy endpoint. No changes were made." },
      { status: 501 }
    );
  } catch (error: any) {
    console.error("Settings PUT error:", error);
    return jsonError(error);
  }
}
