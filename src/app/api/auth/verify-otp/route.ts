import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { users, organisations } from "@/db/schema";
import { eq, desc } from "drizzle-orm";
import {
  attachSessionCookie,
  createSession,
  getClientIp,
  normalizeIndianPhone,
  sanitizeUser,
  verifyOtpChallenge,
} from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { handleApiError } from "@/lib/format";

const schema = z.object({
  phone: z.string().min(10),
  code: z.string().regex(/^\d{6}$/, "OTP must be 6 digits"),
});

export async function POST(req: NextRequest) {
  try {
    const body = schema.parse(await req.json());
    const phone = normalizeIndianPhone(body.phone);
    const ip = getClientIp(req);

    const check = await verifyOtpChallenge(phone, body.code);
    if (!check.ok) {
      return NextResponse.json({ error: check.error }, { status: 400 });
    }

    let [user] = await db.select().from(users).where(eq(users.phone, phone)).limit(1);
    let isNewUser = false;

    if (!user) {
      isNewUser = true;
      [user] = await db
        .insert(users)
        .values({
          phone,
          onboarded: false,
          verificationStatus: "pending",
          preferredLanguage: "en",
        })
        .returning();
    }

    if (!user.isActive) {
      return NextResponse.json(
        { error: "This account has been deactivated. Contact support." },
        { status: 403 }
      );
    }

    const { token, expiresAt } = await createSession(
      user.id,
      ip,
      req.headers.get("user-agent") || undefined
    );

    let organisation = null;
    if (user.role === "supplier" || user.role === "ngo") {
      const [org] = await db
        .select()
        .from(organisations)
        .where(eq(organisations.ownerUserId, user.id))
        .orderBy(desc(organisations.createdAt))
        .limit(1);
      organisation = org ?? null;
    }

    await logAudit({
      actorUserId: user.id,
      actorRole: user.role || "unassigned",
      action: isNewUser ? "USER_REGISTERED" : "USER_SIGNED_IN",
      entityType: "user",
      entityId: user.id,
      summary: `${isNewUser ? "Registered" : "Signed in"} via OTP (${phone.slice(0, 6)}****).`,
      ipAddress: ip,
    });

    const res = NextResponse.json({
      ok: true,
      isNewUser,
      user: sanitizeUser(user),
      organisation,
    });
    attachSessionCookie(res, token, expiresAt);
    return res;
  } catch (err) {
    return handleApiError(err);
  }
}
