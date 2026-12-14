import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { foodBatches, foodListings, organisations, foodSafetyChecks } from "@/db/schema";
import { desc, eq, inArray } from "drizzle-orm";
import { requireRole } from "@/lib/auth";
import { expireElapsedBatches } from "@/lib/safety";
import { logAudit } from "@/lib/audit";
import { handleApiError } from "@/lib/format";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    await expireElapsedBatches();
    const check = await requireRole(req, ["admin"]);
    if ("error" in check) return check.error;

    const batches = await db
      .select()
      .from(foodBatches)
      .orderBy(desc(foodBatches.createdAt))
      .limit(150);

    const listingIds = Array.from(new Set(batches.map((b) => b.listingId)));
    const listings = listingIds.length
      ? await db.select().from(foodListings).where(inArray(foodListings.id, listingIds))
      : [];
    const orgIds = Array.from(new Set(listings.map((l) => l.supplierOrgId)));
    const orgs = orgIds.length
      ? await db
          .select({ id: organisations.id, name: organisations.name, city: organisations.city })
          .from(organisations)
          .where(inArray(organisations.id, orgIds))
      : [];

    const checks = await db
      .select()
      .from(foodSafetyChecks)
      .orderBy(desc(foodSafetyChecks.recordedAt))
      .limit(100);

    const listingMap = new Map(listings.map((l) => [l.id, l]));
    const orgMap = new Map(orgs.map((o) => [o.id, o]));

    return NextResponse.json({
      batches: batches.map((b) => {
        const listing = listingMap.get(b.listingId) || null;
        return {
          ...b,
          listing,
          supplierOrg: listing ? orgMap.get(listing.supplierOrgId) || null : null,
        };
      }),
      safetyChecks: checks,
      serverTime: new Date().toISOString(),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

const patchSchema = z.object({
  batchId: z.string().uuid(),
  action: z.enum(["reject", "expire", "reinstate"]),
  reason: z.string().min(3).max(400),
});

export async function PATCH(req: NextRequest) {
  try {
    const check = await requireRole(req, ["admin"]);
    if ("error" in check) return check.error;
    const body = patchSchema.parse(await req.json());

    const [batch] = await db
      .select()
      .from(foodBatches)
      .where(eq(foodBatches.id, body.batchId))
      .limit(1);
    if (!batch) return NextResponse.json({ error: "Batch not found" }, { status: 404 });

    const now = new Date();
    if (body.action === "reject") {
      await db
        .update(foodBatches)
        .set({
          status: "rejected",
          safetyStatus: "failed",
          rejectionReason: `Admin moderation: ${body.reason}`,
          updatedAt: now,
        })
        .where(eq(foodBatches.id, batch.id));
    } else if (body.action === "expire") {
      await db
        .update(foodBatches)
        .set({
          status: "expired",
          safetyStatus: "expired",
          rejectionReason: `Admin expired: ${body.reason}`,
          updatedAt: now,
        })
        .where(eq(foodBatches.id, batch.id));
    } else if (body.action === "reinstate") {
      if (batch.safeTillAt.getTime() <= now.getTime()) {
        return NextResponse.json(
          { error: "Cannot reinstate a batch whose operational deadline has passed." },
          { status: 400 }
        );
      }
      await db
        .update(foodBatches)
        .set({
          status: batch.allocatedPortions > 0 ? "partially_allocated" : "available",
          safetyStatus: "passed",
          rejectionReason: null,
          updatedAt: now,
        })
        .where(eq(foodBatches.id, batch.id));
    }

    await logAudit({
      actorUserId: check.auth.user.id,
      actorRole: "admin",
      action: `ADMIN_BATCH_${body.action.toUpperCase()}`,
      entityType: "food_batch",
      entityId: batch.id,
      summary: `Admin ${body.action} on ${batch.batchCode}: ${body.reason}`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
