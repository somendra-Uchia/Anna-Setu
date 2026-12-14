import {
  pgTable,
  pgEnum,
  uuid,
  text,
  boolean,
  integer,
  doublePrecision,
  timestamp,
  jsonb,
  index,
  uniqueIndex,
  check,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

// ==================== ENUMS ====================

export const userRoleEnum = pgEnum("user_role", [
  "supplier",
  "ngo",
  "volunteer",
  "admin",
]);

export const languageEnum = pgEnum("language_code", ["en", "hi"]);

export const verificationStatusEnum = pgEnum("verification_status", [
  "pending",
  "under_review",
  "approved",
  "rejected",
  "suspended",
]);

export const orgTypeEnum = pgEnum("org_type", [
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
]);

export const locationTypeEnum = pgEnum("location_type", [
  "pickup",
  "drop",
  "both",
]);

export const listingTypeEnum = pgEnum("listing_type", [
  "immediate",
  "pre_event",
]);

export const listingStatusEnum = pgEnum("listing_status", [
  "draft",
  "scheduled",
  "active",
  "partially_allocated",
  "fully_allocated",
  "completed",
  "expired",
  "rejected",
  "cancelled",
]);

export const dietTypeEnum = pgEnum("diet_type", ["veg", "non_veg", "vegan"]);

export const foodCategoryEnum = pgEnum("food_category", [
  "cooked_hot_meal",
  "cooked_grain_rice",
  "curry_gravy",
  "bread_roti",
  "chilled_dairy_sweet",
  "dry_packaged",
  "bakery",
  "fresh_cut_produce",
]);

export const storageTypeEnum = pgEnum("storage_type", [
  "hot_holding",
  "chilled",
  "ambient_sealed",
  "frozen",
]);

export const batchStatusEnum = pgEnum("batch_status", [
  "pending_safety",
  "available",
  "partially_allocated",
  "fully_allocated",
  "in_transit",
  "delivered",
  "expired",
  "rejected",
  "cancelled",
]);

export const safetyStatusEnum = pgEnum("safety_status", [
  "passed",
  "warning",
  "failed",
  "expired",
]);

export const allocationStatusEnum = pgEnum("allocation_status", [
  "claimed",
  "volunteer_assigned",
  "picked_up",
  "in_transit",
  "delivered",
  "confirmed",
  "cancelled",
  "failed",
]);

export const taskStatusEnum = pgEnum("task_status", [
  "open",
  "assigned",
  "accepted",
  "travelling_to_pickup",
  "arrived_at_pickup",
  "picked_up",
  "in_transit",
  "arrived_at_destination",
  "delivered",
  "failed",
  "cancelled",
]);

export const evidenceTypeEnum = pgEnum("evidence_type", [
  "food_photo",
  "pickup_photo",
  "delivery_photo",
  "temperature_photo",
  "verification_doc",
  "incident_photo",
]);

export const disputeStatusEnum = pgEnum("dispute_status", [
  "open",
  "investigating",
  "resolved",
  "closed",
]);

export const disputeSeverityEnum = pgEnum("dispute_severity", [
  "low",
  "medium",
  "high",
  "critical",
]);

// ==================== IDENTITY ====================

export const users = pgTable(
  "users",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    phone: text("phone").notNull(),
    fullName: text("full_name"),
    email: text("email"),
    role: userRoleEnum("role"),
    preferredLanguage: languageEnum("preferred_language").notNull().default("en"),
    onboarded: boolean("onboarded").notNull().default(false),
    verificationStatus: verificationStatusEnum("verification_status")
      .notNull()
      .default("pending"),
    isAvailable: boolean("is_available").notNull().default(true), // primarily for volunteers
    vehicleType: text("vehicle_type"), // volunteer: bike, auto, car, van, bicycle
    vehicleNumber: text("vehicle_number"),
    city: text("city"),
    isDemo: boolean("is_demo").notNull().default(false),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("users_phone_idx").on(table.phone),
    index("users_role_idx").on(table.role),
  ]
);

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("sessions_token_hash_idx").on(table.tokenHash),
    index("sessions_user_id_idx").on(table.userId),
  ]
);

export const otpRequests = pgTable(
  "otp_requests",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    phone: text("phone").notNull(),
    codeHash: text("code_hash").notNull(),
    provider: text("provider").notNull().default("mock"),
    attempts: integer("attempts").notNull().default(0),
    used: boolean("used").notNull().default(false),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    ipAddress: text("ip_address"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("otp_phone_created_idx").on(table.phone, table.createdAt),
  ]
);

export const organisations = pgTable(
  "organisations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerUserId: uuid("owner_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: userRoleEnum("role").notNull(), // supplier or ngo
    name: text("name").notNull(),
    orgType: orgTypeEnum("org_type").notNull(),
    registrationNumber: text("registration_number"), // FSSAI for supplier, 80G/12A/DARPAN for NGO
    fssaiLicense: text("fssai_license"),
    contactName: text("contact_name").notNull(),
    contactPhone: text("contact_phone").notNull(),
    contactEmail: text("contact_email"),
    city: text("city").notNull(),
    state: text("state").notNull(),
    description: text("description"),
    verificationStatus: verificationStatusEnum("verification_status")
      .notNull()
      .default("pending"),
    verificationNotes: text("verification_notes"),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    verifiedBy: uuid("verified_by").references(() => users.id),
    isDemo: boolean("is_demo").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("orgs_owner_idx").on(table.ownerUserId),
    index("orgs_role_status_idx").on(table.role, table.verificationStatus),
  ]
);

export const organisationDocuments = pgTable(
  "organisation_documents",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organisationId: uuid("organisation_id")
      .notNull()
      .references(() => organisations.id, { onDelete: "cascade" }),
    uploadedBy: uuid("uploaded_by")
      .notNull()
      .references(() => users.id),
    docType: text("doc_type").notNull(), // fssai, registration_cert, pan, id_proof, darpan
    fileName: text("file_name").notNull(),
    fileUrl: text("file_url").notNull(), // protected route /api/uploads/...
    mimeType: text("mime_type").notNull(),
    fileSize: integer("file_size").notNull(),
    status: verificationStatusEnum("status").notNull().default("pending"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("org_docs_org_idx").on(table.organisationId)]
);

export const consentRecords = pgTable("consent_records", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  consentType: text("consent_type").notNull(), // terms, privacy, food_safety_declaration, location
  version: text("version").notNull().default("1.0"),
  accepted: boolean("accepted").notNull().default(true),
  ipAddress: text("ip_address"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// ==================== LOCATIONS ====================

export const locations = pgTable(
  "locations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organisationId: uuid("organisation_id").references(() => organisations.id, {
      onDelete: "cascade",
    }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    address: text("address").notNull(),
    city: text("city").notNull().default("Bengaluru"),
    state: text("state").notNull().default("Karnataka"),
    pincode: text("pincode"),
    landmark: text("landmark"),
    gateInstructions: text("gate_instructions"),
    contactName: text("contact_name"),
    contactPhone: text("contact_phone"),
    latitude: doublePrecision("latitude").notNull(),
    longitude: doublePrecision("longitude").notNull(),
    locationType: locationTypeEnum("location_type").notNull().default("pickup"),
    isDefault: boolean("is_default").notNull().default(false),
    isDemo: boolean("is_demo").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("locations_org_idx").on(table.organisationId),
    index("locations_lat_lng_idx").on(table.latitude, table.longitude),
  ]
);

// ==================== SAFETY CONFIG ====================

export const safetyConfigs = pgTable(
  "safety_configs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    foodCategory: foodCategoryEnum("food_category").notNull(),
    storageType: storageTypeEnum("storage_type").notNull(),
    maxWindowMinutes: integer("max_window_minutes").notNull(), // operational window from readyTime
    warningBeforeMinutes: integer("warning_before_minutes").notNull().default(45),
    minTempC: doublePrecision("min_temp_c"), // null if not required
    maxTempC: doublePrecision("max_temp_c"),
    requiresTempReading: boolean("requires_temp_reading").notNull().default(true),
    notes: text("notes"),
    updatedBy: uuid("updated_by").references(() => users.id),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("safety_config_cat_storage_idx").on(
      table.foodCategory,
      table.storageType
    ),
  ]
);

// ==================== FOOD LISTINGS & BATCHES ====================

export const foodListings = pgTable(
  "food_listings",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    listingCode: text("listing_code").notNull(), // e.g., LST-2026-0001
    supplierOrgId: uuid("supplier_org_id")
      .notNull()
      .references(() => organisations.id, { onDelete: "cascade" }),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id),
    pickupLocationId: uuid("pickup_location_id")
      .notNull()
      .references(() => locations.id),
    listingType: listingTypeEnum("listing_type").notNull().default("immediate"),
    eventName: text("event_name").notNull(),
    eventType: text("event_type").notNull(), // wedding, corporate, banquet, restaurant_service, festival
    eventDate: timestamp("event_date", { withTimezone: true }).notNull(),
    expectedGuests: integer("expected_guests"),
    expectedAvailableAt: timestamp("expected_available_at", { withTimezone: true }).notNull(),
    pickupWindowStart: timestamp("pickup_window_start", { withTimezone: true }).notNull(),
    pickupWindowEnd: timestamp("pickup_window_end", { withTimezone: true }).notNull(),
    gateInstructions: text("gate_instructions"),
    contactName: text("contact_name").notNull(),
    contactPhone: text("contact_phone").notNull(),
    additionalNotes: text("additional_notes"),
    status: listingStatusEnum("status").notNull().default("active"),
    rejectionReason: text("rejection_reason"),
    isDemo: boolean("is_demo").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("listings_code_idx").on(table.listingCode),
    index("listings_supplier_idx").on(table.supplierOrgId),
    index("listings_status_idx").on(table.status),
  ]
);

export const foodBatches = pgTable(
  "food_batches",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    batchCode: text("batch_code").notNull(), // QR-ready e.g. BTH-BLR-2604-8F2A
    listingId: uuid("listing_id")
      .notNull()
      .references(() => foodListings.id, { onDelete: "cascade" }),
    dishName: text("dish_name").notNull(),
    foodCategory: foodCategoryEnum("food_category").notNull(),
    dietType: dietTypeEnum("diet_type").notNull().default("veg"),
    storageType: storageTypeEnum("storage_type").notNull(),
    allergens: text("allergens").array().notNull().default(sql`'{}'::text[]`),
    quantityValue: doublePrecision("quantity_value").notNull(), // e.g., 25
    quantityUnit: text("quantity_unit").notNull().default("kg"), // kg, trays, litres, boxes, portions
    totalPortions: integer("total_portions").notNull(),
    allocatedPortions: integer("allocated_portions").notNull().default(0),
    remainingPortions: integer("remaining_portions").notNull(),
    allowPartialAllocation: boolean("allow_partial_allocation").notNull().default(true),
    photoUrl: text("photo_url"),
    packagingCondition: text("packaging_condition").notNull(), // sealed_food_grade, stainless_chafing, insulated_box, wrapped_clean
    isUnserved: boolean("is_unserved").notNull().default(false),
    isReturnedPlates: boolean("is_returned_plates").notNull().default(false),
    preparedAt: timestamp("prepared_at", { withTimezone: true }).notNull(),
    readyAt: timestamp("ready_at", { withTimezone: true }).notNull(),
    safeTillAt: timestamp("safe_till_at", { withTimezone: true }).notNull(),
    approvedWindowMinutes: integer("approved_window_minutes").notNull(),
    initialTempC: doublePrecision("initial_temp_c"),
    safetyStatus: safetyStatusEnum("safety_status").notNull().default("passed"),
    status: batchStatusEnum("status").notNull().default("available"),
    rejectionReason: text("rejection_reason"),
    isDemo: boolean("is_demo").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("batches_code_idx").on(table.batchCode),
    index("batches_listing_idx").on(table.listingId),
    index("batches_status_safetill_idx").on(table.status, table.safeTillAt),
    check(
      "batches_portions_non_negative",
      sql`${table.remainingPortions} >= 0 AND ${table.allocatedPortions} >= 0 AND ${table.allocatedPortions} + ${table.remainingPortions} = ${table.totalPortions}`
    ),
  ]
);

export const foodSafetyChecks = pgTable(
  "food_safety_checks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    batchId: uuid("batch_id")
      .notNull()
      .references(() => foodBatches.id, { onDelete: "cascade" }),
    recordedBy: uuid("recorded_by")
      .notNull()
      .references(() => users.id),
    stage: text("stage").notNull(), // listing, pickup, delivery, admin_inspection
    temperatureC: doublePrecision("temperature_c"),
    tempSource: text("temp_source"), // digital_probe, infrared, supplier_log, not_applicable
    unservedConfirmed: boolean("unserved_confirmed").notNull().default(false),
    packagingIntact: boolean("packaging_intact").notNull().default(false),
    cleanUtensils: boolean("clean_utensils").notNull().default(true),
    noOdourOrSpoilage: boolean("no_odour_or_spoilage").notNull().default(true),
    labelledProperly: boolean("labelled_properly").notNull().default(true),
    checklist: jsonb("checklist").$type<Record<string, boolean>>(),
    result: safetyStatusEnum("result").notNull(),
    notes: text("notes"),
    recordedAt: timestamp("recorded_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("safety_checks_batch_idx").on(table.batchId)]
);

// ==================== LOGISTICS ====================

export const ngoCapacities = pgTable(
  "ngo_capacities",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organisationId: uuid("organisation_id")
      .notNull()
      .references(() => organisations.id, { onDelete: "cascade" }),
    dailyCapacityPortions: integer("daily_capacity_portions").notNull().default(100),
    currentAvailablePortions: integer("current_available_portions").notNull().default(100),
    peopleServedDaily: integer("people_served_daily").notNull().default(80),
    isAcceptingFood: boolean("is_accepting_food").notNull().default(true),
    acceptedDietTypes: text("accepted_diet_types")
      .array()
      .notNull()
      .default(sql`ARRAY['veg','vegan']::text[]`),
    supportedStorageTypes: text("supported_storage_types")
      .array()
      .notNull()
      .default(sql`ARRAY['hot_holding','ambient_sealed']::text[]`),
    maxRadiusKm: integer("max_radius_km").notNull().default(15),
    operatingNotes: text("operating_notes"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("ngo_capacity_org_idx").on(table.organisationId)]
);

export const allocations = pgTable(
  "allocations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    allocationCode: text("allocation_code").notNull(), // ALC-2604-XXXX
    batchId: uuid("batch_id")
      .notNull()
      .references(() => foodBatches.id, { onDelete: "cascade" }),
    ngoOrgId: uuid("ngo_org_id")
      .notNull()
      .references(() => organisations.id),
    claimedBy: uuid("claimed_by")
      .notNull()
      .references(() => users.id),
    dropLocationId: uuid("drop_location_id")
      .notNull()
      .references(() => locations.id),
    requestedPortions: integer("requested_portions").notNull(),
    allocatedPortions: integer("allocated_portions").notNull(),
    deliveredPortions: integer("delivered_portions"),
    status: allocationStatusEnum("status").notNull().default("claimed"),
    notes: text("notes"),
    cancellationReason: text("cancellation_reason"),
    claimedAt: timestamp("claimed_at", { withTimezone: true }).notNull().defaultNow(),
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
    confirmedBy: uuid("confirmed_by").references(() => users.id),
    receiverConfirmationNote: text("receiver_confirmation_note"),
    isDemo: boolean("is_demo").notNull().default(false),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("allocations_code_idx").on(table.allocationCode),
    index("allocations_batch_idx").on(table.batchId),
    index("allocations_ngo_idx").on(table.ngoOrgId),
    check("allocations_positive_qty", sql`${table.allocatedPortions} > 0`),
  ]
);

export const volunteerTasks = pgTable(
  "volunteer_tasks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    taskCode: text("task_code").notNull(), // TSK-2604-XXXX
    allocationId: uuid("allocation_id")
      .notNull()
      .references(() => allocations.id, { onDelete: "cascade" }),
    volunteerUserId: uuid("volunteer_user_id").references(() => users.id),
    assignedBy: uuid("assigned_by").references(() => users.id),
    status: taskStatusEnum("status").notNull().default("open"),
    approxDistanceKm: doublePrecision("approx_distance_km"),
    assignedAt: timestamp("assigned_at", { withTimezone: true }),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
    pickedUpAt: timestamp("picked_up_at", { withTimezone: true }),
    pickupTempC: doublePrecision("pickup_temp_c"),
    pickupNotes: text("pickup_notes"),
    pickupPhotoUrl: text("pickup_photo_url"),
    deliveredAt: timestamp("delivered_at", { withTimezone: true }),
    deliveryTempC: doublePrecision("delivery_temp_c"),
    deliveredPortions: integer("delivered_portions"),
    receiverName: text("receiver_name"),
    deliveryNotes: text("delivery_notes"),
    deliveryPhotoUrl: text("delivery_photo_url"),
    failureReason: text("failure_reason"),
    isDemo: boolean("is_demo").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("tasks_code_idx").on(table.taskCode),
    index("tasks_volunteer_idx").on(table.volunteerUserId),
    index("tasks_allocation_idx").on(table.allocationId),
    index("tasks_status_idx").on(table.status),
  ]
);

export const uploadedEvidence = pgTable(
  "uploaded_evidence",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    entityType: text("entity_type").notNull(), // batch, task, dispute, organisation
    entityId: uuid("entity_id").notNull(),
    evidenceType: evidenceTypeEnum("evidence_type").notNull(),
    fileName: text("file_name").notNull(),
    fileUrl: text("file_url").notNull(),
    mimeType: text("mime_type").notNull(),
    fileSize: integer("file_size").notNull(),
    isPrivate: boolean("is_private").notNull().default(false),
    uploadedBy: uuid("uploaded_by")
      .notNull()
      .references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("evidence_entity_idx").on(table.entityType, table.entityId)]
);

// ==================== TRUST, NOTIFICATIONS & IMPACT ====================

export const verificationRecords = pgTable("verification_records", {
  id: uuid("id").defaultRandom().primaryKey(),
  targetType: text("target_type").notNull(), // organisation, user
  targetId: uuid("target_id").notNull(),
  previousStatus: verificationStatusEnum("previous_status"),
  newStatus: verificationStatusEnum("new_status").notNull(),
  reviewedBy: uuid("reviewed_by")
    .notNull()
    .references(() => users.id),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    message: text("message").notNull(),
    category: text("category").notNull().default("general"), // listing, allocation, task, safety, verification, dispute
    linkUrl: text("link_url"),
    isRead: boolean("is_read").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("notifications_user_read_idx").on(table.userId, table.isRead)]
);

export const impactRecords = pgTable(
  "impact_records",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    allocationId: uuid("allocation_id")
      .notNull()
      .references(() => allocations.id, { onDelete: "cascade" }),
    batchId: uuid("batch_id")
      .notNull()
      .references(() => foodBatches.id),
    supplierOrgId: uuid("supplier_org_id")
      .notNull()
      .references(() => organisations.id),
    ngoOrgId: uuid("ngo_org_id")
      .notNull()
      .references(() => organisations.id),
    volunteerUserId: uuid("volunteer_user_id").references(() => users.id),
    confirmedPortions: integer("confirmed_portions").notNull(),
    estimatedWeightKg: doublePrecision("estimated_weight_kg").notNull(),
    // Clearly labeled estimate: ~0.4 kg/portion, ~2.5 kg CO2e per kg avoided food waste (documented in UI)
    estimatedCo2eKg: doublePrecision("estimated_co2e_kg").notNull(),
    verifiedByNgo: boolean("verified_by_ngo").notNull().default(false),
    isDemo: boolean("is_demo").notNull().default(false),
    recordedAt: timestamp("recorded_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("impact_allocation_idx").on(table.allocationId),
    index("impact_supplier_idx").on(table.supplierOrgId),
    index("impact_ngo_idx").on(table.ngoOrgId),
  ]
);

export const disputes = pgTable(
  "disputes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    disputeCode: text("dispute_code").notNull(),
    reportedBy: uuid("reported_by")
      .notNull()
      .references(() => users.id),
    entityType: text("entity_type").notNull(), // batch, allocation, task, organisation
    entityId: uuid("entity_id").notNull(),
    category: text("category").notNull(), // food_safety, quantity_mismatch, late_pickup, packaging_damage, conduct, other
    severity: disputeSeverityEnum("severity").notNull().default("medium"),
    subject: text("subject").notNull(),
    description: text("description").notNull(),
    status: disputeStatusEnum("status").notNull().default("open"),
    resolutionNotes: text("resolution_notes"),
    resolvedBy: uuid("resolved_by").references(() => users.id),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    isDemo: boolean("is_demo").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("disputes_code_idx").on(table.disputeCode),
    index("disputes_status_idx").on(table.status),
  ]
);

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    actorUserId: uuid("actor_user_id").references(() => users.id),
    actorRole: text("actor_role"),
    action: text("action").notNull(), // e.g. BATCH_CREATED, ALLOCATION_CLAIMED, ORG_APPROVED, BATCH_EXPIRED
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    summary: text("summary").notNull(),
    metadata: jsonb("metadata").$type<Record<string, unknown>>(),
    ipAddress: text("ip_address"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("audit_entity_idx").on(table.entityType, table.entityId),
    index("audit_created_idx").on(table.createdAt),
  ]
);
