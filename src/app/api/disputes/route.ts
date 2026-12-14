import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { disputes, users } from "@/db/schema";
import { desc, eq } from "drizzle-orm";
import { requireAuth } from "@/lib/auth";
import { generateCode, handleApiError } from "@/lib/format";
import { logAudit, createNotification } from "@/lib/audit";

export const dynamic = "force-dynamic";

const createSchema = z.object({
  entityType: z.enum(["batch", "allocation", "task", "organisation"]),
  entityId: z.string().uuid(),
  category: z.enum([
    "food_safety",
    "quantity_mismatch",
    "late_pickup",
    "packaging_damage",
    "conduct",
    "other",
  ]),
  severity: z.enum(["low", "medium", "high", "critical"]).default("medium"),
  subject: z.string().min(3).max(160),
  description: z.string().min(10).max(1200),
});

export async function GET(req: NextRequest) {
  try {
    const check = await requireAuth(req);
    if ("error" in check) return check.error;

    const rows =
      check.auth.user.role === "admin"
        ? await db.select().from(disputes).orderBy(desc(disputes.createdAt))
        : await db
            .select()
            .from(disputes)
            .where(eq(disputes.reportedBy, check.auth.user.id))
            .orderBy(desc(disputes.createdAt));

    return NextResponse.json({ disputes: rows });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const check = await requireAuth(req);
    if ("error" in check) return check.error;
    const body = createSchema.parse(await req.json());

    const [created] = await db
      .insert(disputes)
      .values({
        disputeCode: generateCode("DSP"),
        reportedBy: check.auth.user.id,
        entityType: body.entityType,
        entityId: body.entityId,
        category: body.category,
        severity: body.severity,
        subject: body.subject,
        description: body.description,
        isDemo: check.auth.user.isDemo,
      })
      .returning();

    await logAudit({
      actorUserId: check.auth.user.id,
      actorRole: check.auth.user.role,
      action: "DISPUTE_REPORTED",
      entityType: "dispute",
      entityId: created.id,
      summary: `Reported ${body.severity} incident ${created.disputeCode}: ${body.subject}`,
    });

    const admins = await db.select({ id: users.id }).from(users).where(eq(users.role, "admin"));
    for (const a of admins) {
      await createNotification({
        userId: a.id,
        title: `New ${body.severity} incident: ${created.disputeCode}`,
        message: body.subject,
        category: "dispute",
        linkUrl: "/admin/disputes",
      });
    }

    return NextResponse.json({ ok: true, dispute: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
