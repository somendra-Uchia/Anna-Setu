import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import {
  volunteerTasks,
  allocations,
  foodBatches,
  foodListings,
  locations,
  organisations,
  users,
} from "@/db/schema";
import { desc, eq, inArray, or } from "drizzle-orm";
import { requireRole } from "@/lib/auth";
import { expireElapsedBatches } from "@/lib/safety";
import { handleApiError } from "@/lib/format";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    await expireElapsedBatches();
    const check = await requireRole(req, ["volunteer", "admin"]);
    if ("error" in check) return check.error;

    const { user } = check.auth;
    const scope = req.nextUrl.searchParams.get("scope") || "all";

    let rows;
    if (user.role === "admin") {
      rows = await db
        .select()
        .from(volunteerTasks)
        .orderBy(desc(volunteerTasks.createdAt))
        .limit(200);
    } else if (scope === "open") {
      rows = await db
        .select()
        .from(volunteerTasks)
        .where(eq(volunteerTasks.status, "open"))
        .orderBy(desc(volunteerTasks.createdAt));
    } else if (scope === "mine") {
      rows = await db
        .select()
        .from(volunteerTasks)
        .where(eq(volunteerTasks.volunteerUserId, user.id))
        .orderBy(desc(volunteerTasks.createdAt));
    } else {
      rows = await db
        .select()
        .from(volunteerTasks)
        .where(
          or(
            eq(volunteerTasks.volunteerUserId, user.id),
            eq(volunteerTasks.status, "open")
          )
        )
        .orderBy(desc(volunteerTasks.createdAt));
    }

    const allocIds = rows.map((r) => r.allocationId);
    const allocs = allocIds.length
      ? await db.select().from(allocations).where(inArray(allocations.id, allocIds))
      : [];
    const batchIds = Array.from(new Set(allocs.map((a) => a.batchId)));
    const batches = batchIds.length
      ? await db.select().from(foodBatches).where(inArray(foodBatches.id, batchIds))
      : [];
    const listingIds = Array.from(new Set(batches.map((b) => b.listingId)));
    const listings = listingIds.length
      ? await db.select().from(foodListings).where(inArray(foodListings.id, listingIds))
      : [];

    const locIds = Array.from(
      new Set([
        ...allocs.map((a) => a.dropLocationId),
        ...listings.map((l) => l.pickupLocationId),
      ])
    );
    const orgIds = Array.from(
      new Set([
        ...allocs.map((a) => a.ngoOrgId),
        ...listings.map((l) => l.supplierOrgId),
      ])
    );
    const volIds = Array.from(
      new Set(rows.map((r) => r.volunteerUserId).filter((v): v is string => Boolean(v)))
    );

    const [locs, orgs, vols] = await Promise.all([
      locIds.length ? db.select().from(locations).where(inArray(locations.id, locIds)) : [],
      orgIds.length
        ? db
            .select({ id: organisations.id, name: organisations.name, orgType: organisations.orgType, city: organisations.city })
            .from(organisations)
            .where(inArray(organisations.id, orgIds))
        : [],
      volIds.length
        ? db
            .select({ id: users.id, fullName: users.fullName, vehicleType: users.vehicleType, phone: users.phone })
            .from(users)
            .where(inArray(users.id, volIds))
        : [],
    ]);

    const allocMap = new Map(allocs.map((a) => [a.id, a]));
    const batchMap = new Map(batches.map((b) => [b.id, b]));
    const listingMap = new Map(listings.map((l) => [l.id, l]));
    const locMap = new Map(locs.map((l) => [l.id, l]));
    const orgMap = new Map(orgs.map((o) => [o.id, o]));
    const volMap = new Map(vols.map((v) => [v.id, v]));

    const enriched = rows.map((t) => {
      const allocation = allocMap.get(t.allocationId) || null;
      const batch = allocation ? batchMap.get(allocation.batchId) || null : null;
      const listing = batch ? listingMap.get(batch.listingId) || null : null;
      return {
        ...t,
        volunteer: t.volunteerUserId ? volMap.get(t.volunteerUserId) || null : null,
        allocation,
        batch,
        listing,
        supplierOrg: listing ? orgMap.get(listing.supplierOrgId) || null : null,
        ngoOrg: allocation ? orgMap.get(allocation.ngoOrgId) || null : null,
        pickupLocation: listing ? locMap.get(listing.pickupLocationId) || null : null,
        dropLocation: allocation ? locMap.get(allocation.dropLocationId) || null : null,
      };
    });

    return NextResponse.json({ tasks: enriched, serverTime: new Date().toISOString() });
  } catch (err) {
    return handleApiError(err);
  }
}
