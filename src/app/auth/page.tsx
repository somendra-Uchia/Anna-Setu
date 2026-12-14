"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Globe,
  KeyRound,
  Phone,
  ShieldCheck,
  AlertTriangle,
  Building2,
  HeartHandshake,
  Truck,
  Shield,
} from "lucide-react";
import { BrandLogo } from "@/components/brand";
import { Button, Card, Input } from "@/components/ui";
import { useApp } from "@/components/providers";

const DEMO_ACCOUNTS = [
  { label: "Supplier (Verified)", sub: "Shubha Mangala Hall", phone: "9000000002", icon: Building2 },
  { label: "NGO (Verified)", sub: "Asha Kiran Kitchen", phone: "9000000003", icon: HeartHandshake },
  { label: "NGO #2 (Verified)", sub: "Karuna Shelter Home", phone: "9000000008", icon: HeartHandshake },
  { label: "Volunteer (Verified)", sub: "Arjun Gowda", phone: "9000000004", icon: Truck },
  { label: "Admin / Inspector", sub: "Meera Nair", phone: "9000000001", icon: Shield },
  { label: "Supplier (Pending)", sub: "Royal Orchid Banquet", phone: "9000000007", icon: Building2 },
];

function AuthContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { t, lang, setLang, user, setAuthData, toast } = useApp();

  const [step, setStep] = useState<"phone" | "otp">("phone");
  const [phone, setPhone] = useState("");
  const [normalizedPhone, setNormalizedPhone] = useState("");
  const [code, setCode] = useState("");
  const [devOtp, setDevOtp] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const intendedRole = searchParams.get("role");
  const nextPath = searchParams.get("next");

  useEffect(() => {
    if (user) {
      if (!user.onboarded) {
        router.replace(intendedRole ? `/onboarding?role=${intendedRole}` : "/onboarding");
      } else if (user.role) {
        router.replace(nextPath || `/${user.role}`);
      }
    }
  }, [user, router, intendedRole, nextPath]);

  const requestOtp = async (phoneOverride?: string) => {
    const target = phoneOverride ?? phone;
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/request-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: target }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to send OTP");
      setNormalizedPhone(data.phone);
      setDevOtp(data.devOtp || null);
      if (data.devOtp) setCode(data.devOtp);
      setStep("otp");
      toast(data.isMock ? "Development Mock OTP generated." : "OTP sent to your phone.", "info");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not request OTP");
    } finally {
      setLoading(false);
    }
  };

  const verifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: normalizedPhone || phone, code }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "OTP verification failed");
      setAuthData(data.user, data.organisation || null);
      toast("Signed in successfully.", "success");
      if (!data.user.onboarded) {
        router.push(intendedRole ? `/onboarding?role=${intendedRole}` : "/onboarding");
      } else {
        router.push(nextPath || `/${data.user.role}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Verification failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F4EC] flex flex-col">
      <header className="px-4 sm:px-6 h-16 flex items-center justify-between max-w-6xl w-full mx-auto">
        <BrandLogo label={t.brand} />
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setLang(lang === "en" ? "hi" : "en")}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DCE4DD] bg-white text-xs font-semibold text-[#173F32] cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5" />
            {lang === "en" ? "हिन्दी" : "EN"}
          </button>
          <Link href="/" className="text-sm font-medium text-[#5D6B63] hover:text-[#173F32] inline-flex items-center gap-1">
            <ArrowLeft className="w-4 h-4" /> Home
          </Link>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* OTP Card */}
          <Card className="p-6 sm:p-8 lg:col-span-7">
            <div className="w-11 h-11 rounded-xl bg-[#E3F1E7] text-[#173F32] flex items-center justify-center mb-4">
              {step === "phone" ? <Phone className="w-5 h-5" /> : <KeyRound className="w-5 h-5" />}
            </div>
            <h1 className="text-2xl font-heading font-bold text-[#173F32]">{t.auth.title}</h1>
            <p className="mt-1.5 text-sm text-[#5D6B63]">{t.auth.subtitle}</p>

            <div className="mt-4 rounded-lg bg-[#FCEFD7] border border-[#6F4B12]/20 p-3 text-xs text-[#6F4B12] flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{t.auth.mockNotice}</span>
            </div>

            {error && (
              <div className="mt-4 rounded-lg bg-[#FBE9E7] border border-[#B8423A]/25 p-3 text-sm text-[#7A231E]">
                {error}
              </div>
            )}

            {step === "phone" ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  requestOtp();
                }}
                className="mt-6 space-y-4"
              >
                <div>
                  <label htmlFor="phone-input" className="block text-sm font-medium text-[#17231D] mb-1.5">
                    {t.auth.phoneLabel} <span className="text-[#B8423A]">*</span>
                  </label>
                  <div className="flex">
                    <span className="inline-flex items-center px-3.5 rounded-l-lg border border-r-0 border-[#DCE4DD] bg-[#F6F4EC] text-sm font-medium text-[#5D6B63]">
                      +91
                    </span>
                    <input
                      id="phone-input"
                      type="tel"
                      inputMode="numeric"
                      required
                      placeholder={t.auth.phonePlaceholder}
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="flex-1 rounded-r-lg border border-[#DCE4DD] bg-white px-3.5 py-2.5 text-sm text-[#17231D] min-h-[44px] focus:border-[#216A4A]"
                    />
                  </div>
                  <p className="mt-1 text-xs text-[#5D6B63]">
                    New numbers automatically proceed to role-based onboarding.
                  </p>
                </div>
                <Button type="submit" size="lg" className="w-full" loading={loading}>
                  {t.auth.sendOtp}
                </Button>
              </form>
            ) : (
              <form onSubmit={verifyOtp} className="mt-6 space-y-4">
                <p className="text-xs text-[#5D6B63]">
                  Code issued for <strong className="text-[#173F32] font-mono">{normalizedPhone}</strong>
                </p>
                {devOtp && (
                  <div className="rounded-xl bg-[#E3F1E7] border border-[#2E8058]/30 p-3.5 flex items-center justify-between">
                    <span className="text-xs font-medium text-[#173F32]">
                      [DEV MOCK OTP] Auto-filled:
                    </span>
                    <span className="font-mono font-bold text-lg tracking-widest text-[#173F32]">
                      {devOtp}
                    </span>
                  </div>
                )}
                <Input
                  label={t.auth.otpLabel}
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  className="font-mono text-lg tracking-[0.35em] text-center"
                />
                <Button type="submit" size="lg" className="w-full" loading={loading}>
                  {t.auth.verifyOtp}
                </Button>
                <div className="flex items-center justify-between text-xs pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setStep("phone");
                      setCode("");
                      setDevOtp(null);
                      setError(null);
                    }}
                    className="text-[#5D6B63] hover:text-[#173F32] underline cursor-pointer"
                  >
                    {t.auth.changePhone}
                  </button>
                  <button
                    type="button"
                    onClick={() => requestOtp(normalizedPhone)}
                    className="text-[#216A4A] font-medium hover:underline cursor-pointer"
                  >
                    Resend OTP
                  </button>
                </div>
              </form>
            )}

            <div className="mt-6 pt-4 border-t border-[#DCE4DD] flex items-center gap-2 text-xs text-[#5D6B63]">
              <ShieldCheck className="w-4 h-4 text-[#216A4A] shrink-0" />
              <span>Rate-limited OTP · HttpOnly encrypted-hash sessions · RBAC enforced server-side.</span>
            </div>
          </Card>

          {/* Demo Accounts Helper */}
          <Card className="p-5 lg:col-span-5 bg-white">
            <h2 className="text-sm font-heading font-bold text-[#173F32] uppercase tracking-wide">
              {t.auth.demoAccounts}
            </h2>
            <p className="text-xs text-[#5D6B63] mt-1">
              Click any seeded demo account to request a mock OTP and test the full workflow.
            </p>
            <div className="mt-4 space-y-2">
              {DEMO_ACCOUNTS.map((acc) => {
                const Icon = acc.icon;
                return (
                  <button
                    key={acc.phone}
                    type="button"
                    disabled={loading}
                    onClick={() => {
                      setPhone(acc.phone);
                      requestOtp(acc.phone);
                    }}
                    className="w-full text-left flex items-center justify-between gap-3 rounded-lg border border-[#DCE4DD] hover:border-[#216A4A] hover:bg-[#E3F1E7]/40 px-3 py-2.5 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-[#F6F4EC] text-[#173F32] flex items-center justify-center shrink-0">
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#173F32] truncate">{acc.label}</p>
                        <p className="text-[11px] text-[#5D6B63] truncate">{acc.sub}</p>
                      </div>
                    </div>
                    <span className="font-mono text-[11px] text-[#5D6B63] shrink-0">
                      +91 {acc.phone}
                    </span>
                  </button>
                );
              })}
            </div>
          </Card>
        </div>
      </main>
    </div>
  );
}

export default function AuthPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F6F4EC]" />}>
      <AuthContent />
    </Suspense>
  );
}
