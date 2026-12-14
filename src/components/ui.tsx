"use client";

import React, { useEffect, useId, useState } from "react";
import clsx from "clsx";
import {
  CheckCircle2,
  Clock,
  AlertTriangle,
  XCircle,
  Truck,
  Package,
  ShieldCheck,
  Loader2,
  Upload,
  X,
  Info,
  Leaf,
} from "lucide-react";

// ==================== BUTTON ====================

type ButtonVariant =
  | "primary"
  | "secondary"
  | "outline"
  | "ghost"
  | "danger"
  /** White solid button for use on dark forest-green surfaces */
  | "onDark"
  /** Mint solid button for use on dark forest-green surfaces */
  | "mintOnDark"
  /** Transparent white-bordered button for use on dark surfaces */
  | "outlineOnDark";
type ButtonSize = "sm" | "md" | "lg";

export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  className,
  children,
  disabled,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
}) {
  const variants: Record<ButtonVariant, string> = {
    primary:
      "bg-[#216A4A] text-white hover:bg-[#173F32] border border-transparent shadow-xs",
    secondary:
      "bg-[#E3F1E7] text-[#173F32] hover:bg-[#d2e8d9] border border-[#2E8058]/20",
    outline:
      "bg-white text-[#173F32] hover:bg-[#F6F4EC] border border-[#DCE4DD]",
    ghost: "bg-transparent text-[#173F32] hover:bg-[#E3F1E7]/70 border border-transparent",
    danger:
      "bg-[#B8423A] text-white hover:bg-[#99342D] border border-transparent",
    onDark:
      "bg-white text-[#173F32] hover:bg-[#E3F1E7] border border-white shadow-xs",
    mintOnDark:
      "bg-[#8FD1A9] text-[#102C24] hover:bg-white border border-[#8FD1A9] shadow-xs",
    outlineOnDark:
      "bg-transparent text-white hover:bg-white/12 border border-white/45",
  };
  const sizes: Record<ButtonSize, string> = {
    sm: "text-xs px-3 py-1.5 min-h-[34px] rounded-lg gap-1.5",
    md: "text-sm px-4 py-2.5 min-h-[42px] rounded-lg gap-2",
    lg: "text-base px-5 py-3 min-h-[48px] rounded-xl gap-2",
  };

  return (
    <button
      disabled={disabled || loading}
      className={clsx(
        "inline-flex items-center justify-center font-medium transition-colors cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed whitespace-nowrap",
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    >
      {loading && <Loader2 className="w-4 h-4 animate-spin shrink-0" />}
      {children}
    </button>
  );
}

// ==================== INPUT / SELECT / TEXTAREA ====================

export function Input({
  label,
  error,
  hint,
  className,
  id,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & {
  label?: string;
  error?: string;
  hint?: string;
}) {
  const autoId = useId();
  const inputId = id || autoId;
  return (
    <div className="w-full">
      {label && (
        <label
          htmlFor={inputId}
          className="block text-sm font-medium text-[#17231D] mb-1.5"
        >
          {label}
          {props.required && <span className="text-[#B8423A] ml-0.5">*</span>}
        </label>
      )}
      <input
        id={inputId}
        className={clsx(
          "w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm text-[#17231D] placeholder:text-[#5D6B63]/65 min-h-[42px] transition-colors",
          error ? "border-[#B8423A]" : "border-[#DCE4DD] focus:border-[#216A4A]",
          className
        )}
        aria-invalid={Boolean(error)}
        {...props}
      />
      {error && <p className="mt-1 text-xs text-[#B8423A]">{error}</p>}
      {!error && hint && <p className="mt-1 text-xs text-[#5D6B63]">{hint}</p>}
    </div>
  );
}

export function Select({
  label,
  error,
  hint,
  className,
  id,
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement> & {
  label?: string;
  error?: string;
  hint?: string;
}) {
  const autoId = useId();
  const selectId = id || autoId;
  return (
    <div className="w-full">
      {label && (
        <label
          htmlFor={selectId}
          className="block text-sm font-medium text-[#17231D] mb-1.5"
        >
          {label}
          {props.required && <span className="text-[#B8423A] ml-0.5">*</span>}
        </label>
      )}
      <select
        id={selectId}
        className={clsx(
          "w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm text-[#17231D] min-h-[42px] transition-colors",
          error ? "border-[#B8423A]" : "border-[#DCE4DD] focus:border-[#216A4A]",
          className
        )}
        {...props}
      >
        {children}
      </select>
      {error && <p className="mt-1 text-xs text-[#B8423A]">{error}</p>}
      {!error && hint && <p className="mt-1 text-xs text-[#5D6B63]">{hint}</p>}
    </div>
  );
}

export function Textarea({
  label,
  error,
  hint,
  className,
  id,
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label?: string;
  error?: string;
  hint?: string;
}) {
  const autoId = useId();
  const taId = id || autoId;
  return (
    <div className="w-full">
      {label && (
        <label
          htmlFor={taId}
          className="block text-sm font-medium text-[#17231D] mb-1.5"
        >
          {label}
          {props.required && <span className="text-[#B8423A] ml-0.5">*</span>}
        </label>
      )}
      <textarea
        id={taId}
        className={clsx(
          "w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm text-[#17231D] placeholder:text-[#5D6B63]/65 transition-colors",
          error ? "border-[#B8423A]" : "border-[#DCE4DD] focus:border-[#216A4A]",
          className
        )}
        {...props}
      />
      {error && <p className="mt-1 text-xs text-[#B8423A]">{error}</p>}
      {!error && hint && <p className="mt-1 text-xs text-[#5D6B63]">{hint}</p>}
    </div>
  );
}

// ==================== CARD ====================

export function Card({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={clsx(
        "bg-white rounded-xl border border-[#DCE4DD] shadow-[0_1px_3px_rgba(23,63,50,0.04)]",
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

// ==================== STATUS BADGE (never colour alone) ====================

export function StatusBadge({ status }: { status: string }) {
  const s = status.toLowerCase();
  let tone = "bg-[#E8F0EF] text-[#1B5254] border-[#1B5254]/15";
  let Icon = Info;

  if (["approved", "available", "active", "passed", "delivered", "confirmed", "completed", "resolved"].includes(s)) {
    tone = "bg-[#E3F1E7] text-[#173F32] border-[#2E8058]/20";
    Icon = s === "approved" || s === "passed" ? ShieldCheck : CheckCircle2;
  } else if (["pending", "under_review", "warning", "scheduled", "pending_safety", "open", "investigating", "partially_allocated"].includes(s)) {
    tone = "bg-[#FCEFD7] text-[#6F4B12] border-[#6F4B12]/20";
    Icon = s === "warning" ? AlertTriangle : Clock;
  } else if (["rejected", "failed", "expired", "suspended", "cancelled", "critical", "high"].includes(s)) {
    tone = "bg-[#FBE9E7] text-[#B8423A] border-[#B8423A]/20";
    Icon = XCircle;
  } else if (["assigned", "accepted", "travelling_to_pickup", "arrived_at_pickup", "picked_up", "in_transit", "arrived_at_destination", "volunteer_assigned", "claimed", "fully_allocated"].includes(s)) {
    tone = "bg-[#E8F0EF] text-[#1B5254] border-[#1B5254]/20";
    Icon = ["picked_up", "in_transit", "travelling_to_pickup"].includes(s) ? Truck : Package;
  }

  const label = status.replaceAll("_", " ").replace(/\b\w/g, (c) => c.toUpperCase());

  return (
    <span
      className={clsx(
        "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
        tone
      )}
    >
      <Icon className="w-3 h-3 shrink-0" aria-hidden="true" />
      {label}
    </span>
  );
}

export function DietBadge({ diet }: { diet: string }) {
  if (diet === "non_veg") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-[#B8423A]/30 bg-[#FBE9E7] px-2 py-0.5 text-xs font-medium text-[#8F2F28]">
        <span className="w-2.5 h-2.5 border border-[#B8423A] flex items-center justify-center rounded-[2px]">
          <span className="w-1.5 h-1.5 rounded-full bg-[#B8423A]" />
        </span>
        Non-Veg
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-[#2E8058]/30 bg-[#E3F1E7] px-2 py-0.5 text-xs font-medium text-[#173F32]">
      {diet === "vegan" ? (
        <Leaf className="w-3 h-3 text-[#216A4A]" />
      ) : (
        <span className="w-2.5 h-2.5 border border-[#216A4A] flex items-center justify-center rounded-[2px]">
          <span className="w-1.5 h-1.5 rounded-full bg-[#216A4A]" />
        </span>
      )}
      {diet === "vegan" ? "Vegan" : "Veg"}
    </span>
  );
}

export function DemoTag() {
  return (
    <span className="inline-flex items-center rounded border border-[#6F4B12]/25 bg-[#FCEFD7] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#6F4B12]">
      Demo
    </span>
  );
}

// ==================== STAT CARD ====================

export function StatCard({
  label,
  value,
  sublabel,
  icon: Icon,
  tone = "default",
}: {
  label: string;
  value: string | number;
  sublabel?: string;
  icon?: React.ComponentType<{ className?: string }>;
  tone?: "default" | "success" | "warning" | "danger" | "info";
}) {
  const iconTone = {
    default: "bg-[#F6F4EC] text-[#173F32]",
    success: "bg-[#E3F1E7] text-[#216A4A]",
    warning: "bg-[#FCEFD7] text-[#6F4B12]",
    danger: "bg-[#FBE9E7] text-[#B8423A]",
    info: "bg-[#E8F0EF] text-[#1B5254]",
  }[tone];

  return (
    <Card className="p-4 sm:p-5 flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="text-xs font-medium text-[#5D6B63] uppercase tracking-wide">{label}</p>
        <p className="mt-1.5 text-2xl sm:text-3xl font-heading font-bold text-[#173F32] tabular-nums">
          {value}
        </p>
        {sublabel && <p className="mt-1 text-xs text-[#5D6B63]">{sublabel}</p>}
      </div>
      {Icon && (
        <div className={clsx("w-10 h-10 rounded-lg flex items-center justify-center shrink-0", iconTone)}>
          <Icon className="w-5 h-5" />
        </div>
      )}
    </Card>
  );
}

// ==================== MODAL ====================

export function Modal({
  open,
  onClose,
  title,
  children,
  maxWidth = "max-w-lg",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#17231D]/45 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className={clsx(
          "bg-white rounded-2xl border border-[#DCE4DD] shadow-2xl w-full max-h-[90vh] flex flex-col",
          maxWidth
        )}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#DCE4DD]">
          <h3 className="text-lg font-heading font-semibold text-[#173F32]">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1.5 rounded-lg text-[#5D6B63] hover:bg-[#F6F4EC] hover:text-[#17231D]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

// ==================== CONFIRMATION DIALOG ====================
// Replaces native window.confirm()/prompt() with an accessible, on-brand dialog
// that supports an optional mandatory reason field (required for audit trails).

export function ConfirmModal({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  variant = "primary",
  busy = false,
  reasonLabel,
  reasonPlaceholder,
  requireReason = false,
  initialReason = "",
  tone = "neutral",
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: (reason?: string) => void;
  title: string;
  description?: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: ButtonVariant;
  busy?: boolean;
  reasonLabel?: string;
  reasonPlaceholder?: string;
  requireReason?: boolean;
  initialReason?: string;
  tone?: "neutral" | "warning" | "danger";
}) {
  const [reason, setReason] = useState(initialReason);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setReason(initialReason);
      setError(null);
    }
  }, [open, initialReason]);

  const toneClass = {
    neutral: "bg-[#E8F0EF] text-[#1B5254]",
    warning: "bg-[#FCEFD7] text-[#6F4B12]",
    danger: "bg-[#FBE9E7] text-[#B8423A]",
  }[tone];

  const ToneIcon = tone === "danger" ? XCircle : tone === "warning" ? AlertTriangle : Info;

  const submit = () => {
    if (requireReason && reason.trim().length < 3) {
      setError("Please provide a short reason (minimum 3 characters) for the audit trail.");
      return;
    }
    setError(null);
    onConfirm(reasonLabel ? reason.trim() : undefined);
  };

  return (
    <Modal open={open} onClose={onClose} title={title}>
      <div className="space-y-4">
        <div className={`flex items-start gap-3 rounded-xl p-3.5 ${toneClass}`}>
          <ToneIcon className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="text-xs sm:text-sm leading-relaxed">{description}</div>
        </div>

        {reasonLabel && (
          <Textarea
            label={reasonLabel}
            rows={3}
            required={requireReason}
            placeholder={reasonPlaceholder}
            value={reason}
            error={error || undefined}
            onChange={(e) => {
              setReason(e.target.value);
              if (error) setError(null);
            }}
          />
        )}

        <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-1">
          <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
            {cancelLabel}
          </Button>
          <Button type="button" variant={variant} onClick={submit} loading={busy}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

// ==================== EMPTY STATE & SKELETON ====================

export function EmptyState({
  icon: Icon = Package,
  title,
  description,
  action,
}: {
  icon?: React.ComponentType<{ className?: string }>;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-dashed border-[#DCE4DD] bg-white px-6 py-12 text-center">
      <div className="w-12 h-12 rounded-full bg-[#E3F1E7] text-[#216A4A] flex items-center justify-center mx-auto mb-3">
        <Icon className="w-6 h-6" />
      </div>
      <h3 className="text-base font-heading font-semibold text-[#173F32]">{title}</h3>
      {description && <p className="mt-1 text-sm text-[#5D6B63] max-w-md mx-auto">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={clsx("animate-pulse rounded-lg bg-[#E3EAE4]", className)} />;
}

// ==================== PAGE HEADER ====================

export function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-heading font-bold text-[#173F32] tracking-tight">
          {title}
        </h1>
        {subtitle && <p className="mt-1 text-sm text-[#5D6B63]">{subtitle}</p>}
      </div>
      {action && <div className="shrink-0 flex items-center gap-2">{action}</div>}
    </div>
  );
}

// ==================== FILE UPLOAD ====================

export interface UploadedFileMeta {
  fileName: string;
  fileUrl: string;
  mimeType: string;
  fileSize: number;
}

export function FileUpload({
  label,
  kind = "food_photo",
  accept = "image/jpeg,image/png,image/webp",
  value,
  onUploaded,
  hint,
  required,
}: {
  label: string;
  kind?: "food_photo" | "pickup_photo" | "delivery_photo" | "verification_doc" | "incident_photo";
  accept?: string;
  value?: string;
  onUploaded: (meta: UploadedFileMeta) => void;
  hint?: string;
  required?: boolean;
}) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const id = useId();

  const handleChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("kind", kind);
      const res = await fetch("/api/uploads", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Upload failed");
      onUploaded(data.file);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-[#17231D] mb-1.5">
        {label}
        {required && <span className="text-[#B8423A] ml-0.5">*</span>}
      </label>
      <div className="flex items-center gap-3 flex-wrap">
        <label
          htmlFor={id}
          className="inline-flex items-center gap-2 rounded-lg border border-dashed border-[#216A4A]/50 bg-[#F6F4EC] hover:bg-[#E3F1E7] px-4 py-2.5 text-sm font-medium text-[#173F32] cursor-pointer transition-colors"
        >
          {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
          {uploading ? "Uploading..." : value ? "Replace file" : "Choose file"}
        </label>
        <input
          id={id}
          type="file"
          accept={accept}
          onChange={handleChange}
          className="sr-only"
        />
        {value && (
          <div className="flex items-center gap-2 text-xs text-[#216A4A] font-medium">
            {/\.(jpg|jpeg|png|webp)$/i.test(value) ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={value}
                alt="Uploaded preview"
                className="w-10 h-10 rounded-md object-cover border border-[#DCE4DD]"
              />
            ) : (
              <CheckCircle2 className="w-4 h-4" />
            )}
            <span>Uploaded</span>
          </div>
        )}
      </div>
      {error && <p className="mt-1 text-xs text-[#B8423A]">{error}</p>}
      {!error && hint && <p className="mt-1 text-xs text-[#5D6B63]">{hint}</p>}
    </div>
  );
}
