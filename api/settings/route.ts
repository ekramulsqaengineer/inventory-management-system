import { NextResponse } from "next/server";
import { CompanySettingsSchema } from "@/lib/validations";
import { reportService } from "@/services/database.service";

export async function GET(request: Request) {
  try {
    const settings = await reportService.getKPIs();
    // In a real app, would fetch actual company settings from DB
    const defaultSettings: CompanySettingsFormValues = {
      companyName: "Inventory Management System",
      taxRate: 0,
      currency: "USD",
      timezone: "UTC",
    };
    
    return NextResponse.json({
      success: true,
      settings: defaultSettings,
    });
  } catch (error: any) {
    console.error("Settings GET error:", error);
    return NextResponse.json(
      { error: error.message || "Internal server error" },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  try {
    const body = await request.json();
    
    const result = CompanySettingsSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        { error: result.error.errors.map(e => e.message).join(", ") },
        { status: 400 }
      );
    }
    
    // In a real app, would save the settings to DB
    return NextResponse.json({
      success: true,
      message: "Settings updated successfully",
      settings: result.data,
    });
  } catch (error: any) {
    console.error("Settings PUT error:", error);
    return NextResponse.json(
      { error: error.message || "Internal server error" },
      { status: 500 }
    );
  }
}