import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { organisations, organisationDocuments } from "@/db/schema";
import { eq, desc } from "drizzle-orm";
import { requireRole } from "@/lib/auth";
import { handleApiError } from "@/lib/format";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const check = await requireRole(req, ["supplier", "ngo", "admin"]);
    if ("error" in check) return check.error;

    if (check.auth.user.role === "admin") {
      const all = await db.select().from(organisations).orderBy(desc(organisations.createdAt));
      return NextResponse.json({ organisations: all });
    }

    const org = check.auth.organisation;
    if (!org) return NextResponse.json({ organisation: null, documents: [] });

    const documents = await db
      .select()
      .from(organisationDocuments)
      .where(eq(organisationDocuments.organisationId, org.id))
      .orderBy(desc(organisationDocuments.createdAt));

    return NextResponse.json({ organisation: org, documents });
  } catch (err) {
    return handleApiError(err);
  }
}

const updateSchema = z.object({
  name: z.string().min(2).max(160).optional(),
  registrationNumber: z.string().max(100).optional(),
  fssaiLicense: z.string().max(40).optional(),
  contactName: z.string().min(2).max(120).optional(),
  contactPhone: z.string().min(8).max(20).optional(),
  contactEmail: z.string().email().optional().or(z.literal("")),
  city: z.string().min(2).max(80).optional(),
  state: z.string().min(2).max(80).optional(),
  description: z.string().max(600).optional(),
});

export async function PATCH(req: NextRequest) {
  try {
    const check = await requireRole(req, ["supplier", "ngo"]);
    if ("error" in check) return check.error;
    const org = check.auth.organisation;
    if (!org) {
      return NextResponse.json({ error: "No organisation found." }, { status: 404 });
    }
    const body = updateSchema.parse(await req.json());

    const [updated] = await db
      .update(organisations)
      .set({
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.registrationNumber !== undefined ? { registrationNumber: body.registrationNumber } : {}),
        ...(body.fssaiLicense !== undefined ? { fssaiLicense: body.fssaiLicense } : {}),
        ...(body.contactName !== undefined ? { contactName: body.contactName } : {}),
        ...(body.contactPhone !== undefined ? { contactPhone: body.contactPhone } : {}),
        ...(body.contactEmail !== undefined ? { contactEmail: body.contactEmail || null } : {}),
        ...(body.city !== undefined ? { city: body.city } : {}),
        ...(body.state !== undefined ? { state: body.state } : {}),
        ...(body.description !== undefined ? { description: body.description } : {}),
        updatedAt: new Date(),
      })
      .where(eq(organisations.id, org.id))
      .returning();

    return NextResponse.json({ ok: true, organisation: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
