"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Clock,
  ExternalLink,
  HeartHandshake,
  Package,
  ShieldCheck,
  Truck,
  Users,
  XCircle,
} from "lucide-react";
import {
  Button,
  Card,
  ConfirmModal,
  DemoTag,
  EmptyState,
  Input,
  PageHeader,
  Select,
  StatCard,
  StatusBadge,
} from "./ui";
import { useApp } from "./providers";
import {
  FOOD_CATEGORY_LABELS,
  ORG_TYPE_LABELS,
  STORAGE_TYPE_LABELS,
  formatIstDateTime,
  humanize,
} from "@/lib/display";

interface Metrics {
  verifiedSuppliers: number;
  verifiedNgos: number;
  registeredVolunteers: number;
  availableVolunteers: number;
  pendingVerifications: number;
  activeListings: number;
  scheduledListings: number;
  expiredListings: number;
  activeBatches: number;
  rejectedBatches: number;
  expiredBatches: number;
  activeAllocations: number;
  confirmedAllocations: number;
  deliveriesInProgress: number;
  openTasks: number;
  reportedIssues: number;
  confirmedPortionsReal: number;
  confirmedPortionsDemo: number;
}

interface OrgRow {
  id: string;
  role: "supplier" | "ngo";
  name: string;
  orgType: string;
  registrationNumber: string | null;
  fssaiLicense: string | null;
  contactName: string;
  contactPhone: string;
  city: string;
  state: string;
  verificationStatus: string;
  verificationNotes: string | null;
  isDemo: boolean;
  createdAt: string;
  documents: { id: string; docType: string; fileName: string; fileUrl: string; status: string }[];
}

interface VolRow {
  id: string;
  fullName: string | null;
  phone: string;
  city: string | null;
  vehicleType: string | null;
  vehicleNumber: string | null;
  isAvailable: boolean;
  verificationStatus: string;
  isDemo: boolean;
}

interface BatchRow {
  id: string;
  batchCode: string;
  dishName: string;
  foodCategory: string;
  storageType: string;
  totalPortions: number;
  remainingPortions: number;
  initialTempC: number | null;
  status: string;
  safetyStatus: string;
  rejectionReason: string | null;
  safeTillAt: string;
  isDemo: boolean;
  supplierOrg: { name: string } | null;
  listing: { listingCode: string; eventName: string } | null;
}

interface SafetyRuleRow {
  id: string;
  foodCategory: string;
  storageType: string;
  maxWindowMinutes: number;
  warningBeforeMinutes: number;
  minTempC: number | null;
  maxTempC: number | null;
  requiresTempReading: boolean;
  notes: string | null;
}

interface SafetyCheckRow {
  id: string;
  batchId: string;
  stage: string;
  temperatureC: number | null;
  tempSource: string | null;
  result: string;
  notes: string | null;
  recordedAt: string;
}

interface DisputeRow {
  id: string;
  disputeCode: string;
  category: string;
  severity: string;
  subject: string;
  description: string;
  status: string;
  resolutionNotes: string | null;
  isDemo: boolean;
  createdAt: string;
  reporter: { fullName: string | null; role: string | null } | null;
}

interface AuditRow {
  id: string;
  actorRole: string | null;
  action: string;
  entityType: string;
  summary: string;
  createdAt: string;
}

interface AllocRow {
  id: string;
  allocationCode: string;
  allocatedPortions: number;
  deliveredPortions: number | null;
  status: string;
  claimedAt: string;
  isDemo: boolean;
  batch: { batchCode: string; dishName: string } | null;
  supplierOrg: { name: string } | null;
  ngoOrg: { name: string } | null;
}

interface TaskRow {
  id: string;
  taskCode: string;
  status: string;
  volunteerUserId: string | null;
  approxDistanceKm: number | null;
  pickupTempC: number | null;
  deliveryPhotoUrl: string | null;
  pickupPhotoUrl: string | null;
  isDemo: boolean;
  volunteer: { fullName: string | null } | null;
  batch: { dishName: string; batchCode: string } | null;
  supplierOrg: { name: string } | null;
  ngoOrg: { name: string } | null;
  allocation: { allocatedPortions: number } | null;
}

interface AdminAction {
  title: string;
  description: string;
  reasonLabel?: string;
  reasonPlaceholder?: string;
  requireReason?: boolean;
  tone: "neutral" | "warning" | "danger";
  confirmLabel: string;
  run: (reason?: string) => Promise<void>;
}

/**
 * Owns the shared "reason required" confirmation dialog so every destructive
 * admin action (reject, suspend, moderate, resolve) is auditable and accessible
 * instead of relying on native window.prompt().
 */
export function AdminWorkspace({ section }: { section: string }) {
  const [adminAction, setAdminAction] = useState<AdminAction | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  return (
    <>
      <AdminBody section={section} onRequestAction={setAdminAction} />
      <ConfirmModal
        open={Boolean(adminAction)}
        busy={actionBusy}
        onClose={() => setAdminAction(null)}
        onConfirm={async (reason) => {
          if (!adminAction) return;
          setActionBusy(true);
          try {
            await adminAction.run(reason);
          } finally {
            setActionBusy(false);
            setAdminAction(null);
          }
        }}
        title={adminAction?.title || "Confirm action"}
        description={adminAction?.description}
        reasonLabel={adminAction?.reasonLabel}
        reasonPlaceholder={adminAction?.reasonPlaceholder}
        requireReason={adminAction?.requireReason}
        tone={adminAction?.tone || "neutral"}
        confirmLabel={adminAction?.confirmLabel || "Confirm"}
      />
    </>
  );
}

function AdminBody({
  section,
  onRequestAction,
}: {
  section: string;
  onRequestAction: (action: AdminAction) => void;
}) {
  const { toast } = useApp();
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditRow[]>([]);
  const [orgs, setOrgs] = useState<OrgRow[]>([]);
  const [volunteers, setVolunteers] = useState<VolRow[]>([]);
  const [batches, setBatches] = useState<BatchRow[]>([]);
  const [safetyChecks, setSafetyChecks] = useState<SafetyCheckRow[]>([]);
  const [rules, setRules] = useState<SafetyRuleRow[]>([]);
  const [disputes, setDisputes] = useState<DisputeRow[]>([]);
  const [allocations, setAllocations] = useState<AllocRow[]>([]);
  const [tasks, setTasks] = useState<TaskRow[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [an, ver, lst, cfg, dsp, alc, tsk] = await Promise.all([
        fetch("/api/admin/analytics", { cache: "no-store" }),
        fetch("/api/admin/verifications", { cache: "no-store" }),
        fetch("/api/admin/listings", { cache: "no-store" }),
        fetch("/api/admin/safety-config", { cache: "no-store" }),
        fetch("/api/admin/disputes", { cache: "no-store" }),
        fetch("/api/allocations", { cache: "no-store" }),
        fetch("/api/volunteer/tasks", { cache: "no-store" }),
      ]);
      if (an.ok) {
        const d = await an.json();
        setMetrics(d.metrics);
        setAuditLogs(d.auditLogs || []);
      }
      if (ver.ok) {
        const d = await ver.json();
        setOrgs(d.organisations || []);
        setVolunteers(d.volunteers || []);
      }
      if (lst.ok) {
        const d = await lst.json();
        setBatches(d.batches || []);
        setSafetyChecks(d.safetyChecks || []);
      }
      if (cfg.ok) setRules((await cfg.json()).rules || []);
      if (dsp.ok) setDisputes((await dsp.json()).disputes || []);
      if (alc.ok) setAllocations((await alc.json()).allocations || []);
      if (tsk.ok) setTasks((await tsk.json()).tasks || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const runVerification = async (
    targetType: "organisation" | "volunteer",
    targetId: string,
    status: "approved" | "rejected" | "suspended",
    label: string,
    notes?: string
  ) => {
    const res = await fetch("/api/admin/verifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        targetType,
        targetId,
        status,
        notes: notes || "Verified by administrator.",
      }),
    });
    const d = await res.json();
    if (res.ok) {
      toast(`${label}: status updated to ${status.replaceAll("_", " ")}.`, "success");
      load();
    } else {
      toast(d.error || "Failed", "error");
    }
  };

  const setVerification = (
    targetType: "organisation" | "volunteer",
    targetId: string,
    status: "approved" | "rejected" | "suspended",
    label = "Record"
  ) => {
    if (status === "approved") {
      void runVerification(targetType, targetId, status, label);
      return;
    }
    onRequestAction({
      title: `${status === "rejected" ? "Reject" : "Suspend"} — ${label}`,
      description: `The organisation or volunteer is notified and the decision is written to the immutable audit log. ${
        status === "rejected"
          ? "Rejected accounts cannot perform operational actions until resubmitted and re-approved."
          : "Suspended accounts keep their history but lose operational access immediately."
      }`,
      reasonLabel: "Reason shared with the account holder",
      reasonPlaceholder: "e.g. FSSAI license expired; re-upload a valid certificate.",
      requireReason: true,
      tone: "danger",
      confirmLabel: status === "rejected" ? "Reject Account" : "Suspend Account",
      run: async (reason) => runVerification(targetType, targetId, status, label, reason),
    });
  };

  const moderateBatch = (batchId: string, action: "reject" | "expire" | "reinstate", code: string) => {
    onRequestAction({
      title: `${action[0].toUpperCase()}${action.slice(1)} batch — ${code}`,
      description:
        action === "reinstate"
          ? "Reinstating makes the batch claimable again. This is only permitted while the operational Safe-Till deadline has not passed."
          : "This immediately blocks all further claims on the batch and records the intervention in the audit log.",
      reasonLabel: "Moderation reason",
      reasonPlaceholder: "e.g. Supplier photo does not match declared quantity.",
      requireReason: true,
      tone: action === "reinstate" ? "neutral" : "danger",
      confirmLabel: action[0].toUpperCase() + action.slice(1),
      run: async (reason) => {
        const res = await fetch("/api/admin/listings", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ batchId, action, reason }),
        });
        const d = await res.json();
        if (res.ok) {
          toast(`Batch ${action} applied.`, "success");
          load();
        } else {
          toast(d.error || "Failed", "error");
        }
      },
    });
  };

  const updateRule = async (rule: SafetyRuleRow) => {
    const res = await fetch("/api/admin/safety-config", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(rule),
    });
    if (res.ok) {
      toast("Safety rule updated.", "success");
      load();
    } else {
      toast("Failed to update rule.", "error");
    }
  };

  const assignVolunteer = async (taskId: string, volunteerUserId: string) => {
    if (!volunteerUserId) return;
    const res = await fetch("/api/admin/tasks/assign", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ taskId, volunteerUserId }),
    });
    const d = await res.json();
    if (res.ok) {
      toast("Volunteer assigned.", "success");
      load();
    } else {
      toast(d.error || "Assignment failed", "error");
    }
  };

  const sendDisputeStatus = async (
    id: string,
    status: "investigating" | "resolved" | "closed",
    resolutionNotes?: string
  ) => {
    const res = await fetch("/api/admin/disputes", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status, resolutionNotes }),
    });
    if (res.ok) {
      toast(`Dispute marked ${status}.`, "success");
      load();
    } else {
      toast("Failed to update dispute.", "error");
    }
  };

  const updateDispute = (id: string, status: "investigating" | "resolved" | "closed", code: string) => {
    if (status === "investigating") {
      void sendDisputeStatus(id, status);
      return;
    }
    onRequestAction({
      title: `Resolve incident — ${code}`,
      description:
        "Record what was found and what action was taken. The resolution is visible in the audit history and shared with the reporting organisation.",
      reasonLabel: "Resolution notes",
      reasonPlaceholder: "e.g. Volunteer retrained; supplier reminded about gate access window.",
      requireReason: true,
      tone: "neutral",
      confirmLabel: "Mark Resolved",
      run: async (reason) => sendDisputeStatus(id, status, reason),
    });
  };

  if (loading && !metrics) {
    return <p className="text-sm text-[#5D6B63]">Loading admin workspace...</p>;
  }

  const renderOrgList = (role: "supplier" | "ngo") => {
    const filtered = orgs.filter((o) => o.role === role);
    return (
      <>
        <PageHeader
          title={role === "supplier" ? "Supplier Verification" : "NGO Verification"}
          subtitle="Review registration details and protected verification documents before approving operational access."
        />
        <div className="space-y-3">
          {filtered.map((o) => (
            <Card key={o.id} className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-base font-heading font-bold text-[#173F32]">{o.name}</h3>
                  <StatusBadge status={o.verificationStatus} />
                  {o.isDemo && <DemoTag />}
                </div>
                <p className="text-xs text-[#5D6B63]">
                  {ORG_TYPE_LABELS[o.orgType] || o.orgType} · {o.city}, {o.state} · Contact:{" "}
                  {o.contactName} ({o.contactPhone})
                </p>
                <p className="text-xs text-[#17231D]">
                  Reg: <span className="font-mono">{o.registrationNumber || "—"}</span>
                  {o.fssaiLicense && (
                    <>
                      {" "}· FSSAI: <span className="font-mono">{o.fssaiLicense}</span>
                    </>
                  )}
                </p>
                {o.documents.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {o.documents.map((doc) => (
                      <a
                        key={doc.id}
                        href={doc.fileUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#216A4A] bg-[#E3F1E7] px-2.5 py-1 rounded-md hover:underline"
                      >
                        {doc.docType.toUpperCase()}: {doc.fileName}
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    ))}
                  </div>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {o.verificationStatus !== "approved" && (
                  <Button size="sm" onClick={() => setVerification("organisation", o.id, "approved")}>
                    <CheckCircle2 className="w-4 h-4" /> Approve
                  </Button>
                )}
                {o.verificationStatus !== "rejected" && (
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => setVerification("organisation", o.id, "rejected")}
                  >
                    <XCircle className="w-4 h-4" /> Reject
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      </>
    );
  };

  if (section === "suppliers") return renderOrgList("supplier");
  if (section === "ngos") return renderOrgList("ngo");

  if (section === "volunteers") {
    return (
      <>
        <PageHeader title="Volunteer Management" subtitle="Verify riders and monitor availability." />
        <div className="space-y-3">
          {volunteers.map((v) => (
            <Card key={v.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-semibold text-[#173F32]">{v.fullName || "Unnamed"}</span>
                  <StatusBadge status={v.verificationStatus} />
                  <span className={`text-xs font-medium ${v.isAvailable ? "text-[#216A4A]" : "text-[#5D6B63]"}`}>
                    {v.isAvailable ? "● Online" : "○ Offline"}
                  </span>
                  {v.isDemo && <DemoTag />}
                </div>
                <p className="text-xs text-[#5D6B63] mt-0.5">
                  {v.phone} · {v.city || "—"} · {v.vehicleType || "No vehicle listed"}{" "}
                  {v.vehicleNumber ? `(${v.vehicleNumber})` : ""}
                </p>
              </div>
              <div className="flex gap-2">
                {v.verificationStatus !== "approved" && (
                  <Button size="sm" onClick={() => setVerification("volunteer", v.id, "approved")}>
                    Approve
                  </Button>
                )}
                {v.verificationStatus !== "suspended" && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setVerification("volunteer", v.id, "suspended")}
                  >
                    Suspend
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      </>
    );
  }

  if (section === "listings") {
    return (
      <>
        <PageHeader title="Food Listing & Batch Moderation" subtitle="Inspect batches, review safety statuses, and intervene when needed." />
        <div className="overflow-x-auto bg-white rounded-xl border border-[#DCE4DD]">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#F6F4EC] text-xs uppercase text-[#5D6B63] border-b border-[#DCE4DD]">
              <tr>
                <th className="px-4 py-3">Batch</th>
                <th className="px-4 py-3">Supplier</th>
                <th className="px-4 py-3">Portions</th>
                <th className="px-4 py-3">Temp</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DCE4DD]">
              {batches.map((b) => (
                <tr key={b.id} className="hover:bg-[#F6F4EC]/40">
                  <td className="px-4 py-3">
                    <Link href={`/trace/${b.batchCode}`} className="font-mono text-xs text-[#216A4A] hover:underline">
                      {b.batchCode}
                    </Link>
                    <p className="font-medium text-[#173F32]">{b.dishName}</p>
                    {b.rejectionReason && (
                      <p className="text-[11px] text-[#B8423A] mt-0.5 max-w-xs">{b.rejectionReason}</p>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-[#5D6B63]">{b.supplierOrg?.name}</td>
                  <td className="px-4 py-3 tabular-nums text-xs">
                    {b.remainingPortions} / {b.totalPortions}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">
                    {b.initialTempC !== null ? `${b.initialTempC}°C` : "—"}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={b.status} />
                  </td>
                  <td className="px-4 py-3 text-right space-x-1 whitespace-nowrap">
                    {["available", "partially_allocated"].includes(b.status) && (
                      <>
                        <Button size="sm" variant="danger" onClick={() => moderateBatch(b.id, "reject", b.batchCode)}>
                          Reject
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => moderateBatch(b.id, "expire", b.batchCode)}>
                          Expire
                        </Button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </>
    );
  }

  if (section === "safety") {
    return (
      <>
        <PageHeader
          title="Safety Configuration & Inspection Records"
          subtitle="Administrator-controlled operational windows and temperature limits (subject to regulatory review)."
        />
        <Card className="p-5 mb-6 overflow-x-auto">
          <h2 className="text-base font-heading font-bold text-[#173F32] mb-3">
            Operational Safety Rules
          </h2>
          <table className="w-full text-xs text-left">
            <thead className="bg-[#F6F4EC] text-[#5D6B63] uppercase border-b border-[#DCE4DD]">
              <tr>
                <th className="px-3 py-2">Category</th>
                <th className="px-3 py-2">Storage</th>
                <th className="px-3 py-2">Max Window (min)</th>
                <th className="px-3 py-2">Min °C</th>
                <th className="px-3 py-2">Max °C</th>
                <th className="px-3 py-2">Temp Req.</th>
                <th className="px-3 py-2">Save</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DCE4DD]">
              {rules.map((r, i) => (
                <tr key={r.id}>
                  <td className="px-3 py-2 font-medium">{FOOD_CATEGORY_LABELS[r.foodCategory]}</td>
                  <td className="px-3 py-2">{STORAGE_TYPE_LABELS[r.storageType]}</td>
                  <td className="px-3 py-2 w-24">
                    <Input
                      type="number"
                      value={r.maxWindowMinutes}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setRules((prev) => prev.map((x, idx) => (idx === i ? { ...x, maxWindowMinutes: val } : x)));
                      }}
                      className="min-h-[32px] py-1 px-2 text-xs"
                    />
                  </td>
                  <td className="px-3 py-2 w-20">
                    <Input
                      type="number"
                      value={r.minTempC ?? ""}
                      onChange={(e) => {
                        const val = e.target.value === "" ? null : Number(e.target.value);
                        setRules((prev) => prev.map((x, idx) => (idx === i ? { ...x, minTempC: val } : x)));
                      }}
                      className="min-h-[32px] py-1 px-2 text-xs"
                    />
                  </td>
                  <td className="px-3 py-2 w-20">
                    <Input
                      type="number"
                      value={r.maxTempC ?? ""}
                      onChange={(e) => {
                        const val = e.target.value === "" ? null : Number(e.target.value);
                        setRules((prev) => prev.map((x, idx) => (idx === i ? { ...x, maxTempC: val } : x)));
                      }}
                      className="min-h-[32px] py-1 px-2 text-xs"
                    />
                  </td>
                  <td className="px-3 py-2">
                    <input
                      type="checkbox"
                      checked={r.requiresTempReading}
                      onChange={(e) =>
                        setRules((prev) =>
                          prev.map((x, idx) =>
                            idx === i ? { ...x, requiresTempReading: e.target.checked } : x
                          )
                        )
                      }
                    />
                  </td>
                  <td className="px-3 py-2">
                    <Button size="sm" variant="secondary" onClick={() => updateRule(r)}>
                      Save
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>

        <Card className="p-5">
          <h2 className="text-base font-heading font-bold text-[#173F32] mb-3">
            Recent Safety Inspection Records ({safetyChecks.length})
          </h2>
          <div className="divide-y divide-[#DCE4DD]">
            {safetyChecks.slice(0, 25).map((c) => (
              <div key={c.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-semibold text-[#173F32]">{humanize(c.stage)}</span>
                  {c.temperatureC !== null && (
                    <span className="ml-2 font-mono text-[#216A4A]">{c.temperatureC}°C</span>
                  )}
                  <span className="ml-2 text-[#5D6B63]">{c.notes}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[#5D6B63]">{formatIstDateTime(c.recordedAt)}</span>
                  <StatusBadge status={c.result} />
                </div>
              </div>
            ))}
          </div>
        </Card>
      </>
    );
  }

  if (section === "allocations") {
    return (
      <>
        <PageHeader title="Allocation Monitoring" subtitle="All food claims across suppliers and NGOs." />
        <div className="space-y-3">
          {allocations.map((a) => (
            <Card key={a.id} className="p-4 flex flex-wrap items-center justify-between gap-3 text-sm">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-[#216A4A]">{a.allocationCode}</span>
                  <StatusBadge status={a.status} />
                  {a.isDemo && <DemoTag />}
                </div>
                <p className="font-semibold text-[#173F32] mt-1">
                  {a.allocatedPortions} portions — {a.batch?.dishName}
                </p>
                <p className="text-xs text-[#5D6B63]">
                  {a.supplierOrg?.name} → {a.ngoOrg?.name} · {formatIstDateTime(a.claimedAt)}
                </p>
              </div>
              {a.batch && (
                <Link href={`/trace/${a.batch.batchCode}`} className="text-xs font-mono text-[#216A4A] hover:underline">
                  {a.batch.batchCode}
                </Link>
              )}
            </Card>
          ))}
        </div>
      </>
    );
  }

  if (section === "deliveries") {
    const approvedVols = volunteers.filter((v) => v.verificationStatus === "approved");
    return (
      <>
        <PageHeader title="Pickup & Delivery Monitoring" subtitle="Assign verified volunteers to open tasks and inspect evidence." />
        <div className="space-y-3">
          {tasks.map((t) => (
            <Card key={t.id} className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-sm">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono text-xs font-semibold text-[#216A4A]">{t.taskCode}</span>
                  <StatusBadge status={t.status} />
                  {t.isDemo && <DemoTag />}
                </div>
                <p className="font-semibold text-[#173F32] mt-1">
                  {t.allocation?.allocatedPortions} portions — {t.batch?.dishName}
                </p>
                <p className="text-xs text-[#5D6B63]">
                  {t.supplierOrg?.name} → {t.ngoOrg?.name}
                  {t.volunteer ? ` · Rider: ${t.volunteer.fullName}` : " · Unassigned"}
                  {t.pickupTempC !== null ? ` · Pickup temp: ${t.pickupTempC}°C` : ""}
                </p>
              </div>
              {["open", "assigned"].includes(t.status) && (
                <div className="w-full lg:w-64">
                  <Select
                    aria-label="Assign volunteer"
                    value={t.volunteerUserId || ""}
                    onChange={(e) => assignVolunteer(t.id, e.target.value)}
                  >
                    <option value="">Assign volunteer...</option>
                    {approvedVols.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.fullName} ({v.isAvailable ? "Online" : "Offline"})
                      </option>
                    ))}
                  </Select>
                </div>
              )}
            </Card>
          ))}
        </div>
      </>
    );
  }

  if (section === "disputes") {
    return (
      <>
        <PageHeader title="Disputes & Incident Reports" subtitle="Investigate and resolve safety or logistics incidents." />
        {disputes.length === 0 ? (
          <EmptyState icon={CheckCircle2} title="No reported disputes" />
        ) : (
          <div className="space-y-3">
            {disputes.map((d) => (
              <Card key={d.id} className="p-5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-xs font-semibold text-[#173F32]">{d.disputeCode}</span>
                    <StatusBadge status={d.severity} />
                    <StatusBadge status={d.status} />
                    {d.isDemo && <DemoTag />}
                  </div>
                  <span className="text-xs text-[#5D6B63]">{formatIstDateTime(d.createdAt)}</span>
                </div>
                <h3 className="text-sm font-semibold text-[#173F32]">{d.subject}</h3>
                <p className="text-xs text-[#17231D] leading-relaxed">{d.description}</p>
                <p className="text-[11px] text-[#5D6B63]">
                  Category: {humanize(d.category)} · Reported by: {d.reporter?.fullName || "User"} ({d.reporter?.role})
                </p>
                {d.resolutionNotes && (
                  <p className="text-xs text-[#216A4A] bg-[#E3F1E7] rounded px-3 py-1.5">
                    Resolution: {d.resolutionNotes}
                  </p>
                )}
                {d.status !== "resolved" && d.status !== "closed" && (
                  <div className="flex gap-2 pt-1">
                    {d.status === "open" && (
                      <Button size="sm" variant="outline" onClick={() => updateDispute(d.id, "investigating", d.disputeCode)}>
                        Mark Investigating
                      </Button>
                    )}
                    <Button size="sm" onClick={() => updateDispute(d.id, "resolved", d.disputeCode)}>
                      Resolve
                    </Button>
                  </div>
                )}
              </Card>
            ))}
          </div>
        )}
      </>
    );
  }

  if (section === "audit") {
    return (
      <>
        <PageHeader title="Audit History" subtitle="Immutable chronological log of critical platform actions and safety events." />
        <Card className="divide-y divide-[#DCE4DD]">
          {auditLogs.map((a) => (
            <div key={a.id} className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div>
                <span className="font-mono font-semibold text-[#173F32] bg-[#F6F4EC] px-2 py-0.5 rounded mr-2">
                  {a.action}
                </span>
                <span className="text-[#17231D]">{a.summary}</span>
              </div>
              <span className="text-[#5D6B63] whitespace-nowrap">
                {a.actorRole} · {formatIstDateTime(a.createdAt)}
              </span>
            </div>
          ))}
        </Card>
      </>
    );
  }

  // ADMIN OVERVIEW (all live DB metrics)
  return (
    <>
      <PageHeader
        title="Admin Operations Overview"
        subtitle="Every metric below is computed live from PostgreSQL records (no hardcoded statistics)."
      />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard label="Verified Suppliers" value={metrics?.verifiedSuppliers ?? 0} icon={Building2} tone="success" />
        <StatCard label="Verified NGOs" value={metrics?.verifiedNgos ?? 0} icon={HeartHandshake} tone="success" />
        <StatCard label="Registered Volunteers" value={metrics?.registeredVolunteers ?? 0} sublabel={`${metrics?.availableVolunteers ?? 0} online`} icon={Users} tone="info" />
        <StatCard label="Pending Verifications" value={metrics?.pendingVerifications ?? 0} icon={Clock} tone={(metrics?.pendingVerifications ?? 0) > 0 ? "warning" : "default"} />
        <StatCard label="Active Listings" value={metrics?.activeListings ?? 0} sublabel={`${metrics?.activeBatches ?? 0} active batches`} icon={Package} tone="success" />
        <StatCard label="Active Allocations" value={metrics?.activeAllocations ?? 0} icon={ShieldCheck} tone="info" />
        <StatCard label="Deliveries in Progress" value={metrics?.deliveriesInProgress ?? 0} sublabel={`${metrics?.openTasks ?? 0} unassigned`} icon={Truck} tone="info" />
        <StatCard label="Reported Issues" value={metrics?.reportedIssues ?? 0} icon={AlertTriangle} tone={(metrics?.reportedIssues ?? 0) > 0 ? "danger" : "default"} />
        <StatCard label="Expired Listings" value={metrics?.expiredListings ?? 0} sublabel={`${metrics?.expiredBatches ?? 0} batches`} icon={Clock} tone="warning" />
        <StatCard label="Rejected Batches" value={metrics?.rejectedBatches ?? 0} icon={XCircle} tone="danger" />
        <StatCard label="Confirmed Portions (Live)" value={metrics?.confirmedPortionsReal ?? 0} sublabel="Non-demo verified" icon={CheckCircle2} tone="success" />
        <StatCard label="Confirmed Portions (Demo)" value={metrics?.confirmedPortionsDemo ?? 0} sublabel="Seeded demo data" icon={CheckCircle2} tone="warning" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-heading font-bold text-[#173F32]">Pending Verifications</h2>
            <Link href="/admin/suppliers" className="text-xs font-semibold text-[#216A4A] hover:underline">
              Review all
            </Link>
          </div>
          <div className="space-y-2.5">
            {orgs
              .filter((o) => ["pending", "under_review"].includes(o.verificationStatus))
              .slice(0, 5)
              .map((o) => (
                <div key={o.id} className="flex items-center justify-between gap-2 rounded-lg border border-[#DCE4DD] p-3 text-xs">
                  <div>
                    <p className="font-semibold text-[#173F32]">{o.name}</p>
                    <p className="text-[#5D6B63]">{o.role.toUpperCase()} · {o.city}</p>
                  </div>
                  <Button size="sm" onClick={() => setVerification("organisation", o.id, "approved")}>
                    Approve
                  </Button>
                </div>
              ))}
            {orgs.filter((o) => ["pending", "under_review"].includes(o.verificationStatus)).length === 0 && (
              <p className="text-xs text-[#5D6B63]">All organisations reviewed.</p>
            )}
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-heading font-bold text-[#173F32]">Recent Audit Activity</h2>
            <Link href="/admin/audit" className="text-xs font-semibold text-[#216A4A] hover:underline">
              Full log
            </Link>
          </div>
          <div className="space-y-2.5">
            {auditLogs.slice(0, 6).map((a) => (
              <div key={a.id} className="text-xs border-b border-[#DCE4DD] last:border-0 pb-2 last:pb-0">
                <p className="text-[#17231D]">{a.summary}</p>
                <p className="text-[11px] text-[#5D6B63] mt-0.5">
                  {a.action} · {formatIstDateTime(a.createdAt)}
                </p>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </>
  );
}
