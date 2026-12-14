import crypto from "crypto";
import fs from "fs/promises";
import path from "path";

// ==================== OTP / SMS PROVIDER INTERFACE ====================

export interface OtpSendResult {
  provider: string;
  delivered: boolean;
  isMock: boolean;
  devCode?: string; // ONLY returned when mock provider is explicitly active
  message: string;
}

export interface OtpProvider {
  name: string;
  isMock: boolean;
  sendOtp(phone: string, code: string): Promise<OtpSendResult>;
}

class MockOtpProvider implements OtpProvider {
  name = "mock-dev-otp";
  isMock = true;

  async sendOtp(phone: string, code: string): Promise<OtpSendResult> {
    console.info(`[DEV MOCK OTP] To: ${phone} | Code: ${code}`);
    return {
      provider: this.name,
      delivered: true,
      isMock: true,
      devCode: code,
      message:
        "Development Mock OTP generated (no real SMS sent). Configure SMS provider in production.",
    };
  }
}

class UnconfiguredSmsProvider implements OtpProvider {
  name: string;
  isMock = false;
  constructor(name: string) {
    this.name = name;
  }
  async sendOtp(): Promise<OtpSendResult> {
    throw new Error(
      `SMS provider "${this.name}" is configured without credentials. Set SMS_API_KEY and SMS_SENDER_ID.`
    );
  }
}

export function getOtpProvider(): OtpProvider {
  const configured = process.env.OTP_PROVIDER || "mock";
  // The mock returns the OTP to the caller, so production must opt in explicitly.
  const allowMock =
    process.env.ALLOW_MOCK_OTP === "true" ||
    (process.env.NODE_ENV !== "production" && process.env.ALLOW_MOCK_OTP !== "false");

  if (configured === "mock") {
    if (!allowMock) {
      throw new Error(
        "Mock OTP is disabled (ALLOW_MOCK_OTP=false). Configure a real SMS provider."
      );
    }
    return new MockOtpProvider();
  }
  return new UnconfiguredSmsProvider(configured);
}

// ==================== STORAGE PROVIDER INTERFACE ====================

export interface StoredFile {
  fileName: string;
  storageKey: string;
  fileUrl: string;
  mimeType: string;
  fileSize: number;
  isPrivate: boolean;
}

export interface StorageProvider {
  name: string;
  save(
    buffer: Buffer,
    originalName: string,
    mimeType: string,
    isPrivate: boolean
  ): Promise<StoredFile>;
  read(storageKey: string): Promise<{ buffer: Buffer; mimeType: string } | null>;
}

const MIME_BY_EXT: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".pdf": "application/pdf",
};

const EXT_BY_MIME: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "application/pdf": ".pdf",
};

export const ALLOWED_UPLOAD_MIMES = new Set(Object.keys(EXT_BY_MIME));
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

class LocalStorageProvider implements StorageProvider {
  name = "local";
  private baseDir: string;

  constructor() {
    const customDir = process.env.UPLOAD_DIR;
    this.baseDir = customDir
      ? path.resolve(/*turbopackIgnore: true*/ process.cwd(), customDir)
      : path.join(process.cwd(), "storage", "uploads");
  }

  async save(
    buffer: Buffer,
    originalName: string,
    mimeType: string,
    isPrivate: boolean
  ): Promise<StoredFile> {
    if (!ALLOWED_UPLOAD_MIMES.has(mimeType)) {
      throw new Error("Unsupported file type. Allowed: JPG, PNG, WEBP, PDF.");
    }
    if (buffer.byteLength > MAX_UPLOAD_BYTES) {
      throw new Error("File exceeds maximum allowed size of 5 MB.");
    }

    await fs.mkdir(this.baseDir, { recursive: true });
    const ext = EXT_BY_MIME[mimeType] || ".bin";
    const prefix = isPrivate ? "priv" : "pub";
    const key = `${prefix}_${Date.now()}_${crypto.randomBytes(8).toString("hex")}${ext}`;
    const target = path.join(this.baseDir, key);
    await fs.writeFile(target, buffer);

    const safeOriginal = path.basename(originalName).replace(/[^a-zA-Z0-9._-]/g, "_");
    return {
      fileName: safeOriginal || key,
      storageKey: key,
      fileUrl: `/api/uploads/${key}`,
      mimeType,
      fileSize: buffer.byteLength,
      isPrivate,
    };
  }

  async read(storageKey: string): Promise<{ buffer: Buffer; mimeType: string } | null> {
    // Prevent path traversal
    const clean = path.basename(storageKey);
    if (clean !== storageKey || !/^(pub|priv)_[0-9]+_[a-f0-9]+\.(jpg|png|webp|pdf)$/.test(clean)) {
      return null;
    }
    const target = path.join(this.baseDir, clean);
    try {
      const buffer = await fs.readFile(target);
      const ext = path.extname(clean).toLowerCase();
      return { buffer, mimeType: MIME_BY_EXT[ext] || "application/octet-stream" };
    } catch {
      return null;
    }
  }
}

export function getStorageProvider(): StorageProvider {
  // Replaceable with S3StorageProvider when STORAGE_PROVIDER === "s3"
  return new LocalStorageProvider();
}

// ==================== ROUTING PROVIDER INTERFACE ====================

export interface RouteEstimate {
  distanceKm: number;
  isApproximate: boolean;
  provider: string;
  durationMinutes: number | null; // null when only straight-line is available
  label: string;
}

export interface RoutingProvider {
  name: string;
  estimate(
    fromLat: number,
    fromLng: number,
    toLat: number,
    toLng: number
  ): Promise<RouteEstimate>;
}

export function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

class HaversineRoutingProvider implements RoutingProvider {
  name = "haversine-approx";
  async estimate(
    fromLat: number,
    fromLng: number,
    toLat: number,
    toLng: number
  ): Promise<RouteEstimate> {
    const distanceKm = haversineKm(fromLat, fromLng, toLat, toLng);
    return {
      distanceKm,
      isApproximate: true,
      provider: this.name,
      durationMinutes: null, // Never present straight-line as an accurate road ETA
      label: `~${distanceKm.toFixed(1)} km (approx. straight-line)`,
    };
  }
}

export function getRoutingProvider(): RoutingProvider {
  return new HaversineRoutingProvider();
}
