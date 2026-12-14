import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import {
  volunteerTasks,
  allocations,
  foodBatches,
  foodSafetyChecks,
  uploadedEvidence,
} from "@/db/schema";
import { eq } from "drizzle-orm";
import { requireRole } from "@/lib/auth";
import { canTransitionTask, getSafetyRule, TaskStatus } from "@/lib/safety";
import { logAudit, createNotification } from "@/lib/audit";
import { handleApiError } from "@/lib/format";

const schema = z.object({
  temperatureC: z.number().min(-40).max(120).nullable().optional(),
  tempSource: z.string().max(40).default("digital_probe"),
  photoUrl: z.string().min(1, "Pickup photograph evidence is required").max(400),
  packagingIntact: z.boolean().default(true),
  noOdourOrSpoilage: z.boolean().default(true),
  notes: z.string().max(400).optional(),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const check = await requireRole(req, ["volunteer", "admin"]);
    if ("error" in check) return check.error;
    const { id } = await context.params;
    const { user } = check.auth;
    const body = schema.parse(await req.json());

    const result = await db.transaction(async (tx) => {
      const [task] = await tx
        .select()
        .from(volunteerTasks)
        .where(eq(volunteerTasks.id, id))
        .limit(1);

      if (!task) return { error: "Task not found.", status: 404 as const };
      if (user.role === "volunteer" && task.volunteerUserId !== user.id) {
        return { error: "Forbidden", status: 403 as const };
      }

      // Allow pickup confirmation from arrived_at_pickup (or accepted/travelling for quick flow? No, enforce valid state machine or arrived_at_pickup)
      if (!canTransitionTask(task.status as TaskStatus, "picked_up")) {
        return {
          error: `Please mark "Arrived at Pickup" before confirming pickup (current: ${task.status}).`,
          status: 400 as const,
        };
      }

      const [alloc] = await tx
        .select()
        .from(allocations)
        .where(eq(allocations.id, task.allocationId))
        .limit(1);
      const [batch] = await tx
        .select()
        .from(foodBatches)
        .where(eq(foodBatches.id, alloc.batchId))
        .limit(1);

      const rule = await getSafetyRule(batch.foodCategory, batch.storageType);
      if (
        rule.requiresTempReading &&
        (body.temperatureC === null || body.temperatureC === undefined)
      ) {
        return {
          error: "A pickup temperature reading is required for this food category.",
          status: 400 as const,
        };
      }

      let safetyResult: "passed" | "failed" = "passed";
      let failReason = "";
      if (!body.packagingIntact || !body.noOdourOrSpoilage) {
        safetyResult = "failed";
        failReason = "Pickup inspection failed: packaging compromised or spoilage noted.";
      } else if (body.temperatureC !== null && body.temperatureC !== undefined) {
        if (rule.minTempC !== null && body.temperatureC < rule.minTempC) {
          safetyResult = "failed";
          failReason = `Pickup temp ${body.temperatureC}°C is below safe minimum ${rule.minTempC}°C.`;
        } else if (rule.maxTempC !== null && body.temperatureC > rule.maxTempC) {
          safetyResult = "failed";
          failReason = `Pickup temp ${body.temperatureC}°C exceeds safe maximum ${rule.maxTempC}°C.`;
        }
      }

      const now = new Date();
      await tx.insert(foodSafetyChecks).values({
        batchId: batch.id,
        recordedBy: user.id,
        stage: "pickup",
        temperatureC: body.temperatureC ?? null,
        tempSource: body.tempSource,
        unservedConfirmed: true,
        packagingIntact: body.packagingIntact,
        cleanUtensils: true,
        noOdourOrSpoilage: body.noOdourOrSpoilage,
        labelledProperly: true,
        result: safetyResult,
        notes: failReason || body.notes || "Verified at pickup.",
      });

      await tx.insert(uploadedEvidence).values({
        entityType: "task",
        entityId: task.id,
        evidenceType: "pickup_photo",
        fileName: body.photoUrl.split("/").pop() || "pickup.jpg",
        fileUrl: body.photoUrl,
        mimeType: "image/jpeg",
        fileSize: 0,
        isPrivate: false,
        uploadedBy: user.id,
      });

      if (safetyResult === "failed") {
        await tx
          .update(volunteerTasks)
          .set({
            status: "failed",
            pickupTempC: body.temperatureC ?? null,
            pickupPhotoUrl: body.photoUrl,
            failureReason: failReason,
            updatedAt: now,
          })
          .where(eq(volunteerTasks.id, id));
        await tx
          .update(allocations)
          .set({ status: "failed", cancellationReason: failReason, updatedAt: now })
          .where(eq(allocations.id, alloc.id));
        await tx
          .update(foodBatches)
          .set({
            safetyStatus: "failed",
            status: "rejected",
            rejectionReason: failReason,
            updatedAt: now,
          })
          .where(eq(foodBatches.id, batch.id));

        return { safetyFailed: true as const, failReason, task, alloc, batch };
      }

      const [updated] = await tx
        .update(volunteerTasks)
        .set({
          status: "picked_up",
          pickedUpAt: now,
          pickupTempC: body.temperatureC ?? null,
          pickupPhotoUrl: body.photoUrl,
          pickupNotes: body.notes || null,
          updatedAt: now,
        })
        .where(eq(volunteerTasks.id, id))
        .returning();

      await tx
        .update(allocations)
        .set({ status: "picked_up", updatedAt: now })
        .where(eq(allocations.id, alloc.id));

      return { safetyFailed: false as const, updated, alloc, batch };
    });

    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    if (result.safetyFailed) {
      await logAudit({
        actorUserId: user.id,
        actorRole: user.role,
        action: "PICKUP_SAFETY_FAILED",
        entityType: "volunteer_task",
        entityId: id,
        summary: `Pickup halted for ${result.task.taskCode}: ${result.failReason}`,
      });
      return NextResponse.json(
        {
          ok: false,
          safetyFailed: true,
          error: `Pickup halted for food safety: ${result.failReason}`,
        },
        { status: 422 }
      );
    }

    await logAudit({
      actorUserId: user.id,
      actorRole: user.role,
      action: "PICKUP_CONFIRMED",
      entityType: "volunteer_task",
      entityId: id,
      summary: `Picked up ${result.alloc.allocatedPortions} portions for ${result.updated.taskCode} (temp: ${body.temperatureC ?? "N/A"}°C).`,
    });

    await createNotification({
      userId: result.alloc.claimedBy,
      title: `Food picked up (${result.batch.batchCode})`,
      message: `Volunteer collected ${result.alloc.allocatedPortions} portions and is heading to your drop location.`,
      category: "task",
      linkUrl: "/ngo/incoming",
    });

    return NextResponse.json({ ok: true, task: result.updated });
  } catch (err) {
    return handleApiError(err);
  }
}
