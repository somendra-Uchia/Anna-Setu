import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import {
  foodBatches,
  foodListings,
  locations,
  organisations,
  ngoCapacities,
} from "@/db/schema";
import { and, desc, eq, inArray } from "drizzle-orm";
import { requireRole } from "@/lib/auth";
import { expireElapsedBatches } from "@/lib/safety";
import { evaluateBatchMatch } from "@/lib/geo";
import { handleApiError } from "@/lib/format";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    await expireElapsedBatches();
    const check = await requireRole(req, ["ngo", "admin", "volunteer"]);
    if ("error" in check) return check.error;

    const { user, organisation } = check.auth;
    const sp = req.nextUrl.searchParams;
    const latParam = sp.get("lat");
    const lngParam = sp.get("lng");
    const radiusParam = sp.get("radiusKm");
    const dietFilter = sp.get("diet");
    const categoryFilter = sp.get("category");
    const search = (sp.get("q") || "").trim().toLowerCase();
    const includeUnavailable = sp.get("includeUnavailable") === "true";

    let capacity = null;
    let ngoLocations: (typeof locations.$inferSelect)[] = [];
    if (user.role === "ngo" && organisation) {
      const [cap] = await db
        .select()
        .from(ngoCapacities)
        .where(eq(ngoCapacities.organisationId, organisation.id))
        .limit(1);
      capacity = cap ?? null;
      ngoLocations = await db
        .select()
        .from(locations)
        .where(eq(locations.organisationId, organisation.id))
        .orderBy(desc(locations.isDefault));
    }

    const defaultLoc = ngoLocations[0] ?? null;
    const refLat = latParam ? Number(latParam) : defaultLoc?.latitude ?? 12.9352;
    const refLng = lngParam ? Number(lngParam) : defaultLoc?.longitude ?? 77.6101;
    const radiusKm = radiusParam
      ? Math.max(1, Math.min(100, Number(radiusParam)))
      : capacity?.maxRadiusKm ?? 20;

    const statuses = includeUnavailable
      ? ["available", "partially_allocated", "fully_allocated", "expired", "rejected"]
      : ["available", "partially_allocated"];

    const rows = await db
      .select({
        batch: foodBatches,
        listing: foodListings,
        pickupLocation: locations,
        supplier: {
          id: organisations.id,
          name: organisations.name,
          orgType: organisations.orgType,
          city: organisations.city,
          verificationStatus: organisations.verificationStatus,
        },
      })
      .from(foodBatches)
      .innerJoin(foodListings, eq(foodBatches.listingId, foodListings.id))
      .innerJoin(locations, eq(foodListings.pickupLocationId, locations.id))
      .innerJoin(organisations, eq(foodListings.supplierOrgId, organisations.id))
      .where(
        and(
          inArray(foodBatches.status, statuses as (typeof foodBatches.$inferSelect.status)[]),
          eq(organisations.verificationStatus, "approved")
        )
      )
      .orderBy(foodBatches.safeTillAt);

    const items = rows
      .filter((r) => {
        if (dietFilter && dietFilter !== "all" && r.batch.dietType !== dietFilter) return false;
        if (categoryFilter && categoryFilter !== "all" && r.batch.foodCategory !== categoryFilter)
          return false;
        if (search) {
          const hay = `${r.batch.dishName} ${r.listing.eventName} ${r.supplier.name} ${r.pickupLocation.address} ${r.batch.batchCode}`.toLowerCase();
          if (!hay.includes(search)) return false;
        }
        return true;
      })
      .map((r) => {
        const match = evaluateBatchMatch({
          batchStatus: r.batch.status,
          safetyStatus: r.batch.safetyStatus,
          safeTillAt: r.batch.safeTillAt,
          remainingPortions: r.batch.remainingPortions,
          dietType: r.batch.dietType,
          storageType: r.batch.storageType,
          pickupLat: r.pickupLocation.latitude,
          pickupLng: r.pickupLocation.longitude,
          ngoLat: refLat,
          ngoLng: refLng,
          ngoVerified:
            user.role === "admin" || organisation?.verificationStatus === "approved",
          ngoAccepting: capacity ? capacity.isAcceptingFood : true,
          ngoAvailablePortions: capacity ? capacity.currentAvailablePortions : 9999,
          ngoAcceptedDiets: capacity ? capacity.acceptedDietTypes : [],
          ngoSupportedStorage: capacity ? capacity.supportedStorageTypes : [],
          maxRadiusKm: radiusKm,
        });

        return {
          batch: r.batch,
          listing: {
            id: r.listing.id,
            listingCode: r.listing.listingCode,
            eventName: r.listing.eventName,
            eventType: r.listing.eventType,
            pickupWindowStart: r.listing.pickupWindowStart,
            pickupWindowEnd: r.listing.pickupWindowEnd,
            additionalNotes: r.listing.additionalNotes,
          },
          pickupLocation: {
            id: r.pickupLocation.id,
            name: r.pickupLocation.name,
            address: r.pickupLocation.address,
            city: r.pickupLocation.city,
            landmark: r.pickupLocation.landmark,
            latitude: r.pickupLocation.latitude,
            longitude: r.pickupLocation.longitude,
          },
          supplier: r.supplier,
          match,
        };
      })
      .sort((a, b) => {
        if (a.match.isClaimable !== b.match.isClaimable) {
          return a.match.isClaimable ? -1 : 1;
        }
        return b.match.matchScore - a.match.matchScore;
      });

    return NextResponse.json({
      items,
      reference: { lat: refLat, lng: refLng, radiusKm },
      capacity,
      dropLocations: ngoLocations,
      serverTime: new Date().toISOString(),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
