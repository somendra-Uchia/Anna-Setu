/**
 * End-to-end integration verification script for AnnaSetu.
 * Run against the running server: `npx tsx scripts/verify-e2e.ts`
 */

const BASE = process.env.BASE_URL || "http://127.0.0.1:3000";

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
}

async function login(phone: string): Promise<{ cookie: string; user: Record<string, unknown>; org: Record<string, unknown> | null }> {
  const r1 = await fetch(`${BASE}/api/auth/request-otp`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ phone }),
  });
  const d1 = await r1.json();
  assert(r1.ok && d1.devOtp, `OTP request failed for ${phone}: ${JSON.stringify(d1)}`);

  const r2 = await fetch(`${BASE}/api/auth/verify-otp`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ phone, code: d1.devOtp }),
  });
  const d2 = await r2.json();
  assert(r2.ok, `OTP verify failed for ${phone}: ${JSON.stringify(d2)}`);
  const setCookie = r2.headers.get("set-cookie") || "";
  const cookie = setCookie.split(";")[0];
  assert(cookie.startsWith("annasetu_session="), "Missing session cookie");
  return { cookie, user: d2.user, org: d2.organisation };
}

async function api(path: string, opts: { method?: string; cookie?: string; body?: unknown } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method: opts.method || "GET",
    headers: {
      ...(opts.body ? { "Content-Type": "application/json" } : {}),
      ...(opts.cookie ? { Cookie: opts.cookie } : {}),
    },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, ok: res.ok, data };
}

async function main() {
  console.log("1. Health check & public pages...");
  const h = await api("/api/health");
  assert(h.ok && h.data.ok === true, "Health check failed");

  for (const route of ["/", "/auth", "/trace", "/trace/BTH-BLR-DEMO-00", "/info/about", "/info/food-safety", "/info/privacy", "/info/terms", "/info/help", "/info/contact"]) {
    const res = await fetch(`${BASE}${route}`);
    assert(res.status === 200, `Route ${route} returned ${res.status}`);
  }
  console.log("   ✓ All public routes return 200");

  console.log("2. Auth & RBAC checks...");
  const supplier = await login("9000000002");
  const pendingSupplier = await login("9000000007");
  const ngo1 = await login("9000000003");
  const ngo2 = await login("9000000008");
  const volunteer = await login("9000000004");
  const admin = await login("9000000001");

  // Supplier cannot access admin analytics
  const forbidden = await api("/api/admin/analytics", { cookie: supplier.cookie });
  assert(forbidden.status === 403, `Expected 403 for supplier on admin route, got ${forbidden.status}`);

  // Unverified supplier cannot create listing
  const blocked = await api("/api/listings", {
    method: "POST",
    cookie: pendingSupplier.cookie,
    body: { eventName: "Blocked" },
  });
  assert(blocked.status === 403, `Expected 403 for pending supplier, got ${blocked.status}`);
  console.log("   ✓ OTP login & RBAC verified");

  console.log("3. Listing creation & safety engine (1 eligible + 1 returned-plates rejected + 1 bad-temp rejected)...");
  const locs = await api("/api/organisations/locations", { cookie: supplier.cookie });
  const pickupLocId = locs.data.locations[0].id;
  const now = Date.now();
  const iso = (ms: number) => new Date(ms).toISOString();

  const created = await api("/api/listings", {
    method: "POST",
    cookie: supplier.cookie,
    body: {
      listingType: "immediate",
      eventName: "E2E Verification Banquet",
      eventType: "banquet",
      eventDate: iso(now),
      expectedGuests: 200,
      expectedAvailableAt: iso(now),
      pickupLocationId: pickupLocId,
      pickupWindowStart: iso(now),
      pickupWindowEnd: iso(now + 3 * 3600_000),
      contactName: "Test Lead",
      contactPhone: "+919000000002",
      dishes: [
        {
          dishName: "E2E Safe Veg Khichdi",
          foodCategory: "cooked_hot_meal",
          dietType: "veg",
          storageType: "hot_holding",
          allergens: [],
          quantityValue: 30,
          quantityUnit: "kg",
          totalPortions: 100,
          allowPartialAllocation: true,
          packagingCondition: "stainless_chafing",
          isUnserved: true,
          isReturnedPlates: false,
          preparedAt: iso(now - 3600_000),
          readyAt: iso(now - 600_000),
          temperatureC: 67.5,
          checklist: { cleanUtensils: true, noOdourOrSpoilage: true, labelledProperly: true, packagingIntact: true },
        },
        {
          dishName: "E2E Returned Plate Item",
          foodCategory: "cooked_hot_meal",
          dietType: "veg",
          storageType: "hot_holding",
          allergens: [],
          quantityValue: 5,
          quantityUnit: "kg",
          totalPortions: 20,
          packagingCondition: "sealed_food_grade",
          isUnserved: false,
          isReturnedPlates: true,
          preparedAt: iso(now - 3600_000),
          readyAt: iso(now - 600_000),
          temperatureC: 68,
          checklist: { cleanUtensils: true, noOdourOrSpoilage: true, labelledProperly: true, packagingIntact: true },
        },
        {
          dishName: "E2E Cold Dairy Too Warm",
          foodCategory: "chilled_dairy_sweet",
          dietType: "veg",
          storageType: "chilled",
          allergens: ["Dairy"],
          quantityValue: 4,
          quantityUnit: "kg",
          totalPortions: 25,
          packagingCondition: "sealed_food_grade",
          isUnserved: true,
          isReturnedPlates: false,
          preparedAt: iso(now - 3600_000),
          readyAt: iso(now - 600_000),
          temperatureC: 18,
          checklist: { cleanUtensils: true, noOdourOrSpoilage: true, labelledProperly: true, packagingIntact: true },
        },
      ],
    },
  });
  assert(created.status === 201, `Create listing failed: ${JSON.stringify(created.data)}`);
  const [safeBatch, returnedBatch, warmBatch] = created.data.batches;
  assert(safeBatch.status === "available", `Expected safeBatch available, got ${safeBatch.status}`);
  assert(returnedBatch.status === "rejected", `Expected returnedBatch rejected, got ${returnedBatch.status}`);
  assert(warmBatch.status === "rejected", `Expected warmBatch rejected, got ${warmBatch.status}`);
  console.log("   ✓ Safety engine accepted safe batch & rejected unsafe batches");

  console.log("4. Concurrent allocation locking test (100 portions: NGO1 claims 60, NGO2 claims 60 simultaneously)...");
  const ngo1Locs = await api("/api/organisations/locations", { cookie: ngo1.cookie });
  const ngo2Locs = await api("/api/organisations/locations", { cookie: ngo2.cookie });
  const drop1 = ngo1Locs.data.locations[0].id;
  const drop2 = ngo2Locs.data.locations[0].id;

  const [c1, c2] = await Promise.all([
    api("/api/allocations", {
      method: "POST",
      cookie: ngo1.cookie,
      body: { batchId: safeBatch.id, requestedPortions: 60, dropLocationId: drop1 },
    }),
    api("/api/allocations", {
      method: "POST",
      cookie: ngo2.cookie,
      body: { batchId: safeBatch.id, requestedPortions: 60, dropLocationId: drop2 },
    }),
  ]);
  const statuses = [c1.status, c2.status].sort();
  assert(
    statuses[0] === 201 && statuses[1] === 409,
    `Expected one 201 and one 409, got ${JSON.stringify([c1.status, c2.status, c1.data, c2.data])}`
  );
  const winner = c1.ok ? c1.data : c2.data;
  const winnerCookie = c1.ok ? ngo1.cookie : ngo2.cookie;
  const loserCookie = c1.ok ? ngo2.cookie : ngo1.cookie;
  const loserDrop = c1.ok ? drop2 : drop1;

  // Loser claims exact remaining 40 portions
  const c3 = await api("/api/allocations", {
    method: "POST",
    cookie: loserCookie,
    body: { batchId: safeBatch.id, requestedPortions: 40, dropLocationId: loserDrop },
  });
  assert(c3.status === 201 && c3.data.batch.remainingPortions === 0, `Remaining 40 claim failed: ${JSON.stringify(c3.data)}`);
  console.log("   ✓ Over-allocation blocked under concurrency; 60 + 40 = 100 exact split succeeded");

  console.log("5. Rejected batch cannot be claimed...");
  const badClaim = await api("/api/allocations", {
    method: "POST",
    cookie: ngo1.cookie,
    body: { batchId: warmBatch.id, requestedPortions: 10, dropLocationId: drop1 },
  });
  assert(badClaim.status === 409, `Expected 409 on rejected batch, got ${badClaim.status}`);
  console.log("   ✓ Rejected batch blocked from allocation");

  console.log("6. Volunteer state machine, pickup evidence, delivery evidence, NGO receipt confirmation...");
  const taskId = winner.task.id;
  const allocId = winner.allocation.id;

  // Invalid jump directly to delivered should fail
  const badJump = await api(`/api/volunteer/tasks/${taskId}`, {
    method: "PATCH",
    cookie: volunteer.cookie,
    body: { status: "in_transit" },
  });
  assert(badJump.status === 400, `Expected 400 on invalid transition, got ${badJump.status}`);

  for (const st of ["accepted", "travelling_to_pickup", "arrived_at_pickup"]) {
    const r = await api(`/api/volunteer/tasks/${taskId}`, {
      method: "PATCH",
      cookie: volunteer.cookie,
      body: { status: st },
    });
    assert(r.ok, `Transition to ${st} failed: ${JSON.stringify(r.data)}`);
  }

  const pickup = await api(`/api/volunteer/tasks/${taskId}/pickup`, {
    method: "POST",
    cookie: volunteer.cookie,
    body: {
      temperatureC: 64.5,
      tempSource: "digital_probe",
      photoUrl: "/images/food-batch-veg.jpg",
      packagingIntact: true,
      noOdourOrSpoilage: true,
      notes: "E2E pickup verified",
    },
  });
  assert(pickup.ok, `Pickup failed: ${JSON.stringify(pickup.data)}`);

  for (const st of ["in_transit", "arrived_at_destination"]) {
    const r = await api(`/api/volunteer/tasks/${taskId}`, {
      method: "PATCH",
      cookie: volunteer.cookie,
      body: { status: st },
    });
    assert(r.ok, `Transition to ${st} failed: ${JSON.stringify(r.data)}`);
  }

  const delivery = await api(`/api/volunteer/tasks/${taskId}/delivery`, {
    method: "POST",
    cookie: volunteer.cookie,
    body: {
      deliveredPortions: 60,
      receiverName: "E2E Coordinator",
      temperatureC: 62.0,
      photoUrl: "/images/volunteer-delivery.jpg",
    },
  });
  assert(delivery.ok, `Delivery failed: ${JSON.stringify(delivery.data)}`);

  const confirm = await api(`/api/allocations/${allocId}`, {
    method: "PATCH",
    cookie: winnerCookie,
    body: { action: "confirm_receipt", confirmedPortions: 60, note: "E2E verified" },
  });
  assert(confirm.ok && confirm.data.impact?.confirmedPortions === 60, `Confirm failed: ${JSON.stringify(confirm.data)}`);
  console.log("   ✓ Full pickup → delivery → NGO confirmation → impact record succeeded");

  console.log("7. Public trace endpoint PII check...");
  const trace = await api(`/api/trace/${safeBatch.batchCode}`);
  assert(trace.ok, "Trace failed");
  const raw = JSON.stringify(trace.data);
  assert(!raw.includes("9000000002") && !raw.includes("9000000004") && !raw.includes("Service Gate"), "PII leaked in public trace!");
  console.log("   ✓ Public trace exposes zero phone numbers or private gate notes");

  console.log("8. Admin analytics check...");
  const analytics = await api("/api/admin/analytics", { cookie: admin.cookie });
  assert(analytics.ok && analytics.data.metrics.confirmedPortionsDemo >= 145, `Unexpected analytics: ${JSON.stringify(analytics.data.metrics)}`);
  console.log(`   ✓ Admin live metrics verified (demo confirmed portions: ${analytics.data.metrics.confirmedPortionsDemo})`);

  console.log("\nALL E2E VERIFICATION CHECKS PASSED!");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
