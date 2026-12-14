import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import {
  organisations,
  organisationDocuments,
  users,
  verificationRecords,
} from "@/db/schema";
import { desc, eq, inArray } from "drizzle-orm";
import { requireRole } from "@/lib/auth";
import { logAudit, createNotification } from "@/lib/audit";
import { handleApiError } from "@/lib/format";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const check = await requireRole(req, ["admin"]);
    if ("error" in check) return check.error;

    const [orgs, volunteers] = await Promise.all([
      db.select().from(organisations).orderBy(desc(organisations.createdAt)),
      db
        .select({
          id: users.id,
          phone: users.phone,
          fullName: users.fullName,
          email: users.email,
          city: users.city,
          vehicleType: users.vehicleType,
          vehicleNumber: users.vehicleNumber,
          isAvailable: users.isAvailable,
          verificationStatus: users.verificationStatus,
          isDemo: users.isDemo,
          createdAt: users.createdAt,
        })
        .from(users)
        .where(eq(users.role, "volunteer"))
        .orderBy(desc(users.createdAt)),
    ]);

    const orgIds = orgs.map((o) => o.id);
    const docs = orgIds.length
      ? await db
          .select()
          .from(organisationDocuments)
          .where(inArray(organisationDocuments.organisationId, orgIds))
      : [];

    const docMap = new Map<string, typeof docs>();
    for (const d of docs) {
      const arr = docMap.get(d.organisationId) || [];
      arr.push(d);
      docMap.set(d.organisationId, arr);
    }

    return NextResponse.json({
      organisations: orgs.map((o) => ({ ...o, documents: docMap.get(o.id) || [] })),
      volunteers,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

const patchSchema = z.object({
  targetType: z.enum(["organisation", "volunteer"]),
  targetId: z.string().uuid(),
  status: z.enum(["approved", "rejected", "under_review", "suspended"]),
  notes: z.string().max(500).optional(),
});

export async function PATCH(req: NextRequest) {
  try {
    const check = await requireRole(req, ["admin"]);
    if ("error" in check) return check.error;
    const body = patchSchema.parse(await req.json());
    const now = new Date();

    if (body.targetType === "organisation") {
      const [org] = await db
        .select()
        .from(organisations)
        .where(eq(organisations.id, body.targetId))
        .limit(1);
      if (!org) return NextResponse.json({ error: "Organisation not found" }, { status: 404 });

      await db.transaction(async (tx) => {
        await tx
          .update(organisations)
          .set({
            verificationStatus: body.status,
            verificationNotes: body.notes || null,
            verifiedAt: body.status === "approved" ? now : org.verifiedAt,
            verifiedBy: check.auth.user.id,
            updatedAt: now,
          })
          .where(eq(organisations.id, org.id));

        await tx
          .update(users)
          .set({ verificationStatus: body.status, updatedAt: now })
          .where(eq(users.id, org.ownerUserId));

        if (body.status === "approved") {
          await tx
            .update(organisationDocuments)
            .set({ status: "approved" })
            .where(eq(organisationDocuments.organisationId, org.id));
        }

        await tx.insert(verificationRecords).values({
          targetType: "organisation",
          targetId: org.id,
          previousStatus: org.verificationStatus,
          newStatus: body.status,
          reviewedBy: check.auth.user.id,
          notes: body.notes || null,
        });
      });

      await logAudit({
        actorUserId: check.auth.user.id,
        actorRole: "admin",
        action: `ORG_${body.status.toUpperCase()}`,
        entityType: "organisation",
        entityId: org.id,
        summary: `Set ${org.role} "${org.name}" verification status to ${body.status}.`,
      });

      await createNotification({
        userId: org.ownerUserId,
        title: `Verification status: ${body.status.toUpperCase()}`,
        message:
          body.status === "approved"
            ? `${org.name} has been verified! You now have full operational access.`
            : `${org.name} status updated to ${body.status}. ${body.notes || ""}`,
        category: "verification",
        linkUrl: org.role === "supplier" ? "/supplier" : "/ngo",
      });
    } else {
      const [vol] = await db
        .select()
        .from(users)
        .where(eq(users.id, body.targetId))
        .limit(1);
      if (!vol) return NextResponse.json({ error: "Volunteer not found" }, { status: 404 });

      await db.transaction(async (tx) => {
        await tx
          .update(users)
          .set({ verificationStatus: body.status, updatedAt: now })
          .where(eq(users.id, vol.id));

        await tx.insert(verificationRecords).values({
          targetType: "user",
          targetId: vol.id,
          previousStatus: vol.verificationStatus,
          newStatus: body.status,
          reviewedBy: check.auth.user.id,
          notes: body.notes || null,
        });
      });

      await logAudit({
        actorUserId: check.auth.user.id,
        actorRole: "admin",
        action: `VOLUNTEER_${body.status.toUpperCase()}`,
        entityType: "user",
        entityId: vol.id,
        summary: `Set volunteer "${vol.fullName || vol.phone}" status to ${body.status}.`,
      });

      await createNotification({
        userId: vol.id,
        title: `Volunteer verification: ${body.status.toUpperCase()}`,
        message:
          body.status === "approved"
            ? "You are verified and can now accept food rescue tasks."
            : `Your verification status is now ${body.status}. ${body.notes || ""}`,
        category: "verification",
        linkUrl: "/volunteer",
      });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
