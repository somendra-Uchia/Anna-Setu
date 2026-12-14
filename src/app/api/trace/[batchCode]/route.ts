import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import {
  foodBatches,
  foodListings,
  foodSafetyChecks,
  organisations,
  allocations,
  volunteerTasks,
  impactRecords,
} from "@/db/schema";
import { eq, inArray, asc } from "drizzle-orm";
import { expireElapsedBatches } from "@/lib/safety";
import { handleApiError } from "@/lib/format";

export const dynamic = "force-dynamic";

/**
 * Public-safe QR-ready batch traceability endpoint.
 * NEVER exposes phone numbers, emails, private street addresses, gate notes,
 * NGO verification documents, or volunteer personal details.
 */
export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ batchCode: string }> }
) {
  try {
    await expireElapsedBatches();
    const { batchCode } = await context.params;
    const code = batchCode.trim().toUpperCase();

    const [batch] = await db
      .select()
      .from(foodBatches)
      .where(eq(foodBatches.batchCode, code))
      .limit(1);

    if (!batch) {
      return NextResponse.json({ error: "Batch code not found." }, { status: 404 });
    }

    const [listing] = await db
      .select({
        id: foodListings.id,
        listingCode: foodListings.listingCode,
        eventType: foodListings.eventType,
        listingType: foodListings.listingType,
        createdAt: foodListings.createdAt,
        supplierOrgId: foodListings.supplierOrgId,
      })
      .from(foodListings)
      .where(eq(foodListings.id, batch.listingId))
      .limit(1);

    const [supplier] = await db
      .select({
        name: organisations.name,
        orgType: organisations.orgType,
        city: organisations.city,
        state: organisations.state,
        verificationStatus: organisations.verificationStatus,
      })
      .from(organisations)
      .where(eq(organisations.id, listing.supplierOrgId))
      .limit(1);

    const checks = await db
      .select({
        stage: foodSafetyChecks.stage,
        temperatureC: foodSafetyChecks.temperatureC,
        tempSource: foodSafetyChecks.tempSource,
        unservedConfirmed: foodSafetyChecks.unservedConfirmed,
        packagingIntact: foodSafetyChecks.packagingIntact,
        result: foodSafetyChecks.result,
        recordedAt: foodSafetyChecks.recordedAt,
      })
      .from(foodSafetyChecks)
      .where(eq(foodSafetyChecks.batchId, batch.id))
      .orderBy(asc(foodSafetyChecks.recordedAt));

    const allocs = await db
      .select({
        id: allocations.id,
        allocationCode: allocations.allocationCode,
        ngoOrgId: allocations.ngoOrgId,
        allocatedPortions: allocations.allocatedPortions,
        deliveredPortions: allocations.deliveredPortions,
        status: allocations.status,
        claimedAt: allocations.claimedAt,
        confirmedAt: allocations.confirmedAt,
      })
      .from(allocations)
      .where(eq(allocations.batchId, batch.id));

    const ngoIds = Array.from(new Set(allocs.map((a) => a.ngoOrgId)));
    const allocIds = allocs.map((a) => a.id);

    const [ngos, tasks, impacts] = await Promise.all([
      ngoIds.length
        ? db
            .select({
              id: organisations.id,
              name: organisations.name,
              orgType: organisations.orgType,
              city: organisations.city,
            })
            .from(organisations)
            .where(inArray(organisations.id, ngoIds))
        : [],
      allocIds.length
        ? db
            .select({
              allocationId: volunteerTasks.allocationId,
              taskCode: volunteerTasks.taskCode,
              status: volunteerTasks.status,
              pickedUpAt: volunteerTasks.pickedUpAt,
              pickupTempC: volunteerTasks.pickupTempC,
              deliveredAt: volunteerTasks.deliveredAt,
              deliveryTempC: volunteerTasks.deliveryTempC,
            })
            .from(volunteerTasks)
            .where(inArray(volunteerTasks.allocationId, allocIds))
        : [],
      allocIds.length
        ? db
            .select({
              allocationId: impactRecords.allocationId,
              confirmedPortions: impactRecords.confirmedPortions,
              estimatedWeightKg: impactRecords.estimatedWeightKg,
              estimatedCo2eKg: impactRecords.estimatedCo2eKg,
              verifiedByNgo: impactRecords.verifiedByNgo,
              recordedAt: impactRecords.recordedAt,
            })
            .from(impactRecords)
            .where(inArray(impactRecords.allocationId, allocIds))
        : [],
    ]);

    const ngoMap = new Map(ngos.map((n) => [n.id, n]));
    const taskMap = new Map(tasks.map((t) => [t.allocationId, t]));
    const impactMap = new Map(impacts.map((i) => [i.allocationId, i]));

    return NextResponse.json({
      batch: {
        batchCode: batch.batchCode,
        dishName: batch.dishName,
        foodCategory: batch.foodCategory,
        dietType: batch.dietType,
        storageType: batch.storageType,
        allergens: batch.allergens,
        totalPortions: batch.totalPortions,
        allocatedPortions: batch.allocatedPortions,
        remainingPortions: batch.remainingPortions,
        packagingCondition: batch.packagingCondition,
        isUnserved: batch.isUnserved,
        preparedAt: batch.preparedAt,
        readyAt: batch.readyAt,
        safeTillAt: batch.safeTillAt,
        approvedWindowMinutes: batch.approvedWindowMinutes,
        safetyStatus: batch.safetyStatus,
        status: batch.status,
        rejectionReason: batch.rejectionReason,
        isDemo: batch.isDemo,
        createdAt: batch.createdAt,
      },
      listing: {
        listingCode: listing.listingCode,
        eventType: listing.eventType,
        createdAt: listing.createdAt,
      },
      supplier,
      safetyChecks: checks,
      allocations: allocs.map((a) => ({
        allocationCode: a.allocationCode,
        allocatedPortions: a.allocatedPortions,
        deliveredPortions: a.deliveredPortions,
        status: a.status,
        claimedAt: a.claimedAt,
        confirmedAt: a.confirmedAt,
        recipientOrg: ngoMap.get(a.ngoOrgId) || null,
        task: taskMap.get(a.id) || null,
        impact: impactMap.get(a.id) || null,
      })),
      serverTime: new Date().toISOString(),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
