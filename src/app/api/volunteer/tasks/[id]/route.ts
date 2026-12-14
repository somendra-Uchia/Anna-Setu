import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { volunteerTasks, allocations } from "@/db/schema";
import { eq } from "drizzle-orm";
import { requireRole } from "@/lib/auth";
import { canTransitionTask, TaskStatus } from "@/lib/safety";
import { logAudit, createNotification } from "@/lib/audit";
import { handleApiError } from "@/lib/format";

const patchSchema = z.object({
  status: z.enum([
    "accepted",
    "travelling_to_pickup",
    "arrived_at_pickup",
    "in_transit",
    "arrived_at_destination",
    "failed",
    "cancelled",
  ]),
  reason: z.string().max(300).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const check = await requireRole(req, ["volunteer", "admin"]);
    if ("error" in check) return check.error;
    const { id } = await context.params;
    const { user } = check.auth;
    const body = patchSchema.parse(await req.json());

    if (user.role === "volunteer" && user.verificationStatus !== "approved") {
      return NextResponse.json(
        { error: "Your volunteer profile must be verified before accepting delivery tasks." },
        { status: 403 }
      );
    }

    const result = await db.transaction(async (tx) => {
      const [task] = await tx
        .select()
        .from(volunteerTasks)
        .where(eq(volunteerTasks.id, id))
        .limit(1);

      if (!task) return { error: "Task not found.", status: 404 as const };

      if (
        user.role === "volunteer" &&
        task.volunteerUserId &&
        task.volunteerUserId !== user.id
      ) {
        return { error: "This task is assigned to another volunteer.", status: 403 as const };
      }

      if (!canTransitionTask(task.status as TaskStatus, body.status)) {
        return {
          error: `Invalid status transition from "${task.status}" to "${body.status}".`,
          status: 400 as const,
        };
      }

      const now = new Date();
      const [updated] = await tx
        .update(volunteerTasks)
        .set({
          status: body.status,
          volunteerUserId:
            body.status === "accepted" && !task.volunteerUserId
              ? user.id
              : task.volunteerUserId,
          acceptedAt: body.status === "accepted" ? now : task.acceptedAt,
          assignedAt:
            body.status === "accepted" && !task.assignedAt ? now : task.assignedAt,
          failureReason:
            body.status === "failed" || body.status === "cancelled"
              ? body.reason || "Marked by user"
              : task.failureReason,
          updatedAt: now,
        })
        .where(eq(volunteerTasks.id, id))
        .returning();

      if (body.status === "accepted") {
        await tx
          .update(allocations)
          .set({ status: "volunteer_assigned", updatedAt: now })
          .where(eq(allocations.id, task.allocationId));
      } else if (body.status === "in_transit") {
        await tx
          .update(allocations)
          .set({ status: "in_transit", updatedAt: now })
          .where(eq(allocations.id, task.allocationId));
      } else if (body.status === "failed") {
        await tx
          .update(allocations)
          .set({ status: "failed", updatedAt: now })
          .where(eq(allocations.id, task.allocationId));
      }

      const [alloc] = await tx
        .select()
        .from(allocations)
        .where(eq(allocations.id, task.allocationId))
        .limit(1);

      return { updated, alloc };
    });

    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    await logAudit({
      actorUserId: user.id,
      actorRole: user.role,
      action: `TASK_${body.status.toUpperCase()}`,
      entityType: "volunteer_task",
      entityId: id,
      summary: `Task ${result.updated.taskCode} transitioned to ${body.status}.`,
    });

    if (body.status === "accepted" && result.alloc) {
      await createNotification({
        userId: result.alloc.claimedBy,
        title: `Volunteer accepted ${result.updated.taskCode}`,
        message: `${user.fullName || "A verified volunteer"} is preparing to collect your allocation.`,
        category: "task",
        linkUrl: "/ngo/incoming",
      });
    }

    return NextResponse.json({ ok: true, task: result.updated });
  } catch (err) {
    return handleApiError(err);
  }
}
