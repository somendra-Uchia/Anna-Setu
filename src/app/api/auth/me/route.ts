import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { users } from "@/db/schema";
import { eq } from "drizzle-orm";
import { getAuthContext, requireAuth, sanitizeUser } from "@/lib/auth";
import { handleApiError } from "@/lib/format";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await getAuthContext(req);
  if (!auth) {
    return NextResponse.json({ authenticated: false, user: null, organisation: null });
  }
  return NextResponse.json({
    authenticated: true,
    user: sanitizeUser(auth.user),
    organisation: auth.organisation,
  });
}

const patchSchema = z.object({
  fullName: z.string().min(2).max(120).optional(),
  email: z.string().email().optional().or(z.literal("")),
  preferredLanguage: z.enum(["en", "hi"]).optional(),
  isAvailable: z.boolean().optional(),
  vehicleType: z.string().max(100).optional(),
  vehicleNumber: z.string().max(40).optional(),
  city: z.string().max(80).optional(),
});

export async function PATCH(req: NextRequest) {
  try {
    const check = await requireAuth(req);
    if ("error" in check) return check.error;
    const body = patchSchema.parse(await req.json());

    const [updated] = await db
      .update(users)
      .set({
        ...(body.fullName !== undefined ? { fullName: body.fullName } : {}),
        ...(body.email !== undefined ? { email: body.email || null } : {}),
        ...(body.preferredLanguage !== undefined
          ? { preferredLanguage: body.preferredLanguage }
          : {}),
        ...(body.isAvailable !== undefined ? { isAvailable: body.isAvailable } : {}),
        ...(body.vehicleType !== undefined ? { vehicleType: body.vehicleType } : {}),
        ...(body.vehicleNumber !== undefined ? { vehicleNumber: body.vehicleNumber } : {}),
        ...(body.city !== undefined ? { city: body.city } : {}),
        updatedAt: new Date(),
      })
      .where(eq(users.id, check.auth.user.id))
      .returning();

    return NextResponse.json({ ok: true, user: sanitizeUser(updated) });
  } catch (err) {
    return handleApiError(err);
  }
}
