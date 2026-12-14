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
import { canTransitionTask, TaskStatus } from "@/lib/safety";
import { logAudit, createNotification } from "@/lib/audit";
import { handleApiError } from "@/lib/format";

const schema = z.object({
  deliveredPortions: z.number().int().min(1),
  receiverName: z.string().min(2, "Receiver name is required").max(120),
  temperatureC: z.number().min(-40).max(120).nullable().optional(),
  photoUrl: z.string().min(1, "Delivery photograph evidence is required").max(400),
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

      if (!canTransitionTask(task.status as TaskStatus, "delivered")) {
        return {
          error: `Task must be in transit or arrived at destination before confirming delivery (current: ${task.status}).`,
          status: 400 as const,
        };
      }

      const [alloc] = await tx
        .select()
        .from(allocations)
        .where(eq(allocations.id, task.allocationId))
        .limit(1);

      if (body.deliveredPortions > alloc.allocatedPortions) {
        return {
          error: `Delivered portions cannot exceed allocated quantity (${alloc.allocatedPortions}).`,
          status: 400 as const,
        };
      }

      const [batch] = await tx
        .select()
        .from(foodBatches)
        .where(eq(foodBatches.id, alloc.batchId))
        .limit(1);

      const now = new Date();
      const [updated] = await tx
        .update(volunteerTasks)
        .set({
          status: "delivered",
          deliveredAt: now,
          deliveredPortions: body.deliveredPortions,
          deliveryTempC: body.temperatureC ?? null,
          receiverName: body.receiverName,
          deliveryPhotoUrl: body.photoUrl,
          deliveryNotes: body.notes || null,
          updatedAt: now,
        })
        .where(eq(volunteerTasks.id, id))
        .returning();

      await tx
        .update(allocations)
        .set({
          status: "delivered",
          deliveredPortions: body.deliveredPortions,
          updatedAt: now,
        })
        .where(eq(allocations.id, alloc.id));

      if (body.temperatureC !== null && body.temperatureC !== undefined) {
        await tx.insert(foodSafetyChecks).values({
          batchId: batch.id,
          recordedBy: user.id,
          stage: "delivery",
          temperatureC: body.temperatureC,
          tempSource: "digital_probe",
          unservedConfirmed: true,
          packagingIntact: true,
          result: "passed",
          notes: body.notes || "Recorded at delivery handover.",
        });
      }

      await tx.insert(uploadedEvidence).values({
        entityType: "task",
        entityId: task.id,
        evidenceType: "delivery_photo",
        fileName: body.photoUrl.split("/").pop() || "delivery.jpg",
        fileUrl: body.photoUrl,
        mimeType: "image/jpeg",
        fileSize: 0,
        isPrivate: false,
        uploadedBy: user.id,
      });

      return { updated, alloc, batch };
    });

    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    await logAudit({
      actorUserId: user.id,
      actorRole: user.role,
      action: "DELIVERY_RECORDED",
      entityType: "volunteer_task",
      entityId: id,
      summary: `Delivered ${body.deliveredPortions} portions for ${result.updated.taskCode} to ${body.receiverName}. Awaiting NGO confirmation.`,
    });

    await createNotification({
      userId: result.alloc.claimedBy,
      title: `Delivery arrived — please confirm receipt`,
      message: `${body.deliveredPortions} portions of ${result.batch.dishName} handed over to ${body.receiverName}. Confirm receipt to record verified impact.`,
      category: "allocation",
      linkUrl: "/ngo/incoming",
    });

    return NextResponse.json({ ok: true, task: result.updated });
  } catch (err) {
    return handleApiError(err);
  }
}
