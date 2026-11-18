import { NextResponse } from "next/server";
import { reportService } from "@/services/database.service";
import { jsonError } from "@/lib/api-helpers";

export async function GET(request: Request) {
  try {
    const kpis = await reportService.getKPIs();

    return NextResponse.json({
      success: true,
      kpis,
    });
  } catch (error: any) {
    console.error("Dashboard KPIs GET error:", error);
    return jsonError(error);
  }
}
