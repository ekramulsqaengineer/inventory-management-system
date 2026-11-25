import { NextResponse } from "next/server";
import { globalSearchService } from "@/services/database.service";
import { jsonError, requireAuthAndPermission } from "@/lib/api-helpers";

export async function GET(request: Request) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;

    const { searchParams } = new URL(request.url);
    const query = searchParams.get("query");

    if (!query) {
      return NextResponse.json(
        { error: "Search query is required" },
        { status: 400 }
      );
    }

    const results = await globalSearchService.search(query);
    return NextResponse.json({
      success: true,
      results,
    });
  } catch (error: any) {
    console.error("Global Search GET error:", error);
    return jsonError(error);
  }
}