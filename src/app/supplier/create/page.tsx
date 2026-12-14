"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Plus,
  ShieldCheck,
  Trash2,
  XCircle,
} from "lucide-react";
import {
  Button,
  Card,
  FileUpload,
  Input,
  PageHeader,
  Select,
  StatusBadge,
  Textarea,
} from "@/components/ui";
import { useApp } from "@/components/providers";
import {
  ALLERGEN_OPTIONS,
  FOOD_CATEGORY_LABELS,
  PACKAGING_LABELS,
  STORAGE_TYPE_LABELS,
} from "@/lib/display";

interface SavedLoc {
  id: string;
  name: string;
  address: string;
  gateInstructions: string | null;
  contactName: string | null;
  contactPhone: string | null;
  isDefault: boolean;
}

interface DishDraft {
  dishName: string;
  foodCategory: string;
  dietType: "veg" | "non_veg" | "vegan";
  storageType: string;
  allergens: string[];
  quantityValue: number;
  quantityUnit: string;
  totalPortions: number;
  allowPartialAllocation: boolean;
  photoUrl: string;
  packagingCondition: string;
  isUnserved: boolean;
  isReturnedPlates: boolean;
  preparedAt: string;
  readyAt: string;
  temperatureC: string;
  tempSource: string;
  checklist: {
    cleanUtensils: boolean;
    noOdourOrSpoilage: boolean;
    labelledProperly: boolean;
    packagingIntact: boolean;
  };
  safetyNotes: string;
}

function toLocalInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function newDish(): DishDraft {
  const now = new Date();
  return {
    dishName: "",
    foodCategory: "cooked_hot_meal",
    dietType: "veg",
    storageType: "hot_holding",
    allergens: [],
    quantityValue: 15,
    quantityUnit: "kg",
    totalPortions: 50,
    allowPartialAllocation: true,
    photoUrl: "",
    packagingCondition: "stainless_chafing",
    isUnserved: true,
    isReturnedPlates: false,
    preparedAt: toLocalInput(new Date(now.getTime() - 60 * 60 * 1000)),
    readyAt: toLocalInput(new Date(now.getTime() - 15 * 60 * 1000)),
    temperatureC: "66",
    tempSource: "digital_probe",
    checklist: {
      cleanUtensils: true,
      noOdourOrSpoilage: true,
      labelledProperly: true,
      packagingIntact: true,
    },
    safetyNotes: "",
  };
}

const STEPS = [
  "Event Info",
  "Food Dishes",
  "Safety & Handling",
  "Collection Info",
  "Review & Submit",
];

function CreateListingContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { organisation, toast } = useApp();

  const [step, setStep] = useState(0);
  const [locations, setLocations] = useState<SavedLoc[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    listing: { listingCode: string; status: string };
    batches: { batchCode: string; dishName: string; status: string; rejectionReason: string | null }[];
  } | null>(null);

  const now = new Date();
  const [listingType, setListingType] = useState<"immediate" | "pre_event">(
    searchParams.get("type") === "pre_event" ? "pre_event" : "immediate"
  );
  const [event, setEvent] = useState({
    eventName: "",
    eventType: "wedding",
    eventDate: toLocalInput(now),
    expectedGuests: "300",
    expectedAvailableAt: toLocalInput(now),
    pickupLocationId: "",
  });
  const [dishes, setDishes] = useState<DishDraft[]>([newDish()]);
  const [collection, setCollection] = useState({
    pickupWindowStart: toLocalInput(now),
    pickupWindowEnd: toLocalInput(new Date(now.getTime() + 3 * 60 * 60 * 1000)),
    gateInstructions: "",
    contactName: "",
    contactPhone: "",
    additionalNotes: "",
  });

  useEffect(() => {
    fetch("/api/organisations/locations", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        const locs: SavedLoc[] = d.locations || [];
        setLocations(locs);
        if (locs.length > 0) {
          const def = locs.find((l) => l.isDefault) || locs[0];
          setEvent((ev) => ({ ...ev, pickupLocationId: def.id }));
          setCollection((c) => ({
            ...c,
            gateInstructions: def.gateInstructions || "",
            contactName: def.contactName || organisation?.contactName || "",
            contactPhone: def.contactPhone || organisation?.contactPhone || "",
          }));
        }
      });
  }, [organisation]);

  const updateDish = (idx: number, patch: Partial<DishDraft>) => {
    setDishes((prev) => prev.map((d, i) => (i === idx ? { ...d, ...patch } : d)));
  };

  const toggleAllergen = (idx: number, allergen: string) => {
    setDishes((prev) =>
      prev.map((d, i) => {
        if (i !== idx) return d;
        const exists = d.allergens.includes(allergen);
        return {
          ...d,
          allergens: exists
            ? d.allergens.filter((a) => a !== allergen)
            : [...d.allergens, allergen],
        };
      })
    );
  };

  const validateStep = (): boolean => {
    setError(null);
    if (step === 0) {
      if (!event.eventName.trim()) {
        setError("Please enter an event or service name.");
        return false;
      }
      if (!event.pickupLocationId) {
        setError("Please select a saved pickup location (or add one in Saved Locations).");
        return false;
      }
    }
    if (step === 1) {
      for (const [i, d] of dishes.entries()) {
        if (!d.dishName.trim()) {
          setError(`Dish #${i + 1}: Please enter a dish name.`);
          return false;
        }
        if (d.totalPortions < 1 || d.quantityValue <= 0) {
          setError(`Dish #${i + 1}: Quantity and portions must be greater than 0.`);
          return false;
        }
      }
    }
    if (step === 3) {
      if (!collection.contactName.trim() || !collection.contactPhone.trim()) {
        setError("Please provide an on-site contact name and phone number.");
        return false;
      }
    }
    return true;
  };

  const handleSubmit = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const payload = {
        listingType,
        eventName: event.eventName,
        eventType: event.eventType,
        eventDate: new Date(event.eventDate).toISOString(),
        expectedGuests: event.expectedGuests ? Number(event.expectedGuests) : null,
        expectedAvailableAt: new Date(event.expectedAvailableAt).toISOString(),
        pickupLocationId: event.pickupLocationId,
        pickupWindowStart: new Date(collection.pickupWindowStart).toISOString(),
        pickupWindowEnd: new Date(collection.pickupWindowEnd).toISOString(),
        gateInstructions: collection.gateInstructions,
        contactName: collection.contactName,
        contactPhone: collection.contactPhone,
        additionalNotes: collection.additionalNotes,
        dishes: dishes.map((d) => ({
          ...d,
          quantityValue: Number(d.quantityValue),
          totalPortions: Number(d.totalPortions),
          preparedAt: new Date(d.preparedAt).toISOString(),
          readyAt: new Date(d.readyAt).toISOString(),
          temperatureC:
            d.temperatureC.trim() === "" ? null : Number(d.temperatureC),
        })),
      };

      const res = await fetch("/api/listings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create listing");
      setResult(data);
      toast(
        data.anyRejected
          ? "Listing saved, but one or more batches failed safety checks."
          : "Food listing published successfully!",
        data.anyRejected ? "warning" : "success"
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Submission failed");
    } finally {
      setSubmitting(false);
    }
  };

  if (result) {
    return (
      <div className="max-w-2xl mx-auto">
        <Card className="p-7 space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-full bg-[#E3F1E7] text-[#216A4A] flex items-center justify-center">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-heading font-bold text-[#173F32]">
                Listing Submitted — {result.listing.listingCode}
              </h1>
              <div className="mt-1">
                <StatusBadge status={result.listing.status} />
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-[#173F32]">
              Server-Side Safety Evaluation Results
            </h2>
            {result.batches.map((b) => (
              <div
                key={b.batchCode}
                className="rounded-xl border border-[#DCE4DD] p-4 bg-[#F6F4EC]/60 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div>
                    <span className="font-mono text-xs font-semibold text-[#216A4A] mr-2">
                      {b.batchCode}
                    </span>
                    <span className="text-sm font-semibold text-[#173F32]">{b.dishName}</span>
                  </div>
                  <StatusBadge status={b.status} />
                </div>
                {b.rejectionReason && (
                  <p className="text-xs text-[#B8423A] flex items-start gap-1.5">
                    <XCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    {b.rejectionReason}
                  </p>
                )}
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            <Button onClick={() => router.push("/supplier/listings")}>
              View Active Listings
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                setResult(null);
                setStep(0);
                setDishes([newDish()]);
              }}
            >
              Create Another Listing
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  const isVerified = organisation?.verificationStatus === "approved";

  return (
    <div className="max-w-4xl mx-auto">
      <PageHeader
        title={listingType === "pre_event" ? "Schedule Pre-Event Food Booking" : "Create Surplus Food Listing"}
        subtitle="Guided 5-step workflow with mandatory server-side food-safety validation."
      />

      {!isVerified && (
        <div className="mb-5 rounded-xl bg-[#FBE9E7] border border-[#B8423A]/25 p-4 text-sm text-[#7A231E]">
          Your organisation must be verified by an administrator before submitting live listings. You can still preview the form.
        </div>
      )}

      {locations.length === 0 && (
        <div className="mb-5 rounded-xl bg-[#FCEFD7] border border-[#6F4B12]/25 p-4 text-sm text-[#6F4B12] flex items-center justify-between gap-3 flex-wrap">
          <span>Please add at least one saved pickup location before creating a listing.</span>
          <Link href="/supplier/locations">
            <Button size="sm" variant="outline">Add Pickup Location</Button>
          </Link>
        </div>
      )}

      {/* Stepper */}
      <ol className="grid grid-cols-5 gap-2 mb-6">
        {STEPS.map((label, i) => (
          <li key={label} className="flex flex-col gap-1.5">
            <div
              className={`h-1.5 rounded-full transition-colors ${
                i <= step ? "bg-[#216A4A]" : "bg-[#DCE4DD]"
              }`}
            />
            <span
              className={`hidden sm:block text-xs font-medium truncate ${
                i === step ? "text-[#173F32] font-semibold" : "text-[#5D6B63]"
              }`}
            >
              {i + 1}. {label}
            </span>
          </li>
        ))}
      </ol>

      {error && (
        <div className="mb-4 rounded-lg bg-[#FBE9E7] border border-[#B8423A]/25 p-3 text-sm text-[#7A231E]">
          {error}
        </div>
      )}

      <Card className="p-6 sm:p-8">
        {/* STEP 1: EVENT */}
        {step === 0 && (
          <div className="space-y-4">
            <h2 className="text-lg font-heading font-semibold text-[#173F32]">
              Step 1 — Event Information
            </h2>
            <div className="inline-flex rounded-lg border border-[#DCE4DD] bg-[#F6F4EC] p-1">
              <button
                type="button"
                onClick={() => setListingType("immediate")}
                className={`px-3.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                  listingType === "immediate" ? "bg-[#216A4A] text-white" : "text-[#5D6B63]"
                }`}
              >
                Immediate Surplus
              </button>
              <button
                type="button"
                onClick={() => setListingType("pre_event")}
                className={`px-3.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                  listingType === "pre_event" ? "bg-[#216A4A] text-white" : "text-[#5D6B63]"
                }`}
              >
                Pre-Event Booking
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Event / Service Name"
                required
                placeholder="e.g., Sharma Wedding Reception"
                value={event.eventName}
                onChange={(e) => setEvent({ ...event, eventName: e.target.value })}
              />
              <Select
                label="Event Type"
                value={event.eventType}
                onChange={(e) => setEvent({ ...event, eventType: e.target.value })}
              >
                <option value="wedding">Wedding</option>
                <option value="banquet">Banquet / Reception</option>
                <option value="corporate">Corporate Event</option>
                <option value="restaurant_service">Restaurant Service</option>
                <option value="festival">Festival / Community Event</option>
              </Select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Input
                label="Event Date & Time"
                type="datetime-local"
                required
                value={event.eventDate}
                onChange={(e) => setEvent({ ...event, eventDate: e.target.value })}
              />
              <Input
                label="Expected Guests"
                type="number"
                min={1}
                value={event.expectedGuests}
                onChange={(e) => setEvent({ ...event, expectedGuests: e.target.value })}
              />
              <Input
                label="Expected Food Ready Time"
                type="datetime-local"
                required
                value={event.expectedAvailableAt}
                onChange={(e) => setEvent({ ...event, expectedAvailableAt: e.target.value })}
              />
            </div>
            <Select
              label="Pickup Location"
              required
              value={event.pickupLocationId}
              onChange={(e) => {
                const loc = locations.find((l) => l.id === e.target.value);
                setEvent({ ...event, pickupLocationId: e.target.value });
                if (loc) {
                  setCollection((c) => ({
                    ...c,
                    gateInstructions: loc.gateInstructions || c.gateInstructions,
                    contactName: loc.contactName || c.contactName,
                    contactPhone: loc.contactPhone || c.contactPhone,
                  }));
                }
              }}
            >
              <option value="">Select saved location...</option>
              {locations.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name} — {l.address}
                </option>
              ))}
            </Select>
          </div>
        )}

        {/* STEP 2: FOOD DISHES */}
        {step === 1 && (
          <div className="space-y-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-heading font-semibold text-[#173F32]">
                Step 2 — Food Information ({dishes.length} dish{dishes.length > 1 ? "es" : ""})
              </h2>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setDishes((d) => [...d, newDish()])}
              >
                <Plus className="w-4 h-4" /> Add Another Dish
              </Button>
            </div>

            {dishes.map((dish, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-[#DCE4DD] bg-[#F6F4EC]/50 p-5 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#216A4A]">
                    Batch / Dish #{idx + 1}
                  </span>
                  {dishes.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setDishes((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-xs text-[#B8423A] hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Remove
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input
                    label="Dish Name"
                    required
                    placeholder="e.g., Dal Tadka & Jeera Rice"
                    value={dish.dishName}
                    onChange={(e) => updateDish(idx, { dishName: e.target.value })}
                  />
                  <Select
                    label="Food Category"
                    value={dish.foodCategory}
                    onChange={(e) => updateDish(idx, { foodCategory: e.target.value })}
                  >
                    {Object.entries(FOOD_CATEGORY_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <Input
                    label="Quantity"
                    type="number"
                    min={0.5}
                    step="0.5"
                    required
                    value={dish.quantityValue}
                    onChange={(e) => updateDish(idx, { quantityValue: Number(e.target.value) })}
                  />
                  <Select
                    label="Unit"
                    value={dish.quantityUnit}
                    onChange={(e) => updateDish(idx, { quantityUnit: e.target.value })}
                  >
                    <option value="kg">kg</option>
                    <option value="litres">litres</option>
                    <option value="trays">trays</option>
                    <option value="boxes">boxes</option>
                    <option value="portions">portions</option>
                  </Select>
                  <Input
                    label="Expected Portions"
                    type="number"
                    min={1}
                    required
                    value={dish.totalPortions}
                    onChange={(e) => updateDish(idx, { totalPortions: Number(e.target.value) })}
                  />
                  <Select
                    label="Diet Type"
                    value={dish.dietType}
                    onChange={(e) =>
                      updateDish(idx, { dietType: e.target.value as "veg" | "non_veg" | "vegan" })
                    }
                  >
                    <option value="veg">Vegetarian</option>
                    <option value="vegan">Vegan</option>
                    <option value="non_veg">Non-Vegetarian</option>
                  </Select>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Select
                    label="Storage Type"
                    value={dish.storageType}
                    onChange={(e) => updateDish(idx, { storageType: e.target.value })}
                  >
                    {Object.entries(STORAGE_TYPE_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </Select>
                  <FileUpload
                    label="Food Photograph"
                    kind="food_photo"
                    value={dish.photoUrl}
                    onUploaded={(m) => updateDish(idx, { photoUrl: m.fileUrl })}
                    hint="Clear photo of covered, unserved container."
                  />
                </div>
                <div>
                  <span className="block text-xs font-medium text-[#17231D] mb-1.5">
                    Known Allergens (select all that apply)
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {ALLERGEN_OPTIONS.map((a) => {
                      const active = dish.allergens.includes(a);
                      return (
                        <button
                          key={a}
                          type="button"
                          onClick={() => toggleAllergen(idx, a)}
                          className={`px-2.5 py-1 rounded-full text-xs border transition-colors cursor-pointer ${
                            active
                              ? "bg-[#173F32] text-white border-[#173F32]"
                              : "bg-white text-[#5D6B63] border-[#DCE4DD]"
                          }`}
                        >
                          {a}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <label className="flex items-center gap-2 text-xs text-[#17231D]">
                  <input
                    type="checkbox"
                    checked={dish.allowPartialAllocation}
                    onChange={(e) => updateDish(idx, { allowPartialAllocation: e.target.checked })}
                  />
                  Allow multiple NGOs to claim partial quantities of this batch
                </label>
              </div>
            ))}
          </div>
        )}

        {/* STEP 3: SAFETY */}
        {step === 2 && (
          <div className="space-y-6">
            <div>
              <h2 className="text-lg font-heading font-semibold text-[#173F32] flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-[#216A4A]" /> Step 3 — Food Handling & Safety
              </h2>
              <p className="text-xs text-[#5D6B63] mt-1">
                Every batch is validated by the backend safety engine. Returned plates, served food, or out-of-range temperatures will be rejected automatically.
              </p>
            </div>

            {dishes.map((dish, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-[#DCE4DD] bg-[#F6F4EC]/50 p-5 space-y-4"
              >
                <h3 className="text-sm font-semibold text-[#173F32]">
                  #{idx + 1}: {dish.dishName || "Untitled Dish"} ({STORAGE_TYPE_LABELS[dish.storageType]})
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input
                    label="Preparation Date & Time"
                    type="datetime-local"
                    required
                    value={dish.preparedAt}
                    onChange={(e) => updateDish(idx, { preparedAt: e.target.value })}
                  />
                  <Input
                    label="Ready / Holding Start Time"
                    type="datetime-local"
                    required
                    value={dish.readyAt}
                    onChange={(e) => updateDish(idx, { readyAt: e.target.value })}
                    hint="Safe-Till operational window is computed from this time."
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <Select
                    label="Packaging Condition"
                    value={dish.packagingCondition}
                    onChange={(e) => updateDish(idx, { packagingCondition: e.target.value })}
                  >
                    {Object.entries(PACKAGING_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </Select>
                  <Input
                    label="Temperature (°C)"
                    type="number"
                    step="0.1"
                    placeholder="e.g. 66.5"
                    value={dish.temperatureC}
                    onChange={(e) => updateDish(idx, { temperatureC: e.target.value })}
                    hint="Hot holding ≥ 60°C · Chilled 0–5°C"
                  />
                  <Select
                    label="Temperature Source"
                    value={dish.tempSource}
                    onChange={(e) => updateDish(idx, { tempSource: e.target.value })}
                  >
                    <option value="digital_probe">Digital Probe Thermometer</option>
                    <option value="infrared">Infrared Thermometer</option>
                    <option value="supplier_log">Kitchen Holding Log</option>
                    <option value="not_applicable">Not Applicable (Dry/Ambient)</option>
                  </Select>
                </div>

                <div className="rounded-lg bg-white border border-[#DCE4DD] p-4 space-y-2.5 text-sm">
                  <p className="text-xs font-bold uppercase tracking-wide text-[#173F32]">
                    Mandatory Eligibility Checklist
                  </p>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={dish.isUnserved}
                      onChange={(e) => updateDish(idx, { isUnserved: e.target.checked })}
                    />
                    <span>Food is strictly <strong>unserved surplus</strong> (never placed on individual plates).</span>
                  </label>
                  <label className="flex items-center gap-2 text-[#B8423A]">
                    <input
                      type="checkbox"
                      checked={dish.isReturnedPlates}
                      onChange={(e) => updateDish(idx, { isReturnedPlates: e.target.checked })}
                    />
                    <span>Contains returned plates or consumer-served leftovers (will be rejected).</span>
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={dish.checklist.packagingIntact}
                      onChange={(e) =>
                        updateDish(idx, {
                          checklist: { ...dish.checklist, packagingIntact: e.target.checked },
                        })
                      }
                    />
                    <span>Containers are clean, food-grade, covered, and intact.</span>
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={dish.checklist.cleanUtensils}
                      onChange={(e) =>
                        updateDish(idx, {
                          checklist: { ...dish.checklist, cleanUtensils: e.target.checked },
                        })
                      }
                    />
                    <span>Handled with clean, dedicated utensils.</span>
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={dish.checklist.noOdourOrSpoilage}
                      onChange={(e) =>
                        updateDish(idx, {
                          checklist: { ...dish.checklist, noOdourOrSpoilage: e.target.checked },
                        })
                      }
                    />
                    <span>No unusual odour, discolouration, or signs of spoilage.</span>
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={dish.checklist.labelledProperly}
                      onChange={(e) =>
                        updateDish(idx, {
                          checklist: { ...dish.checklist, labelledProperly: e.target.checked },
                        })
                      }
                    />
                    <span>Batch is labelled with dish name, veg/non-veg, and preparation time.</span>
                  </label>
                </div>

                {dish.isReturnedPlates && (
                  <div className="rounded-lg bg-[#FBE9E7] border border-[#B8423A]/30 p-3 text-xs text-[#7A231E] flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    Returned plates cannot be donated and will be rejected on submission.
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {/* STEP 4: COLLECTION */}
        {step === 3 && (
          <div className="space-y-4">
            <h2 className="text-lg font-heading font-semibold text-[#173F32]">
              Step 4 — Collection Information
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Pickup Window Start"
                type="datetime-local"
                required
                value={collection.pickupWindowStart}
                onChange={(e) => setCollection({ ...collection, pickupWindowStart: e.target.value })}
              />
              <Input
                label="Pickup Window End"
                type="datetime-local"
                required
                value={collection.pickupWindowEnd}
                onChange={(e) => setCollection({ ...collection, pickupWindowEnd: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="On-site Contact Person"
                required
                value={collection.contactName}
                onChange={(e) => setCollection({ ...collection, contactName: e.target.value })}
              />
              <Input
                label="On-site Contact Phone"
                required
                value={collection.contactPhone}
                onChange={(e) => setCollection({ ...collection, contactPhone: e.target.value })}
              />
            </div>
            <Textarea
              label="Gate & Loading Instructions"
              rows={2}
              placeholder="Which gate should the volunteer enter? Who to ask for?"
              value={collection.gateInstructions}
              onChange={(e) => setCollection({ ...collection, gateInstructions: e.target.value })}
            />
            <Textarea
              label="Additional Notes"
              rows={2}
              placeholder="Container return info, parking, or spice-level notes..."
              value={collection.additionalNotes}
              onChange={(e) => setCollection({ ...collection, additionalNotes: e.target.value })}
            />
          </div>
        )}

        {/* STEP 5: REVIEW */}
        {step === 4 && (
          <div className="space-y-5">
            <h2 className="text-lg font-heading font-semibold text-[#173F32]">
              Step 5 — Review & Submit
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div className="rounded-xl bg-[#F6F4EC] p-4 space-y-1">
                <p className="text-xs font-semibold uppercase text-[#5D6B63]">Event</p>
                <p className="font-semibold text-[#173F32]">{event.eventName}</p>
                <p className="text-xs text-[#5D6B63]">
                  Type: {listingType === "pre_event" ? "Pre-Event Booking" : "Immediate Surplus"} ·{" "}
                  {event.eventType}
                </p>
              </div>
              <div className="rounded-xl bg-[#F6F4EC] p-4 space-y-1">
                <p className="text-xs font-semibold uppercase text-[#5D6B63]">Pickup Contact</p>
                <p className="font-semibold text-[#173F32]">{collection.contactName}</p>
                <p className="text-xs text-[#5D6B63]">{collection.contactPhone}</p>
              </div>
            </div>

            <div className="space-y-2.5">
              <p className="text-xs font-semibold uppercase text-[#5D6B63]">
                Food Batches ({dishes.length})
              </p>
              {dishes.map((d, i) => (
                <div
                  key={i}
                  className="rounded-xl border border-[#DCE4DD] p-4 flex flex-wrap items-center justify-between gap-3 text-sm"
                >
                  <div>
                    <p className="font-semibold text-[#173F32]">{d.dishName}</p>
                    <p className="text-xs text-[#5D6B63]">
                      {d.totalPortions} portions ({d.quantityValue} {d.quantityUnit}) ·{" "}
                      {d.dietType.toUpperCase()} · {STORAGE_TYPE_LABELS[d.storageType]} · Temp:{" "}
                      {d.temperatureC ? `${d.temperatureC}°C` : "N/A"}
                    </p>
                  </div>
                  <span className="text-xs font-medium text-[#216A4A]">
                    {d.isReturnedPlates || !d.isUnserved ? "Will be rejected" : "Ready for safety check"}
                  </span>
                </div>
              ))}
            </div>

            <div className="rounded-lg bg-[#E8F0EF] p-3.5 text-xs text-[#1B5254]">
              On submission, AnnaSetu generates a unique listing ID and batch codes, runs server-side food-safety validation, calculates each batch&apos;s Safe-Till operational deadline, and notifies verified nearby NGOs of eligible batches.
            </div>
          </div>
        )}

        {/* Navigation Controls */}
        <div className="mt-8 pt-5 border-t border-[#DCE4DD] flex items-center justify-between gap-3">
          <Button
            type="button"
            variant="outline"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
          >
            <ArrowLeft className="w-4 h-4" /> Back
          </Button>
          {step < STEPS.length - 1 ? (
            <Button
              type="button"
              onClick={() => {
                if (validateStep()) setStep((s) => s + 1);
              }}
            >
              Continue <ArrowRight className="w-4 h-4" />
            </Button>
          ) : (
            <Button
              type="button"
              loading={submitting}
              disabled={!isVerified || locations.length === 0}
              onClick={handleSubmit}
            >
              Submit Listing for Validation
            </Button>
          )}
        </div>
      </Card>
    </div>
  );
}

export default function CreateListingPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-[#5D6B63]">Loading...</div>}>
      <CreateListingContent />
    </Suspense>
  );
}
