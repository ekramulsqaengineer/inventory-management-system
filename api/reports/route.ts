import { NextResponse } from "next/server";
import { reportService } from "@/services/database.service";
import { requireAuthAndPermission } from "@/lib/api-helpers";

export async function GET(request: Request) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;

    const { searchParams } = new URL(request.url);

    const kpis = await reportService.getKPIs();
    const monthlyPurchase = await reportService.getMonthlyPurchaseChart();
    const monthlySales = await reportService.getMonthlySalesChart();
    const categoryStock = await reportService.getCategoryStockChart();
    const warehouseStock = await reportService.getWarehouseStockChart();
    const stockLedger = await reportService.getStockLedger();

    return NextResponse.json({
      success: true,
      kpis,
      monthlyPurchase,
      monthlySales,
      categoryStock,
      warehouseStock,
      stockLedger,
    });
  } catch (error: any) {
    console.error("Reports GET error:", error);
    return NextResponse.json(
      { error: error.message || "Internal server error" },
      { status: 500 }
    );
  }
}