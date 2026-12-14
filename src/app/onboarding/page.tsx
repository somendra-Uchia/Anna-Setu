"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Building2, HeartHandshake, Truck, CheckCircle2 } from "lucide-react";
import { BrandLogo } from "@/components/brand";
import { Button, Card, FileUpload, Input, Select, Textarea, UploadedFileMeta } from "@/components/ui";
import { MapView } from "@/components/map-view";
import { useApp } from "@/components/providers";

type RoleChoice = "supplier" | "ngo" | "volunteer";

function OnboardingContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, authLoading, setAuthData, toast, lang, setLang } = useApp();

  const initialRole = searchParams.get("role");
  const [role, setRole] = useState<RoleChoice>(
    initialRole === "ngo" || initialRole === "volunteer" ? initialRole : "supplier"
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [doc, setDoc] = useState<(UploadedFileMeta & { docType: string }) | null>(null);
  const [docType, setDocType] = useState("fssai");

  const [form, setForm] = useState({
    fullName: "",
    email: "",
    city: "Bengaluru",
    state: "Karnataka",
    vehicleType: "Auto-rickshaw",
    vehicleNumber: "",
    orgName: "",
    orgType: "wedding_hall",
    registrationNumber: "",
    fssaiLicense: "",
    description: "",
    dailyCapacityPortions: 120,
    peopleServedDaily: 100,
    locName: "",
    locAddress: "",
    locLandmark: "",
    locGate: "",
    lat: 12.9352,
    lng: 77.6101,
    acceptTerms: false,
  });

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace("/auth");
      return;
    }
    if (user.onboarded && user.role) {
      router.replace(`/${user.role}`);
    }
  }, [authLoading, user, router]);

  useEffect(() => {
    if (role === "supplier") {
      setForm((f) => ({ ...f, orgType: "wedding_hall" }));
      setDocType("fssai");
    } else if (role === "ngo") {
      setForm((f) => ({ ...f, orgType: "community_kitchen" }));
      setDocType("darpan");
    }
  }, [role]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!form.acceptTerms) {
      setError("Please accept the Terms, Privacy Policy, and Food-Safety Declaration.");
      return;
    }
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        role,
        fullName: form.fullName,
        email: form.email || undefined,
        preferredLanguage: lang,
        city: form.city,
        state: form.state,
        acceptTerms: true,
      };
      if (role === "volunteer") {
        payload.vehicleType = form.vehicleType;
        payload.vehicleNumber = form.vehicleNumber;
      } else {
        payload.organisation = {
          name: form.orgName,
          orgType: form.orgType,
          registrationNumber: form.registrationNumber || undefined,
          fssaiLicense: role === "supplier" ? form.fssaiLicense || undefined : undefined,
          description: form.description || undefined,
        };
        if (doc) payload.document = doc;
        if (form.locName && form.locAddress) {
          payload.location = {
            name: form.locName,
            address: form.locAddress,
            landmark: form.locLandmark || undefined,
            gateInstructions: form.locGate || undefined,
            latitude: form.lat,
            longitude: form.lng,
          };
        }
        if (role === "ngo") {
          payload.capacity = {
            dailyCapacityPortions: Number(form.dailyCapacityPortions),
            peopleServedDaily: Number(form.peopleServedDaily),
          };
        }
      }

      const res = await fetch("/api/auth/onboard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Onboarding failed");
      setAuthData(data.user, data.organisation || null);
      toast("Onboarding completed! Your profile is now pending admin verification.", "success");
      router.push(`/${role}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to complete onboarding");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F4EC] py-8 px-4">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <BrandLogo />
          <Select
            aria-label="Preferred language"
            value={lang}
            onChange={(e) => setLang(e.target.value as "en" | "hi")}
            className="w-36"
          >
            <option value="en">English</option>
            <option value="hi">हिन्दी (Hindi)</option>
          </Select>
        </div>

        <Card className="p-6 sm:p-8">
          <h1 className="text-2xl sm:text-3xl font-heading font-bold text-[#173F32]">
            Complete Your Onboarding
          </h1>
          <p className="mt-1 text-sm text-[#5D6B63]">
            Choose your role and provide verification details. Unverified suppliers and NGOs remain read-only until reviewed by an administrator.
          </p>

          {error && (
            <div className="mt-4 rounded-lg bg-[#FBE9E7] border border-[#B8423A]/25 p-3 text-sm text-[#7A231E]">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-6">
            {/* Role Picker */}
            <div>
              <span className="block text-sm font-medium text-[#17231D] mb-2">
                Select Your Role *
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                  { id: "supplier" as const, title: "Food Supplier", desc: "Wedding hall, caterer, restaurant", icon: Building2 },
                  { id: "ngo" as const, title: "NGO / Receiver", desc: "Shelter, kitchen, care home", icon: HeartHandshake },
                  { id: "volunteer" as const, title: "Volunteer Rider", desc: "Pickup & delivery partner", icon: Truck },
                ].map((r) => {
                  const Icon = r.icon;
                  const active = role === r.id;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setRole(r.id)}
                      className={`text-left rounded-xl border p-4 transition-all cursor-pointer ${
                        active
                          ? "border-[#216A4A] bg-[#E3F1E7] ring-1 ring-[#216A4A]"
                          : "border-[#DCE4DD] bg-white hover:bg-[#F6F4EC]"
                      }`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <Icon className="w-5 h-5 text-[#173F32]" />
                        {active && <CheckCircle2 className="w-4 h-4 text-[#216A4A]" />}
                      </div>
                      <p className="text-sm font-semibold text-[#173F32]">{r.title}</p>
                      <p className="text-xs text-[#5D6B63] mt-0.5">{r.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Personal Profile */}
            <div className="space-y-4 pt-2 border-t border-[#DCE4DD]">
              <h2 className="text-base font-heading font-semibold text-[#173F32]">
                Your Profile
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label="Full Name"
                  required
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                />
                <Input
                  label="Email (optional)"
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
              </div>
            </div>

            {/* Volunteer Specific */}
            {role === "volunteer" && (
              <div className="space-y-4 pt-2 border-t border-[#DCE4DD]">
                <h2 className="text-base font-heading font-semibold text-[#173F32]">
                  Transport Details
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Select
                    label="Vehicle Type"
                    value={form.vehicleType}
                    onChange={(e) => setForm({ ...form, vehicleType: e.target.value })}
                  >
                    <option value="Two-wheeler">Two-wheeler (small batches)</option>
                    <option value="Auto-rickshaw">Auto-rickshaw</option>
                    <option value="Hatchback Car">Car / Hatchback</option>
                    <option value="Cargo Van">Cargo Van / Tempo</option>
                    <option value="Bicycle / On Foot">Bicycle / On Foot (hyperlocal)</option>
                  </Select>
                  <Input
                    label="Vehicle Registration Number"
                    placeholder="e.g. KA-01-AB-1234"
                    value={form.vehicleNumber}
                    onChange={(e) => setForm({ ...form, vehicleNumber: e.target.value })}
                  />
                </div>
              </div>
            )}

            {/* Organisation Details */}
            {role !== "volunteer" && (
              <>
                <div className="space-y-4 pt-2 border-t border-[#DCE4DD]">
                  <h2 className="text-base font-heading font-semibold text-[#173F32]">
                    Organisation Details
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Input
                      label="Organisation Name"
                      required
                      value={form.orgName}
                      onChange={(e) => setForm({ ...form, orgName: e.target.value })}
                    />
                    <Select
                      label="Organisation Type"
                      value={form.orgType}
                      onChange={(e) => setForm({ ...form, orgType: e.target.value })}
                    >
                      {role === "supplier" ? (
                        <>
                          <option value="wedding_hall">Wedding Hall</option>
                          <option value="banquet_hall">Banquet Hall</option>
                          <option value="caterer">Caterer</option>
                          <option value="restaurant">Restaurant</option>
                          <option value="event_organiser">Event Organiser</option>
                        </>
                      ) : (
                        <>
                          <option value="community_kitchen">Community Kitchen</option>
                          <option value="orphanage">Orphanage / Children&apos;s Home</option>
                          <option value="old_age_home">Old-Age Home</option>
                          <option value="shelter">Shelter Home</option>
                          <option value="charitable_trust">Charitable Trust / NGO</option>
                        </>
                      )}
                    </Select>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Input
                      label={role === "ngo" ? "DARPAN / 12A / Trust Reg. No." : "Registration Number"}
                      value={form.registrationNumber}
                      onChange={(e) => setForm({ ...form, registrationNumber: e.target.value })}
                    />
                    {role === "supplier" && (
                      <Input
                        label="FSSAI License Number"
                        placeholder="14-digit FSSAI number"
                        value={form.fssaiLicense}
                        onChange={(e) => setForm({ ...form, fssaiLicense: e.target.value })}
                      />
                    )}
                  </div>
                  <Textarea
                    label="Brief Description"
                    rows={2}
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                    <Select
                      label="Verification Document Type"
                      value={docType}
                      onChange={(e) => setDocType(e.target.value)}
                    >
                      {role === "supplier" ? (
                        <>
                          <option value="fssai">FSSAI License</option>
                          <option value="gst">GST / Trade License</option>
                        </>
                      ) : (
                        <>
                          <option value="darpan">NGO DARPAN Certificate</option>
                          <option value="registration_cert">Registration Certificate</option>
                          <option value="12a_80g">12A / 80G Certificate</option>
                        </>
                      )}
                    </Select>
                    <FileUpload
                      label="Upload Document (optional now, required for approval)"
                      kind="verification_doc"
                      accept="image/jpeg,image/png,image/webp,application/pdf"
                      value={doc?.fileUrl}
                      onUploaded={(m) => setDoc({ ...m, docType })}
                    />
                  </div>
                </div>

                {role === "ngo" && (
                  <div className="space-y-4 pt-2 border-t border-[#DCE4DD]">
                    <h2 className="text-base font-heading font-semibold text-[#173F32]">
                      Initial Food-Handling Capacity
                    </h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <Input
                        label="Daily Capacity (portions)"
                        type="number"
                        min={10}
                        required
                        value={form.dailyCapacityPortions}
                        onChange={(e) =>
                          setForm({ ...form, dailyCapacityPortions: Number(e.target.value) })
                        }
                      />
                      <Input
                        label="People Served Daily"
                        type="number"
                        min={1}
                        required
                        value={form.peopleServedDaily}
                        onChange={(e) =>
                          setForm({ ...form, peopleServedDaily: Number(e.target.value) })
                        }
                      />
                    </div>
                  </div>
                )}

                <div className="space-y-4 pt-2 border-t border-[#DCE4DD]">
                  <h2 className="text-base font-heading font-semibold text-[#173F32]">
                    Primary {role === "supplier" ? "Pickup" : "Drop-off"} Location
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Input
                      label="Location Label"
                      placeholder={role === "supplier" ? "e.g. Rear Kitchen Gate" : "e.g. Main Dining Hall"}
                      value={form.locName}
                      onChange={(e) => setForm({ ...form, locName: e.target.value })}
                    />
                    <Input
                      label="Landmark"
                      value={form.locLandmark}
                      onChange={(e) => setForm({ ...form, locLandmark: e.target.value })}
                    />
                  </div>
                  <Input
                    label="Street Address"
                    value={form.locAddress}
                    onChange={(e) => setForm({ ...form, locAddress: e.target.value })}
                  />
                  <Input
                    label="Gate / Access Instructions"
                    value={form.locGate}
                    onChange={(e) => setForm({ ...form, locGate: e.target.value })}
                  />
                  <MapView
                    center={[form.lat, form.lng]}
                    zoom={12}
                    heightClass="h-[220px]"
                    markers={[
                      {
                        id: "onb",
                        lat: form.lat,
                        lng: form.lng,
                        title: form.locName || "Primary Location",
                        type: "selected",
                      },
                    ]}
                    onPickLocation={(lat, lng) => setForm((f) => ({ ...f, lat, lng }))}
                  />
                </div>
              </>
            )}

            <label className="flex items-start gap-2.5 rounded-xl bg-[#F6F4EC] border border-[#DCE4DD] p-4 text-xs text-[#17231D] cursor-pointer">
              <input
                type="checkbox"
                checked={form.acceptTerms}
                onChange={(e) => setForm({ ...form, acceptTerms: e.target.checked })}
                className="mt-0.5 rounded border-[#DCE4DD] text-[#216A4A]"
              />
              <span>
                I confirm the information provided is accurate, agree to the AnnaSetu Terms and Privacy Policy, and commit to handling <strong>only safe, unserved surplus food</strong> in accordance with food-safety guidelines.
              </span>
            </label>

            <Button type="submit" size="lg" className="w-full" loading={saving}>
              Complete Onboarding
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
}

export default function OnboardingPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F6F4EC]" />}>
      <OnboardingContent />
    </Suspense>
  );
}
