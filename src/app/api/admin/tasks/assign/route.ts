import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { volunteerTasks, allocations, users } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { requireRole } from "@/lib/auth";
import { logAudit, createNotification } from "@/lib/audit";
import { handleApiError } from "@/lib/format";

const schema = z.object({
  taskId: z.string().uuid(),
  volunteerUserId: z.string().uuid(),
});

export async function POST(req: NextRequest) {
  try {
    const check = await requireRole(req, ["admin"]);
    if ("error" in check) return check.error;
    const body = schema.parse(await req.json());

    const [vol] = await db
      .select()
      .from(users)
      .where(
        and(
          eq(users.id, body.volunteerUserId),
          eq(users.role, "volunteer"),
          eq(users.verificationStatus, "approved")
        )
      )
      .limit(1);

    if (!vol) {
      return NextResponse.json(
        { error: "Selected volunteer not found or not verified." },
        { status: 400 }
      );
    }

    const now = new Date();
    const [updated] = await db
      .update(volunteerTasks)
      .set({
        volunteerUserId: vol.id,
        assignedBy: check.auth.user.id,
        status: "assigned",
        assignedAt: now,
        updatedAt: now,
      })
      .where(eq(volunteerTasks.id, body.taskId))
      .returning();

    if (!updated) return NextResponse.json({ error: "Task not found" }, { status: 404 });

    await db
      .update(allocations)
      .set({ status: "volunteer_assigned", updatedAt: now })
      .where(eq(allocations.id, updated.allocationId));

    await logAudit({
      actorUserId: check.auth.user.id,
      actorRole: "admin",
      action: "TASK_ASSIGNED",
      entityType: "volunteer_task",
      entityId: updated.id,
      summary: `Assigned ${updated.taskCode} to volunteer ${vol.fullName || vol.phone}.`,
    });

    await createNotification({
      userId: vol.id,
      title: `Task assigned: ${updated.taskCode}`,
      message: "An administrator assigned a food rescue pickup to you. Tap to review details.",
      category: "task",
      linkUrl: "/volunteer",
    });

    return NextResponse.json({ ok: true, task: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
