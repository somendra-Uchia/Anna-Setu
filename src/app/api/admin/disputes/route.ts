import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { disputes, users } from "@/db/schema";
import { desc, eq, inArray } from "drizzle-orm";
import { requireRole } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { handleApiError } from "@/lib/format";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const check = await requireRole(req, ["admin"]);
    if ("error" in check) return check.error;

    const rows = await db.select().from(disputes).orderBy(desc(disputes.createdAt));
    const reporterIds = Array.from(new Set(rows.map((r) => r.reportedBy)));
    const reporters = reporterIds.length
      ? await db
          .select({ id: users.id, fullName: users.fullName, role: users.role })
          .from(users)
          .where(inArray(users.id, reporterIds))
      : [];
    const repMap = new Map(reporters.map((r) => [r.id, r]));

    return NextResponse.json({
      disputes: rows.map((d) => ({ ...d, reporter: repMap.get(d.reportedBy) || null })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

const patchSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(["open", "investigating", "resolved", "closed"]),
  resolutionNotes: z.string().max(600).optional(),
});

export async function PATCH(req: NextRequest) {
  try {
    const check = await requireRole(req, ["admin"]);
    if ("error" in check) return check.error;
    const body = patchSchema.parse(await req.json());

    const [updated] = await db
      .update(disputes)
      .set({
        status: body.status,
        resolutionNotes: body.resolutionNotes || null,
        resolvedBy: ["resolved", "closed"].includes(body.status) ? check.auth.user.id : null,
        resolvedAt: ["resolved", "closed"].includes(body.status) ? new Date() : null,
      })
      .where(eq(disputes.id, body.id))
      .returning();

    if (!updated) return NextResponse.json({ error: "Dispute not found" }, { status: 404 });

    await logAudit({
      actorUserId: check.auth.user.id,
      actorRole: "admin",
      action: `DISPUTE_${body.status.toUpperCase()}`,
      entityType: "dispute",
      entityId: updated.id,
      summary: `Updated dispute ${updated.disputeCode} to ${body.status}.`,
    });

    return NextResponse.json({ ok: true, dispute: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
