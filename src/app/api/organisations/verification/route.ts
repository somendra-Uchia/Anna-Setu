import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { organisationDocuments, organisations } from "@/db/schema";
import { eq } from "drizzle-orm";
import { requireRole } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { handleApiError } from "@/lib/format";

const schema = z.object({
  docType: z.string().min(2).max(60),
  fileName: z.string().min(1).max(200),
  fileUrl: z.string().min(1).max(400),
  mimeType: z.string().min(1).max(100),
  fileSize: z.number().int().positive(),
});

export async function POST(req: NextRequest) {
  try {
    const check = await requireRole(req, ["supplier", "ngo"]);
    if ("error" in check) return check.error;
    const org = check.auth.organisation;
    if (!org) {
      return NextResponse.json({ error: "Organisation not found." }, { status: 404 });
    }

    const body = schema.parse(await req.json());
    const [doc] = await db
      .insert(organisationDocuments)
      .values({
        organisationId: org.id,
        uploadedBy: check.auth.user.id,
        docType: body.docType,
        fileName: body.fileName,
        fileUrl: body.fileUrl,
        mimeType: body.mimeType,
        fileSize: body.fileSize,
        status: "pending",
      })
      .returning();

    if (org.verificationStatus === "rejected") {
      await db
        .update(organisations)
        .set({ verificationStatus: "under_review", updatedAt: new Date() })
        .where(eq(organisations.id, org.id));
    }

    await logAudit({
      actorUserId: check.auth.user.id,
      actorRole: check.auth.user.role,
      action: "VERIFICATION_DOC_UPLOADED",
      entityType: "organisation",
      entityId: org.id,
      summary: `Uploaded ${body.docType} document (${body.fileName}) for ${org.name}.`,
    });

    return NextResponse.json({ ok: true, document: doc }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
