import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import {
  allocations,
  foodBatches,
  foodListings,
  impactRecords,
  volunteerTasks,
} from "@/db/schema";
import { eq } from "drizzle-orm";
import { requireRole } from "@/lib/auth";
import { estimateImpact, handleApiError } from "@/lib/format";
import { logAudit, createNotification } from "@/lib/audit";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const check = await requireRole(req, ["supplier", "ngo", "volunteer", "admin"]);
    if ("error" in check) return check.error;
    const { id } = await context.params;

    const [allocation] = await db
      .select()
      .from(allocations)
      .where(eq(allocations.id, id))
      .limit(1);

    if (!allocation) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const { user, organisation } = check.auth;
    let allowed = user.role === "admin";
    if (user.role === "ngo") allowed = organisation?.id === allocation.ngoOrgId;
    if (user.role === "supplier" && organisation) {
      const [row] = await db
        .select({ orgId: foodListings.supplierOrgId })
        .from(foodBatches)
        .innerJoin(foodListings, eq(foodBatches.listingId, foodListings.id))
        .where(eq(foodBatches.id, allocation.batchId))
        .limit(1);
      allowed = row?.orgId === organisation.id;
    }
    if (user.role === "volunteer") {
      const [task] = await db
        .select({ volunteer: volunteerTasks.volunteerUserId })
        .from(volunteerTasks)
        .where(eq(volunteerTasks.allocationId, allocation.id))
        .limit(1);
      allowed = task?.volunteer === user.id;
    }
    // 404 rather than 403, so ids cannot be probed
    if (!allowed) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json({ allocation });
  } catch (err) {
    return handleApiError(err);
  }
}

const confirmSchema = z.object({
  action: z.literal("confirm_receipt"),
  confirmedPortions: z.number().int().min(1).optional(),
  note: z.string().max(400).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const check = await requireRole(req, ["ngo", "admin"]);
    if ("error" in check) return check.error;
    const { id } = await context.params;
    const body = confirmSchema.parse(await req.json());

    const result = await db.transaction(async (tx) => {
      const [alloc] = await tx
        .select()
        .from(allocations)
        .where(eq(allocations.id, id))
        .limit(1);

      if (!alloc) return { error: "Allocation not found.", status: 404 as const };

      if (
        check.auth.user.role === "ngo" &&
        check.auth.organisation?.id !== alloc.ngoOrgId
      ) {
        return { error: "Forbidden", status: 403 as const };
      }

      if (alloc.status === "confirmed") {
        return { error: "Receipt is already confirmed.", status: 400 as const };
      }
      if (alloc.status !== "delivered") {
        return {
          error: "Allocation must be marked delivered by the volunteer before confirming receipt.",
          status: 400 as const,
        };
      }

      const confirmedPortions =
        body.confirmedPortions ?? alloc.deliveredPortions ?? alloc.allocatedPortions;
      if (confirmedPortions > alloc.allocatedPortions) {
        return {
          error: "Confirmed portions cannot exceed allocated portions.",
          status: 400 as const,
        };
      }

      const now = new Date();
      const [updated] = await tx
        .update(allocations)
        .set({
          status: "confirmed",
          deliveredPortions: confirmedPortions,
          confirmedAt: now,
          confirmedBy: check.auth.user.id,
          receiverConfirmationNote: body.note || "Receipt verified by receiving NGO.",
          updatedAt: now,
        })
        .where(eq(allocations.id, id))
        .returning();

      const [batch] = await tx
        .select()
        .from(foodBatches)
        .where(eq(foodBatches.id, alloc.batchId))
        .limit(1);

      const [listing] = await tx
        .select()
        .from(foodListings)
        .where(eq(foodListings.id, batch.listingId))
        .limit(1);

      const [task] = await tx
        .select()
        .from(volunteerTasks)
        .where(eq(volunteerTasks.allocationId, alloc.id))
        .limit(1);

      // Create verified impact record (only upon confirmed delivery!)
      const est = estimateImpact(confirmedPortions);
      const [impact] = await tx
        .insert(impactRecords)
        .values({
          allocationId: alloc.id,
          batchId: batch.id,
          supplierOrgId: listing.supplierOrgId,
          ngoOrgId: alloc.ngoOrgId,
          volunteerUserId: task?.volunteerUserId ?? null,
          confirmedPortions,
          estimatedWeightKg: est.estimatedWeightKg,
          estimatedCo2eKg: est.estimatedCo2eKg,
          verifiedByNgo: true,
          isDemo: alloc.isDemo,
          recordedAt: now,
        })
        .onConflictDoNothing()
        .returning();

      // If batch has 0 remaining and all allocations confirmed/cancelled, mark batch delivered
      const allBatchAllocs = await tx
        .select({ status: allocations.status })
        .from(allocations)
        .where(eq(allocations.batchId, batch.id));

      if (
        batch.remainingPortions === 0 &&
        allBatchAllocs.every((a) => ["confirmed", "cancelled"].includes(a.status))
      ) {
        await tx
          .update(foodBatches)
          .set({ status: "delivered", updatedAt: now })
          .where(eq(foodBatches.id, batch.id));
      }

      // Check listing completion
      const allListingBatches = await tx
        .select({ status: foodBatches.status })
        .from(foodBatches)
        .where(eq(foodBatches.listingId, listing.id));
      if (
        allListingBatches.every((b) =>
          ["delivered", "expired", "rejected", "cancelled"].includes(b.status)
        ) &&
        allListingBatches.some((b) => b.status === "delivered")
      ) {
        await tx
          .update(foodListings)
          .set({ status: "completed", updatedAt: now })
          .where(eq(foodListings.id, listing.id));
      }

      return { updated, impact: impact ?? null, listing, batch };
    });

    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    await logAudit({
      actorUserId: check.auth.user.id,
      actorRole: check.auth.user.role,
      action: "DELIVERY_CONFIRMED",
      entityType: "allocation",
      entityId: id,
      summary: `Confirmed receipt of ${result.updated.deliveredPortions} portions for ${result.updated.allocationCode}. Verified impact recorded.`,
    });

    await createNotification({
      userId: result.listing.createdBy,
      title: `Delivery confirmed for ${result.batch.batchCode}`,
      message: `${result.updated.deliveredPortions} portions verified received. Thank you for rescuing surplus food!`,
      category: "allocation",
      linkUrl: "/supplier/impact",
    });

    return NextResponse.json({ ok: true, allocation: result.updated, impact: result.impact });
  } catch (err) {
    return handleApiError(err);
  }
}
