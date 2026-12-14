import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import {
  users,
  organisations,
  organisationDocuments,
  locations,
  ngoCapacities,
  consentRecords,
} from "@/db/schema";
import { eq } from "drizzle-orm";
import { getClientIp, requireAuth, sanitizeUser } from "@/lib/auth";
import { logAudit, createNotification } from "@/lib/audit";
import { handleApiError } from "@/lib/format";

const schema = z.object({
  role: z.enum(["supplier", "ngo", "volunteer"]),
  fullName: z.string().min(2, "Full name is required").max(120),
  email: z.string().email().optional().or(z.literal("")),
  preferredLanguage: z.enum(["en", "hi"]).default("en"),
  city: z.string().min(2).max(80).default("Bengaluru"),
  state: z.string().min(2).max(80).default("Karnataka"),
  acceptTerms: z.literal(true, { error: "You must accept the terms and food-safety declaration." }),
  // Volunteer fields
  vehicleType: z.string().max(100).optional(),
  vehicleNumber: z.string().max(40).optional(),
  // Org fields (required for supplier/ngo)
  organisation: z
    .object({
      name: z.string().min(2).max(160),
      orgType: z.enum([
        "wedding_hall",
        "banquet_hall",
        "caterer",
        "restaurant",
        "event_organiser",
        "orphanage",
        "old_age_home",
        "shelter",
        "community_kitchen",
        "charitable_trust",
      ]),
      registrationNumber: z.string().max(100).optional(),
      fssaiLicense: z.string().max(40).optional(),
      description: z.string().max(600).optional(),
    })
    .optional(),
  // Optional verification document uploaded earlier
  document: z
    .object({
      docType: z.string().min(2),
      fileName: z.string().min(1),
      fileUrl: z.string().min(1),
      mimeType: z.string().min(1),
      fileSize: z.number().int().positive(),
    })
    .optional(),
  // Optional initial location
  location: z
    .object({
      name: z.string().min(2),
      address: z.string().min(5),
      pincode: z.string().max(10).optional(),
      landmark: z.string().max(160).optional(),
      gateInstructions: z.string().max(300).optional(),
      latitude: z.number().min(-90).max(90),
      longitude: z.number().min(-180).max(180),
    })
    .optional(),
  // Optional NGO capacity
  capacity: z
    .object({
      dailyCapacityPortions: z.number().int().min(10).max(10000).default(100),
      peopleServedDaily: z.number().int().min(1).max(10000).default(80),
    })
    .optional(),
});

export async function POST(req: NextRequest) {
  try {
    const check = await requireAuth(req);
    if ("error" in check) return check.error;
    const { user } = check.auth;
    const ip = getClientIp(req);

    // Prevent role escalation if already onboarded as admin or different role
    if (user.onboarded && user.role) {
      return NextResponse.json(
        { error: "Onboarding is already completed for this account." },
        { status: 400 }
      );
    }

    const body = schema.parse(await req.json());

    if ((body.role === "supplier" || body.role === "ngo") && !body.organisation) {
      return NextResponse.json(
        { error: "Organisation details are required for suppliers and NGOs." },
        { status: 400 }
      );
    }

    const result = await db.transaction(async (tx) => {
      const [updatedUser] = await tx
        .update(users)
        .set({
          role: body.role,
          fullName: body.fullName,
          email: body.email || null,
          preferredLanguage: body.preferredLanguage,
          city: body.city,
          vehicleType: body.role === "volunteer" ? body.vehicleType || null : null,
          vehicleNumber: body.role === "volunteer" ? body.vehicleNumber || null : null,
          onboarded: true,
          // Volunteers start pending basic verification; suppliers & NGOs start pending
          verificationStatus: "pending",
          updatedAt: new Date(),
        })
        .where(eq(users.id, user.id))
        .returning();

      await tx.insert(consentRecords).values({
        userId: user.id,
        consentType: "terms_privacy_and_food_safety",
        version: "1.0",
        accepted: true,
        ipAddress: ip,
      });

      let org = null;
      if ((body.role === "supplier" || body.role === "ngo") && body.organisation) {
        [org] = await tx
          .insert(organisations)
          .values({
            ownerUserId: user.id,
            role: body.role,
            name: body.organisation.name,
            orgType: body.organisation.orgType,
            registrationNumber: body.organisation.registrationNumber || null,
            fssaiLicense: body.organisation.fssaiLicense || null,
            contactName: body.fullName,
            contactPhone: user.phone,
            contactEmail: body.email || null,
            city: body.city,
            state: body.state,
            description: body.organisation.description || null,
            verificationStatus: "pending",
          })
          .returning();

        if (body.document) {
          await tx.insert(organisationDocuments).values({
            organisationId: org.id,
            uploadedBy: user.id,
            docType: body.document.docType,
            fileName: body.document.fileName,
            fileUrl: body.document.fileUrl,
            mimeType: body.document.mimeType,
            fileSize: body.document.fileSize,
            status: "pending",
          });
        }

        if (body.location) {
          await tx.insert(locations).values({
            organisationId: org.id,
            userId: user.id,
            name: body.location.name,
            address: body.location.address,
            city: body.city,
            state: body.state,
            pincode: body.location.pincode || null,
            landmark: body.location.landmark || null,
            gateInstructions: body.location.gateInstructions || null,
            contactName: body.fullName,
            contactPhone: user.phone,
            latitude: body.location.latitude,
            longitude: body.location.longitude,
            locationType: body.role === "supplier" ? "pickup" : "drop",
            isDefault: true,
          });
        }

        if (body.role === "ngo") {
          const daily = body.capacity?.dailyCapacityPortions ?? 100;
          await tx.insert(ngoCapacities).values({
            organisationId: org.id,
            dailyCapacityPortions: daily,
            currentAvailablePortions: daily,
            peopleServedDaily: body.capacity?.peopleServedDaily ?? 80,
            isAcceptingFood: true,
          });
        }
      }

      return { updatedUser, org };
    });

    await logAudit({
      actorUserId: user.id,
      actorRole: body.role,
      action: "ONBOARDING_COMPLETED",
      entityType: result.org ? "organisation" : "user",
      entityId: result.org ? result.org.id : user.id,
      summary: `Completed ${body.role} onboarding${result.org ? ` for ${result.org.name}` : ""}.`,
      ipAddress: ip,
    });

    // Notify admins of pending verification
    const admins = await db.select({ id: users.id }).from(users).where(eq(users.role, "admin"));
    for (const admin of admins) {
      await createNotification({
        userId: admin.id,
        title: `New ${body.role} awaiting verification`,
        message: result.org
          ? `${result.org.name} (${body.city}) submitted onboarding details.`
          : `${body.fullName} registered as a volunteer in ${body.city}.`,
        category: "verification",
        linkUrl:
          body.role === "supplier"
            ? "/admin/suppliers"
            : body.role === "ngo"
              ? "/admin/ngos"
              : "/admin/volunteers",
      });
    }

    return NextResponse.json({
      ok: true,
      user: sanitizeUser(result.updatedUser),
      organisation: result.org,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
