import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { sessions } from "@/db/schema";
import { eq } from "drizzle-orm";
import { clearSessionCookie, hashSecret, SESSION_COOKIE_NAME } from "@/lib/auth";

export async function POST(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (token) {
    const tokenHash = hashSecret(token);
    await db.delete(sessions).where(eq(sessions.tokenHash, tokenHash));
  }
  const res = NextResponse.json({ ok: true });
  clearSessionCookie(res);
  return res;
}
