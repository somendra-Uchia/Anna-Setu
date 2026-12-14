import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { locations } from "@/db/schema";
import { and, desc, eq } from "drizzle-orm";
import { requireRole } from "@/lib/auth";
import { handleApiError } from "@/lib/format";

export const dynamic = "force-dynamic";

const createSchema = z.object({
  name: z.string().min(2).max(140),
  address: z.string().min(5).max(300),
  city: z.string().min(2).max(80).default("Bengaluru"),
  state: z.string().min(2).max(80).default("Karnataka"),
  pincode: z.string().max(12).optional(),
  landmark: z.string().max(160).optional(),
  gateInstructions: z.string().max(400).optional(),
  contactName: z.string().max(120).optional(),
  contactPhone: z.string().max(20).optional(),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  locationType: z.enum(["pickup", "drop", "both"]).default("pickup"),
  isDefault: z.boolean().default(false),
});

export async function GET(req: NextRequest) {
  try {
    const check = await requireRole(req, ["supplier", "ngo", "admin"]);
    if ("error" in check) return check.error;

    if (check.auth.user.role === "admin") {
      const rows = await db.select().from(locations).orderBy(desc(locations.createdAt));
      return NextResponse.json({ locations: rows });
    }

    const org = check.auth.organisation;
    if (!org) return NextResponse.json({ locations: [] });

    const rows = await db
      .select()
      .from(locations)
      .where(eq(locations.organisationId, org.id))
      .orderBy(desc(locations.isDefault), desc(locations.createdAt));

    return NextResponse.json({ locations: rows });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const check = await requireRole(req, ["supplier", "ngo"]);
    if ("error" in check) return check.error;
    const org = check.auth.organisation;
    if (!org) {
      return NextResponse.json({ error: "Organisation required." }, { status: 400 });
    }

    const body = createSchema.parse(await req.json());

    const created = await db.transaction(async (tx) => {
      if (body.isDefault) {
        await tx
          .update(locations)
          .set({ isDefault: false })
          .where(eq(locations.organisationId, org.id));
      }
      const existing = await tx
        .select({ id: locations.id })
        .from(locations)
        .where(eq(locations.organisationId, org.id))
        .limit(1);

      const [loc] = await tx
        .insert(locations)
        .values({
          organisationId: org.id,
          userId: check.auth.user.id,
          name: body.name,
          address: body.address,
          city: body.city,
          state: body.state,
          pincode: body.pincode || null,
          landmark: body.landmark || null,
          gateInstructions: body.gateInstructions || null,
          contactName: body.contactName || org.contactName,
          contactPhone: body.contactPhone || org.contactPhone,
          latitude: body.latitude,
          longitude: body.longitude,
          locationType: body.locationType,
          isDefault: body.isDefault || existing.length === 0,
        })
        .returning();
      return loc;
    });

    return NextResponse.json({ ok: true, location: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const check = await requireRole(req, ["supplier", "ngo"]);
    if ("error" in check) return check.error;
    const org = check.auth.organisation;
    const id = req.nextUrl.searchParams.get("id");
    if (!org || !id) {
      return NextResponse.json({ error: "Location ID required." }, { status: 400 });
    }
    await db
      .delete(locations)
      .where(and(eq(locations.id, id), eq(locations.organisationId, org.id)));
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
