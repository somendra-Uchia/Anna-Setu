"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  HeartHandshake,
  Package,
  ShieldCheck,
  Thermometer,
  Truck,
  Sparkles,
} from "lucide-react";
import { BrandLogo } from "@/components/brand";
import { Card, DemoTag, DietBadge, StatusBadge } from "@/components/ui";
import { SafeTillClock } from "@/components/safe-till-clock";
import {
  FOOD_CATEGORY_LABELS,
  STORAGE_TYPE_LABELS,
  formatIstDateTime,
  humanize,
} from "@/lib/display";

interface TraceData {
  batch: {
    batchCode: string;
    dishName: string;
    foodCategory: string;
    dietType: string;
    storageType: string;
    allergens: string[];
    totalPortions: number;
    allocatedPortions: number;
    remainingPortions: number;
    packagingCondition: string;
    isUnserved: boolean;
    preparedAt: string;
    readyAt: string;
    safeTillAt: string;
    approvedWindowMinutes: number;
    safetyStatus: string;
    status: string;
    rejectionReason: string | null;
    isDemo: boolean;
    createdAt: string;
  };
  listing: { listingCode: string; eventType: string; createdAt: string };
  supplier: { name: string; orgType: string; city: string; state: string; verificationStatus: string };
  safetyChecks: {
    stage: string;
    temperatureC: number | null;
    tempSource: string | null;
    unservedConfirmed: boolean;
    packagingIntact: boolean;
    result: string;
    recordedAt: string;
  }[];
  allocations: {
    allocationCode: string;
    allocatedPortions: number;
    deliveredPortions: number | null;
    status: string;
    claimedAt: string;
    confirmedAt: string | null;
    recipientOrg: { name: string; orgType: string; city: string } | null;
    task: {
      taskCode: string;
      status: string;
      pickedUpAt: string | null;
      pickupTempC: number | null;
      deliveredAt: string | null;
      deliveryTempC: number | null;
    } | null;
    impact: {
      confirmedPortions: number;
      estimatedWeightKg: number;
      estimatedCo2eKg: number;
      recordedAt: string;
    } | null;
  }[];
  serverTime: string;
}

export default function TraceBatchPage() {
  const params = useParams<{ batchCode: string }>();
  const [data, setData] = useState<TraceData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`/api/trace/${encodeURIComponent(params.batchCode)}`, { cache: "no-store" })
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || "Batch not found");
        setData(j);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [params.batchCode]);

  return (
    <div className="min-h-screen bg-[#F6F4EC]">
      <header className="bg-white border-b border-[#DCE4DD]">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <BrandLogo />
          <Link href="/trace" className="text-sm font-medium text-[#216A4A] hover:underline inline-flex items-center gap-1.5">
            <ArrowLeft className="w-4 h-4" /> Lookup Another
          </Link>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-6">
        {loading && <p className="text-sm text-[#5D6B63]">Loading batch traceability record...</p>}
        {error && (
          <Card className="p-8 text-center">
            <h1 className="text-xl font-heading font-bold text-[#B8423A]">Batch Not Found</h1>
            <p className="mt-2 text-sm text-[#5D6B63]">{error}</p>
          </Card>
        )}

        {data && (
          <>
            <Card className="p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-[#E3F1E7] text-[#173F32]">
                      {data.batch.batchCode}
                    </span>
                    <DietBadge diet={data.batch.dietType} />
                    <StatusBadge status={data.batch.status} />
                    {data.batch.isDemo && <DemoTag />}
                  </div>
                  <h1 className="mt-2 text-2xl sm:text-3xl font-heading font-bold text-[#173F32]">
                    {data.batch.dishName}
                  </h1>
                  <p className="text-sm text-[#5D6B63] mt-1">
                    {FOOD_CATEGORY_LABELS[data.batch.foodCategory]} ·{" "}
                    {STORAGE_TYPE_LABELS[data.batch.storageType]} · Listing{" "}
                    <span className="font-mono">{data.listing.listingCode}</span>
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-2xl font-heading font-bold text-[#173F32] tabular-nums">
                    {data.batch.totalPortions}
                  </p>
                  <p className="text-xs text-[#5D6B63]">total portions</p>
                </div>
              </div>

              {data.batch.rejectionReason && (
                <div className="mt-4 rounded-lg bg-[#FBE9E7] border border-[#B8423A]/25 p-3 text-xs text-[#7A231E]">
                  <strong>Safety / Status Note:</strong> {data.batch.rejectionReason}
                </div>
              )}

              <div className="mt-4">
                <SafeTillClock
                  safeTillAt={data.batch.safeTillAt}
                  preparedAt={data.batch.preparedAt}
                  readyAt={data.batch.readyAt}
                  approvedWindowMinutes={data.batch.approvedWindowMinutes}
                  serverTime={data.serverTime}
                  showDisclaimer
                />
              </div>
            </Card>

            {/* Traceability Chain */}
            <Card className="p-6">
              <h2 className="text-lg font-heading font-bold text-[#173F32] mb-5">
                Public Traceability Chain
              </h2>
              <ol className="relative border-l-2 border-[#DCE4DD] ml-3 space-y-6">
                <li className="relative ml-6">
                  <span className="absolute -left-[37px] w-6 h-6 rounded-full bg-[#173F32] text-white flex items-center justify-center">
                    <Building2 className="w-3.5 h-3.5" />
                  </span>
                  <h3 className="text-sm font-semibold text-[#173F32]">
                    1. Supplier — {data.supplier.name}
                  </h3>
                  <p className="text-xs text-[#5D6B63]">
                    {humanize(data.supplier.orgType)} · {data.supplier.city}, {data.supplier.state} ·{" "}
                    <StatusBadge status={data.supplier.verificationStatus} />
                  </p>
                </li>

                <li className="relative ml-6">
                  <span className="absolute -left-[37px] w-6 h-6 rounded-full bg-[#216A4A] text-white flex items-center justify-center">
                    <Package className="w-3.5 h-3.5" />
                  </span>
                  <h3 className="text-sm font-semibold text-[#173F32]">
                    2. Batch Registered ({data.batch.batchCode})
                  </h3>
                  <p className="text-xs text-[#5D6B63]">
                    {formatIstDateTime(data.batch.createdAt)} IST · Unserved:{" "}
                    {data.batch.isUnserved ? "Confirmed" : "No"} · Packaging:{" "}
                    {humanize(data.batch.packagingCondition)}
                  </p>
                </li>

                <li className="relative ml-6">
                  <span className="absolute -left-[37px] w-6 h-6 rounded-full bg-[#2E8058] text-white flex items-center justify-center">
                    <ShieldCheck className="w-3.5 h-3.5" />
                  </span>
                  <h3 className="text-sm font-semibold text-[#173F32]">
                    3. Safety Checks ({data.safetyChecks.length})
                  </h3>
                  <div className="mt-2 space-y-2">
                    {data.safetyChecks.map((c, idx) => (
                      <div
                        key={idx}
                        className="rounded-lg bg-[#F6F4EC] border border-[#DCE4DD] px-3 py-2 text-xs flex flex-wrap items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2">
                          <Thermometer className="w-3.5 h-3.5 text-[#216A4A]" />
                          <span className="font-medium">{humanize(c.stage)}</span>
                          {c.temperatureC !== null && (
                            <span className="font-mono">{c.temperatureC}°C</span>
                          )}
                          <span className="text-[#5D6B63]">({formatIstDateTime(c.recordedAt)})</span>
                        </div>
                        <StatusBadge status={c.result} />
                      </div>
                    ))}
                  </div>
                </li>

                {data.allocations.map((a) => (
                  <li key={a.allocationCode} className="relative ml-6 space-y-2">
                    <span className="absolute -left-[37px] w-6 h-6 rounded-full bg-[#1B5254] text-white flex items-center justify-center">
                      <HeartHandshake className="w-3.5 h-3.5" />
                    </span>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-sm font-semibold text-[#173F32]">
                        Allocation {a.allocationCode} — {a.allocatedPortions} portions
                      </h3>
                      <StatusBadge status={a.status} />
                    </div>
                    <p className="text-xs text-[#5D6B63]">
                      Recipient: {a.recipientOrg?.name} ({a.recipientOrg?.city}) · Claimed{" "}
                      {formatIstDateTime(a.claimedAt)} IST
                    </p>
                    {a.task && (
                      <div className="rounded-lg bg-[#E8F0EF] px-3 py-2 text-xs text-[#1B5254] flex flex-wrap items-center gap-3">
                        <Truck className="w-3.5 h-3.5" />
                        <span className="font-mono font-semibold">{a.task.taskCode}</span>
                        <span>Status: {humanize(a.task.status)}</span>
                        {a.task.pickedUpAt && (
                          <span>Picked up: {formatIstDateTime(a.task.pickedUpAt)}</span>
                        )}
                        {a.task.deliveredAt && (
                          <span>Delivered: {formatIstDateTime(a.task.deliveredAt)}</span>
                        )}
                      </div>
                    )}
                    {a.impact && (
                      <div className="rounded-lg bg-[#E3F1E7] border border-[#2E8058]/20 px-3 py-2 text-xs text-[#173F32] flex flex-wrap items-center gap-3">
                        <Sparkles className="w-3.5 h-3.5 text-[#216A4A]" />
                        <strong>Verified Impact:</strong>
                        <span>{a.impact.confirmedPortions} portions confirmed</span>
                        <span>~{a.impact.estimatedWeightKg} kg (est.)</span>
                        <span>~{a.impact.estimatedCo2eKg} kg CO₂e (est.)</span>
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#216A4A]" />
                      </div>
                    )}
                  </li>
                ))}
              </ol>
              <p className="mt-6 text-[11px] text-[#5D6B63] border-t border-[#DCE4DD] pt-3">
                Privacy notice: Personal phone numbers, private street addresses, gate notes, volunteer identities, and verification documents are intentionally excluded from public batch records.
              </p>
            </Card>
          </>
        )}
      </main>
    </div>
  );
}
