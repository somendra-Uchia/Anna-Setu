import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import {
  organisations,
  users,
  foodListings,
  foodBatches,
  allocations,
  volunteerTasks,
  disputes,
  auditLogs,
  impactRecords,
} from "@/db/schema";
import { desc, sql } from "drizzle-orm";
import { requireRole } from "@/lib/auth";
import { expireElapsedBatches } from "@/lib/safety";
import { handleApiError } from "@/lib/format";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    await expireElapsedBatches();
    const check = await requireRole(req, ["admin"]);
    if ("error" in check) return check.error;

    const [[orgStats], [userStats], [listingStats], [batchStats], [allocStats], [taskStats], [disputeStats], [impactStats], recentAudit] =
      await Promise.all([
        db
          .select({
            verifiedSuppliers: sql<number>`count(*) filter (where ${organisations.role} = 'supplier' and ${organisations.verificationStatus} = 'approved')::int`,
            verifiedNgos: sql<number>`count(*) filter (where ${organisations.role} = 'ngo' and ${organisations.verificationStatus} = 'approved')::int`,
            pendingOrgs: sql<number>`count(*) filter (where ${organisations.verificationStatus} in ('pending','under_review'))::int`,
          })
          .from(organisations),
        db
          .select({
            totalVolunteers: sql<number>`count(*) filter (where ${users.role} = 'volunteer')::int`,
            pendingVolunteers: sql<number>`count(*) filter (where ${users.role} = 'volunteer' and ${users.verificationStatus} = 'pending')::int`,
            availableVolunteers: sql<number>`count(*) filter (where ${users.role} = 'volunteer' and ${users.verificationStatus} = 'approved' and ${users.isAvailable} = true)::int`,
          })
          .from(users),
        db
          .select({
            activeListings: sql<number>`count(*) filter (where ${foodListings.status} in ('active','partially_allocated'))::int`,
            expiredListings: sql<number>`count(*) filter (where ${foodListings.status} = 'expired')::int`,
            scheduledListings: sql<number>`count(*) filter (where ${foodListings.status} = 'scheduled')::int`,
          })
          .from(foodListings),
        db
          .select({
            rejectedBatches: sql<number>`count(*) filter (where ${foodBatches.status} = 'rejected')::int`,
            expiredBatches: sql<number>`count(*) filter (where ${foodBatches.status} = 'expired')::int`,
            activeBatches: sql<number>`count(*) filter (where ${foodBatches.status} in ('available','partially_allocated'))::int`,
          })
          .from(foodBatches),
        db
          .select({
            activeAllocations: sql<number>`count(*) filter (where ${allocations.status} in ('claimed','volunteer_assigned','picked_up','in_transit','delivered'))::int`,
            confirmedAllocations: sql<number>`count(*) filter (where ${allocations.status} = 'confirmed')::int`,
          })
          .from(allocations),
        db
          .select({
            deliveriesInProgress: sql<number>`count(*) filter (where ${volunteerTasks.status} in ('assigned','accepted','travelling_to_pickup','arrived_at_pickup','picked_up','in_transit','arrived_at_destination'))::int`,
            openTasks: sql<number>`count(*) filter (where ${volunteerTasks.status} = 'open')::int`,
          })
          .from(volunteerTasks),
        db
          .select({
            openDisputes: sql<number>`count(*) filter (where ${disputes.status} in ('open','investigating'))::int`,
          })
          .from(disputes),
        db
          .select({
            confirmedPortionsReal: sql<number>`coalesce(sum(${impactRecords.confirmedPortions}) filter (where ${impactRecords.isDemo} = false), 0)::int`,
            confirmedPortionsDemo: sql<number>`coalesce(sum(${impactRecords.confirmedPortions}) filter (where ${impactRecords.isDemo} = true), 0)::int`,
          })
          .from(impactRecords),
        db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(100),
      ]);

    return NextResponse.json({
      metrics: {
        verifiedSuppliers: orgStats?.verifiedSuppliers ?? 0,
        verifiedNgos: orgStats?.verifiedNgos ?? 0,
        registeredVolunteers: userStats?.totalVolunteers ?? 0,
        availableVolunteers: userStats?.availableVolunteers ?? 0,
        pendingVerifications: (orgStats?.pendingOrgs ?? 0) + (userStats?.pendingVolunteers ?? 0),
        activeListings: listingStats?.activeListings ?? 0,
        scheduledListings: listingStats?.scheduledListings ?? 0,
        expiredListings: listingStats?.expiredListings ?? 0,
        activeBatches: batchStats?.activeBatches ?? 0,
        rejectedBatches: batchStats?.rejectedBatches ?? 0,
        expiredBatches: batchStats?.expiredBatches ?? 0,
        activeAllocations: allocStats?.activeAllocations ?? 0,
        confirmedAllocations: allocStats?.confirmedAllocations ?? 0,
        deliveriesInProgress: taskStats?.deliveriesInProgress ?? 0,
        openTasks: taskStats?.openTasks ?? 0,
        reportedIssues: disputeStats?.openDisputes ?? 0,
        confirmedPortionsReal: impactStats?.confirmedPortionsReal ?? 0,
        confirmedPortionsDemo: impactStats?.confirmedPortionsDemo ?? 0,
      },
      auditLogs: recentAudit,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
