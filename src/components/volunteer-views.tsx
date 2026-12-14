"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Compass,
  Flag,
  MapPin,
  Navigation,
  Phone,
  Thermometer,
  Truck,
  XCircle,
  Camera,
} from "lucide-react";
import {
  Button,
  Card,
  ConfirmModal,
  DemoTag,
  DietBadge,
  EmptyState,
  FileUpload,
  Input,
  Modal,
  PageHeader,
  Select,
  StatusBadge,
  Textarea,
} from "./ui";
import { SafeTillClock } from "./safe-till-clock";
import { MapView } from "./map-view";
import { ReportIssueModal } from "./report-issue-modal";
import { useApp } from "./providers";
import { buildGoogleMapsDirectionsUrl, buildOsmDirectionsUrl } from "@/lib/geo";
import { formatIstDateTime, STORAGE_TYPE_LABELS } from "@/lib/display";

interface TaskItem {
  id: string;
  taskCode: string;
  status: string;
  approxDistanceKm: number | null;
  volunteerUserId: string | null;
  pickedUpAt: string | null;
  pickupTempC: number | null;
  pickupPhotoUrl: string | null;
  deliveredAt: string | null;
  deliveryPhotoUrl: string | null;
  deliveredPortions: number | null;
  receiverName: string | null;
  failureReason: string | null;
  isDemo: boolean;
  allocation: {
    id: string;
    allocationCode: string;
    allocatedPortions: number;
    status: string;
    notes: string | null;
  } | null;
  batch: {
    id: string;
    batchCode: string;
    dishName: string;
    dietType: string;
    storageType: string;
    safeTillAt: string;
    preparedAt: string;
    readyAt: string;
    approvedWindowMinutes: number;
    initialTempC: number | null;
  } | null;
  listing: {
    eventName: string;
    contactName: string;
    contactPhone: string;
    gateInstructions: string | null;
  } | null;
  supplierOrg: { name: string; city: string } | null;
  ngoOrg: { name: string; city: string } | null;
  pickupLocation: {
    name: string;
    address: string;
    landmark: string | null;
    gateInstructions: string | null;
    contactName: string | null;
    contactPhone: string | null;
    latitude: number;
    longitude: number;
  } | null;
  dropLocation: {
    name: string;
    address: string;
    landmark: string | null;
    gateInstructions: string | null;
    contactName: string | null;
    contactPhone: string | null;
    latitude: number;
    longitude: number;
  } | null;
}

export function VolunteerWorkspace({ section }: { section: string }) {
  const { user, refreshAuth, toast } = useApp();
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [serverTime, setServerTime] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [expandedMapId, setExpandedMapId] = useState<string | null>(null);

  // Pickup evidence modal
  const [pickupTask, setPickupTask] = useState<TaskItem | null>(null);
  const [pickupForm, setPickupForm] = useState({
    temperatureC: "65",
    tempSource: "digital_probe",
    photoUrl: "",
    packagingIntact: true,
    noOdourOrSpoilage: true,
    notes: "",
  });

  // Delivery evidence modal
  const [deliveryTask, setDeliveryTask] = useState<TaskItem | null>(null);
  const [deliveryForm, setDeliveryForm] = useState({
    deliveredPortions: 0,
    receiverName: "",
    temperatureC: "",
    photoUrl: "",
    notes: "",
  });

  // Report modal
  const [reportTask, setReportTask] = useState<TaskItem | null>(null);
  // Fail-task confirmation modal
  const [failTask, setFailTask] = useState<TaskItem | null>(null);

  // Profile form
  const [profile, setProfile] = useState({
    fullName: user?.fullName || "",
    vehicleType: user?.vehicleType || "",
    vehicleNumber: user?.vehicleNumber || "",
    city: user?.city || "Bengaluru",
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/volunteer/tasks", { cache: "no-store" });
      if (res.ok) {
        const d = await res.json();
        setTasks(d.tasks || []);
        setServerTime(d.serverTime);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (user) {
      setProfile({
        fullName: user.fullName || "",
        vehicleType: user.vehicleType || "",
        vehicleNumber: user.vehicleNumber || "",
        city: user.city || "Bengaluru",
      });
    }
  }, [user]);

  const toggleAvailability = async () => {
    if (!user) return;
    const res = await fetch("/api/auth/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isAvailable: !user.isAvailable }),
    });
    if (res.ok) {
      await refreshAuth();
      toast(
        !user.isAvailable ? "You are now Online & Available." : "Status set to Offline.",
        "success"
      );
    }
  };

  const transition = async (taskId: string, status: string, reason?: string) => {
    setBusyId(taskId);
    try {
      const res = await fetch(`/api/volunteer/tasks/${taskId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, reason }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Update failed");
      toast(`Task updated: ${status.replaceAll("_", " ")}`, "success");
      load();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Error", "error");
    } finally {
      setBusyId(null);
    }
  };

  const submitPickup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pickupTask) return;
    if (!pickupForm.photoUrl) {
      toast("Please upload a pickup photograph (or use sample demo photo button).", "warning");
      return;
    }
    setBusyId(pickupTask.id);
    try {
      const res = await fetch(`/api/volunteer/tasks/${pickupTask.id}/pickup`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          temperatureC: pickupForm.temperatureC.trim() === "" ? null : Number(pickupForm.temperatureC),
          tempSource: pickupForm.tempSource,
          photoUrl: pickupForm.photoUrl,
          packagingIntact: pickupForm.packagingIntact,
          noOdourOrSpoilage: pickupForm.noOdourOrSpoilage,
          notes: pickupForm.notes || undefined,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        toast(d.error || "Pickup failed", "error");
        setPickupTask(null);
        load();
        return;
      }
      toast("Pickup confirmed with evidence! Proceed to delivery.", "success");
      setPickupTask(null);
      load();
    } finally {
      setBusyId(null);
    }
  };

  const submitDelivery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deliveryTask) return;
    if (!deliveryForm.photoUrl) {
      toast("Please upload a delivery photograph.", "warning");
      return;
    }
    setBusyId(deliveryTask.id);
    try {
      const res = await fetch(`/api/volunteer/tasks/${deliveryTask.id}/delivery`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          deliveredPortions: Number(deliveryForm.deliveredPortions),
          receiverName: deliveryForm.receiverName,
          temperatureC:
            deliveryForm.temperatureC.trim() === "" ? null : Number(deliveryForm.temperatureC),
          photoUrl: deliveryForm.photoUrl,
          notes: deliveryForm.notes || undefined,
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Delivery submission failed");
      toast("Delivery recorded! Waiting for NGO receipt confirmation.", "success");
      setDeliveryTask(null);
      load();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Error", "error");
    } finally {
      setBusyId(null);
    }
  };

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/auth/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(profile),
    });
    if (res.ok) {
      await refreshAuth();
      toast("Profile saved.", "success");
    }
  };

  if (section === "profile") {
    return (
      <>
        <PageHeader title="Volunteer Profile & Status" subtitle="Manage availability and transport details." />
        <Card className="p-6 max-w-xl space-y-5">
          <div className="flex items-center justify-between rounded-xl border border-[#DCE4DD] bg-[#F6F4EC] p-4">
            <div>
              <p className="text-sm font-semibold text-[#173F32]">Availability Status</p>
              <p className="text-xs text-[#5D6B63]">
                {user?.isAvailable ? "Online — receiving pickup alerts" : "Offline — paused"}
              </p>
            </div>
            <Button
              variant={user?.isAvailable ? "primary" : "outline"}
              size="sm"
              onClick={toggleAvailability}
            >
              {user?.isAvailable ? "Go Offline" : "Go Online"}
            </Button>
          </div>
          <form onSubmit={saveProfile} className="space-y-4">
            <Input
              label="Full Name"
              value={profile.fullName}
              onChange={(e) => setProfile({ ...profile, fullName: e.target.value })}
            />
            <Input
              label="Vehicle Type"
              value={profile.vehicleType}
              onChange={(e) => setProfile({ ...profile, vehicleType: e.target.value })}
            />
            <Input
              label="Vehicle Number"
              value={profile.vehicleNumber}
              onChange={(e) => setProfile({ ...profile, vehicleNumber: e.target.value })}
            />
            <Input
              label="City"
              value={profile.city}
              onChange={(e) => setProfile({ ...profile, city: e.target.value })}
            />
            <Button type="submit" className="w-full sm:w-auto">Save Profile</Button>
          </form>
        </Card>
      </>
    );
  }

  const myActive = tasks.filter(
    (t) =>
      t.volunteerUserId === user?.id &&
      !["delivered", "failed", "cancelled"].includes(t.status)
  );
  const openTasks = tasks.filter((t) => t.status === "open");
  const completed = tasks.filter(
    (t) =>
      t.volunteerUserId === user?.id &&
      ["delivered", "failed", "cancelled"].includes(t.status)
  );

  const renderTaskCard = (task: TaskItem) => {
    const p = task.pickupLocation;
    const d = task.dropLocation;
    const isBusy = busyId === task.id;
    const showMap = expandedMapId === task.id;

    return (
      <Card key={task.id} className="p-4 sm:p-5 space-y-4">
        <div className="flex items-start justify-between gap-2 flex-wrap">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-mono text-xs font-bold text-[#216A4A]">{task.taskCode}</span>
              <StatusBadge status={task.status} />
              {task.batch && <DietBadge diet={task.batch.dietType} />}
              {task.isDemo && <DemoTag />}
            </div>
            <h3 className="text-lg font-heading font-bold text-[#173F32] mt-1">
              {task.allocation?.allocatedPortions} portions — {task.batch?.dishName}
            </h3>
            {task.batch && (
              <p className="text-xs text-[#5D6B63]">
                {STORAGE_TYPE_LABELS[task.batch.storageType]}
                {task.approxDistanceKm !== null
                  ? ` · ~${task.approxDistanceKm.toFixed(1)} km (approx. straight-line)`
                  : ""}
              </p>
            )}
          </div>
        </div>

        {task.batch && !["delivered", "failed", "cancelled"].includes(task.status) && (
          <SafeTillClock
            safeTillAt={task.batch.safeTillAt}
            preparedAt={task.batch.preparedAt}
            readyAt={task.batch.readyAt}
            serverTime={serverTime}
          />
        )}

        {/* Pickup & Drop Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {p && (
            <div className="rounded-xl bg-[#F6F4EC] border border-[#DCE4DD] p-3.5 space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#216A4A] flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5" /> Pickup — {task.supplierOrg?.name}
              </p>
              <p className="text-sm font-semibold text-[#173F32]">{p.name}</p>
              <p className="text-xs text-[#17231D]">{p.address}</p>
              {(task.listing?.gateInstructions || p.gateInstructions) && (
                <p className="text-xs bg-white rounded-md border border-[#DCE4DD] px-2.5 py-1.5 text-[#173F32]">
                  <strong>Gate:</strong> {task.listing?.gateInstructions || p.gateInstructions}
                </p>
              )}
              {(task.listing?.contactPhone || p.contactPhone) && (
                <a
                  href={`tel:${task.listing?.contactPhone || p.contactPhone}`}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#216A4A] pt-0.5"
                >
                  <Phone className="w-3 h-3" /> {task.listing?.contactName || p.contactName} (
                  {task.listing?.contactPhone || p.contactPhone})
                </a>
              )}
            </div>
          )}

          {d && (
            <div className="rounded-xl bg-[#E8F0EF]/70 border border-[#1B5254]/15 p-3.5 space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#1B5254] flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5" /> Drop — {task.ngoOrg?.name}
              </p>
              <p className="text-sm font-semibold text-[#173F32]">{d.name}</p>
              <p className="text-xs text-[#17231D]">{d.address}</p>
              {d.gateInstructions && (
                <p className="text-xs bg-white rounded-md border border-[#DCE4DD] px-2.5 py-1.5 text-[#173F32]">
                  <strong>Access:</strong> {d.gateInstructions}
                </p>
              )}
              {d.contactPhone && (
                <a
                  href={`tel:${d.contactPhone}`}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#1B5254] pt-0.5"
                >
                  <Phone className="w-3 h-3" /> {d.contactName} ({d.contactPhone})
                </a>
              )}
            </div>
          )}
        </div>

        {/* Navigation Links */}
        {p && d && !["delivered", "failed", "cancelled"].includes(task.status) && (
          <div className="flex flex-wrap gap-2">
            <a
              href={buildGoogleMapsDirectionsUrl(d.latitude, d.longitude, p.latitude, p.longitude)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#DCE4DD] bg-white hover:bg-[#F6F4EC] text-xs font-semibold text-[#173F32]"
            >
              <Navigation className="w-3.5 h-3.5 text-[#216A4A]" /> Google Maps Route
            </a>
            <a
              href={buildOsmDirectionsUrl(p.latitude, p.longitude, d.latitude, d.longitude)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#DCE4DD] bg-white hover:bg-[#F6F4EC] text-xs font-semibold text-[#173F32]"
            >
              <Compass className="w-3.5 h-3.5 text-[#1B5254]" /> OSM Directions
            </a>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setExpandedMapId(showMap ? null : task.id)}
            >
              {showMap ? "Hide Map" : "Preview Map"}
            </Button>
          </div>
        )}

        {showMap && p && d && (
          <MapView
            center={[(p.latitude + d.latitude) / 2, (p.longitude + d.longitude) / 2]}
            zoom={12}
            heightClass="h-[240px]"
            routeLine={[
              [p.latitude, p.longitude],
              [d.latitude, d.longitude],
            ]}
            markers={[
              { id: "p", lat: p.latitude, lng: p.longitude, title: `Pickup: ${p.name}`, type: "pickup" },
              { id: "d", lat: d.latitude, lng: d.longitude, title: `Drop: ${d.name}`, type: "drop" },
            ]}
          />
        )}

        {task.failureReason && (
          <p className="text-xs text-[#B8423A] bg-[#FBE9E7] rounded-lg px-3 py-2">
            {task.failureReason}
          </p>
        )}

        {task.deliveredAt && (
          <div className="text-xs text-[#216A4A] bg-[#E3F1E7] rounded-lg px-3 py-2">
            Delivered {task.deliveredPortions} portions to <strong>{task.receiverName}</strong> at{" "}
            {formatIstDateTime(task.deliveredAt)} IST
          </div>
        )}

        {/* Primary Mobile-First Action Buttons */}
        <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-[#DCE4DD]">
          {task.status === "open" && (
            <Button size="lg" className="flex-1" loading={isBusy} onClick={() => transition(task.id, "accepted")}>
              Accept Rescue Task
            </Button>
          )}
          {task.status === "assigned" && (
            <Button size="lg" className="flex-1" loading={isBusy} onClick={() => transition(task.id, "accepted")}>
              Accept Assigned Task
            </Button>
          )}
          {task.status === "accepted" && (
            <Button size="lg" className="flex-1" loading={isBusy} onClick={() => transition(task.id, "travelling_to_pickup")}>
              Start Travelling to Pickup
            </Button>
          )}
          {task.status === "travelling_to_pickup" && (
            <Button size="lg" className="flex-1" loading={isBusy} onClick={() => transition(task.id, "arrived_at_pickup")}>
              I Have Arrived at Pickup
            </Button>
          )}
          {task.status === "arrived_at_pickup" && (
            <Button
              size="lg"
              className="flex-1"
              loading={isBusy}
              onClick={() => {
                setPickupTask(task);
                setPickupForm({
                  temperatureC: task.batch?.storageType === "ambient_sealed" ? "" : "65",
                  tempSource: "digital_probe",
                  photoUrl: "",
                  packagingIntact: true,
                  noOdourOrSpoilage: true,
                  notes: "",
                });
              }}
            >
              <Camera className="w-4 h-4" /> Confirm Pickup & Evidence
            </Button>
          )}
          {task.status === "picked_up" && (
            <Button size="lg" className="flex-1" loading={isBusy} onClick={() => transition(task.id, "in_transit")}>
              <Truck className="w-4 h-4" /> Start Transit to NGO
            </Button>
          )}
          {task.status === "in_transit" && (
            <Button size="lg" className="flex-1" loading={isBusy} onClick={() => transition(task.id, "arrived_at_destination")}>
              Arrived at Destination
            </Button>
          )}
          {task.status === "arrived_at_destination" && (
            <Button
              size="lg"
              className="flex-1"
              loading={isBusy}
              onClick={() => {
                setDeliveryTask(task);
                setDeliveryForm({
                  deliveredPortions: task.allocation?.allocatedPortions ?? 1,
                  receiverName: task.dropLocation?.contactName || "",
                  temperatureC: "",
                  photoUrl: "",
                  notes: "",
                });
              }}
            >
              <CheckCircle2 className="w-4 h-4" /> Confirm Delivery & Photo
            </Button>
          )}

          {!["delivered", "failed", "cancelled", "open"].includes(task.status) && (
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => setReportTask(task)}>
                <Flag className="w-3.5 h-3.5" /> Issue
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setFailTask(task)}>
                <XCircle className="w-3.5 h-3.5 text-[#B8423A]" /> Cannot Complete
              </Button>
            </div>
          )}
        </div>
      </Card>
    );
  };

  const list =
    section === "open" ? openTasks : section === "history" ? completed : myActive;

  return (
    <>
      <PageHeader
        title={
          section === "open"
            ? "Open Pickup Tasks"
            : section === "history"
              ? "Completed Deliveries"
              : "My Assigned Tasks"
        }
        subtitle={
          section === "open"
            ? "Unassigned rescue tasks you can accept immediately."
            : section === "history"
              ? "Your past deliveries and safety records."
              : "Tap the primary button at each stage to complete pickup and delivery."
        }
        action={
          <Button
            variant={user?.isAvailable ? "secondary" : "outline"}
            size="sm"
            onClick={toggleAvailability}
          >
            <span
              className={`w-2 h-2 rounded-full ${user?.isAvailable ? "bg-[#216A4A]" : "bg-[#B8423A]"}`}
            />
            {user?.isAvailable ? "Online" : "Offline"}
          </Button>
        }
      />

      {loading ? (
        <p className="text-sm text-[#5D6B63]">Loading tasks...</p>
      ) : list.length === 0 ? (
        <EmptyState
          icon={Truck}
          title={
            section === "open"
              ? "No open pickup tasks right now"
              : section === "history"
                ? "No completed deliveries yet"
                : "No active tasks assigned"
          }
          description={
            section === "overview" && openTasks.length > 0
              ? `There are ${openTasks.length} open pickup task(s) waiting for a volunteer.`
              : "Check back when new NGO allocations are placed."
          }
        />
      ) : (
        <div className="space-y-4 max-w-3xl">{list.map(renderTaskCard)}</div>
      )}

      {/* Pickup Evidence Modal */}
      <Modal
        open={Boolean(pickupTask)}
        onClose={() => setPickupTask(null)}
        title={`Confirm Pickup — ${pickupTask?.taskCode || ""}`}
      >
        <form onSubmit={submitPickup} className="space-y-4">
          <div className="rounded-lg bg-[#FCEFD7] border border-[#6F4B12]/20 p-3 text-xs text-[#6F4B12] flex items-start gap-2">
            <Thermometer className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              If temperature is out of safe range or packaging is damaged, record it honestly — the system will safely halt the pickup.
            </span>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Temperature (°C)"
              type="number"
              step="0.1"
              value={pickupForm.temperatureC}
              onChange={(e) => setPickupForm({ ...pickupForm, temperatureC: e.target.value })}
              hint="Hot ≥ 60°C · Chilled ≤ 5°C"
            />
            <Select
              label="Source"
              value={pickupForm.tempSource}
              onChange={(e) => setPickupForm({ ...pickupForm, tempSource: e.target.value })}
            >
              <option value="digital_probe">Digital Probe</option>
              <option value="infrared">Infrared</option>
              <option value="supplier_log">Supplier Log</option>
              <option value="not_applicable">N/A (Ambient)</option>
            </Select>
          </div>
          <FileUpload
            label="Pickup Photograph"
            required
            kind="pickup_photo"
            value={pickupForm.photoUrl}
            onUploaded={(m) => setPickupForm({ ...pickupForm, photoUrl: m.fileUrl })}
          />
          {!pickupForm.photoUrl && (
            <button
              type="button"
              onClick={() => setPickupForm({ ...pickupForm, photoUrl: "/images/food-batch-veg.jpg" })}
              className="text-xs text-[#216A4A] underline cursor-pointer"
            >
              [Dev shortcut] Use sample demo pickup photo
            </button>
          )}
          <div className="space-y-2 text-sm">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={pickupForm.packagingIntact}
                onChange={(e) => setPickupForm({ ...pickupForm, packagingIntact: e.target.checked })}
              />
              Packaging is sealed, clean, and intact
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={pickupForm.noOdourOrSpoilage}
                onChange={(e) => setPickupForm({ ...pickupForm, noOdourOrSpoilage: e.target.checked })}
              />
              No unusual odour or visible spoilage
            </label>
          </div>
          <Textarea
            label="Notes (optional)"
            rows={2}
            value={pickupForm.notes}
            onChange={(e) => setPickupForm({ ...pickupForm, notes: e.target.value })}
          />
          <Button type="submit" size="lg" className="w-full" loading={busyId === pickupTask?.id}>
            Confirm Collection
          </Button>
        </form>
      </Modal>

      {/* Delivery Evidence Modal */}
      <Modal
        open={Boolean(deliveryTask)}
        onClose={() => setDeliveryTask(null)}
        title={`Confirm Delivery — ${deliveryTask?.taskCode || ""}`}
      >
        <form onSubmit={submitDelivery} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Portions Delivered"
              type="number"
              min={1}
              max={deliveryTask?.allocation?.allocatedPortions}
              required
              value={deliveryForm.deliveredPortions}
              onChange={(e) =>
                setDeliveryForm({ ...deliveryForm, deliveredPortions: Number(e.target.value) })
              }
            />
            <Input
              label="Arrival Temp (°C, opt.)"
              type="number"
              step="0.1"
              value={deliveryForm.temperatureC}
              onChange={(e) => setDeliveryForm({ ...deliveryForm, temperatureC: e.target.value })}
            />
          </div>
          <Input
            label="Receiver Full Name"
            required
            placeholder="Coordinator who received the food"
            value={deliveryForm.receiverName}
            onChange={(e) => setDeliveryForm({ ...deliveryForm, receiverName: e.target.value })}
          />
          <FileUpload
            label="Delivery Photograph"
            required
            kind="delivery_photo"
            value={deliveryForm.photoUrl}
            onUploaded={(m) => setDeliveryForm({ ...deliveryForm, photoUrl: m.fileUrl })}
          />
          {!deliveryForm.photoUrl && (
            <button
              type="button"
              onClick={() =>
                setDeliveryForm({ ...deliveryForm, photoUrl: "/images/volunteer-delivery.jpg" })
              }
              className="text-xs text-[#216A4A] underline cursor-pointer"
            >
              [Dev shortcut] Use sample demo delivery photo
            </button>
          )}
          <Textarea
            label="Handover Notes (optional)"
            rows={2}
            value={deliveryForm.notes}
            onChange={(e) => setDeliveryForm({ ...deliveryForm, notes: e.target.value })}
          />
          <Button type="submit" size="lg" className="w-full" loading={busyId === deliveryTask?.id}>
            Submit Delivery Record
          </Button>
        </form>
      </Modal>

      {reportTask && (
        <ReportIssueModal
          open
          onClose={() => setReportTask(null)}
          entityType="task"
          entityId={reportTask.id}
          entityLabel={reportTask.taskCode}
        />
      )}

      <ConfirmModal
        open={Boolean(failTask)}
        onClose={() => setFailTask(null)}
        onConfirm={(reason) => {
          if (failTask) transition(failTask.id, "failed", reason);
          setFailTask(null);
        }}
        title={`Cannot complete — ${failTask?.taskCode || ""}`}
        tone="danger"
        variant="danger"
        confirmLabel="Mark Task as Failed"
        busy={busyId === failTask?.id}
        description={
          <>
            Marking a task failed stops the transfer and notifies the NGO and administrator.
            <strong> Never deliver food that fails a safety check</strong> — report it instead.
            The reason is stored permanently in the audit log.
          </>
        }
        reasonLabel="Reason (required for audit trail)"
        reasonPlaceholder="e.g. Pickup gate locked, vehicle breakdown, food smelled off..."
        requireReason
      />
    </>
  );
}
