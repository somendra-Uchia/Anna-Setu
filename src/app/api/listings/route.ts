import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import {
  foodListings,
  foodBatches,
  foodSafetyChecks,
  locations,
  organisations,
  users,
} from "@/db/schema";
import { and, desc, eq, inArray } from "drizzle-orm";
import { requireRole, requireVerifiedOrg, getClientIp } from "@/lib/auth";
import { evaluateBatchSafety, expireElapsedBatches } from "@/lib/safety";
import { generateCode, handleApiError } from "@/lib/format";
import { logAudit, createNotification } from "@/lib/audit";

export const dynamic = "force-dynamic";

const dishSchema = z.object({
  dishName: z.string().min(2, "Dish name is required").max(160),
  foodCategory: z.enum([
    "cooked_hot_meal",
    "cooked_grain_rice",
    "curry_gravy",
    "bread_roti",
    "chilled_dairy_sweet",
    "dry_packaged",
    "bakery",
    "fresh_cut_produce",
  ]),
  dietType: z.enum(["veg", "non_veg", "vegan"]).default("veg"),
  storageType: z.enum(["hot_holding", "chilled", "ambient_sealed", "frozen"]),
  allergens: z.array(z.string()).default([]),
  quantityValue: z.number().positive("Quantity must be greater than 0"),
  quantityUnit: z.string().min(1).max(30).default("kg"),
  totalPortions: z.number().int().min(1, "At least 1 portion required").max(20000),
  allowPartialAllocation: z.boolean().default(true),
  photoUrl: z.string().max(400).optional().or(z.literal("")),
  packagingCondition: z.enum([
    "sealed_food_grade",
    "stainless_chafing",
    "insulated_box",
    "wrapped_clean",
  ]),
  isUnserved: z.boolean(),
  isReturnedPlates: z.boolean().default(false),
  preparedAt: z.string().min(1),
  readyAt: z.string().min(1),
  temperatureC: z.number().min(-40).max(120).nullable().optional(),
  tempSource: z.string().max(40).optional(),
  checklist: z.object({
    cleanUtensils: z.boolean(),
    noOdourOrSpoilage: z.boolean(),
    labelledProperly: z.boolean(),
    packagingIntact: z.boolean(),
  }),
  safetyNotes: z.string().max(400).optional(),
});

const createListingSchema = z.object({
  listingType: z.enum(["immediate", "pre_event"]).default("immediate"),
  eventName: z.string().min(2).max(180),
  eventType: z.string().min(2).max(60),
  eventDate: z.string().min(1),
  expectedGuests: z.number().int().positive().optional().nullable(),
  expectedAvailableAt: z.string().min(1),
  pickupLocationId: z.string().uuid("Select a valid saved pickup location"),
  pickupWindowStart: z.string().min(1),
  pickupWindowEnd: z.string().min(1),
  gateInstructions: z.string().max(400).optional(),
  contactName: z.string().min(2).max(120),
  contactPhone: z.string().min(8).max(20),
  additionalNotes: z.string().max(600).optional(),
  dishes: z.array(dishSchema).min(1, "Add at least one food dish/batch"),
});

export async function GET(req: NextRequest) {
  try {
    await expireElapsedBatches();
    const check = await requireRole(req, ["supplier", "ngo", "admin"]);
    if ("error" in check) return check.error;

    const { user, organisation } = check.auth;
    const typeFilter = req.nextUrl.searchParams.get("type");

    let rows;
    if (user.role === "supplier") {
      if (!organisation) return NextResponse.json({ listings: [], serverTime: new Date().toISOString() });
      const conditions = [eq(foodListings.supplierOrgId, organisation.id)];
      if (typeFilter === "pre_event" || typeFilter === "immediate") {
        conditions.push(eq(foodListings.listingType, typeFilter));
      }
      rows = await db
        .select()
        .from(foodListings)
        .where(and(...conditions))
        .orderBy(desc(foodListings.createdAt));
    } else {
      rows = await db
        .select()
        .from(foodListings)
        .orderBy(desc(foodListings.createdAt))
        .limit(100);
    }

    const listingIds = rows.map((r) => r.id);
    const locIds = Array.from(new Set(rows.map((r) => r.pickupLocationId)));
    const orgIds = Array.from(new Set(rows.map((r) => r.supplierOrgId)));

    const [batches, locs, orgs] = await Promise.all([
      listingIds.length
        ? db.select().from(foodBatches).where(inArray(foodBatches.listingId, listingIds))
        : Promise.resolve([]),
      locIds.length
        ? db.select().from(locations).where(inArray(locations.id, locIds))
        : Promise.resolve([]),
      orgIds.length
        ? db
            .select({ id: organisations.id, name: organisations.name, orgType: organisations.orgType, city: organisations.city })
            .from(organisations)
            .where(inArray(organisations.id, orgIds))
        : Promise.resolve([]),
    ]);

    const locMap = new Map(locs.map((l) => [l.id, l]));
    const orgMap = new Map(orgs.map((o) => [o.id, o]));
    const batchMap = new Map<string, typeof batches>();
    for (const b of batches) {
      const arr = batchMap.get(b.listingId) || [];
      arr.push(b);
      batchMap.set(b.listingId, arr);
    }

    const enriched = rows.map((l) => ({
      ...l,
      pickupLocation: locMap.get(l.pickupLocationId) || null,
      supplierOrg: orgMap.get(l.supplierOrgId) || null,
      batches: batchMap.get(l.id) || [],
    }));

    return NextResponse.json({
      listings: enriched,
      serverTime: new Date().toISOString(),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const check = await requireVerifiedOrg(req, "supplier");
    if ("error" in check) return check.error;
    const { auth, organisation } = check;
    const ip = getClientIp(req);

    const body = createListingSchema.parse(await req.json());

    // Verify pickup location belongs to supplier org
    const [pickupLoc] = await db
      .select()
      .from(locations)
      .where(
        and(
          eq(locations.id, body.pickupLocationId),
          eq(locations.organisationId, organisation.id)
        )
      )
      .limit(1);

    if (!pickupLoc) {
      return NextResponse.json(
        { error: "Selected pickup location not found for your organisation." },
        { status: 400 }
      );
    }

    const isPreEvent = body.listingType === "pre_event";
    const pickupStart = new Date(body.pickupWindowStart);
    const pickupEnd = new Date(body.pickupWindowEnd);
    if (pickupEnd.getTime() <= pickupStart.getTime()) {
      return NextResponse.json(
        { error: "Pickup window end must be after start time." },
        { status: 400 }
      );
    }

    // Evaluate food safety for every dish server-side
    const evaluations = await Promise.all(
      body.dishes.map(async (dish) => ({
        dish,
        eval: await evaluateBatchSafety({
          foodCategory: dish.foodCategory,
          storageType: dish.storageType,
          isUnserved: dish.isUnserved,
          isReturnedPlates: dish.isReturnedPlates,
          packagingCondition: dish.packagingCondition,
          preparedAt: new Date(dish.preparedAt),
          readyAt: new Date(dish.readyAt),
          temperatureC: dish.temperatureC ?? null,
          checklist: dish.checklist,
          isPreEvent,
        }),
      }))
    );

    const anyEligible = evaluations.some((e) => e.eval.eligible);
    const listingStatus = isPreEvent
      ? "scheduled"
      : anyEligible
        ? "active"
        : "rejected";

    const created = await db.transaction(async (tx) => {
      const listingCode = generateCode("LST");
      const [listing] = await tx
        .insert(foodListings)
        .values({
          listingCode,
          supplierOrgId: organisation.id,
          createdBy: auth.user.id,
          pickupLocationId: pickupLoc.id,
          listingType: body.listingType,
          eventName: body.eventName,
          eventType: body.eventType,
          eventDate: new Date(body.eventDate),
          expectedGuests: body.expectedGuests ?? null,
          expectedAvailableAt: new Date(body.expectedAvailableAt),
          pickupWindowStart: pickupStart,
          pickupWindowEnd: pickupEnd,
          gateInstructions: body.gateInstructions || pickupLoc.gateInstructions || null,
          contactName: body.contactName,
          contactPhone: body.contactPhone,
          additionalNotes: body.additionalNotes || null,
          status: listingStatus,
          rejectionReason: anyEligible
            ? null
            : "All submitted food batches failed mandatory food-safety eligibility checks.",
          isDemo: organisation.isDemo,
        })
        .returning();

      const createdBatches = [];
      for (const { dish, eval: ev } of evaluations) {
        const batchCode = generateCode("BTH");
        const batchStatus = !ev.eligible
          ? ev.safetyStatus === "expired"
            ? "expired"
            : "rejected"
          : isPreEvent
            ? "pending_safety"
            : "available";

        const [batch] = await tx
          .insert(foodBatches)
          .values({
            batchCode,
            listingId: listing.id,
            dishName: dish.dishName,
            foodCategory: dish.foodCategory,
            dietType: dish.dietType,
            storageType: dish.storageType,
            allergens: dish.allergens,
            quantityValue: dish.quantityValue,
            quantityUnit: dish.quantityUnit,
            totalPortions: dish.totalPortions,
            allocatedPortions: 0,
            remainingPortions: dish.totalPortions,
            allowPartialAllocation: dish.allowPartialAllocation,
            photoUrl: dish.photoUrl || "/images/food-batch-veg.jpg",
            packagingCondition: dish.packagingCondition,
            isUnserved: dish.isUnserved,
            isReturnedPlates: dish.isReturnedPlates,
            preparedAt: new Date(dish.preparedAt),
            readyAt: new Date(dish.readyAt),
            safeTillAt: ev.safeTillAt,
            approvedWindowMinutes: ev.approvedWindowMinutes,
            initialTempC: dish.temperatureC ?? null,
            safetyStatus: ev.safetyStatus,
            status: batchStatus,
            rejectionReason: ev.reasons.length ? ev.reasons.join(" ") : null,
            isDemo: organisation.isDemo,
          })
          .returning();

        await tx.insert(foodSafetyChecks).values({
          batchId: batch.id,
          recordedBy: auth.user.id,
          stage: "listing",
          temperatureC: dish.temperatureC ?? null,
          tempSource: dish.tempSource || (dish.temperatureC != null ? "digital_probe" : "not_applicable"),
          unservedConfirmed: dish.isUnserved && !dish.isReturnedPlates,
          packagingIntact: dish.checklist.packagingIntact,
          cleanUtensils: dish.checklist.cleanUtensils,
          noOdourOrSpoilage: dish.checklist.noOdourOrSpoilage,
          labelledProperly: dish.checklist.labelledProperly,
          checklist: dish.checklist,
          result: ev.safetyStatus,
          notes:
            ev.reasons.length > 0
              ? `Safety check issues: ${ev.reasons.join(" ")}`
              : dish.safetyNotes || "Passed initial supplier safety checklist.",
        });

        createdBatches.push({ ...batch, safetyReasons: ev.reasons });
      }

      return { listing, batches: createdBatches };
    });

    await logAudit({
      actorUserId: auth.user.id,
      actorRole: "supplier",
      action: isPreEvent ? "PRE_EVENT_BOOKED" : "LISTING_CREATED",
      entityType: "food_listing",
      entityId: created.listing.id,
      summary: `Created ${created.listing.listingCode} (${created.batches.length} batch${created.batches.length > 1 ? "es" : ""}) — status: ${listingStatus}.`,
      metadata: {
        eligibleCount: created.batches.filter((b) => b.status === "available" || b.status === "pending_safety").length,
        rejectedCount: created.batches.filter((b) => b.status === "rejected" || b.status === "expired").length,
      },
      ipAddress: ip,
    });

    // Notify verified NGOs when an active listing goes live
    if (listingStatus === "active") {
      const ngoOwners = await db
        .select({ ownerId: organisations.ownerUserId })
        .from(organisations)
        .innerJoin(users, eq(organisations.ownerUserId, users.id))
        .where(
          and(
            eq(organisations.role, "ngo"),
            eq(organisations.verificationStatus, "approved"),
            eq(organisations.city, organisation.city)
          )
        )
        .limit(20);

      const eligiblePortions = created.batches
        .filter((b) => b.status === "available")
        .reduce((sum, b) => sum + b.totalPortions, 0);

      for (const n of ngoOwners) {
        await createNotification({
          userId: n.ownerId,
          title: `New surplus food listed in ${organisation.city}`,
          message: `${organisation.name} listed ${eligiblePortions} eligible portions (${body.eventName}).`,
          category: "listing",
          linkUrl: "/ngo/discover",
        });
      }
    }

    return NextResponse.json(
      {
        ok: true,
        listing: created.listing,
        batches: created.batches,
        anyRejected: created.batches.some((b) => b.status === "rejected" || b.status === "expired"),
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
