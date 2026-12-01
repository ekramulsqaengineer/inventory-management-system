import { NextResponse } from "next/server";
import { GRNFormSchema, GRNItemFormSchema } from "@/lib/validations";
import { grnService } from "@/services/database.service";
import { jsonError, requireAuthAndPermission } from "@/lib/api-helpers";

export async function GET(request: Request) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;

    const { searchParams } = new URL(request.url);
    const supplierId = searchParams.get("supplierId");
    const warehouseId = searchParams.get("warehouseId");
    const status = searchParams.get("status");
    const poId = searchParams.get("poId");

    const filters = {
      supplierId: supplierId || undefined,
      warehouseId: warehouseId || undefined,
      status: status || undefined,
      poId: poId || undefined,
    };

    const grns = await grnService.getAll(filters);
    return NextResponse.json({
      success: true,
      grns,
    });
  } catch (error: any) {
    console.error("GRNs GET error:", error);
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;

    const body = await request.json();

    const result = GRNFormSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        { error: result.error.issues.map(e => e.message).join(", ") },
        { status: 400 }
      );
    }

    // Extract and validate items from body - never silently discard invalid items
    const items: any[] = [];
    const itemErrors: string[] = [];
    if (body.items && Array.isArray(body.items)) {
      body.items.forEach((item: unknown, index: number) => {
        const itemResult = GRNItemFormSchema.safeParse(item);
        if (itemResult.success) {
          items.push(itemResult.data);
        } else {
          const details = itemResult.error.issues
            .map((issue) => {
              const field = issue.path.length > 0 ? issue.path.join(".") : "item";
              return `${field}: ${issue.message}`;
            })
            .join("; ");
          itemErrors.push(`Item ${index + 1}: ${details}`);
        }
      });
    }

    if (itemErrors.length > 0) {
      return NextResponse.json(
        { error: `Invalid GRN item(s): ${itemErrors.join(" | ")}` },
        { status: 400 }
      );
    }

    const grn = await grnService.create(result.data, items, auth.actorUserId);

    return NextResponse.json({
      success: true,
      grn,
    });
  } catch (error: any) {
    console.error("GRNs POST error:", error);
    return jsonError(error);
  }
}