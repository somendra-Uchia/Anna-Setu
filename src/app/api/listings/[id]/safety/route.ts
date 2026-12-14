import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { foodBatches, foodSafetyChecks } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { requireRole } from "@/lib/auth";
import { getSafetyRule } from "@/lib/safety";
import { logAudit } from "@/lib/audit";
import { handleApiError } from "@/lib/format";

const schema = z.object({
  batchId: z.string().uuid(),
  stage: z.enum(["listing", "pickup", "delivery", "admin_inspection"]).default("admin_inspection"),
  temperatureC: z.number().min(-40).max(120).nullable().optional(),
  tempSource: z.string().max(40).default("digital_probe"),
  unservedConfirmed: z.boolean().default(true),
  packagingIntact: z.boolean().default(true),
  cleanUtensils: z.boolean().default(true),
  noOdourOrSpoilage: z.boolean().default(true),
  labelledProperly: z.boolean().default(true),
  notes: z.string().max(400).optional(),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const check = await requireRole(req, ["supplier", "volunteer", "admin"]);
    if ("error" in check) return check.error;
    const { id: listingId } = await context.params;
    const body = schema.parse(await req.json());

    const [batch] = await db
      .select()
      .from(foodBatches)
      .where(and(eq(foodBatches.id, body.batchId), eq(foodBatches.listingId, listingId)))
      .limit(1);

    if (!batch) {
      return NextResponse.json({ error: "Batch not found in listing." }, { status: 404 });
    }

    const rule = await getSafetyRule(batch.foodCategory, batch.storageType);
    let result: "passed" | "failed" = "passed";
    let failReason = "";

    if (!body.unservedConfirmed || !body.packagingIntact || !body.noOdourOrSpoilage) {
      result = "failed";
      failReason = "Failed mandatory physical/hygiene check.";
    } else if (body.temperatureC !== null && body.temperatureC !== undefined) {
      if (rule.minTempC !== null && body.temperatureC < rule.minTempC) {
        result = "failed";
        failReason = `Temperature ${body.temperatureC}°C below minimum ${rule.minTempC}°C.`;
      } else if (rule.maxTempC !== null && body.temperatureC > rule.maxTempC) {
        result = "failed";
        failReason = `Temperature ${body.temperatureC}°C above maximum ${rule.maxTempC}°C.`;
      }
    }

    const [record] = await db
      .insert(foodSafetyChecks)
      .values({
        batchId: batch.id,
        recordedBy: check.auth.user.id,
        stage: body.stage,
        temperatureC: body.temperatureC ?? null,
        tempSource: body.tempSource,
        unservedConfirmed: body.unservedConfirmed,
        packagingIntact: body.packagingIntact,
        cleanUtensils: body.cleanUtensils,
        noOdourOrSpoilage: body.noOdourOrSpoilage,
        labelledProperly: body.labelledProperly,
        result,
        notes: failReason ? `${failReason} ${body.notes || ""}`.trim() : body.notes || null,
      })
      .returning();

    if (result === "failed") {
      await db
        .update(foodBatches)
        .set({
          safetyStatus: "failed",
          status: "rejected",
          rejectionReason: failReason,
          updatedAt: new Date(),
        })
        .where(eq(foodBatches.id, batch.id));
    }

    await logAudit({
      actorUserId: check.auth.user.id,
      actorRole: check.auth.user.role,
      action: "SAFETY_CHECK_RECORDED",
      entityType: "food_batch",
      entityId: batch.id,
      summary: `Safety check (${body.stage}) on ${batch.batchCode}: ${result.toUpperCase()}.`,
      metadata: { temperatureC: body.temperatureC, result },
    });

    return NextResponse.json({ ok: true, safetyCheck: record, result }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
