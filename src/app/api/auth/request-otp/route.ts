import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  checkOtpRateLimit,
  createOtpChallenge,
  getClientIp,
  normalizeIndianPhone,
} from "@/lib/auth";
import { getOtpProvider } from "@/lib/providers";
import { handleApiError } from "@/lib/format";

const schema = z.object({
  phone: z.string().min(10, "Enter a valid 10-digit mobile number"),
});

export async function POST(req: NextRequest) {
  try {
    const body = schema.parse(await req.json());
    const phone = normalizeIndianPhone(body.phone);
    const ip = getClientIp(req);

    const limit = await checkOtpRateLimit(phone);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: "Too many OTP requests. Please wait a few minutes and try again." },
        { status: 429, headers: { "Retry-After": String(limit.retryAfterSec ?? 300) } }
      );
    }

    const provider = getOtpProvider();
    const code = await createOtpChallenge(phone, provider.name, ip);
    const result = await provider.sendOtp(phone, code);

    return NextResponse.json({
      ok: true,
      phone,
      provider: result.provider,
      isMock: result.isMock,
      message: result.message,
      // Only exposed when mock provider is active for development/preview
      ...(result.isMock && result.devCode ? { devOtp: result.devCode } : {}),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
