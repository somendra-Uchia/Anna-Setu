import crypto from "crypto";
import { NextResponse } from "next/server";
import { ZodError } from "zod";

export * from "./display";

export function generateCode(prefix: string): string {
  const now = new Date();
  const ym = `${String(now.getUTCFullYear()).slice(2)}${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  const rand = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `${prefix}-${ym}-${rand}`;
}

export function handleApiError(err: unknown): NextResponse {
  if (err instanceof ZodError) {
    const first = err.issues[0];
    return NextResponse.json(
      {
        error: first ? `${first.path.join(".") || "Input"}: ${first.message}` : "Validation failed",
        issues: err.issues,
      },
      { status: 400 }
    );
  }
  const message = err instanceof Error ? err.message : "Unexpected server error";
  console.error("[API Error]", err);
  return NextResponse.json({ error: message }, { status: 500 });
}
