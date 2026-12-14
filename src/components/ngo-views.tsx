"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Flag,
  List,
  Map as MapIcon,
  MapPin,
  Package,
  Search,
  Sliders,
  Truck,
  XCircle,
} from "lucide-react";
import {
  Button,
  Card,
  ConfirmModal,
  DemoTag,
  DietBadge,
  EmptyState,
  Input,
  Modal,
  PageHeader,
  Select,
  StatCard,
  StatusBadge,
  Textarea,
} from "./ui";
import { SafeTillClock } from "./safe-till-clock";
import { MapView } from "./map-view";
import { LocationsManager } from "./locations-manager";
import { OrgProfileManager } from "./org-profile-manager";
import { ReportIssueModal } from "./report-issue-modal";
import { useApp } from "./providers";
import {
  FOOD_CATEGORY_LABELS,
  STORAGE_TYPE_LABELS,
  formatIstDateTime,
  formatIstTime,
} from "@/lib/display";

interface NearbyItem {
  batch: {
    id: string;
    batchCode: string;
    dishName: string;
    foodCategory: string;
    dietType: string;
    storageType: string;
    allergens: string[];
    totalPortions: number;
    allocatedPortions: number;
    remainingPortions: number;
    allowPartialAllocation: boolean;
    photoUrl: string | null;
    packagingCondition: string;
    preparedAt: string;
    readyAt: string;
    safeTillAt: string;
    approvedWindowMinutes: number;
    initialTempC: number | null;
    status: string;
    safetyStatus: string;
    isDemo: boolean;
  };
  listing: {
    id: string;
    listingCode: string;
    eventName: string;
    pickupWindowStart: string;
    pickupWindowEnd: string;
  };
  pickupLocation: {
    id: string;
    name: string;
    address: string;
    city: string;
    landmark: string | null;
    latitude: number;
    longitude: number;
  };
  supplier: { id: string; name: string; orgType: string; city: string };
  match: {
    distanceKm: number | null;
    distanceLabel: string;
    isClaimable: boolean;
    reasons: string[];
    matchScore: number;
  };
}

interface DropLoc {
  id: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  isDefault: boolean;
}

interface Capacity {
  dailyCapacityPortions: number;
  currentAvailablePortions: number;
  peopleServedDaily: number;
  isAcceptingFood: boolean;
  acceptedDietTypes: string[];
  supportedStorageTypes: string[];
  maxRadiusKm: number;
  operatingNotes: string | null;
}

interface AllocationRow {
  id: string;
  allocationCode: string;
  allocatedPortions: number;
  deliveredPortions: number | null;
  status: string;
  notes: string | null;
  claimedAt: string;
  confirmedAt: string | null;
  receiverConfirmationNote: string | null;
  isDemo: boolean;
  batch: { id: string; batchCode: string; dishName: string; safeTillAt: string; dietType: string } | null;
  supplierOrg: { name: string; city: string } | null;
  dropLocation: { name: string; address: string } | null;
  task: {
    id: string;
    taskCode: string;
    status: string;
    pickupTempC: number | null;
    deliveryPhotoUrl: string | null;
    pickupPhotoUrl: string | null;
    receiverName: string | null;
    deliveredAt: string | null;
    volunteer: { fullName: string | null; vehicleType: string | null } | null;
  } | null;
}

export function NgoWorkspace({ section }: { section: string }) {
  const { toast } = useApp();
  const [items, setItems] = useState<NearbyItem[]>([]);
  const [dropLocations, setDropLocations] = useState<DropLoc[]>([]);
  const [capacity, setCapacity] = useState<Capacity | null>(null);
  const [allocations, setAllocations] = useState<AllocationRow[]>([]);
  const [refPoint, setRefPoint] = useState<{ lat: number; lng: number; radiusKm: number }>({
    lat: 12.9166,
    lng: 77.6101,
    radiusKm: 15,
  });
  const [serverTime, setServerTime] = useState("");
  const [loading, setLoading] = useState(true);

  // Filters
  const [query, setQuery] = useState("");
  const [diet, setDiet] = useState("all");
  const [category, setCategory] = useState("all");
  const [radiusKm, setRadiusKm] = useState(15);
  const [viewMode, setViewMode] = useState<"list" | "map">(section === "map" ? "map" : "list");

  // Claim modal
  const [claimItem, setClaimItem] = useState<NearbyItem | null>(null);
  const [claimQty, setClaimQty] = useState(20);
  const [claimDropId, setClaimDropId] = useState("");
  const [claimNotes, setClaimNotes] = useState("");
  const [claiming, setClaiming] = useState(false);

  // Confirm receipt modal
  const [confirmAlloc, setConfirmAlloc] = useState<AllocationRow | null>(null);
  const [confirmQty, setConfirmQty] = useState(0);
  const [confirmNote, setConfirmNote] = useState("");
  const [confirming, setConfirming] = useState(false);

  // Report issue
  const [reportTarget, setReportTarget] = useState<{
    type: "batch" | "allocation";
    id: string;
    label: string;
  } | null>(null);

  // Cancel-claim confirmation modal
  const [cancelTarget, setCancelTarget] = useState<AllocationRow | null>(null);

  // Capacity form
  const [capForm, setCapForm] = useState<Capacity>({
    dailyCapacityPortions: 100,
    currentAvailablePortions: 100,
    peopleServedDaily: 80,
    isAcceptingFood: true,
    acceptedDietTypes: ["veg", "vegan"],
    supportedStorageTypes: ["hot_holding", "ambient_sealed"],
    maxRadiusKm: 15,
    operatingNotes: "",
  });
  const [savingCap, setSavingCap] = useState(false);

  useEffect(() => {
    if (section === "map") setViewMode("map");
    if (section === "discover") setViewMode("list");
  }, [section]);

  const loadNearby = useCallback(async () => {
    const sp = new URLSearchParams();
    if (query) sp.set("q", query);
    if (diet !== "all") sp.set("diet", diet);
    if (category !== "all") sp.set("category", category);
    sp.set("radiusKm", String(radiusKm));
    const res = await fetch(`/api/food/nearby?${sp.toString()}`, { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      setItems(d.items || []);
      setDropLocations(d.dropLocations || []);
      if (d.dropLocations?.length && !claimDropId) {
        setClaimDropId(d.dropLocations[0].id);
      }
      if (d.capacity) {
        setCapacity(d.capacity);
        setCapForm({ ...d.capacity, operatingNotes: d.capacity.operatingNotes || "" });
      }
      if (d.reference) setRefPoint(d.reference);
      if (d.serverTime) setServerTime(d.serverTime);
    }
  }, [query, diet, category, radiusKm, claimDropId]);

  const loadAllocations = useCallback(async () => {
    const res = await fetch("/api/allocations", { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      setAllocations(d.allocations || []);
      if (d.serverTime) setServerTime(d.serverTime);
    }
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      await Promise.all([loadNearby(), loadAllocations()]);
    } finally {
      setLoading(false);
    }
  }, [loadNearby, loadAllocations]);

  useEffect(() => {
    if (section !== "locations" && section !== "profile") {
      loadAll();
    }
  }, [section, loadAll]);

  const openClaim = (item: NearbyItem) => {
    setClaimItem(item);
    const maxAllowed = Math.min(
      item.batch.remainingPortions,
      capacity?.currentAvailablePortions ?? item.batch.remainingPortions
    );
    setClaimQty(item.batch.allowPartialAllocation ? Math.max(1, maxAllowed) : item.batch.remainingPortions);
    setClaimNotes("");
    if (dropLocations.length > 0 && !claimDropId) setClaimDropId(dropLocations[0].id);
  };

  const submitClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!claimItem) return;
    setClaiming(true);
    try {
      const res = await fetch("/api/allocations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          batchId: claimItem.batch.id,
          requestedPortions: Number(claimQty),
          dropLocationId: claimDropId,
          notes: claimNotes || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Claim failed");
      toast(
        `Claimed ${data.allocation.allocatedPortions} portions! Task ${data.task.taskCode} created.`,
        "success"
      );
      setClaimItem(null);
      loadAll();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Claim failed", "error");
    } finally {
      setClaiming(false);
    }
  };

  const cancelAllocation = async (id: string, reason?: string) => {
    const res = await fetch(`/api/allocations/${id}/cancel`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: reason || "Cancelled by receiving NGO" }),
    });
    const d = await res.json();
    if (res.ok) {
      toast("Allocation cancelled and portions released back to the batch.", "info");
      loadAll();
    } else {
      toast(d.error || "Could not cancel", "error");
    }
  };

  const submitConfirmReceipt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmAlloc) return;
    setConfirming(true);
    try {
      const res = await fetch(`/api/allocations/${confirmAlloc.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "confirm_receipt",
          confirmedPortions: Number(confirmQty),
          note: confirmNote || undefined,
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Confirmation failed");
      toast("Receipt confirmed! Verified impact recorded.", "success");
      setConfirmAlloc(null);
      loadAll();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Error", "error");
    } finally {
      setConfirming(false);
    }
  };

  const saveCapacity = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCap(true);
    try {
      const res = await fetch("/api/ngo/capacity", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...capForm,
          dailyCapacityPortions: Number(capForm.dailyCapacityPortions),
          currentAvailablePortions: Number(capForm.currentAvailablePortions),
          peopleServedDaily: Number(capForm.peopleServedDaily),
          maxRadiusKm: Number(capForm.maxRadiusKm),
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Failed to save capacity");
      setCapacity(d.capacity);
      toast("Capacity settings updated.", "success");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Error", "error");
    } finally {
      setSavingCap(false);
    }
  };

  if (section === "locations") {
    return (
      <>
        <PageHeader title="Drop-Off Locations" subtitle="Manage receiving locations and gate notes for volunteers." />
        <LocationsManager defaultType="drop" />
      </>
    );
  }

  if (section === "profile") {
    return (
      <>
        <PageHeader title="Organisation Profile" subtitle="Manage NGO registration details and verification documents." />
        <OrgProfileManager />
      </>
    );
  }

  if (section === "capacity") {
    const toggleArr = (arr: string[], val: string) =>
      arr.includes(val) ? arr.filter((x) => x !== val) : [...arr, val];

    return (
      <>
        <PageHeader
          title="Capacity Management"
          subtitle="Keep your receiving capacity accurate so you only receive food you can safely serve."
        />
        <Card className="p-6 max-w-2xl">
          <form onSubmit={saveCapacity} className="space-y-5">
            <label className="flex items-center justify-between rounded-xl border border-[#DCE4DD] bg-[#F6F4EC] p-4 cursor-pointer">
              <div>
                <p className="text-sm font-semibold text-[#173F32]">Currently Accepting Food</p>
                <p className="text-xs text-[#5D6B63]">Pause anytime when your kitchen or shelter is full.</p>
              </div>
              <input
                type="checkbox"
                checked={capForm.isAcceptingFood}
                onChange={(e) => setCapForm({ ...capForm, isAcceptingFood: e.target.checked })}
                className="w-5 h-5 accent-[#216A4A]"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Input
                label="Daily Capacity (portions)"
                type="number"
                min={0}
                required
                value={capForm.dailyCapacityPortions}
                onChange={(e) => setCapForm({ ...capForm, dailyCapacityPortions: Number(e.target.value) })}
              />
              <Input
                label="Available Today (portions)"
                type="number"
                min={0}
                required
                value={capForm.currentAvailablePortions}
                onChange={(e) => setCapForm({ ...capForm, currentAvailablePortions: Number(e.target.value) })}
              />
              <Input
                label="People Served Daily"
                type="number"
                min={0}
                required
                value={capForm.peopleServedDaily}
                onChange={(e) => setCapForm({ ...capForm, peopleServedDaily: Number(e.target.value) })}
              />
            </div>

            <Input
              label="Preferred Search Radius (km)"
              type="number"
              min={1}
              max={100}
              value={capForm.maxRadiusKm}
              onChange={(e) => setCapForm({ ...capForm, maxRadiusKm: Number(e.target.value) })}
            />

            <div>
              <span className="block text-sm font-medium text-[#17231D] mb-2">Accepted Diet Types</span>
              <div className="flex flex-wrap gap-2">
                {["veg", "vegan", "non_veg"].map((d) => {
                  const active = capForm.acceptedDietTypes.includes(d);
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() =>
                        setCapForm({ ...capForm, acceptedDietTypes: toggleArr(capForm.acceptedDietTypes, d) })
                      }
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                        active ? "bg-[#173F32] text-white border-[#173F32]" : "bg-white text-[#5D6B63] border-[#DCE4DD]"
                      }`}
                    >
                      {d === "non_veg" ? "Non-Veg" : d === "vegan" ? "Vegan" : "Vegetarian"}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <span className="block text-sm font-medium text-[#17231D] mb-2">
                Supported Storage / Handling
              </span>
              <div className="flex flex-wrap gap-2">
                {Object.entries(STORAGE_TYPE_LABELS).map(([k, v]) => {
                  const active = capForm.supportedStorageTypes.includes(k);
                  return (
                    <button
                      key={k}
                      type="button"
                      onClick={() =>
                        setCapForm({
                          ...capForm,
                          supportedStorageTypes: toggleArr(capForm.supportedStorageTypes, k),
                        })
                      }
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                        active ? "bg-[#216A4A] text-white border-[#216A4A]" : "bg-white text-[#5D6B63] border-[#DCE4DD]"
                      }`}
                    >
                      {v}
                    </button>
                  );
                })}
              </div>
            </div>

            <Textarea
              label="Operating Notes"
              rows={3}
              placeholder="Meal service hours, spice preferences, equipment..."
              value={capForm.operatingNotes || ""}
              onChange={(e) => setCapForm({ ...capForm, operatingNotes: e.target.value })}
            />

            <Button type="submit" loading={savingCap}>
              Save Capacity Settings
            </Button>
          </form>
        </Card>
      </>
    );
  }

  const activeAllocs = allocations.filter((a) =>
    ["claimed", "volunteer_assigned", "picked_up", "in_transit", "delivered"].includes(a.status)
  );
  const incomingAllocs = allocations.filter((a) =>
    ["volunteer_assigned", "picked_up", "in_transit", "delivered"].includes(a.status)
  );
  const historyAllocs = allocations.filter((a) =>
    ["confirmed", "cancelled", "failed"].includes(a.status)
  );

  const renderAllocationCard = (a: AllocationRow) => (
    <Card key={a.id} className="p-5 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-mono text-xs font-semibold text-[#216A4A]">{a.allocationCode}</span>
            <StatusBadge status={a.status} />
            {a.isDemo && <DemoTag />}
          </div>
          <h3 className="text-base font-heading font-bold text-[#173F32] mt-1">
            {a.batch?.dishName} — {a.allocatedPortions} portions
          </h3>
          <p className="text-xs text-[#5D6B63]">
            From <strong>{a.supplierOrg?.name}</strong> → Drop: {a.dropLocation?.name}
          </p>
          <p className="text-xs text-[#5D6B63] mt-0.5">
            Claimed {formatIstDateTime(a.claimedAt)} IST
          </p>
        </div>
        {a.batch && !["confirmed", "cancelled", "failed"].includes(a.status) && (
          <SafeTillClock safeTillAt={a.batch.safeTillAt} serverTime={serverTime} compact />
        )}
      </div>

      {a.task && (
        <div className="rounded-lg bg-[#E8F0EF] px-3.5 py-2.5 text-xs text-[#1B5254] flex flex-wrap items-center justify-between gap-2">
          <span>
            <strong>Task {a.task.taskCode}:</strong> {a.task.status.replaceAll("_", " ")}
            {a.task.volunteer ? ` · Rider: ${a.task.volunteer.fullName}` : " · Awaiting volunteer"}
            {a.task.pickupTempC !== null ? ` · Pickup temp: ${a.task.pickupTempC}°C` : ""}
          </span>
          {a.task.deliveryPhotoUrl && (
            <a
              href={a.task.deliveryPhotoUrl}
              target="_blank"
              rel="noreferrer"
              className="underline font-medium"
            >
              View delivery photo
            </a>
          )}
        </div>
      )}

      {a.receiverConfirmationNote && (
        <p className="text-xs text-[#216A4A] bg-[#E3F1E7] rounded-lg px-3 py-2">
          Receipt note: {a.receiverConfirmationNote}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="flex items-center gap-2">
          {a.batch && (
            <Link
              href={`/trace/${a.batch.batchCode}`}
              className="text-xs font-mono text-[#216A4A] hover:underline inline-flex items-center gap-1"
            >
              {a.batch.batchCode} <ExternalLink className="w-3 h-3" />
            </Link>
          )}
          <button
            type="button"
            onClick={() =>
              setReportTarget({ type: "allocation", id: a.id, label: a.allocationCode })
            }
            className="text-xs text-[#5D6B63] hover:text-[#B8423A] inline-flex items-center gap-1 cursor-pointer"
          >
            <Flag className="w-3 h-3" /> Report Issue
          </button>
        </div>
        <div className="flex items-center gap-2">
          {["claimed", "volunteer_assigned"].includes(a.status) && (
            <Button variant="ghost" size="sm" onClick={() => setCancelTarget(a)}>
              <XCircle className="w-3.5 h-3.5 text-[#B8423A]" /> Cancel Claim
            </Button>
          )}
          {a.status === "delivered" && (
            <Button
              size="sm"
              onClick={() => {
                setConfirmAlloc(a);
                setConfirmQty(a.deliveredPortions ?? a.allocatedPortions);
                setConfirmNote("");
              }}
            >
              <CheckCircle2 className="w-4 h-4" /> Confirm Receipt
            </Button>
          )}
        </div>
      </div>
    </Card>
  );

  const renderSharedModals = () => (
    <>
      {/* Confirm Receipt Modal */}
      <Modal
        open={Boolean(confirmAlloc)}
        onClose={() => setConfirmAlloc(null)}
        title={`Confirm Receipt — ${confirmAlloc?.allocationCode || ""}`}
      >
        {confirmAlloc && (
          <form onSubmit={submitConfirmReceipt} className="space-y-4">
            <p className="text-xs text-[#5D6B63]">
              Confirm only after physically inspecting the delivered food (packaging, temperature, odour, and quantity). This creates a verified impact record.
            </p>
            <Input
              label="Confirmed Portions Received"
              type="number"
              min={1}
              max={confirmAlloc.allocatedPortions}
              required
              value={confirmQty}
              onChange={(e) => setConfirmQty(Number(e.target.value))}
            />
            <Textarea
              label="Condition / Receipt Note"
              rows={2}
              placeholder="e.g., Received hot and sealed in good condition."
              value={confirmNote}
              onChange={(e) => setConfirmNote(e.target.value)}
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setConfirmAlloc(null)}>
                Cancel
              </Button>
              <Button type="submit" loading={confirming}>
                Confirm & Record Impact
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {reportTarget && (
        <ReportIssueModal
          open
          onClose={() => setReportTarget(null)}
          entityType={reportTarget.type}
          entityId={reportTarget.id}
          entityLabel={reportTarget.label}
        />
      )}

      <ConfirmModal
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        onConfirm={(reason) => {
          if (cancelTarget) cancelAllocation(cancelTarget.id, reason);
          setCancelTarget(null);
        }}
        title={`Cancel claim — ${cancelTarget?.allocationCode || ""}`}
        tone="warning"
        variant="danger"
        confirmLabel="Cancel Claim & Release Portions"
        description={
          <>
            Cancelling releases{" "}
            <strong>{cancelTarget?.allocatedPortions ?? 0} portions</strong> back to the batch so
            another verified NGO can claim them, and restores your daily receiving capacity. This
            is only possible while the food has <strong>not yet been picked up</strong>.
          </>
        }
        reasonLabel="Reason (optional)"
        reasonPlaceholder="e.g. Kitchen already at full capacity today"
      />
    </>
  );

  if (section === "allocations") {
    return (
      <>
        <PageHeader title="Active Allocations" subtitle="All claimed food batches currently awaiting pickup or delivery." />
        {activeAllocs.length === 0 ? (
          <EmptyState icon={Package} title="No active allocations" action={<Link href="/ngo/discover"><Button>Discover Food</Button></Link>} />
        ) : (
          <div className="space-y-3">{activeAllocs.map(renderAllocationCard)}</div>
        )}
        {renderSharedModals()}
      </>
    );
  }

  if (section === "incoming") {
    return (
      <>
        <PageHeader title="Incoming Deliveries" subtitle="Track volunteer progress and confirm receipt once food arrives." />
        {incomingAllocs.length === 0 ? (
          <EmptyState icon={Truck} title="No incoming deliveries right now" />
        ) : (
          <div className="space-y-3">{incomingAllocs.map(renderAllocationCard)}</div>
        )}
        {renderSharedModals()}
      </>
    );
  }

  if (section === "history") {
    return (
      <>
        <PageHeader title="Delivery History" subtitle="Confirmed, cancelled, and failed allocations." />
        {historyAllocs.length === 0 ? (
          <EmptyState icon={CheckCircle2} title="No past deliveries yet" />
        ) : (
          <div className="space-y-3">{historyAllocs.map(renderAllocationCard)}</div>
        )}
        {renderSharedModals()}
      </>
    );
  }

  const renderDiscovery = () => (
    <div className="space-y-5">
      {/* Filter Bar */}
      <Card className="p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
          <div className="lg:col-span-2">
            <Input
              label="Search dish, supplier, or area"
              placeholder="e.g. biryani, Jayanagar..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <Select label="Diet" value={diet} onChange={(e) => setDiet(e.target.value)}>
            <option value="all">All Diets</option>
            <option value="veg">Vegetarian</option>
            <option value="vegan">Vegan</option>
            <option value="non_veg">Non-Veg</option>
          </Select>
          <Select label="Category" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="all">All Categories</option>
            {Object.entries(FOOD_CATEGORY_LABELS).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </Select>
          <Select
            label="Radius (approx.)"
            value={String(radiusKm)}
            onChange={(e) => setRadiusKm(Number(e.target.value))}
          >
            <option value="5">Within 5 km</option>
            <option value="10">Within 10 km</option>
            <option value="15">Within 15 km</option>
            <option value="25">Within 25 km</option>
            <option value="50">Within 50 km</option>
          </Select>
        </div>
        <div className="mt-3 flex items-center justify-between gap-2 flex-wrap">
          <p className="text-xs text-[#5D6B63]">
            Showing <strong>{items.length}</strong> batch{items.length === 1 ? "" : "es"} · Distances are <em>approximate straight-line</em> (not road ETA).
          </p>
          <div className="inline-flex rounded-lg border border-[#DCE4DD] bg-[#F6F4EC] p-0.5">
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                viewMode === "list" ? "bg-white text-[#173F32] shadow-xs" : "text-[#5D6B63]"
              }`}
            >
              <List className="w-3.5 h-3.5" /> List
            </button>
            <button
              type="button"
              onClick={() => setViewMode("map")}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                viewMode === "map" ? "bg-white text-[#173F32] shadow-xs" : "text-[#5D6B63]"
              }`}
            >
              <MapIcon className="w-3.5 h-3.5" /> Map
            </button>
          </div>
        </div>
      </Card>

      {viewMode === "map" && (
        <MapView
          center={[refPoint.lat, refPoint.lng]}
          zoom={12}
          radiusKm={radiusKm}
          heightClass="h-[420px]"
          markers={[
            ...dropLocations.map((d) => ({
              id: `drop-${d.id}`,
              lat: d.latitude,
              lng: d.longitude,
              title: `Your Drop: ${d.name}`,
              subtitle: d.address,
              type: "drop" as const,
            })),
            ...items.map((it) => ({
              id: it.batch.id,
              lat: it.pickupLocation.latitude,
              lng: it.pickupLocation.longitude,
              title: `${it.batch.dishName} (${it.batch.remainingPortions} left)`,
              subtitle: `${it.supplier.name} · ${it.match.distanceLabel}`,
              type: "pickup" as const,
              onClick: () => {
                if (it.match.isClaimable) openClaim(it);
              },
            })),
          ]}
        />
      )}

      {items.length === 0 ? (
        <EmptyState
          icon={Search}
          title="No eligible food batches match your filters"
          description="Try widening your search radius or checking back shortly."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {items.map((it) => (
            <Card key={it.batch.id} className="overflow-hidden flex flex-col">
              {it.batch.photoUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={it.batch.photoUrl}
                  alt={it.batch.dishName}
                  className="w-full h-44 object-cover border-b border-[#DCE4DD]"
                />
              )}
              <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <DietBadge diet={it.batch.dietType} />
                      <StatusBadge status={it.batch.status} />
                      {it.batch.isDemo && <DemoTag />}
                    </div>
                    <span className="text-xs font-semibold text-[#216A4A]">
                      Match {it.match.matchScore}%
                    </span>
                  </div>
                  <div>
                    <h3 className="text-lg font-heading font-bold text-[#173F32]">
                      {it.batch.dishName}
                    </h3>
                    <p className="text-xs text-[#5D6B63]">
                      {it.supplier.name} · {it.listing.eventName}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#17231D]">
                    <span>
                      <strong className="text-base tabular-nums text-[#173F32]">
                        {it.batch.remainingPortions}
                      </strong>{" "}
                      / {it.batch.totalPortions} portions left
                    </span>
                    <span className="text-[#5D6B63]">{STORAGE_TYPE_LABELS[it.batch.storageType]}</span>
                    {it.batch.initialTempC !== null && (
                      <span className="font-mono text-[#216A4A]">{it.batch.initialTempC}°C</span>
                    )}
                  </div>
                  <p className="text-xs text-[#5D6B63] flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 shrink-0 text-[#216A4A]" />
                    {it.pickupLocation.name} · {it.match.distanceLabel}
                  </p>
                  <p className="text-xs text-[#5D6B63]">
                    Pickup: {formatIstTime(it.listing.pickupWindowStart)} –{" "}
                    {formatIstTime(it.listing.pickupWindowEnd)} IST
                  </p>
                  {it.batch.allergens.length > 0 && (
                    <p className="text-[11px] text-[#6F4B12] bg-[#FCEFD7] rounded px-2 py-1">
                      Allergens: {it.batch.allergens.join(", ")}
                    </p>
                  )}
                  <SafeTillClock safeTillAt={it.batch.safeTillAt} serverTime={serverTime} compact />
                  {!it.match.isClaimable && it.match.reasons.length > 0 && (
                    <div className="rounded-lg bg-[#FBE9E7] border border-[#B8423A]/20 p-2.5 text-xs text-[#7A231E] space-y-1">
                      <p className="font-semibold flex items-center gap-1">
                        <AlertCircle className="w-3.5 h-3.5" /> Cannot claim right now:
                      </p>
                      <ul className="list-disc pl-4 space-y-0.5">
                        {it.match.reasons.map((r) => (
                          <li key={r}>{r}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#DCE4DD]">
                  <Link
                    href={`/trace/${it.batch.batchCode}`}
                    className="text-xs font-mono text-[#5D6B63] hover:text-[#216A4A] hover:underline"
                  >
                    {it.batch.batchCode}
                  </Link>
                  <Button
                    size="sm"
                    disabled={!it.match.isClaimable}
                    onClick={() => openClaim(it)}
                  >
                    {it.batch.allowPartialAllocation ? "Claim Portions" : "Claim Full Batch"}
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <>
      {section === "discover" || section === "map" ? (
        <>
          <PageHeader
            title={section === "map" ? "Nearby Listings Map" : "Discover Surplus Food"}
            subtitle="Browse eligible, safety-checked batches nearby using list or map view."
          />
          {renderDiscovery()}
        </>
      ) : (
        <>
          <PageHeader
            title="NGO Overview"
            subtitle="Manage receiving capacity, discover nearby food, and confirm incoming deliveries."
            action={
              <Link href="/ngo/discover">
                <Button><Search className="w-4 h-4" /> Discover Food</Button>
              </Link>
            }
          />
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
            <StatCard
              label="Available Capacity"
              value={capacity?.currentAvailablePortions ?? "—"}
              sublabel={`of ${capacity?.dailyCapacityPortions ?? "—"} daily portions`}
              icon={Sliders}
              tone={capacity?.isAcceptingFood ? "success" : "warning"}
            />
            <StatCard
              label="Nearby Claimable"
              value={items.filter((i) => i.match.isClaimable).length}
              sublabel="eligible batches"
              icon={Package}
              tone="success"
            />
            <StatCard
              label="Incoming Deliveries"
              value={incomingAllocs.length}
              icon={Truck}
              tone="info"
            />
            <StatCard
              label="Awaiting Confirmation"
              value={allocations.filter((a) => a.status === "delivered").length}
              icon={CheckCircle2}
              tone="warning"
            />
          </div>

          {loading ? (
            <p className="text-sm text-[#5D6B63]">Loading...</p>
          ) : (
            <div className="space-y-8">
              {allocations.some((a) => a.status === "delivered") && (
                <div>
                  <h2 className="text-base font-heading font-bold text-[#173F32] mb-3">
                    Action Needed — Confirm Delivered Food
                  </h2>
                  <div className="space-y-3">
                    {allocations.filter((a) => a.status === "delivered").map(renderAllocationCard)}
                  </div>
                </div>
              )}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-base font-heading font-bold text-[#173F32]">
                    Top Nearby Picks For You
                  </h2>
                  <Link
                    href="/ngo/discover"
                    className="text-xs font-semibold text-[#216A4A] hover:underline"
                  >
                    Open full discovery →
                  </Link>
                </div>

                {items.filter((i) => i.match.isClaimable).length === 0 ? (
                  <EmptyState
                    icon={Package}
                    title="No claimable batches right now"
                    description="New surplus appears as events finish service. Check Discover Food again shortly, or widen your search radius in Capacity Management."
                    action={
                      <Link href="/ngo/discover">
                        <Button variant="outline" size="sm">
                          Discover Food
                        </Button>
                      </Link>
                    }
                  />
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                    {items
                      .filter((i) => i.match.isClaimable)
                      .slice(0, 3)
                      .map((it) => (
                        <Card key={it.batch.id} className="p-3.5 flex gap-3">
                          {it.batch.photoUrl && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={it.batch.photoUrl}
                              alt=""
                              aria-hidden="true"
                              className="w-16 h-16 rounded-lg object-cover border border-[#DCE4DD] shrink-0"
                            />
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-semibold text-[#173F32] truncate">
                              {it.batch.dishName}
                            </p>
                            <p className="text-xs text-[#5D6B63] truncate">{it.supplier.name}</p>
                            <p className="text-xs text-[#17231D] mt-1 tabular-nums">
                              <strong>{it.batch.remainingPortions}</strong> portions ·{" "}
                              {it.match.distanceLabel}
                            </p>
                            <div className="mt-2 flex items-center justify-between gap-2">
                              <SafeTillClock
                                safeTillAt={it.batch.safeTillAt}
                                serverTime={serverTime}
                                compact
                              />
                              <Button size="sm" onClick={() => openClaim(it)}>
                                Claim
                              </Button>
                            </div>
                          </div>
                        </Card>
                      ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      )}

      {/* Claim Modal */}
      <Modal
        open={Boolean(claimItem)}
        onClose={() => setClaimItem(null)}
        title={`Claim Food — ${claimItem?.batch.dishName || ""}`}
      >
        {claimItem && (
          <form onSubmit={submitClaim} className="space-y-4">
            <div className="rounded-xl bg-[#F6F4EC] border border-[#DCE4DD] p-3.5 text-xs space-y-1">
              <p className="font-semibold text-[#173F32]">{claimItem.supplier.name}</p>
              <p className="text-[#5D6B63]">
                Remaining in batch: <strong>{claimItem.batch.remainingPortions}</strong> portions ·
                Your remaining capacity: <strong>{capacity?.currentAvailablePortions ?? "—"}</strong> portions
              </p>
              <p className="text-[#5D6B63]">{claimItem.match.distanceLabel}</p>
            </div>

            <Input
              label="Portions to Claim"
              type="number"
              min={1}
              max={claimItem.batch.remainingPortions}
              disabled={!claimItem.batch.allowPartialAllocation}
              required
              value={claimQty}
              onChange={(e) => setClaimQty(Number(e.target.value))}
              hint={
                claimItem.batch.allowPartialAllocation
                  ? "Partial allocation allowed. Server locks row to prevent over-allocation."
                  : "This batch must be claimed in full."
              }
            />

            {dropLocations.length === 0 ? (
              <div className="rounded-lg bg-[#FBE9E7] border border-[#B8423A]/25 p-3 text-xs text-[#7A231E]">
                <p className="font-semibold mb-1">No drop-off location saved yet</p>
                <p className="mb-2">
                  You must save at least one receiving location before claiming food, so volunteers
                  know exactly where to deliver.
                </p>
                <Link href="/ngo/locations" className="font-semibold underline">
                  Add a drop-off location →
                </Link>
              </div>
            ) : (
              <Select
                label="Delivery Drop-Off Location"
                required
                value={claimDropId}
                onChange={(e) => setClaimDropId(e.target.value)}
              >
                <option value="">Select drop location...</option>
                {dropLocations.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} — {d.address}
                  </option>
                ))}
              </Select>
            )}

            <Textarea
              label="Delivery / Service Notes (optional)"
              rows={2}
              placeholder="e.g., Needed for 8 PM dinner service"
              value={claimNotes}
              onChange={(e) => setClaimNotes(e.target.value)}
            />

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setClaimItem(null)}>
                Cancel
              </Button>
              <Button type="submit" loading={claiming} disabled={!claimDropId}>
                Confirm Claim ({claimQty} portions)
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {renderSharedModals()}
    </>
  );
}
