import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { safetyConfigs } from "@/db/schema";
import { asc, eq } from "drizzle-orm";
import { requireRole } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { handleApiError } from "@/lib/format";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const check = await requireRole(req, ["admin", "supplier"]);
    if ("error" in check) return check.error;

    const rules = await db
      .select()
      .from(safetyConfigs)
      .orderBy(asc(safetyConfigs.foodCategory), asc(safetyConfigs.storageType));

    return NextResponse.json({ rules });
  } catch (err) {
    return handleApiError(err);
  }
}

const updateSchema = z.object({
  id: z.string().uuid(),
  maxWindowMinutes: z.number().int().min(30).max(2880),
  warningBeforeMinutes: z.number().int().min(10).max(360),
  minTempC: z.number().min(-40).max(100).nullable(),
  maxTempC: z.number().min(-40).max(120).nullable(),
  requiresTempReading: z.boolean(),
  notes: z.string().max(400).optional(),
});

export async function PUT(req: NextRequest) {
  try {
    const check = await requireRole(req, ["admin"]);
    if ("error" in check) return check.error;
    const body = updateSchema.parse(await req.json());

    const [updated] = await db
      .update(safetyConfigs)
      .set({
        maxWindowMinutes: body.maxWindowMinutes,
        warningBeforeMinutes: body.warningBeforeMinutes,
        minTempC: body.minTempC,
        maxTempC: body.maxTempC,
        requiresTempReading: body.requiresTempReading,
        notes: body.notes || null,
        updatedBy: check.auth.user.id,
        updatedAt: new Date(),
      })
      .where(eq(safetyConfigs.id, body.id))
      .returning();

    if (!updated) return NextResponse.json({ error: "Rule not found" }, { status: 404 });

    await logAudit({
      actorUserId: check.auth.user.id,
      actorRole: "admin",
      action: "SAFETY_CONFIG_UPDATED",
      entityType: "safety_config",
      entityId: updated.id,
      summary: `Updated safety rule ${updated.foodCategory} / ${updated.storageType} (${updated.maxWindowMinutes} min).`,
    });

    return NextResponse.json({ ok: true, rule: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
