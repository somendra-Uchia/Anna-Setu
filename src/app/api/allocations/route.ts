import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import {
  allocations,
  foodBatches,
  foodListings,
  locations,
  ngoCapacities,
  organisations,
  volunteerTasks,
  users,
} from "@/db/schema";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { getClientIp, requireRole, requireVerifiedOrg } from "@/lib/auth";
import { expireElapsedBatches } from "@/lib/safety";
import { haversineKm } from "@/lib/providers";
import { generateCode, handleApiError } from "@/lib/format";
import { logAudit, createNotification } from "@/lib/audit";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    await expireElapsedBatches();
    const check = await requireRole(req, ["supplier", "ngo", "admin"]);
    if ("error" in check) return check.error;
    const { user, organisation } = check.auth;

    let rows;
    if (user.role === "ngo") {
      if (!organisation) return NextResponse.json({ allocations: [] });
      rows = await db
        .select()
        .from(allocations)
        .where(eq(allocations.ngoOrgId, organisation.id))
        .orderBy(desc(allocations.claimedAt));
    } else if (user.role === "supplier") {
      if (!organisation) return NextResponse.json({ allocations: [] });
      const supListings = await db
        .select({ id: foodListings.id })
        .from(foodListings)
        .where(eq(foodListings.supplierOrgId, organisation.id));
      const lIds = supListings.map((l) => l.id);
      if (lIds.length === 0) return NextResponse.json({ allocations: [] });
      const supBatches = await db
        .select({ id: foodBatches.id })
        .from(foodBatches)
        .where(inArray(foodBatches.listingId, lIds));
      const bIds = supBatches.map((b) => b.id);
      if (bIds.length === 0) return NextResponse.json({ allocations: [] });
      rows = await db
        .select()
        .from(allocations)
        .where(inArray(allocations.batchId, bIds))
        .orderBy(desc(allocations.claimedAt));
    } else {
      rows = await db.select().from(allocations).orderBy(desc(allocations.claimedAt)).limit(200);
    }

    const batchIds = Array.from(new Set(rows.map((r) => r.batchId)));
    const allocIds = rows.map((r) => r.id);
    const ngoIds = Array.from(new Set(rows.map((r) => r.ngoOrgId)));
    const dropIds = Array.from(new Set(rows.map((r) => r.dropLocationId)));

    const [batches, tasks, ngos, drops] = await Promise.all([
      batchIds.length
        ? db.select().from(foodBatches).where(inArray(foodBatches.id, batchIds))
        : Promise.resolve([]),
      allocIds.length
        ? db.select().from(volunteerTasks).where(inArray(volunteerTasks.allocationId, allocIds))
        : Promise.resolve([]),
      ngoIds.length
        ? db
            .select({ id: organisations.id, name: organisations.name, city: organisations.city })
            .from(organisations)
            .where(inArray(organisations.id, ngoIds))
        : Promise.resolve([]),
      dropIds.length
        ? db.select().from(locations).where(inArray(locations.id, dropIds))
        : Promise.resolve([]),
    ]);

    const listingIds = Array.from(new Set(batches.map((b) => b.listingId)));
    const listings = listingIds.length
      ? await db.select().from(foodListings).where(inArray(foodListings.id, listingIds))
      : [];
    const supIds = Array.from(new Set(listings.map((l) => l.supplierOrgId)));
    const pickupIds = Array.from(new Set(listings.map((l) => l.pickupLocationId)));
    const volIds = Array.from(
      new Set(tasks.map((t) => t.volunteerUserId).filter((v): v is string => Boolean(v)))
    );

    const [sups, pickups, vols] = await Promise.all([
      supIds.length
        ? db
            .select({ id: organisations.id, name: organisations.name, city: organisations.city })
            .from(organisations)
            .where(inArray(organisations.id, supIds))
        : Promise.resolve([]),
      pickupIds.length
        ? db.select().from(locations).where(inArray(locations.id, pickupIds))
        : Promise.resolve([]),
      volIds.length
        ? db
            .select({ id: users.id, fullName: users.fullName, vehicleType: users.vehicleType })
            .from(users)
            .where(inArray(users.id, volIds))
        : Promise.resolve([]),
    ]);

    const batchMap = new Map(batches.map((b) => [b.id, b]));
    const listingMap = new Map(listings.map((l) => [l.id, l]));
    const taskMap = new Map(tasks.map((t) => [t.allocationId, t]));
    const ngoMap = new Map(ngos.map((n) => [n.id, n]));
    const supMap = new Map(sups.map((s) => [s.id, s]));
    const dropMap = new Map(drops.map((d) => [d.id, d]));
    const pickupMap = new Map(pickups.map((p) => [p.id, p]));
    const volMap = new Map(vols.map((v) => [v.id, v]));

    const enriched = rows.map((a) => {
      const batch = batchMap.get(a.batchId) || null;
      const listing = batch ? listingMap.get(batch.listingId) || null : null;
      const task = taskMap.get(a.id) || null;
      return {
        ...a,
        batch,
        listing,
        supplierOrg: listing ? supMap.get(listing.supplierOrgId) || null : null,
        ngoOrg: ngoMap.get(a.ngoOrgId) || null,
        pickupLocation: listing ? pickupMap.get(listing.pickupLocationId) || null : null,
        dropLocation: dropMap.get(a.dropLocationId) || null,
        task: task
          ? {
              ...task,
              volunteer: task.volunteerUserId ? volMap.get(task.volunteerUserId) || null : null,
            }
          : null,
      };
    });

    return NextResponse.json({ allocations: enriched, serverTime: new Date().toISOString() });
  } catch (err) {
    return handleApiError(err);
  }
}

const claimSchema = z.object({
  batchId: z.string().uuid(),
  requestedPortions: z.number().int().min(1, "Request at least 1 portion").max(20000),
  dropLocationId: z.string().uuid("Select a valid delivery location"),
  notes: z.string().max(400).optional(),
});

export async function POST(req: NextRequest) {
  try {
    await expireElapsedBatches();
    const check = await requireVerifiedOrg(req, "ngo");
    if ("error" in check) return check.error;
    const { auth, organisation } = check;
    const ip = getClientIp(req);
    const body = claimSchema.parse(await req.json());

    // Validate drop location belongs to NGO
    const [dropLoc] = await db
      .select()
      .from(locations)
      .where(
        and(eq(locations.id, body.dropLocationId), eq(locations.organisationId, organisation.id))
      )
      .limit(1);

    if (!dropLoc) {
      return NextResponse.json(
        { error: "Selected delivery location does not belong to your NGO." },
        { status: 400 }
      );
    }

    // ATOMIC TRANSACTION WITH ROW-LEVEL LOCK (SELECT ... FOR UPDATE)
    const txResult = await db.transaction(async (tx) => {
      const locked = await tx.execute<typeof foodBatches.$inferSelect>(
        sql`SELECT * FROM food_batches WHERE id = ${body.batchId} FOR UPDATE`
      );
      const rawBatch = locked.rows[0] as unknown as Record<string, unknown> | undefined;
      if (!rawBatch) {
        return { error: "Food batch not found.", status: 404 as const };
      }

      // Re-read typed batch inside lock
      const [batch] = await tx
        .select()
        .from(foodBatches)
        .where(eq(foodBatches.id, body.batchId))
        .limit(1);

      if (!batch) {
        return { error: "Food batch not found.", status: 404 as const };
      }

      const now = new Date();
      if (batch.safeTillAt.getTime() <= now.getTime()) {
        await tx
          .update(foodBatches)
          .set({
            status: "expired",
            safetyStatus: "expired",
            rejectionReason: "Expired before allocation.",
            updatedAt: now,
          })
          .where(eq(foodBatches.id, batch.id));
        return {
          error: "This food batch has passed its operational safety deadline and cannot be claimed.",
          status: 409 as const,
        };
      }

      if (
        !["available", "partially_allocated"].includes(batch.status) ||
        batch.safetyStatus === "failed" ||
        batch.safetyStatus === "expired"
      ) {
        return {
          error: `Batch is not claimable (status: ${batch.status}).`,
          status: 409 as const,
        };
      }

      if (!batch.allowPartialAllocation && body.requestedPortions !== batch.remainingPortions) {
        return {
          error: `This batch requires full allocation (${batch.remainingPortions} portions).`,
          status: 400 as const,
        };
      }

      if (body.requestedPortions > batch.remainingPortions) {
        return {
          error: `Only ${batch.remainingPortions} portions remain available. Cannot over-allocate ${body.requestedPortions}.`,
          status: 409 as const,
        };
      }

      // Check NGO capacity if configured (lock row too)
      const [cap] = await tx
        .select()
        .from(ngoCapacities)
        .where(eq(ngoCapacities.organisationId, organisation.id))
        .limit(1);

      if (cap) {
        if (!cap.isAcceptingFood) {
          return {
            error: "Your NGO is currently marked as not accepting food. Update Capacity Management first.",
            status: 400 as const,
          };
        }
        if (body.requestedPortions > cap.currentAvailablePortions) {
          return {
            error: `Requested ${body.requestedPortions} portions exceeds your available receiving capacity (${cap.currentAvailablePortions}).`,
            status: 400 as const,
          };
        }
        await tx
          .update(ngoCapacities)
          .set({
            currentAvailablePortions: cap.currentAvailablePortions - body.requestedPortions,
            updatedAt: now,
          })
          .where(eq(ngoCapacities.id, cap.id));
      }

      const newAllocated = batch.allocatedPortions + body.requestedPortions;
      const newRemaining = batch.remainingPortions - body.requestedPortions;
      const newBatchStatus = newRemaining === 0 ? "fully_allocated" : "partially_allocated";

      const [updatedBatch] = await tx
        .update(foodBatches)
        .set({
          allocatedPortions: newAllocated,
          remainingPortions: newRemaining,
          status: newBatchStatus,
          updatedAt: now,
        })
        .where(eq(foodBatches.id, batch.id))
        .returning();

      // Update parent listing status
      const siblings = await tx
        .select({ status: foodBatches.status })
        .from(foodBatches)
        .where(eq(foodBatches.listingId, batch.listingId));
      const allFull = siblings.every((s) =>
        ["fully_allocated", "delivered", "in_transit", "expired", "rejected"].includes(s.status)
      );
      await tx
        .update(foodListings)
        .set({
          status: allFull ? "fully_allocated" : "partially_allocated",
          updatedAt: now,
        })
        .where(eq(foodListings.id, batch.listingId));

      const [listing] = await tx
        .select()
        .from(foodListings)
        .where(eq(foodListings.id, batch.listingId))
        .limit(1);

      const [pickupLoc] = await tx
        .select()
        .from(locations)
        .where(eq(locations.id, listing.pickupLocationId))
        .limit(1);

      const approxDistanceKm = pickupLoc
        ? haversineKm(pickupLoc.latitude, pickupLoc.longitude, dropLoc.latitude, dropLoc.longitude)
        : null;

      const [allocation] = await tx
        .insert(allocations)
        .values({
          allocationCode: generateCode("ALC"),
          batchId: batch.id,
          ngoOrgId: organisation.id,
          claimedBy: auth.user.id,
          dropLocationId: dropLoc.id,
          requestedPortions: body.requestedPortions,
          allocatedPortions: body.requestedPortions,
          status: "claimed",
          notes: body.notes || null,
          isDemo: batch.isDemo || organisation.isDemo,
        })
        .returning();

      // Create an open volunteer pickup/delivery task for this allocation
      const [task] = await tx
        .insert(volunteerTasks)
        .values({
          taskCode: generateCode("TSK"),
          allocationId: allocation.id,
          status: "open",
          approxDistanceKm,
          isDemo: allocation.isDemo,
        })
        .returning();

      return { allocation, task, updatedBatch, listing };
    });

    if ("error" in txResult) {
      return NextResponse.json({ error: txResult.error }, { status: txResult.status });
    }

    const { allocation, task, updatedBatch, listing } = txResult;

    await logAudit({
      actorUserId: auth.user.id,
      actorRole: "ngo",
      action: "ALLOCATION_CLAIMED",
      entityType: "allocation",
      entityId: allocation.id,
      summary: `${organisation.name} claimed ${allocation.allocatedPortions} portions of ${updatedBatch.batchCode} (${updatedBatch.remainingPortions} remaining).`,
      metadata: {
        batchId: updatedBatch.id,
        allocatedPortions: allocation.allocatedPortions,
        remainingPortions: updatedBatch.remainingPortions,
        taskCode: task.taskCode,
      },
      ipAddress: ip,
    });

    // Notify supplier
    await createNotification({
      userId: listing.createdBy,
      title: `${allocation.allocatedPortions} portions claimed (${updatedBatch.batchCode})`,
      message: `${organisation.name} claimed ${allocation.allocatedPortions} portions of ${updatedBatch.dishName}.`,
      category: "allocation",
      linkUrl: "/supplier/pickups",
    });

    // Notify available verified volunteers in same city
    const availableVols = await db
      .select({ id: users.id })
      .from(users)
      .where(
        and(
          eq(users.role, "volunteer"),
          eq(users.verificationStatus, "approved"),
          eq(users.isAvailable, true)
        )
      )
      .limit(15);

    for (const v of availableVols) {
      await createNotification({
        userId: v.id,
        title: `New pickup available: ${task.taskCode}`,
        message: `${allocation.allocatedPortions} portions of ${updatedBatch.dishName} ready for rescue.`,
        category: "task",
        linkUrl: "/volunteer/open",
      });
    }

    return NextResponse.json(
      { ok: true, allocation, task, batch: updatedBatch },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
