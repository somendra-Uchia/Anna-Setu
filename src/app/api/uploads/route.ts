import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import {
  ALLOWED_UPLOAD_MIMES,
  getStorageProvider,
  MAX_UPLOAD_BYTES,
} from "@/lib/providers";
import { handleApiError } from "@/lib/format";

export async function POST(req: NextRequest) {
  try {
    const check = await requireAuth(req);
    if ("error" in check) return check.error;

    const formData = await req.formData();
    const file = formData.get("file");
    const kind = String(formData.get("kind") || "food_photo");

    if (!file || !(file instanceof File)) {
      return NextResponse.json({ error: "No file uploaded." }, { status: 400 });
    }
    if (!ALLOWED_UPLOAD_MIMES.has(file.type)) {
      return NextResponse.json(
        { error: "Unsupported file format. Allowed: JPG, PNG, WEBP, PDF." },
        { status: 400 }
      );
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: "File exceeds the 5 MB size limit." },
        { status: 400 }
      );
    }

    const isPrivate = kind === "verification_doc" || kind === "incident_photo";
    const buffer = Buffer.from(await file.arrayBuffer());
    const storage = getStorageProvider();
    const stored = await storage.save(buffer, file.name, file.type, isPrivate);

    return NextResponse.json({ ok: true, file: stored });
  } catch (err) {
    return handleApiError(err);
  }
}
