import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import {
  foodBatches,
  impactRecords,
  organisations,
  allocations,
} from "@/db/schema";
import { eq, sql, and } from "drizzle-orm";
import { getAuthContext } from "@/lib/auth";
import { expireElapsedBatches } from "@/lib/safety";
import { EST_CO2E_PER_KG_FOOD, EST_KG_PER_PORTION, handleApiError } from "@/lib/format";

export const dynamic = "force-dynamic";

async function computeMetrics(isDemo: boolean, orgFilter?: { role: "supplier" | "ngo"; orgId: string }) {
  const impactWhere = orgFilter
    ? and(
        eq(impactRecords.isDemo, isDemo),
        eq(impactRecords.verifiedByNgo, true),
        orgFilter.role === "supplier"
          ? eq(impactRecords.supplierOrgId, orgFilter.orgId)
          : eq(impactRecords.ngoOrgId, orgFilter.orgId)
      )
    : and(eq(impactRecords.isDemo, isDemo), eq(impactRecords.verifiedByNgo, true));

  const [impactAgg] = await db
    .select({
      completedDeliveries: sql<number>`count(*)::int`,
      confirmedPortions: sql<number>`coalesce(sum(${impactRecords.confirmedPortions}), 0)::int`,
      estimatedWeightKg: sql<number>`coalesce(sum(${impactRecords.estimatedWeightKg}), 0)::float`,
      estimatedCo2eKg: sql<number>`coalesce(sum(${impactRecords.estimatedCo2eKg}), 0)::float`,
    })
    .from(impactRecords)
    .where(impactWhere);

  const [batchAgg] = await db
    .select({
      totalBatchesListed: sql<number>`count(*)::int`,
      totalPortionsListed: sql<number>`coalesce(sum(${foodBatches.totalPortions}), 0)::int`,
      acceptedBatches: sql<number>`count(*) filter (where ${foodBatches.safetyStatus} in ('passed','warning'))::int`,
      rejectedBatches: sql<number>`count(*) filter (where ${foodBatches.status} = 'rejected')::int`,
      expiredBatches: sql<number>`count(*) filter (where ${foodBatches.status} = 'expired')::int`,
      allocatedPortions: sql<number>`coalesce(sum(${foodBatches.allocatedPortions}), 0)::int`,
    })
    .from(foodBatches)
    .where(eq(foodBatches.isDemo, isDemo));

  const [orgAgg] = await db
    .select({
      verifiedSuppliers: sql<number>`count(*) filter (where ${organisations.role} = 'supplier' and ${organisations.verificationStatus} = 'approved')::int`,
      verifiedNgos: sql<number>`count(*) filter (where ${organisations.role} = 'ngo' and ${organisations.verificationStatus} = 'approved')::int`,
    })
    .from(organisations)
    .where(eq(organisations.isDemo, isDemo));

  const [allocAgg] = await db
    .select({
      totalAllocations: sql<number>`count(*)::int`,
    })
    .from(allocations)
    .where(eq(allocations.isDemo, isDemo));

  return {
    confirmedPortions: impactAgg?.confirmedPortions ?? 0,
    completedDeliveries: impactAgg?.completedDeliveries ?? 0,
    estimatedWeightKg: Math.round((impactAgg?.estimatedWeightKg ?? 0) * 10) / 10,
    estimatedCo2eKg: Math.round((impactAgg?.estimatedCo2eKg ?? 0) * 10) / 10,
    totalBatchesListed: batchAgg?.totalBatchesListed ?? 0,
    totalPortionsListed: batchAgg?.totalPortionsListed ?? 0,
    acceptedBatches: batchAgg?.acceptedBatches ?? 0,
    rejectedBatches: batchAgg?.rejectedBatches ?? 0,
    expiredBatches: batchAgg?.expiredBatches ?? 0,
    allocatedPortions: batchAgg?.allocatedPortions ?? 0,
    verifiedSuppliers: orgAgg?.verifiedSuppliers ?? 0,
    verifiedNgos: orgAgg?.verifiedNgos ?? 0,
    totalAllocations: allocAgg?.totalAllocations ?? 0,
  };
}

export async function GET(req: NextRequest) {
  try {
    await expireElapsedBatches();
    const scope = req.nextUrl.searchParams.get("scope");
    let orgFilter: { role: "supplier" | "ngo"; orgId: string } | undefined;

    if (scope === "mine") {
      const auth = await getAuthContext(req);
      if (auth?.organisation && (auth.user.role === "supplier" || auth.user.role === "ngo")) {
        orgFilter = { role: auth.user.role, orgId: auth.organisation.id };
      }
    }

    const [real, demo] = await Promise.all([
      computeMetrics(false, orgFilter),
      computeMetrics(true, orgFilter),
    ]);

    return NextResponse.json({
      real,
      demo,
      hasRealDeliveries: real.completedDeliveries > 0,
      methodology: {
        kgPerPortion: EST_KG_PER_PORTION,
        co2ePerKgFood: EST_CO2E_PER_KG_FOOD,
        note: "Only NGO-confirmed completed deliveries are counted in confirmed impact. Weight and CO2e are indicative estimates, not audited emissions certificates.",
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
