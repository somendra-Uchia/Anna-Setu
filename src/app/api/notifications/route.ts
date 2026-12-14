import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { notifications } from "@/db/schema";
import { and, desc, eq } from "drizzle-orm";
import { requireAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/format";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const check = await requireAuth(req);
    if ("error" in check) return check.error;

    const rows = await db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, check.auth.user.id))
      .orderBy(desc(notifications.createdAt))
      .limit(30);

    return NextResponse.json({
      notifications: rows,
      unreadCount: rows.filter((r) => !r.isRead).length,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const check = await requireAuth(req);
    if ("error" in check) return check.error;
    const body = await req.json().catch(() => ({}));

    if (body.id) {
      await db
        .update(notifications)
        .set({ isRead: true })
        .where(
          and(
            eq(notifications.id, String(body.id)),
            eq(notifications.userId, check.auth.user.id)
          )
        );
    } else {
      await db
        .update(notifications)
        .set({ isRead: true })
        .where(eq(notifications.userId, check.auth.user.id));
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
