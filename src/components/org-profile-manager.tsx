"use client";

import { useCallback, useEffect, useState } from "react";
import { FileCheck2, ShieldCheck } from "lucide-react";
import { Button, Card, FileUpload, Input, Select, StatusBadge, Textarea } from "./ui";
import { useApp } from "./providers";
import { ORG_TYPE_LABELS, formatIstDate } from "@/lib/display";

interface OrgDoc {
  id: string;
  docType: string;
  fileName: string;
  fileUrl: string;
  status: string;
  createdAt: string;
}

export function OrgProfileManager() {
  const { organisation, refreshAuth, toast } = useApp();
  const [docs, setDocs] = useState<OrgDoc[]>([]);
  const [saving, setSaving] = useState(false);
  const [docType, setDocType] = useState("fssai");
  const [form, setForm] = useState({
    name: "",
    registrationNumber: "",
    fssaiLicense: "",
    contactName: "",
    contactPhone: "",
    contactEmail: "",
    city: "",
    state: "",
    description: "",
  });

  const load = useCallback(async () => {
    const res = await fetch("/api/organisations", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      if (data.organisation) {
        setForm({
          name: data.organisation.name || "",
          registrationNumber: data.organisation.registrationNumber || "",
          fssaiLicense: data.organisation.fssaiLicense || "",
          contactName: data.organisation.contactName || "",
          contactPhone: data.organisation.contactPhone || "",
          contactEmail: data.organisation.contactEmail || "",
          city: data.organisation.city || "",
          state: data.organisation.state || "",
          description: data.organisation.description || "",
        });
      }
      setDocs(data.documents || []);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/organisations", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Update failed");
      await refreshAuth();
      toast("Organisation profile updated.", "success");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Error", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleDocUploaded = async (meta: {
    fileName: string;
    fileUrl: string;
    mimeType: string;
    fileSize: number;
  }) => {
    const res = await fetch("/api/organisations/verification", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ docType, ...meta }),
    });
    const data = await res.json();
    if (res.ok) {
      toast("Verification document submitted for admin review.", "success");
      load();
      refreshAuth();
    } else {
      toast(data.error || "Failed to submit document", "error");
    }
  };

  if (!organisation) return null;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <Card className="p-6 lg:col-span-2">
        <div className="flex items-center justify-between gap-3 mb-5">
          <div>
            <h2 className="text-lg font-heading font-semibold text-[#173F32]">
              Organisation Details
            </h2>
            <p className="text-xs text-[#5D6B63]">
              {ORG_TYPE_LABELS[organisation.orgType] || organisation.orgType}
            </p>
          </div>
          <StatusBadge status={organisation.verificationStatus} />
        </div>

        {organisation.verificationNotes && (
          <div className="mb-4 rounded-lg bg-[#FCEFD7] border border-[#6F4B12]/20 p-3 text-xs text-[#6F4B12]">
            <strong>Reviewer Note:</strong> {organisation.verificationNotes}
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-4">
          <Input
            label="Organisation Name"
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label={
                organisation.role === "ngo"
                  ? "Registration / DARPAN / 12A Number"
                  : "Business Registration Number"
              }
              value={form.registrationNumber}
              onChange={(e) => setForm({ ...form, registrationNumber: e.target.value })}
            />
            {organisation.role === "supplier" && (
              <Input
                label="FSSAI License Number"
                value={form.fssaiLicense}
                onChange={(e) => setForm({ ...form, fssaiLicense: e.target.value })}
              />
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Input
              label="Contact Person"
              required
              value={form.contactName}
              onChange={(e) => setForm({ ...form, contactName: e.target.value })}
            />
            <Input
              label="Contact Phone"
              required
              value={form.contactPhone}
              onChange={(e) => setForm({ ...form, contactPhone: e.target.value })}
            />
            <Input
              label="Contact Email"
              type="email"
              value={form.contactEmail}
              onChange={(e) => setForm({ ...form, contactEmail: e.target.value })}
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
          <Textarea
            label="About Your Organisation"
            rows={3}
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
          />
          <Button type="submit" loading={saving}>
            Save Profile
          </Button>
        </form>
      </Card>

      <Card className="p-6 space-y-5 h-fit">
        <div>
          <h2 className="text-lg font-heading font-semibold text-[#173F32] flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#216A4A]" /> Verification Documents
          </h2>
          <p className="text-xs text-[#5D6B63] mt-1">
            Documents are stored privately and visible only to your organisation and verified administrators.
          </p>
        </div>

        <div className="space-y-3 rounded-xl bg-[#F6F4EC] border border-[#DCE4DD] p-4">
          <Select
            label="Document Type"
            value={docType}
            onChange={(e) => setDocType(e.target.value)}
          >
            {organisation.role === "supplier" ? (
              <>
                <option value="fssai">FSSAI License / Registration</option>
                <option value="gst">GST / Trade License</option>
                <option value="id_proof">Authorised Signatory ID</option>
              </>
            ) : (
              <>
                <option value="darpan">NGO DARPAN Certificate</option>
                <option value="registration_cert">Trust / Society Registration</option>
                <option value="12a_80g">12A / 80G Certificate</option>
                <option value="id_proof">Authorised Coordinator ID</option>
              </>
            )}
          </Select>
          <FileUpload
            label="Upload File (JPG, PNG, PDF · max 5 MB)"
            kind="verification_doc"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            onUploaded={handleDocUploaded}
          />
        </div>

        <div className="space-y-2.5">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-[#5D6B63]">
            Submitted Documents ({docs.length})
          </h3>
          {docs.length === 0 ? (
            <p className="text-xs text-[#5D6B63]">No documents uploaded yet.</p>
          ) : (
            docs.map((d) => (
              <div
                key={d.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-[#DCE4DD] p-2.5 text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <FileCheck2 className="w-4 h-4 text-[#216A4A] shrink-0" />
                  <div className="min-w-0">
                    <p className="font-medium text-[#173F32] truncate">{d.fileName}</p>
                    <p className="text-[#5D6B63]">
                      {d.docType.toUpperCase()} · {formatIstDate(d.createdAt)}
                    </p>
                  </div>
                </div>
                <StatusBadge status={d.status} />
              </div>
            ))
          )}
        </div>
      </Card>
    </div>
  );
}
