import { db } from "@/db";
import { auditLogs, notifications } from "@/db/schema";

export async function logAudit(params: {
  actorUserId?: string | null;
  actorRole?: string | null;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string | null;
}): Promise<void> {
  await db.insert(auditLogs).values({
    actorUserId: params.actorUserId ?? null,
    actorRole: params.actorRole ?? "system",
    action: params.action,
    entityType: params.entityType,
    entityId: params.entityId,
    summary: params.summary,
    metadata: params.metadata ?? null,
    ipAddress: params.ipAddress ?? null,
  });
}

export async function createNotification(params: {
  userId: string;
  title: string;
  message: string;
  category?: string;
  linkUrl?: string;
}): Promise<void> {
  await db.insert(notifications).values({
    userId: params.userId,
    title: params.title,
    message: params.message,
    category: params.category || "general",
    linkUrl: params.linkUrl || null,
  });
}
