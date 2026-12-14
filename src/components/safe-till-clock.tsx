"use client";

import { useEffect, useState } from "react";
import { Clock, AlertTriangle, XCircle, ShieldAlert } from "lucide-react";
import { formatIstTime } from "@/lib/display";

interface SafeTillClockProps {
  safeTillAt: string | Date;
  preparedAt?: string | Date;
  readyAt?: string | Date;
  approvedWindowMinutes?: number;
  serverTime?: string;
  compact?: boolean;
  showDisclaimer?: boolean;
}

export function SafeTillClock({
  safeTillAt,
  preparedAt,
  readyAt,
  approvedWindowMinutes,
  serverTime,
  compact = false,
  showDisclaimer = false,
}: SafeTillClockProps) {
  const [offsetMs] = useState(() => {
    if (!serverTime) return 0;
    return new Date(serverTime).getTime() - Date.now();
  });
  const [nowMs, setNowMs] = useState(() => Date.now() + offsetMs);

  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now() + offsetMs);
    }, 1000);
    return () => clearInterval(timer);
  }, [offsetMs]);

  const deadlineMs = new Date(safeTillAt).getTime();
  const diffSec = Math.floor((deadlineMs - nowMs) / 1000);
  const expired = diffSec <= 0;
  const warning = !expired && diffSec <= 45 * 60;

  const abs = Math.max(0, diffSec);
  const hrs = Math.floor(abs / 3600);
  const mins = Math.floor((abs % 3600) / 60);
  const secs = abs % 60;
  const formatted = expired
    ? "EXPIRED"
    : `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;

  const tone = expired
    ? "bg-[#FBE9E7] text-[#B8423A] border-[#B8423A]/25"
    : warning
      ? "bg-[#FCEFD7] text-[#6F4B12] border-[#6F4B12]/25"
      : "bg-[#E3F1E7] text-[#173F32] border-[#2E8058]/25";

  const Icon = expired ? XCircle : warning ? AlertTriangle : Clock;

  if (compact) {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold tabular-nums font-mono ${tone}`}
        title={`Operational deadline: ${formatIstTime(safeTillAt)} IST (not a standalone safety guarantee)`}
      >
        <Icon className="w-3.5 h-3.5 shrink-0" />
        {expired ? "Window Ended" : `${formatted} left`}
      </span>
    );
  }

  return (
    <div className={`rounded-xl border p-3.5 ${tone}`}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide">
          <Icon className="w-4 h-4" />
          {expired ? "Operational Window Ended" : warning ? "Urgent — Window Closing" : "Operational Safe-Till"}
        </div>
        <span className="font-mono font-bold text-lg tabular-nums">{formatted}</span>
      </div>
      <div className="mt-2 grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs opacity-90">
        {preparedAt && (
          <div>
            <span className="block opacity-75">Prepared</span>
            <span className="font-medium tabular-nums">{formatIstTime(preparedAt)} IST</span>
          </div>
        )}
        {readyAt && (
          <div>
            <span className="block opacity-75">Ready</span>
            <span className="font-medium tabular-nums">{formatIstTime(readyAt)} IST</span>
          </div>
        )}
        <div>
          <span className="block opacity-75">Deadline</span>
          <span className="font-medium tabular-nums">{formatIstTime(safeTillAt)} IST</span>
        </div>
        {approvedWindowMinutes && (
          <div>
            <span className="block opacity-75">Approved Window</span>
            <span className="font-medium">{approvedWindowMinutes} min</span>
          </div>
        )}
      </div>
      {showDisclaimer && (
        <p className="mt-2.5 pt-2 border-t border-current/15 text-[11px] flex items-start gap-1.5 opacity-85">
          <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>
            Operational countdown derives from server rules and does not independently certify food safety. Inspect before serving.
          </span>
        </p>
      )}
    </div>
  );
}
