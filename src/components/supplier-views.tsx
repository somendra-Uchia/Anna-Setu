"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  Package,
  PlusCircle,
  Truck,
  Sparkles,
  XCircle,
} from "lucide-react";
import {
  Button,
  Card,
  DemoTag,
  DietBadge,
  EmptyState,
  PageHeader,
  StatCard,
  StatusBadge,
} from "./ui";
import { SafeTillClock } from "./safe-till-clock";
import { LocationsManager } from "./locations-manager";
import { OrgProfileManager } from "./org-profile-manager";
import { useApp } from "./providers";
import { formatIstDateTime, formatIstTime, STORAGE_TYPE_LABELS } from "@/lib/display";

interface Batch {
  id: string;
  batchCode: string;
  dishName: string;
  dietType: string;
  storageType: string;
  totalPortions: number;
  allocatedPortions: number;
  remainingPortions: number;
  photoUrl: string | null;
  safeTillAt: string;
  preparedAt: string;
  readyAt: string;
  initialTempC: number | null;
  status: string;
  safetyStatus: string;
  rejectionReason: string | null;
  isDemo: boolean;
}

interface Listing {
  id: string;
  listingCode: string;
  listingType: "immediate" | "pre_event";
  eventName: string;
  eventType: string;
  eventDate: string;
  pickupWindowStart: string;
  pickupWindowEnd: string;
  status: string;
  isDemo: boolean;
  pickupLocation: { name: string; address: string } | null;
  batches: Batch[];
}

interface AllocationItem {
  id: string;
  allocationCode: string;
  allocatedPortions: number;
  deliveredPortions: number | null;
  status: string;
  claimedAt: string;
  confirmedAt: string | null;
  isDemo: boolean;
  batch: { batchCode: string; dishName: string; safeTillAt: string } | null;
  ngoOrg: { name: string; city: string } | null;
  task: {
    taskCode: string;
    status: string;
    volunteer: { fullName: string | null; vehicleType: string | null } | null;
  } | null;
}

export function SupplierWorkspace({ section }: { section: string }) {
  const { toast, organisation } = useApp();
  const [listings, setListings] = useState<Listing[]>([]);
  const [allocations, setAllocations] = useState<AllocationItem[]>([]);
  const [impact, setImpact] = useState<{
    real: { confirmedPortions: number; completedDeliveries: number; estimatedWeightKg: number; estimatedCo2eKg: number };
    demo: { confirmedPortions: number; completedDeliveries: number; estimatedWeightKg: number; estimatedCo2eKg: number };
  } | null>(null);
  const [serverTime, setServerTime] = useState<string>("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [lRes, aRes, iRes] = await Promise.all([
        fetch("/api/listings", { cache: "no-store" }),
        fetch("/api/allocations", { cache: "no-store" }),
        fetch("/api/impact?scope=mine", { cache: "no-store" }),
      ]);
      if (lRes.ok) {
        const d = await lRes.json();
        setListings(d.listings || []);
        setServerTime(d.serverTime);
      }
      if (aRes.ok) {
        const d = await aRes.json();
        setAllocations(d.allocations || []);
      }
      if (iRes.ok) {
        setImpact(await iRes.json());
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (section !== "locations" && section !== "profile") {
      load();
    }
  }, [section, load]);

  const cancelListing = async (id: string) => {
    if (!confirm("Cancel this listing and its unclaimed batches?")) return;
    const res = await fetch(`/api/listings/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "cancel", reason: "Cancelled by supplier" }),
    });
    if (res.ok) {
      toast("Listing cancelled.", "info");
      load();
    } else {
      toast("Could not cancel listing.", "error");
    }
  };

  if (section === "locations") {
    return (
      <>
        <PageHeader title="Saved Pickup Locations" subtitle="Manage kitchen gates, access notes, and coordinates." />
        <LocationsManager defaultType="pickup" />
      </>
    );
  }

  if (section === "profile") {
    return (
      <>
        <PageHeader title="Organisation Profile" subtitle="Manage supplier details, FSSAI license, and verification documents." />
        <OrgProfileManager />
      </>
    );
  }

  const activeListings = listings.filter((l) =>
    ["active", "partially_allocated", "fully_allocated"].includes(l.status)
  );
  const preEvents = listings.filter((l) => l.listingType === "pre_event");
  const historyListings = listings.filter((l) =>
    ["completed", "expired", "rejected", "cancelled"].includes(l.status)
  );
  const upcomingPickups = allocations.filter((a) =>
    ["claimed", "volunteer_assigned", "picked_up", "in_transit", "delivered"].includes(a.status)
  );
  const confirmedAllocs = allocations.filter((a) => a.status === "confirmed");
  const myImpact = organisation?.isDemo ? impact?.demo : impact?.real;

  const renderListingCard = (l: Listing) => (
    <Card key={l.id} className="p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-mono text-xs font-semibold text-[#216A4A]">{l.listingCode}</span>
            <StatusBadge status={l.status} />
            {l.isDemo && <DemoTag />}
          </div>
          <h3 className="text-lg font-heading font-bold text-[#173F32] mt-1">{l.eventName}</h3>
          <p className="text-xs text-[#5D6B63]">
            {l.pickupLocation?.name} · Pickup {formatIstTime(l.pickupWindowStart)} –{" "}
            {formatIstTime(l.pickupWindowEnd)} IST
          </p>
        </div>
        {["active", "scheduled"].includes(l.status) && (
          <Button variant="ghost" size="sm" onClick={() => cancelListing(l.id)}>
            <XCircle className="w-3.5 h-3.5 text-[#B8423A]" /> Cancel
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {l.batches.map((b) => (
          <div key={b.id} className="rounded-xl border border-[#DCE4DD] bg-[#F6F4EC]/55 p-3.5 space-y-2.5">
            <div className="flex items-start gap-3">
              {b.photoUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={b.photoUrl}
                  alt={b.dishName}
                  className="w-16 h-16 rounded-lg object-cover border border-[#DCE4DD] shrink-0"
                />
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <DietBadge diet={b.dietType} />
                  <StatusBadge status={b.status} />
                </div>
                <p className="text-sm font-semibold text-[#173F32] mt-1 truncate">{b.dishName}</p>
                <p className="text-xs text-[#5D6B63]">
                  <strong className="text-[#173F32] tabular-nums">{b.remainingPortions}</strong> /{" "}
                  {b.totalPortions} portions left · {STORAGE_TYPE_LABELS[b.storageType]}
                </p>
              </div>
            </div>
            {b.rejectionReason && (
              <p className="text-xs text-[#B8423A] bg-[#FBE9E7] rounded-md px-2.5 py-1.5">
                {b.rejectionReason}
              </p>
            )}
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <SafeTillClock safeTillAt={b.safeTillAt} serverTime={serverTime} compact />
              <Link
                href={`/trace/${b.batchCode}`}
                className="text-xs font-medium text-[#216A4A] hover:underline inline-flex items-center gap-1"
              >
                <span className="font-mono">{b.batchCode}</span>
                <ExternalLink className="w-3 h-3" />
              </Link>
            </div>
          </div>
        ))}
      </div>
    </Card>
  );

  if (section === "pre-event") {
    return (
      <>
        <PageHeader
          title="Pre-Event Food Bookings"
          subtitle="Schedule upcoming weddings or banquets so NGOs and volunteers can plan ahead."
          action={
            <Link href="/supplier/create?type=pre_event">
              <Button><PlusCircle className="w-4 h-4" /> Schedule Event</Button>
            </Link>
          }
        />
        {preEvents.length === 0 ? (
          <EmptyState icon={CalendarClock} title="No pre-event bookings" description="Schedule an upcoming event to estimate surplus early." />
        ) : (
          <div className="space-y-4">{preEvents.map(renderListingCard)}</div>
        )}
      </>
    );
  }

  if (section === "listings") {
    return (
      <>
        <PageHeader
          title="Active Food Listings"
          subtitle="Monitor live batches, remaining portions, and operational Safe-Till deadlines."
          action={
            <Link href="/supplier/create">
              <Button><PlusCircle className="w-4 h-4" /> Create Listing</Button>
            </Link>
          }
        />
        {activeListings.length === 0 ? (
          <EmptyState icon={Package} title="No active listings" description="Create a new listing when you have safe, unserved surplus food." />
        ) : (
          <div className="space-y-4">{activeListings.map(renderListingCard)}</div>
        )}
      </>
    );
  }

  if (section === "pickups") {
    return (
      <>
        <PageHeader title="Pickup Schedules & Allocations" subtitle="Track NGO claims and assigned volunteer collections." />
        {upcomingPickups.length === 0 ? (
          <EmptyState icon={Truck} title="No upcoming pickups" description="When a verified NGO claims your batch, pickup details appear here." />
        ) : (
          <div className="space-y-3">
            {upcomingPickups.map((a) => (
              <Card key={a.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-xs font-semibold text-[#216A4A]">{a.allocationCode}</span>
                    <StatusBadge status={a.status} />
                    {a.isDemo && <DemoTag />}
                  </div>
                  <p className="text-sm font-semibold text-[#173F32]">
                    {a.allocatedPortions} portions — {a.batch?.dishName}
                  </p>
                  <p className="text-xs text-[#5D6B63]">
                    Claimed by <strong>{a.ngoOrg?.name}</strong> · {formatIstDateTime(a.claimedAt)} IST
                  </p>
                  <p className="text-xs text-[#1B5254]">
                    Volunteer:{" "}
                    {a.task?.volunteer
                      ? `${a.task.volunteer.fullName} (${a.task.volunteer.vehicleType || "Rider"}) — ${a.task.status.replaceAll("_", " ")}`
                      : "Awaiting volunteer assignment"}
                  </p>
                </div>
                {a.batch && (
                  <SafeTillClock safeTillAt={a.batch.safeTillAt} serverTime={serverTime} compact />
                )}
              </Card>
            ))}
          </div>
        )}
      </>
    );
  }

  if (section === "history") {
    return (
      <>
        <PageHeader title="Donation History" subtitle="Completed, expired, rejected, and cancelled listings." />
        {historyListings.length === 0 ? (
          <EmptyState icon={CheckCircle2} title="No past listings yet" />
        ) : (
          <div className="space-y-4">{historyListings.map(renderListingCard)}</div>
        )}
      </>
    );
  }

  if (section === "impact") {
    return (
      <>
        <PageHeader
          title="Verified Impact Report"
          subtitle="Calculated strictly from deliveries confirmed by the receiving NGO."
        />
        {organisation?.isDemo && (
          <div className="mb-4 rounded-xl bg-[#FCEFD7] border border-[#6F4B12]/25 px-4 py-2.5 text-xs text-[#6F4B12] flex items-center gap-2">
            <DemoTag /> Showing demonstration records for this demo supplier account.
          </div>
        )}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <StatCard label="Confirmed Portions" value={myImpact?.confirmedPortions ?? 0} icon={Sparkles} tone="success" />
          <StatCard label="Completed Deliveries" value={myImpact?.completedDeliveries ?? 0} icon={CheckCircle2} tone="success" />
          <StatCard label="Est. Food Saved" value={`${myImpact?.estimatedWeightKg ?? 0} kg`} sublabel="0.4 kg / portion est." />
          <StatCard label="Est. CO₂e Avoided" value={`${myImpact?.estimatedCo2eKg ?? 0} kg`} sublabel="2.5 kg CO₂e / kg est." />
        </div>
        <Card className="p-5">
          <h3 className="text-sm font-semibold text-[#173F32] mb-3">Confirmed Deliveries ({confirmedAllocs.length})</h3>
          {confirmedAllocs.length === 0 ? (
            <p className="text-xs text-[#5D6B63]">No NGO-confirmed deliveries yet.</p>
          ) : (
            <div className="divide-y divide-[#DCE4DD]">
              {confirmedAllocs.map((a) => (
                <div key={a.id} className="py-3 flex items-center justify-between gap-3 text-sm">
                  <div>
                    <p className="font-medium text-[#173F32]">{a.batch?.dishName}</p>
                    <p className="text-xs text-[#5D6B63]">
                      To {a.ngoOrg?.name} · Confirmed {formatIstDateTime(a.confirmedAt)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-[#216A4A] tabular-nums">{a.deliveredPortions} portions</p>
                    {a.batch && (
                      <Link href={`/trace/${a.batch.batchCode}`} className="text-[11px] font-mono text-[#5D6B63] hover:underline">
                        {a.batch.batchCode}
                      </Link>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </>
    );
  }

  // OVERVIEW
  return (
    <>
      <PageHeader
        title="Supplier Overview"
        subtitle="Active surplus listings and upcoming volunteer collections."
        action={
          <div className="flex gap-2">
            <Link href="/supplier/create?type=pre_event">
              <Button variant="outline" size="sm">Pre-Event Booking</Button>
            </Link>
            <Link href="/supplier/create">
              <Button size="sm"><PlusCircle className="w-4 h-4" /> Create Listing</Button>
            </Link>
          </div>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard label="Active Listings" value={activeListings.length} icon={Package} tone="success" />
        <StatCard label="Upcoming Pickups" value={upcomingPickups.length} icon={Truck} tone="info" />
        <StatCard label="Pre-Event Bookings" value={preEvents.length} icon={CalendarClock} tone="warning" />
        <StatCard label="Confirmed Portions" value={myImpact?.confirmedPortions ?? 0} icon={CheckCircle2} tone="success" />
      </div>

      {loading ? (
        <p className="text-sm text-[#5D6B63]">Loading dashboard...</p>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-heading font-bold text-[#173F32]">Active Listings</h2>
              <Link href="/supplier/listings" className="text-xs font-semibold text-[#216A4A] hover:underline">
                View all
              </Link>
            </div>
            {activeListings.length === 0 ? (
              <EmptyState
                icon={Package}
                title="No active listings right now"
                description="List unserved surplus food in under 2 minutes."
                action={<Link href="/supplier/create"><Button>Create Listing</Button></Link>}
              />
            ) : (
              activeListings.slice(0, 3).map(renderListingCard)
            )}
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-heading font-bold text-[#173F32]">Upcoming Collections</h2>
              <Link href="/supplier/pickups" className="text-xs font-semibold text-[#216A4A] hover:underline">
                Schedule
              </Link>
            </div>
            {upcomingPickups.length === 0 ? (
              <Card className="p-6 text-center text-xs text-[#5D6B63]">
                No pending pickups right now.
              </Card>
            ) : (
              upcomingPickups.slice(0, 5).map((a) => (
                <Card key={a.id} className="p-4 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-[#216A4A]">{a.allocationCode}</span>
                    <StatusBadge status={a.status} />
                  </div>
                  <p className="text-sm font-semibold text-[#173F32]">{a.allocatedPortions} portions</p>
                  <p className="text-xs text-[#5D6B63] truncate">{a.batch?.dishName}</p>
                  <p className="text-xs text-[#1B5254]">→ {a.ngoOrg?.name}</p>
                </Card>
              ))
            )}
          </div>
        </div>
      )}
    </>
  );
}
