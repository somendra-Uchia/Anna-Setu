"use client";

import { useCallback, useEffect, useState } from "react";
import { MapPin, Plus, Trash2, Navigation, Star } from "lucide-react";
import { Button, Card, EmptyState, Input, Modal, Select, Textarea } from "./ui";
import { MapView } from "./map-view";
import { useApp } from "./providers";

export interface SavedLocation {
  id: string;
  name: string;
  address: string;
  city: string;
  state: string;
  pincode: string | null;
  landmark: string | null;
  gateInstructions: string | null;
  contactName: string | null;
  contactPhone: string | null;
  latitude: number;
  longitude: number;
  locationType: "pickup" | "drop" | "both";
  isDefault: boolean;
}

export function LocationsManager({ defaultType }: { defaultType: "pickup" | "drop" }) {
  const { toast } = useApp();
  const [items, setItems] = useState<SavedLocation[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    name: "",
    address: "",
    city: "Bengaluru",
    state: "Karnataka",
    pincode: "",
    landmark: "",
    gateInstructions: "",
    contactName: "",
    contactPhone: "",
    latitude: 12.9352,
    longitude: 77.6101,
    locationType: defaultType as "pickup" | "drop" | "both",
    isDefault: false,
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/organisations/locations", { cache: "no-store" });
      const data = await res.json();
      if (res.ok) setItems(data.locations || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const useCurrentLocation = () => {
    if (!navigator.geolocation) {
      toast("Geolocation is not supported by your browser.", "warning");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setForm((f) => ({
          ...f,
          latitude: Math.round(pos.coords.latitude * 100000) / 100000,
          longitude: Math.round(pos.coords.longitude * 100000) / 100000,
        }));
        toast("Current location captured on map.", "success");
      },
      () => toast("Could not access location. Please click on the map instead.", "warning")
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/organisations/locations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save location");
      toast("Location saved successfully.", "success");
      setOpen(false);
      setForm({
        name: "",
        address: "",
        city: "Bengaluru",
        state: "Karnataka",
        pincode: "",
        landmark: "",
        gateInstructions: "",
        contactName: "",
        contactPhone: "",
        latitude: 12.9352,
        longitude: 77.6101,
        locationType: defaultType,
        isDefault: false,
      });
      load();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Error", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Remove this saved location?")) return;
    const res = await fetch(`/api/organisations/locations?id=${id}`, { method: "DELETE" });
    if (res.ok) {
      toast("Location removed.", "info");
      load();
    } else {
      toast("Cannot delete a location currently referenced by a listing or allocation.", "error");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-[#5D6B63]">
          Save verified {defaultType === "pickup" ? "pickup gates" : "drop-off points"} with clear gate instructions for volunteers.
        </p>
        <Button onClick={() => setOpen(true)}>
          <Plus className="w-4 h-4" /> Add Location
        </Button>
      </div>

      {items.length > 0 && (
        <MapView
          center={[items[0].latitude, items[0].longitude]}
          zoom={12}
          heightClass="h-[280px]"
          markers={items.map((loc) => ({
            id: loc.id,
            lat: loc.latitude,
            lng: loc.longitude,
            title: loc.name,
            subtitle: loc.address,
            type: loc.locationType === "drop" ? "drop" : "pickup",
          }))}
        />
      )}

      {loading ? (
        <p className="text-sm text-[#5D6B63]">Loading saved locations...</p>
      ) : items.length === 0 ? (
        <EmptyState
          icon={MapPin}
          title="No saved locations yet"
          description={`Add your first ${defaultType} location so you can coordinate smooth handovers.`}
          action={
            <Button onClick={() => setOpen(true)}>
              <Plus className="w-4 h-4" /> Add Location
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {items.map((loc) => (
            <Card key={loc.id} className="p-5 flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-[#216A4A] shrink-0" />
                    <h3 className="font-semibold text-[#173F32]">{loc.name}</h3>
                  </div>
                  {loc.isDefault && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold bg-[#E3F1E7] text-[#173F32] px-2 py-0.5 rounded-full">
                      <Star className="w-3 h-3" /> Default
                    </span>
                  )}
                </div>
                <p className="text-sm text-[#17231D] mt-2">{loc.address}</p>
                {loc.landmark && (
                  <p className="text-xs text-[#5D6B63] mt-1">Landmark: {loc.landmark}</p>
                )}
                {loc.gateInstructions && (
                  <div className="mt-2.5 rounded-lg bg-[#F6F4EC] border border-[#DCE4DD] px-3 py-2 text-xs text-[#173F32]">
                    <strong>Gate / Access:</strong> {loc.gateInstructions}
                  </div>
                )}
                <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#5D6B63] font-mono">
                  <span>{loc.latitude.toFixed(4)}, {loc.longitude.toFixed(4)}</span>
                  {loc.contactPhone && <span>{loc.contactPhone}</span>}
                </div>
              </div>
              <div className="flex justify-end">
                <Button variant="ghost" size="sm" onClick={() => handleDelete(loc.id)}>
                  <Trash2 className="w-3.5 h-3.5 text-[#B8423A]" /> Remove
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Add Saved Location" maxWidth="max-w-2xl">
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Location Name"
              required
              placeholder="e.g., Rear Kitchen Gate 2"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
            <Select
              label="Location Type"
              value={form.locationType}
              onChange={(e) =>
                setForm({ ...form, locationType: e.target.value as "pickup" | "drop" | "both" })
              }
            >
              <option value="pickup">Pickup Point</option>
              <option value="drop">Drop-off Point</option>
              <option value="both">Both Pickup & Drop</option>
            </Select>
          </div>
          <Input
            label="Full Street Address"
            required
            placeholder="Building, street, area"
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
          />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              label="City"
              required
              value={form.city}
              onChange={(e) => setForm({ ...form, city: e.target.value })}
            />
            <Input
              label="State"
              required
              value={form.state}
              onChange={(e) => setForm({ ...form, state: e.target.value })}
            />
            <Input
              label="Pincode"
              value={form.pincode}
              onChange={(e) => setForm({ ...form, pincode: e.target.value })}
            />
          </div>
          <Input
            label="Landmark"
            placeholder="Nearby recognisable landmark"
            value={form.landmark}
            onChange={(e) => setForm({ ...form, landmark: e.target.value })}
          />
          <Textarea
            label="Gate & Handover Instructions"
            rows={2}
            placeholder="Service gate number, security note, parking spot for auto/van..."
            value={form.gateInstructions}
            onChange={(e) => setForm({ ...form, gateInstructions: e.target.value })}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="On-site Contact Name"
              value={form.contactName}
              onChange={(e) => setForm({ ...form, contactName: e.target.value })}
            />
            <Input
              label="On-site Contact Phone"
              value={form.contactPhone}
              onChange={(e) => setForm({ ...form, contactPhone: e.target.value })}
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-[#17231D]">Pin Location on Map *</span>
              <Button type="button" variant="secondary" size="sm" onClick={useCurrentLocation}>
                <Navigation className="w-3.5 h-3.5" /> Use Current Location
              </Button>
            </div>
            <MapView
              center={[form.latitude, form.longitude]}
              zoom={13}
              heightClass="h-[220px]"
              markers={[
                {
                  id: "pin",
                  lat: form.latitude,
                  lng: form.longitude,
                  title: form.name || "Selected Location",
                  type: "selected",
                },
              ]}
              onPickLocation={(lat, lng) => setForm((f) => ({ ...f, latitude: lat, longitude: lng }))}
            />
            <div className="grid grid-cols-2 gap-3 mt-2">
              <Input
                label="Latitude"
                type="number"
                step="any"
                required
                value={form.latitude}
                onChange={(e) => setForm({ ...form, latitude: Number(e.target.value) })}
              />
              <Input
                label="Longitude"
                type="number"
                step="any"
                required
                value={form.longitude}
                onChange={(e) => setForm({ ...form, longitude: Number(e.target.value) })}
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm text-[#17231D]">
            <input
              type="checkbox"
              checked={form.isDefault}
              onChange={(e) => setForm({ ...form, isDefault: e.target.checked })}
              className="rounded border-[#DCE4DD] text-[#216A4A]"
            />
            Set as default location
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Save Location
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
