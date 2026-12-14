import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import {
  foodListings,
  foodBatches,
  foodSafetyChecks,
  locations,
  organisations,
  allocations,
} from "@/db/schema";
import { eq, inArray } from "drizzle-orm";
import { requireAuth } from "@/lib/auth";
import { expireElapsedBatches } from "@/lib/safety";
import { logAudit } from "@/lib/audit";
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

    const [listing] = await db
      .select()
      .from(foodListings)
      .where(eq(foodListings.id, id))
      .limit(1);

    if (!listing) {
      return NextResponse.json({ error: "Listing not found." }, { status: 404 });
    }

    const [pickupLocation] = await db
      .select()
      .from(locations)
      .where(eq(locations.id, listing.pickupLocationId))
      .limit(1);

    const [supplierOrg] = await db
      .select({
        id: organisations.id,
        name: organisations.name,
        orgType: organisations.orgType,
        city: organisations.city,
        verificationStatus: organisations.verificationStatus,
      })
      .from(organisations)
      .where(eq(organisations.id, listing.supplierOrgId))
      .limit(1);

    const batches = await db
      .select()
      .from(foodBatches)
      .where(eq(foodBatches.listingId, listing.id));

    const batchIds = batches.map((b) => b.id);
    const [safetyChecks, allocs] = await Promise.all([
      batchIds.length
        ? db.select().from(foodSafetyChecks).where(inArray(foodSafetyChecks.batchId, batchIds))
        : Promise.resolve([]),
      batchIds.length
        ? db.select().from(allocations).where(inArray(allocations.batchId, batchIds))
        : Promise.resolve([]),
    ]);

    return NextResponse.json({
      listing,
      pickupLocation,
      supplierOrg,
      batches,
      safetyChecks,
      allocations: allocs,
      serverTime: new Date().toISOString(),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

const patchSchema = z.object({
  action: z.enum(["cancel", "activate_pre_event"]),
  reason: z.string().max(300).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const check = await requireAuth(req);
    if ("error" in check) return check.error;
    const { id } = await context.params;
    const body = patchSchema.parse(await req.json());

    const [listing] = await db
      .select()
      .from(foodListings)
      .where(eq(foodListings.id, id))
      .limit(1);

    if (!listing) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const isOwner = check.auth.organisation?.id === listing.supplierOrgId;
    const isAdmin = check.auth.user.role === "admin";
    if (!isOwner && !isAdmin) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    if (body.action === "cancel") {
      await db.transaction(async (tx) => {
        await tx
          .update(foodListings)
          .set({ status: "cancelled", rejectionReason: body.reason || "Cancelled by owner", updatedAt: new Date() })
          .where(eq(foodListings.id, id));
        await tx
          .update(foodBatches)
          .set({ status: "cancelled", updatedAt: new Date() })
          .where(eq(foodBatches.listingId, id));
      });

      await logAudit({
        actorUserId: check.auth.user.id,
        actorRole: check.auth.user.role,
        action: "LISTING_CANCELLED",
        entityType: "food_listing",
        entityId: id,
        summary: `Cancelled listing ${listing.listingCode}.`,
      });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
