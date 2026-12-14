import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { foodBatches } from "@/db/schema";
import { eq } from "drizzle-orm";
import { requireAuth } from "@/lib/auth";
import { expireElapsedBatches } from "@/lib/safety";
import { handleApiError } from "@/lib/format";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await expireElapsedBatches();
    const check = await requireAuth(req);
    if ("error" in check) return check.error;
    const { id } = await context.params;
    const batches = await db
      .select()
      .from(foodBatches)
      .where(eq(foodBatches.listingId, id));
    return NextResponse.json({ batches, serverTime: new Date().toISOString() });
  } catch (err) {
    return handleApiError(err);
  }
}
