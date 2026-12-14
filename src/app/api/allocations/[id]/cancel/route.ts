import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { allocations, foodBatches, ngoCapacities, volunteerTasks } from "@/db/schema";
import { eq, sql } from "drizzle-orm";
import { requireRole } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { handleApiError } from "@/lib/format";

const schema = z.object({
  reason: z.string().min(2).max(300).default("Cancelled by user"),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const check = await requireRole(req, ["ngo", "admin"]);
    if ("error" in check) return check.error;
    const { id } = await context.params;
    const body = schema.parse(await req.json().catch(() => ({})));

    const result = await db.transaction(async (tx) => {
      const [alloc] = await tx
        .select()
        .from(allocations)
        .where(eq(allocations.id, id))
        .limit(1);

      if (!alloc) return { error: "Allocation not found", status: 404 as const };

      if (
        check.auth.user.role === "ngo" &&
        check.auth.organisation?.id !== alloc.ngoOrgId
      ) {
        return { error: "Forbidden", status: 403 as const };
      }

      if (!["claimed", "volunteer_assigned"].includes(alloc.status)) {
        return {
          error: "Only allocations not yet picked up can be cancelled.",
          status: 400 as const,
        };
      }

      await tx.execute(sql`SELECT id FROM food_batches WHERE id = ${alloc.batchId} FOR UPDATE`);
      const [batch] = await tx
        .select()
        .from(foodBatches)
        .where(eq(foodBatches.id, alloc.batchId))
        .limit(1);

      const now = new Date();
      await tx
        .update(allocations)
        .set({ status: "cancelled", cancellationReason: body.reason, updatedAt: now })
        .where(eq(allocations.id, id));

      await tx
        .update(volunteerTasks)
        .set({ status: "cancelled", failureReason: body.reason, updatedAt: now })
        .where(eq(volunteerTasks.allocationId, id));

      if (batch) {
        const newAllocated = Math.max(0, batch.allocatedPortions - alloc.allocatedPortions);
        const newRemaining = batch.totalPortions - newAllocated;
        const isExpired = batch.safeTillAt.getTime() <= now.getTime();
        await tx
          .update(foodBatches)
          .set({
            allocatedPortions: newAllocated,
            remainingPortions: newRemaining,
            status: isExpired
              ? "expired"
              : newAllocated === 0
                ? "available"
                : "partially_allocated",
            updatedAt: now,
          })
          .where(eq(foodBatches.id, batch.id));
      }

      // Restore NGO capacity
      const [cap] = await tx
        .select()
        .from(ngoCapacities)
        .where(eq(ngoCapacities.organisationId, alloc.ngoOrgId))
        .limit(1);
      if (cap) {
        await tx
          .update(ngoCapacities)
          .set({
            currentAvailablePortions: Math.min(
              cap.dailyCapacityPortions,
              cap.currentAvailablePortions + alloc.allocatedPortions
            ),
            updatedAt: now,
          })
          .where(eq(ngoCapacities.id, cap.id));
      }

      return { ok: true, allocationCode: alloc.allocationCode };
    });

    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    await logAudit({
      actorUserId: check.auth.user.id,
      actorRole: check.auth.user.role,
      action: "ALLOCATION_CANCELLED",
      entityType: "allocation",
      entityId: id,
      summary: `Cancelled allocation ${result.allocationCode}: ${body.reason}`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
