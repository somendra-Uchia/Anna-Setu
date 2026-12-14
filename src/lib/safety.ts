import { db } from "@/db";
import { foodBatches, foodListings, safetyConfigs, auditLogs } from "@/db/schema";
import { and, eq, inArray, lte } from "drizzle-orm";

export type FoodCategory =
  | "cooked_hot_meal"
  | "cooked_grain_rice"
  | "curry_gravy"
  | "bread_roti"
  | "chilled_dairy_sweet"
  | "dry_packaged"
  | "bakery"
  | "fresh_cut_produce";

export type StorageType = "hot_holding" | "chilled" | "ambient_sealed" | "frozen";

export interface SafetyRule {
  foodCategory: FoodCategory;
  storageType: StorageType;
  maxWindowMinutes: number;
  warningBeforeMinutes: number;
  minTempC: number | null;
  maxTempC: number | null;
  requiresTempReading: boolean;
  notes: string;
}

/**
 * Default configurable operational safety windows aligned with conservative
 * surplus-food handling guidance (FSSAI-informed operational guidelines).
 * NOTE: A countdown timer is an operational coordination boundary, NOT an
 * independent guarantee of food safety. Administrators can tune these rules
 * subject to regulatory review.
 */
export const DEFAULT_SAFETY_RULES: SafetyRule[] = [
  {
    foodCategory: "cooked_hot_meal",
    storageType: "hot_holding",
    maxWindowMinutes: 240, // 4h when held >= 60°C
    warningBeforeMinutes: 60,
    minTempC: 60,
    maxTempC: 100,
    requiresTempReading: true,
    notes: "Maintain hot holding at or above 60°C in covered food-grade containers.",
  },
  {
    foodCategory: "cooked_hot_meal",
    storageType: "ambient_sealed",
    maxWindowMinutes: 120,
    warningBeforeMinutes: 45,
    minTempC: null,
    maxTempC: null,
    requiresTempReading: true,
    notes: "Strict short window when not actively held hot or chilled.",
  },
  {
    foodCategory: "cooked_hot_meal",
    storageType: "chilled",
    maxWindowMinutes: 720, // 12h chilled <= 5°C
    warningBeforeMinutes: 90,
    minTempC: 0,
    maxTempC: 5,
    requiresTempReading: true,
    notes: "Rapidly cooled and held at or below 5°C.",
  },
  {
    foodCategory: "cooked_grain_rice",
    storageType: "hot_holding",
    maxWindowMinutes: 210,
    warningBeforeMinutes: 45,
    minTempC: 60,
    maxTempC: 100,
    requiresTempReading: true,
    notes: "Cooked rice/biryani requires strict hot holding >= 60°C.",
  },
  {
    foodCategory: "cooked_grain_rice",
    storageType: "ambient_sealed",
    maxWindowMinutes: 120,
    warningBeforeMinutes: 45,
    minTempC: null,
    maxTempC: null,
    requiresTempReading: true,
    notes: "Short ambient operational window for cooked grains.",
  },
  {
    foodCategory: "curry_gravy",
    storageType: "hot_holding",
    maxWindowMinutes: 240,
    warningBeforeMinutes: 60,
    minTempC: 60,
    maxTempC: 100,
    requiresTempReading: true,
    notes: "Hot gravies/dals held at >= 60°C in sealed stainless containers.",
  },
  {
    foodCategory: "curry_gravy",
    storageType: "chilled",
    maxWindowMinutes: 720,
    warningBeforeMinutes: 90,
    minTempC: 0,
    maxTempC: 5,
    requiresTempReading: true,
    notes: "Chilled curries held at <= 5°C.",
  },
  {
    foodCategory: "bread_roti",
    storageType: "ambient_sealed",
    maxWindowMinutes: 360, // 6h
    warningBeforeMinutes: 60,
    minTempC: null,
    maxTempC: null,
    requiresTempReading: false,
    notes: "Dry flatbreads packed clean and protected from moisture.",
  },
  {
    foodCategory: "bread_roti",
    storageType: "hot_holding",
    maxWindowMinutes: 300,
    warningBeforeMinutes: 60,
    minTempC: null,
    maxTempC: null,
    requiresTempReading: false,
    notes: "Clean insulated casserole holding.",
  },
  {
    foodCategory: "chilled_dairy_sweet",
    storageType: "chilled",
    maxWindowMinutes: 360,
    warningBeforeMinutes: 60,
    minTempC: 0,
    maxTempC: 5,
    requiresTempReading: true,
    notes: "Milk-based sweets/dairy require chilled chain <= 5°C.",
  },
  {
    foodCategory: "dry_packaged",
    storageType: "ambient_sealed",
    maxWindowMinutes: 1440, // 24h operational rescue window
    warningBeforeMinutes: 180,
    minTempC: null,
    maxTempC: null,
    requiresTempReading: false,
    notes: "Factory or hygienically sealed dry snacks within labelled best-before.",
  },
  {
    foodCategory: "bakery",
    storageType: "ambient_sealed",
    maxWindowMinutes: 720,
    warningBeforeMinutes: 120,
    minTempC: null,
    maxTempC: null,
    requiresTempReading: false,
    notes: "Non-cream bakery items in clean sealed packaging.",
  },
  {
    foodCategory: "fresh_cut_produce",
    storageType: "chilled",
    maxWindowMinutes: 240,
    warningBeforeMinutes: 60,
    minTempC: 0,
    maxTempC: 8,
    requiresTempReading: true,
    notes: "Washed, cut produce kept chilled and covered.",
  },
];

export async function getSafetyRule(
  foodCategory: FoodCategory,
  storageType: StorageType
): Promise<SafetyRule> {
  const [row] = await db
    .select()
    .from(safetyConfigs)
    .where(
      and(
        eq(safetyConfigs.foodCategory, foodCategory),
        eq(safetyConfigs.storageType, storageType)
      )
    )
    .limit(1);

  if (row) {
    return {
      foodCategory: row.foodCategory,
      storageType: row.storageType,
      maxWindowMinutes: row.maxWindowMinutes,
      warningBeforeMinutes: row.warningBeforeMinutes,
      minTempC: row.minTempC,
      maxTempC: row.maxTempC,
      requiresTempReading: row.requiresTempReading,
      notes: row.notes || "",
    };
  }

  const fallback = DEFAULT_SAFETY_RULES.find(
    (r) => r.foodCategory === foodCategory && r.storageType === storageType
  );
  if (fallback) return fallback;

  // Conservative default if combination isn't explicitly mapped
  return {
    foodCategory,
    storageType,
    maxWindowMinutes: 120,
    warningBeforeMinutes: 45,
    minTempC: storageType === "hot_holding" ? 60 : storageType === "chilled" ? 0 : null,
    maxTempC: storageType === "chilled" ? 5 : storageType === "hot_holding" ? 100 : null,
    requiresTempReading: storageType === "hot_holding" || storageType === "chilled",
    notes: "Conservative fallback rule for unmapped category/storage combination.",
  };
}

export interface BatchSafetyInput {
  foodCategory: FoodCategory;
  storageType: StorageType;
  isUnserved: boolean;
  isReturnedPlates: boolean;
  packagingCondition: string;
  preparedAt: Date;
  readyAt: Date;
  temperatureC?: number | null;
  checklist: {
    cleanUtensils: boolean;
    noOdourOrSpoilage: boolean;
    labelledProperly: boolean;
    packagingIntact: boolean;
  };
  isPreEvent?: boolean;
}

export interface BatchSafetyEvaluation {
  eligible: boolean;
  safetyStatus: "passed" | "warning" | "failed" | "expired";
  safeTillAt: Date;
  approvedWindowMinutes: number;
  reasons: string[];
  rule: SafetyRule;
}

const ACCEPTED_PACKAGING = new Set([
  "sealed_food_grade",
  "stainless_chafing",
  "insulated_box",
  "wrapped_clean",
]);

export async function evaluateBatchSafety(
  input: BatchSafetyInput
): Promise<BatchSafetyEvaluation> {
  const rule = await getSafetyRule(input.foodCategory, input.storageType);
  const reasons: string[] = [];
  const now = new Date();

  if (input.isReturnedPlates) {
    reasons.push(
      "Returned plates or food served to individual consumers are strictly ineligible."
    );
  }
  if (!input.isUnserved) {
    reasons.push("Only unserved surplus food is eligible for donation.");
  }
  if (!ACCEPTED_PACKAGING.has(input.packagingCondition)) {
    reasons.push("Food must be stored in approved clean, covered, food-grade packaging.");
  }
  if (!input.checklist.packagingIntact) {
    reasons.push("Packaging must be confirmed intact and covered.");
  }
  if (!input.checklist.cleanUtensils) {
    reasons.push("Clean, dedicated serving/handling utensils must be confirmed.");
  }
  if (!input.checklist.noOdourOrSpoilage) {
    reasons.push("Food showing any unusual odour, colour, or spoilage cannot be accepted.");
  }
  if (input.readyAt.getTime() < input.preparedAt.getTime()) {
    reasons.push("Ready time cannot be earlier than preparation time.");
  }

  // Temperature validation (skipped only for future pre-event placeholder)
  if (!input.isPreEvent && rule.requiresTempReading) {
    if (input.temperatureC === null || input.temperatureC === undefined || Number.isNaN(input.temperatureC)) {
      reasons.push(
        `A recorded temperature reading is mandatory for ${input.foodCategory.replaceAll("_", " ")} (${input.storageType.replaceAll("_", " ")}).`
      );
    } else {
      if (rule.minTempC !== null && input.temperatureC < rule.minTempC) {
        reasons.push(
          `Recorded temperature ${input.temperatureC}°C is below required minimum ${rule.minTempC}°C for ${input.storageType.replaceAll("_", " ")}.`
        );
      }
      if (rule.maxTempC !== null && input.temperatureC > rule.maxTempC) {
        reasons.push(
          `Recorded temperature ${input.temperatureC}°C exceeds maximum ${rule.maxTempC}°C for ${input.storageType.replaceAll("_", " ")}.`
        );
      }
    }
  }

  const safeTillAt = new Date(input.readyAt.getTime() + rule.maxWindowMinutes * 60 * 1000);

  if (!input.isPreEvent && safeTillAt.getTime() <= now.getTime()) {
    reasons.push(
      "The approved operational safety window for this batch has already elapsed."
    );
    return {
      eligible: false,
      safetyStatus: "expired",
      safeTillAt,
      approvedWindowMinutes: rule.maxWindowMinutes,
      reasons,
      rule,
    };
  }

  if (reasons.length > 0) {
    return {
      eligible: false,
      safetyStatus: "failed",
      safeTillAt,
      approvedWindowMinutes: rule.maxWindowMinutes,
      reasons,
      rule,
    };
  }

  const remainingMin = (safeTillAt.getTime() - now.getTime()) / 60000;
  const safetyStatus =
    !input.isPreEvent && remainingMin <= rule.warningBeforeMinutes ? "warning" : "passed";

  return {
    eligible: true,
    safetyStatus,
    safeTillAt,
    approvedWindowMinutes: rule.maxWindowMinutes,
    reasons: [],
    rule,
  };
}

/**
 * Server-side expiry sweep. Marks any available/partially_allocated batches
 * whose safeTillAt has passed as expired and logs an audit entry.
 */
export async function expireElapsedBatches(): Promise<number> {
  const now = new Date();
  const expired = await db
    .update(foodBatches)
    .set({
      status: "expired",
      safetyStatus: "expired",
      rejectionReason: "Automatically expired when approved operational window ended.",
      updatedAt: now,
    })
    .where(
      and(
        inArray(foodBatches.status, ["available", "partially_allocated", "pending_safety"]),
        lte(foodBatches.safeTillAt, now)
      )
    )
    .returning({ id: foodBatches.id, batchCode: foodBatches.batchCode, listingId: foodBatches.listingId });

  if (expired.length === 0) return 0;

  // Audit log each expiry
  await db.insert(auditLogs).values(
    expired.map((b) => ({
      actorUserId: null,
      actorRole: "system",
      action: "BATCH_AUTO_EXPIRED",
      entityType: "food_batch",
      entityId: b.id,
      summary: `Batch ${b.batchCode} automatically expired at operational deadline.`,
      metadata: { batchCode: b.batchCode, expiredAt: now.toISOString() },
    }))
  );

  // Check parent listings and expire if all batches are expired/rejected
  const listingIds = Array.from(new Set(expired.map((b) => b.listingId)));
  for (const listingId of listingIds) {
    const siblings = await db
      .select({ status: foodBatches.status })
      .from(foodBatches)
      .where(eq(foodBatches.listingId, listingId));
    const allEnded = siblings.every((s) =>
      ["expired", "rejected", "cancelled"].includes(s.status)
    );
    if (allEnded) {
      await db
        .update(foodListings)
        .set({ status: "expired", updatedAt: now })
        .where(eq(foodListings.id, listingId));
    }
  }

  return expired.length;
}

// ==================== VOLUNTEER TASK STATE MACHINE ====================

export type TaskStatus =
  | "open"
  | "assigned"
  | "accepted"
  | "travelling_to_pickup"
  | "arrived_at_pickup"
  | "picked_up"
  | "in_transit"
  | "arrived_at_destination"
  | "delivered"
  | "failed"
  | "cancelled";

export const VALID_TASK_TRANSITIONS: Record<TaskStatus, TaskStatus[]> = {
  open: ["assigned", "accepted", "cancelled"],
  assigned: ["accepted", "cancelled", "failed"],
  accepted: ["travelling_to_pickup", "arrived_at_pickup", "cancelled", "failed"],
  travelling_to_pickup: ["arrived_at_pickup", "failed", "cancelled"],
  arrived_at_pickup: ["picked_up", "failed", "cancelled"],
  picked_up: ["in_transit", "arrived_at_destination", "failed"],
  in_transit: ["arrived_at_destination", "delivered", "failed"],
  arrived_at_destination: ["delivered", "failed"],
  delivered: [],
  failed: [],
  cancelled: [],
};

export function canTransitionTask(from: TaskStatus, to: TaskStatus): boolean {
  return VALID_TASK_TRANSITIONS[from]?.includes(to) ?? false;
}
