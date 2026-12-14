import { NextRequest, NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth";
import { getStorageProvider } from "@/lib/providers";
import { db } from "@/db";
import { organisationDocuments, organisations } from "@/db/schema";
import { eq } from "drizzle-orm";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ filename: string }> }
) {
  const { filename } = await context.params;
  const isPrivate = filename.startsWith("priv_");

  if (isPrivate) {
    const auth = await getAuthContext(req);
    if (!auth) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    // Admins can access all verification docs; owners can access their own
    if (auth.user.role !== "admin") {
      const fileUrl = `/api/uploads/${filename}`;
      const [doc] = await db
        .select({ ownerId: organisations.ownerUserId })
        .from(organisationDocuments)
        .innerJoin(
          organisations,
          eq(organisationDocuments.organisationId, organisations.id)
        )
        .where(eq(organisationDocuments.fileUrl, fileUrl))
        .limit(1);

      if (!doc || doc.ownerId !== auth.user.id) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
    }
  }

  const storage = getStorageProvider();
  const found = await storage.read(filename);
  if (!found) {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }

  return new NextResponse(new Uint8Array(found.buffer), {
    status: 200,
    headers: {
      "Content-Type": found.mimeType,
      "Cache-Control": isPrivate ? "private, no-store" : "public, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
