import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { ngoCapacities } from "@/db/schema";
import { eq } from "drizzle-orm";
import { requireRole } from "@/lib/auth";
import { handleApiError } from "@/lib/format";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const check = await requireRole(req, ["ngo"]);
    if ("error" in check) return check.error;
    const org = check.auth.organisation;
    if (!org) return NextResponse.json({ capacity: null });

    let [cap] = await db
      .select()
      .from(ngoCapacities)
      .where(eq(ngoCapacities.organisationId, org.id))
      .limit(1);

    if (!cap) {
      [cap] = await db
        .insert(ngoCapacities)
        .values({ organisationId: org.id })
        .returning();
    }

    return NextResponse.json({ capacity: cap });
  } catch (err) {
    return handleApiError(err);
  }
}

const schema = z.object({
  dailyCapacityPortions: z.number().int().min(0).max(50000),
  currentAvailablePortions: z.number().int().min(0).max(50000),
  peopleServedDaily: z.number().int().min(0).max(50000),
  isAcceptingFood: z.boolean(),
  acceptedDietTypes: z.array(z.enum(["veg", "non_veg", "vegan"])).min(1),
  supportedStorageTypes: z
    .array(z.enum(["hot_holding", "chilled", "ambient_sealed", "frozen"]))
    .min(1),
  maxRadiusKm: z.number().int().min(1).max(100),
  operatingNotes: z.string().max(500).optional(),
});

export async function PUT(req: NextRequest) {
  try {
    const check = await requireRole(req, ["ngo"]);
    if ("error" in check) return check.error;
    const org = check.auth.organisation;
    if (!org) return NextResponse.json({ error: "Organisation required" }, { status: 400 });

    const body = schema.parse(await req.json());
    if (body.currentAvailablePortions > body.dailyCapacityPortions) {
      return NextResponse.json(
        { error: "Current available capacity cannot exceed daily capacity." },
        { status: 400 }
      );
    }

    const [existing] = await db
      .select()
      .from(ngoCapacities)
      .where(eq(ngoCapacities.organisationId, org.id))
      .limit(1);

    let updated;
    if (existing) {
      [updated] = await db
        .update(ngoCapacities)
        .set({ ...body, operatingNotes: body.operatingNotes || null, updatedAt: new Date() })
        .where(eq(ngoCapacities.id, existing.id))
        .returning();
    } else {
      [updated] = await db
        .insert(ngoCapacities)
        .values({ organisationId: org.id, ...body, operatingNotes: body.operatingNotes || null })
        .returning();
    }

    return NextResponse.json({ ok: true, capacity: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
