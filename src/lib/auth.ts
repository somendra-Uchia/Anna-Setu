import crypto from "crypto";
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { sessions, users, organisations, otpRequests } from "@/db/schema";
import { and, eq, gt, desc, sql } from "drizzle-orm";

export const SESSION_COOKIE_NAME = "annasetu_session";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const OTP_TTL_MS = 10 * 60 * 1000; // 10 minutes
const OTP_RATE_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const OTP_MAX_PER_WINDOW = 10;
const OTP_MAX_ATTEMPTS = 5;

export type UserRole = "supplier" | "ngo" | "volunteer" | "admin";

export interface AuthContext {
  user: typeof users.$inferSelect;
  organisation: typeof organisations.$inferSelect | null;
  sessionId: string;
}

export function hashSecret(value: string): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret && process.env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET must be set in production.");
  }
  const salt = secret || "annasetu-dev-salt-change-in-prod";
  return crypto.createHmac("sha256", salt).update(value).digest("hex");
}

export function normalizeIndianPhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length === 12 && digits.startsWith("91")) return `+${digits}`;
  if (digits.length === 11 && digits.startsWith("0")) return `+91${digits.slice(1)}`;
  throw new Error("Please enter a valid 10-digit Indian mobile number.");
}

export function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return req.headers.get("x-real-ip") || "127.0.0.1";
}

export async function checkOtpRateLimit(phone: string): Promise<{ allowed: boolean; retryAfterSec?: number }> {
  const since = new Date(Date.now() - OTP_RATE_WINDOW_MS);
  const rows = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(otpRequests)
    .where(and(eq(otpRequests.phone, phone), gt(otpRequests.createdAt, since)));
  const count = rows[0]?.count ?? 0;
  if (count >= OTP_MAX_PER_WINDOW) {
    return { allowed: false, retryAfterSec: Math.ceil(OTP_RATE_WINDOW_MS / 1000) };
  }
  return { allowed: true };
}

export async function createOtpChallenge(phone: string, provider: string, ip: string): Promise<string> {
  const code = String(crypto.randomInt(100000, 999999));
  const codeHash = hashSecret(`${phone}:${code}`);
  const expiresAt = new Date(Date.now() + OTP_TTL_MS);
  await db.insert(otpRequests).values({
    phone,
    codeHash,
    provider,
    expiresAt,
    ipAddress: ip,
  });
  return code;
}

export async function verifyOtpChallenge(
  phone: string,
  code: string
): Promise<{ ok: boolean; error?: string }> {
  const now = new Date();
  const [latest] = await db
    .select()
    .from(otpRequests)
    .where(
      and(
        eq(otpRequests.phone, phone),
        eq(otpRequests.used, false),
        gt(otpRequests.expiresAt, now)
      )
    )
    .orderBy(desc(otpRequests.createdAt))
    .limit(1);

  if (!latest) {
    return { ok: false, error: "OTP expired or not found. Please request a new code." };
  }
  if (latest.attempts >= OTP_MAX_ATTEMPTS) {
    return { ok: false, error: "Too many incorrect attempts. Please request a new OTP." };
  }

  const expectedHash = hashSecret(`${phone}:${code.trim()}`);
  const matches = crypto.timingSafeEqual(
    Buffer.from(latest.codeHash, "hex"),
    Buffer.from(expectedHash, "hex")
  );

  if (!matches) {
    await db
      .update(otpRequests)
      .set({ attempts: latest.attempts + 1 })
      .where(eq(otpRequests.id, latest.id));
    return { ok: false, error: "Incorrect OTP code. Please try again." };
  }

  await db
    .update(otpRequests)
    .set({ used: true, attempts: latest.attempts + 1 })
    .where(eq(otpRequests.id, latest.id));

  return { ok: true };
}

export async function createSession(
  userId: string,
  ip?: string,
  userAgent?: string
): Promise<{ token: string; expiresAt: Date }> {
  const token = crypto.randomBytes(32).toString("base64url");
  const tokenHash = hashSecret(token);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await db.insert(sessions).values({
    userId,
    tokenHash,
    expiresAt,
    ipAddress: ip || null,
    userAgent: userAgent ? userAgent.slice(0, 250) : null,
  });

  return { token, expiresAt };
}

export function attachSessionCookie(res: NextResponse, token: string, expiresAt: Date): void {
  const isSecure =
    process.env.COOKIE_SECURE === "true" ||
    (process.env.NEXT_PUBLIC_APP_URL?.startsWith("https://") ?? false);
  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isSecure,
    path: "/",
    expires: expiresAt,
  });
}

export function clearSessionCookie(res: NextResponse): void {
  res.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

export async function getAuthContext(req?: NextRequest): Promise<AuthContext | null> {
  let token: string | undefined;
  if (req) {
    token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  } else {
    const cookieStore = await cookies();
    token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  }
  if (!token) return null;

  const tokenHash = hashSecret(token);
  const now = new Date();
  const [session] = await db
    .select()
    .from(sessions)
    .where(and(eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, now)))
    .limit(1);

  if (!session) return null;

  const [user] = await db
    .select()
    .from(users)
    .where(and(eq(users.id, session.userId), eq(users.isActive, true)))
    .limit(1);

  if (!user) return null;

  let organisation: typeof organisations.$inferSelect | null = null;
  if (user.role === "supplier" || user.role === "ngo") {
    const [org] = await db
      .select()
      .from(organisations)
      .where(eq(organisations.ownerUserId, user.id))
      .orderBy(desc(organisations.createdAt))
      .limit(1);
    organisation = org ?? null;
  }

  return { user, organisation, sessionId: session.id };
}

export async function requireAuth(
  req: NextRequest
): Promise<{ auth: AuthContext } | { error: NextResponse }> {
  const auth = await getAuthContext(req);
  if (!auth) {
    return {
      error: NextResponse.json(
        { error: "Authentication required. Please sign in." },
        { status: 401 }
      ),
    };
  }
  return { auth };
}

export async function requireRole(
  req: NextRequest,
  roles: UserRole[]
): Promise<{ auth: AuthContext } | { error: NextResponse }> {
  const result = await requireAuth(req);
  if ("error" in result) return result;
  if (!result.auth.user.role || !roles.includes(result.auth.user.role)) {
    return {
      error: NextResponse.json(
        { error: "You do not have permission to perform this action." },
        { status: 403 }
      ),
    };
  }
  return result;
}

export async function requireVerifiedOrg(
  req: NextRequest,
  role: "supplier" | "ngo"
): Promise<{ auth: AuthContext; organisation: typeof organisations.$inferSelect } | { error: NextResponse }> {
  const result = await requireRole(req, [role]);
  if ("error" in result) return result;
  const org = result.auth.organisation;
  if (!org) {
    return {
      error: NextResponse.json(
        { error: "Organisation profile required. Please complete onboarding." },
        { status: 403 }
      ),
    };
  }
  if (org.verificationStatus !== "approved") {
    return {
      error: NextResponse.json(
        {
          error:
            "Your organisation is awaiting administrator verification before performing operational actions.",
          verificationStatus: org.verificationStatus,
        },
        { status: 403 }
      ),
    };
  }
  return { auth: result.auth, organisation: org };
}

export function sanitizeUser(user: typeof users.$inferSelect) {
  return {
    id: user.id,
    phone: user.phone,
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    preferredLanguage: user.preferredLanguage,
    onboarded: user.onboarded,
    verificationStatus: user.verificationStatus,
    isAvailable: user.isAvailable,
    vehicleType: user.vehicleType,
    vehicleNumber: user.vehicleNumber,
    city: user.city,
    isDemo: user.isDemo,
    createdAt: user.createdAt,
  };
}
