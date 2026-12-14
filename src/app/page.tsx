"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Globe,
  Info,
  MapPin,
  Menu,
  QrCode,
  ShieldCheck,
  Thermometer,
  Truck,
  UtensilsCrossed,
  AlertTriangle,
  X,
} from "lucide-react";
import { BrandLogo } from "@/components/brand";
import { Button, Card, DemoTag } from "@/components/ui";
import { useApp } from "@/components/providers";

interface ImpactPayload {
  real: {
    confirmedPortions: number;
    completedDeliveries: number;
    estimatedWeightKg: number;
    estimatedCo2eKg: number;
    verifiedSuppliers: number;
    verifiedNgos: number;
    totalBatchesListed: number;
    rejectedBatches: number;
  };
  demo: {
    confirmedPortions: number;
    completedDeliveries: number;
    estimatedWeightKg: number;
    estimatedCo2eKg: number;
    verifiedSuppliers: number;
    verifiedNgos: number;
    totalBatchesListed: number;
    rejectedBatches: number;
  };
  hasRealDeliveries: boolean;
  methodology: {
    kgPerPortion: number;
    co2ePerKgFood: number;
    note: string;
  };
}

export default function LandingPage() {
  const { t, lang, setLang, user } = useApp();
  const [impact, setImpact] = useState<ImpactPayload | null>(null);
  const [showDemoImpact, setShowDemoImpact] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);

  const NAV_LINKS = [
    { href: "#how-it-works", label: t.nav.howItWorks },
    { href: "#for-suppliers", label: t.nav.forSuppliers },
    { href: "#for-ngos", label: t.nav.forNgos },
    { href: "#food-safety", label: t.nav.foodSafety },
    { href: "/trace", label: t.nav.trace },
  ];

  useEffect(() => {
    fetch("/api/impact", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: ImpactPayload | null) => {
        if (d) {
          setImpact(d);
          setShowDemoImpact(!d.hasRealDeliveries);
        }
      })
      .catch(() => {});
  }, []);

  const dashboardHref = user?.onboarded && user.role ? `/${user.role}` : "/onboarding";
  const activeMetrics = impact ? (showDemoImpact ? impact.demo : impact.real) : null;

  return (
    <div className="min-h-screen bg-[#F6F4EC] text-[#17231D] flex flex-col">
      {/* Accessibility skip link */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-[60] focus:px-4 focus:py-2 focus:rounded-lg focus:bg-[#173F32] focus:text-white focus:text-sm focus:font-semibold"
      >
        {t.a11y.skipToContent}
      </a>

      {/* Top Navigation */}
      <header className="sticky top-0 z-40 bg-[#F6F4EC]/95 backdrop-blur border-b border-[#DCE4DD]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          <BrandLogo label={t.brand} />

          <nav
            aria-label="Primary"
            className="hidden lg:flex items-center gap-6 text-sm font-medium text-[#5D6B63]"
          >
            {NAV_LINKS.map((l) => (
              <Link key={l.href} href={l.href} className="hover:text-[#173F32] transition-colors">
                {l.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setLang(lang === "en" ? "hi" : "en")}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DCE4DD] bg-white hover:bg-[#E3F1E7] text-xs font-semibold text-[#173F32] transition-colors cursor-pointer"
              aria-label="Toggle language between English and Hindi"
            >
              <Globe className="w-3.5 h-3.5" />
              {lang === "en" ? "हिन्दी" : "EN"}
            </button>
            <Link href={user ? dashboardHref : "/auth"} className="hidden sm:block">
              <Button size="sm">{user ? t.nav.dashboard : t.nav.signIn}</Button>
            </Link>
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label={menuOpen ? t.a11y.closeMenu : t.a11y.openMenu}
              aria-expanded={menuOpen}
              className="lg:hidden p-2 rounded-lg border border-[#DCE4DD] bg-white text-[#173F32] hover:bg-[#E3F1E7] cursor-pointer"
            >
              {menuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Mobile navigation drawer */}
        {menuOpen && (
          <div className="lg:hidden border-t border-[#DCE4DD] bg-white px-4 py-3 space-y-1">
            {NAV_LINKS.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                onClick={() => setMenuOpen(false)}
                className="block px-3 py-2.5 rounded-lg text-sm font-medium text-[#173F32] hover:bg-[#E3F1E7]"
              >
                {l.label}
              </Link>
            ))}
            <div className="pt-2 sm:hidden">
              <Link href={user ? dashboardHref : "/auth"} onClick={() => setMenuOpen(false)}>
                <Button size="md" className="w-full">
                  {user ? t.nav.dashboard : t.nav.signIn}
                </Button>
              </Link>
            </div>
          </div>
        )}
      </header>

      <main id="main-content" className="flex-1">
        {/* HERO */}
        <section className="relative overflow-hidden bg-[#F6F4EC]">
          {/* Decorative depth layers — subtle, brand-aligned, non-interactive */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0">
            {/* Soft mint wash behind the text column */}
            <div className="absolute inset-y-0 left-0 w-full lg:w-[58%] bg-[radial-gradient(ellipse_85%_75%_at_18%_42%,rgba(227,241,231,0.98)_0%,rgba(227,241,231,0.55)_35%,rgba(246,244,236,0)_78%)]" />

            {/* Primary glow — gives the headline area depth */}
            <div className="absolute -top-16 left-[2%] h-[340px] w-[340px] rounded-full bg-[#2E8058]/[0.09] blur-3xl sm:h-[420px] sm:w-[420px]" />

            {/* Secondary warm glow — balances the composition toward the image */}
            <div className="absolute bottom-0 right-[8%] h-[260px] w-[260px] rounded-full bg-[#DCE4DD]/70 blur-3xl sm:h-[340px] sm:w-[340px]" />

            {/* Subtle dot texture, masked so it fades around the text and disappears toward edges */}
            <div
              className="absolute inset-0 opacity-[0.40] [background-image:radial-gradient(#173F32_0.8px,transparent_0.8px)] [background-size:24px_24px]"
              style={{
                maskImage:
                  "radial-gradient(ellipse 62% 68% at 22% 46%, black 0%, transparent 100%)",
                WebkitMaskImage:
                  "radial-gradient(ellipse 62% 68% at 22% 46%, black 0%, transparent 100%)",
              }}
            />

            {/* Decorative "bridge / connection" arcs echoing the AnnaSetu logo motif */}
            <svg
              className="absolute -left-16 top-6 h-[340px] w-[340px] text-[#216A4A]/[0.07] sm:h-[460px] sm:w-[460px] lg:-left-8 lg:top-8"
              viewBox="0 0 420 420"
              fill="none"
            >
              <circle cx="210" cy="210" r="190" stroke="currentColor" strokeWidth="1" />
              <circle cx="210" cy="210" r="145" stroke="currentColor" strokeWidth="1" />
              <circle cx="210" cy="210" r="100" stroke="currentColor" strokeWidth="1" />
              <circle cx="210" cy="210" r="58" stroke="currentColor" strokeWidth="1" />
              <path
                d="M20 270C95 175 155 138 210 138C265 138 325 175 400 270"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
              <path
                d="M45 315C112 228 162 196 210 196C258 196 308 228 375 315"
                stroke="currentColor"
                strokeWidth="1"
                strokeLinecap="round"
              />
              {/* Small location markers suggesting pickup/drop points */}
              <circle cx="95" cy="206" r="4" fill="currentColor" className="text-[#2E8058]/20" />
              <circle cx="210" cy="138" r="4" fill="currentColor" className="text-[#2E8058]/20" />
              <circle cx="325" cy="206" r="4" fill="currentColor" className="text-[#2E8058]/20" />
              <path d="M95 206L210 138L325 206" stroke="currentColor" strokeWidth="1" strokeDasharray="5 6" className="text-[#216A4A]/[0.12]" />
            </svg>

            {/* Soft horizontal fade at the bottom so hero blends into the next white section */}
            <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#F6F4EC] to-transparent" />
          </div>

          <div className="relative z-[1] max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 lg:py-24">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
              <div className="relative isolate lg:col-span-6 space-y-6">
                {/* Localised highlight behind the headline block for extra depth */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -inset-x-6 -top-6 -bottom-2 -z-10 rounded-[2rem] bg-[radial-gradient(ellipse_80%_70%_at_30%_40%,rgba(255,255,255,0.72)_0%,rgba(255,255,255,0.28)_45%,rgba(255,255,255,0)_100%)] blur-[2px]"
                />
                <span className="inline-flex items-center gap-2 rounded-full border border-[#2E8058]/25 bg-[#E3F1E7] px-3.5 py-1 text-xs font-semibold text-[#173F32]">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#216A4A]" />
                  {t.hero.badge}
                </span>

                <h1 className="text-4xl sm:text-5xl lg:text-[3.35rem] font-heading font-extrabold text-[#173F32] leading-[1.08] tracking-tight">
                  {t.hero.title}
                </h1>

                <p className="text-base sm:text-lg text-[#5D6B63] leading-relaxed max-w-xl">
                  {t.hero.subtitle}
                </p>

                <div className="flex flex-col sm:flex-row gap-3 pt-1">
                  <Link href="/auth?role=supplier">
                    <Button size="lg" className="w-full sm:w-auto">
                      {t.hero.primaryCta}
                      <ArrowRight className="w-4 h-4" />
                    </Button>
                  </Link>
                  <Link href="/auth?role=ngo">
                    <Button size="lg" variant="outline" className="w-full sm:w-auto">
                      {t.hero.secondaryCta}
                    </Button>
                  </Link>
                </div>

                <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-sm text-[#5D6B63]">
                  <Link
                    href="/auth?role=volunteer"
                    className="font-medium text-[#216A4A] hover:text-[#173F32] underline underline-offset-4"
                  >
                    {t.hero.volunteerLink}
                  </Link>
                  <span className="inline-flex items-center gap-1.5 text-xs">
                    <CheckCircle2 className="w-4 h-4 text-[#2E8058]" />
                    {t.hero.safetyNote}
                  </span>
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="relative rounded-2xl overflow-hidden border border-[#DCE4DD] shadow-[0_20px_50px_rgba(23,63,50,0.12)] bg-white">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/images/hero-rescue.jpg"
                    alt="Kitchen coordinator sealing freshly prepared unserved Indian food into insulated thermal containers"
                    className="w-full h-[340px] sm:h-[440px] object-cover"
                  />
                  <div className="p-4 sm:p-5 bg-white border-t border-[#DCE4DD] grid grid-cols-3 gap-3 text-center">
                    <div>
                      <p className="text-xs font-semibold text-[#216A4A]">Unserved Only</p>
                      <p className="text-[11px] text-[#5D6B63] mt-0.5">Returned plates rejected</p>
                    </div>
                    <div className="border-x border-[#DCE4DD] px-2">
                      <p className="text-xs font-semibold text-[#216A4A]">Server-Verified</p>
                      <p className="text-[11px] text-[#5D6B63] mt-0.5">Safe-Till & temp logs</p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-[#216A4A]">Batch Traceable</p>
                      <p className="text-[11px] text-[#5D6B63] mt-0.5">Kitchen to receipt</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* HOW IT WORKS */}
        <section id="how-it-works" className="py-16 sm:py-20 bg-white border-y border-[#DCE4DD]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <p className="text-xs font-bold uppercase tracking-widest text-[#216A4A]">
                {t.howItWorks.eyebrow}
              </p>
              <h2 className="mt-2 text-3xl sm:text-4xl font-heading font-bold text-[#173F32]">
                {t.howItWorks.title}
              </h2>
              <p className="mt-3 text-base text-[#5D6B63]">{t.howItWorks.subtitle}</p>
            </div>

            <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {[
                { num: "01", icon: UtensilsCrossed, title: t.howItWorks.step1Title, desc: t.howItWorks.step1Desc },
                { num: "02", icon: MapPin, title: t.howItWorks.step2Title, desc: t.howItWorks.step2Desc },
                { num: "03", icon: Truck, title: t.howItWorks.step3Title, desc: t.howItWorks.step3Desc },
                { num: "04", icon: ClipboardCheck, title: t.howItWorks.step4Title, desc: t.howItWorks.step4Desc },
              ].map((s) => {
                const Icon = s.icon;
                return (
                  <Card key={s.num} className="p-6 bg-[#F6F4EC]/55 hover:bg-white transition-colors">
                    <div className="flex items-center justify-between mb-4">
                      <div className="w-10 h-10 rounded-lg bg-[#E3F1E7] text-[#173F32] flex items-center justify-center">
                        <Icon className="w-5 h-5" />
                      </div>
                      <span className="font-mono text-xs font-bold text-[#2E8058]">{s.num}</span>
                    </div>
                    <h3 className="text-base font-heading font-bold text-[#173F32]">{s.title}</h3>
                    <p className="mt-2 text-sm text-[#5D6B63] leading-relaxed">{s.desc}</p>
                  </Card>
                );
              })}
            </div>
          </div>
        </section>

        {/* AUDIENCE PANELS — Option A (Suppliers) & Option B (NGOs), both image-backed */}
        <section className="py-16 sm:py-20">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl mb-9">
              <p className="text-xs font-bold uppercase tracking-widest text-[#216A4A]">
                {t.rolesSection.sectionEyebrow}
              </p>
              <h2 className="mt-2 text-3xl sm:text-4xl font-heading font-bold text-[#173F32]">
                {t.rolesSection.sectionTitle}
              </h2>
              <p className="mt-3 text-base text-[#5D6B63] leading-relaxed">
                {t.rolesSection.sectionSubtitle}
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* OPTION A — Suppliers */}
              <article
                id="for-suppliers"
                className="relative flex h-full flex-col overflow-hidden bg-[#102C24] rounded-2xl border border-[#DCE4DD] shadow-[0_10px_30px_rgba(23,63,50,0.10)] scroll-mt-24"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/images/supplier-banquet.jpg"
                  alt=""
                  aria-hidden="true"
                  loading="lazy"
                  className="aspect-[16/9] w-full object-cover"
                />
                <div className="p-6 sm:p-8 text-white">
                  <span className="inline-flex items-center gap-2 rounded-full border border-[#8FD1A9]/45 bg-[#8FD1A9]/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#D6F0DE]">
                    {t.rolesSection.supplierEyebrow}
                  </span>
                  <h3 className="mt-3.5 text-2xl sm:text-[1.7rem] font-heading font-bold leading-snug">
                    {t.rolesSection.supplierTitle}
                  </h3>
                  <p className="mt-2.5 text-sm text-white/85 leading-relaxed max-w-lg">
                    {t.rolesSection.supplierDesc}
                  </p>
                  <ul className="mt-5 space-y-2.5 text-sm text-white max-w-lg">
                    {t.rolesSection.supplierPoints.map((item) => (
                      <li key={item} className="flex items-start gap-2.5">
                        <CheckCircle2 className="w-4 h-4 text-[#8FD1A9] mt-0.5 shrink-0" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3">
                    <Link href="/auth?role=supplier">
                      <Button size="lg" variant="onDark">
                        {t.rolesSection.supplierCta} <ArrowRight className="w-4 h-4" />
                      </Button>
                    </Link>
                    <Link
                      href="#how-it-works"
                      className="text-sm font-semibold text-[#D6F0DE] underline underline-offset-4 hover:text-white"
                    >
                      {t.nav.howItWorks}
                    </Link>
                  </div>
                </div>
              </article>

              {/* OPTION B — NGOs & Receivers */}
              <article
                id="for-ngos"
                className="relative flex h-full flex-col overflow-hidden bg-[#102C24] rounded-2xl border border-[#DCE4DD] shadow-[0_10px_30px_rgba(23,63,50,0.10)] scroll-mt-24"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="https://commons.wikimedia.org/wiki/Special:FilePath/Ramadan_Food_Distribution_By_Needy_Foundation_04.jpg?width=1200"
                  alt="Volunteers distributing food to people in the community"
                  onError={(e) => {
                    e.currentTarget.onerror = null;
                    e.currentTarget.src = "/images/ngo-community-kitchen.jpg";
                  }}
                  loading="lazy"
                  className="aspect-[16/9] w-full object-cover"
                />
                <div className="p-6 sm:p-8 text-white">
                  <span className="inline-flex items-center gap-2 rounded-full border border-[#8FD1A9]/45 bg-[#8FD1A9]/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#D6F0DE]">
                    {t.rolesSection.ngoEyebrow}
                  </span>
                  <h3 className="mt-3.5 text-2xl sm:text-[1.7rem] font-heading font-bold leading-snug">
                    {t.rolesSection.ngoTitle}
                  </h3>
                  <p className="mt-2.5 text-sm text-white/85 leading-relaxed max-w-lg">
                    {t.rolesSection.ngoDesc}
                  </p>
                  <ul className="mt-5 space-y-2.5 text-sm text-white max-w-lg">
                    {t.rolesSection.ngoPoints.map((item) => (
                      <li key={item} className="flex items-start gap-2.5">
                        <CheckCircle2 className="w-4 h-4 text-[#8FD1A9] mt-0.5 shrink-0" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3">
                    <Link href="/auth?role=ngo">
                      <Button size="lg" variant="mintOnDark">
                        {t.rolesSection.ngoCta} <ArrowRight className="w-4 h-4" />
                      </Button>
                    </Link>
                    <Link
                      href="#food-safety"
                      className="text-sm font-semibold text-[#D6F0DE] underline underline-offset-4 hover:text-white"
                    >
                      {t.nav.foodSafety}
                    </Link>
                  </div>
                </div>
                <a
                  href="https://commons.wikimedia.org/wiki/File:Ramadan_Food_Distribution_By_Needy_Foundation_04.jpg"
                  target="_blank"
                  rel="noreferrer"
                  className="px-6 pb-4 text-[11px] text-white/60 underline sm:px-8"
                >
              
                </a>
              </article>
            </div>
          </div>
        </section>

        {/* FOOD SAFETY & TRUST */}
        <section id="food-safety" className="py-16 sm:py-20 bg-[#173F32] text-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-5">
              <div className="rounded-2xl overflow-hidden border border-white/15 shadow-xl">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/images/food-safety-check.jpg"
                  alt="Food safety coordinator checking temperature of hot curry with a digital probe thermometer"
                  className="w-full h-[320px] sm:h-[380px] object-cover"
                />
              </div>
            </div>
            <div className="lg:col-span-7 space-y-5">
              <p className="text-xs font-bold uppercase tracking-widest text-[#8FD1A9]">
                {t.safetySection.eyebrow}
              </p>
              <h2 className="text-3xl sm:text-4xl font-heading font-bold text-white leading-tight">
                {t.safetySection.title}
              </h2>
              <p className="text-sm sm:text-base text-white/85 leading-relaxed">
                {t.safetySection.intro}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                {[
                  { icon: ShieldCheck, title: t.safetySection.f1Title, desc: t.safetySection.f1Desc },
                  { icon: Thermometer, title: t.safetySection.f2Title, desc: t.safetySection.f2Desc },
                  { icon: CalendarClock, title: t.safetySection.f3Title, desc: t.safetySection.f3Desc },
                  { icon: QrCode, title: t.safetySection.f4Title, desc: t.safetySection.f4Desc },
                ].map((f) => {
                  const Icon = f.icon;
                  return (
                    <div
                      key={f.title}
                      className="rounded-xl bg-white/10 border border-white/20 p-4 hover:bg-white/15 transition-colors"
                    >
                      <Icon className="w-5 h-5 text-[#8FD1A9] mb-2" />
                      <h3 className="text-sm font-semibold text-white">{f.title}</h3>
                      <p className="text-xs text-white/80 mt-1 leading-relaxed">{f.desc}</p>
                    </div>
                  );
                })}
              </div>

              <div className="rounded-xl bg-[#FCEFD7] border border-[#FCEFD7]/40 p-3.5 text-xs sm:text-sm text-[#3D2A08] flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  <strong className="font-bold">Important: </strong>
                  {t.safetySection.disclaimer}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* VERIFIED IMPACT (NO FABRICATED STATS) */}
        <section id="impact" className="py-16 sm:py-20">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-[#216A4A]">
                  {t.impactSection.eyebrow}
                </p>
                <h2 className="mt-2 text-3xl sm:text-4xl font-heading font-bold text-[#173F32]">
                  {t.impactSection.title}
                </h2>
                <p className="mt-2 text-sm text-[#5D6B63] max-w-2xl leading-relaxed">
                  {t.impactSection.intro}
                </p>
              </div>

              <div
                role="tablist"
                aria-label="Impact data source"
                className="inline-flex rounded-lg border border-[#DCE4DD] bg-white p-1 self-start"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={!showDemoImpact}
                  onClick={() => setShowDemoImpact(false)}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    !showDemoImpact ? "bg-[#173F32] text-white" : "text-[#5D6B63] hover:text-[#173F32]"
                  }`}
                >
                  {t.impactSection.liveTab}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={showDemoImpact}
                  onClick={() => setShowDemoImpact(true)}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    showDemoImpact ? "bg-[#6F4B12] text-white" : "text-[#5D6B63] hover:text-[#173F32]"
                  }`}
                >
                  {t.impactSection.demoTab}
                </button>
              </div>
            </div>

            {showDemoImpact && (
              <div className="mb-5 rounded-xl bg-[#FCEFD7] border border-[#6F4B12]/25 px-4 py-3 text-xs sm:text-sm text-[#6F4B12] flex items-center gap-2">
                <DemoTag />
                <span>{t.common.demoBanner}</span>
              </div>
            )}

            {!showDemoImpact && (activeMetrics?.completedDeliveries ?? 0) === 0 && (
              <div className="mb-5 rounded-xl bg-[#E8F0EF] border border-[#1B5254]/20 px-4 py-3 text-xs sm:text-sm text-[#1B5254] flex items-start gap-2">
                <Info className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{t.impactSection.emptyLive}</span>
              </div>
            )}

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                { label: "Confirmed Portions", value: activeMetrics?.confirmedPortions ?? 0, sub: "NGO receipt verified" },
                { label: "Completed Deliveries", value: activeMetrics?.completedDeliveries ?? 0, sub: "With photo evidence" },
                { label: "Verified Organisations", value: (activeMetrics?.verifiedSuppliers ?? 0) + (activeMetrics?.verifiedNgos ?? 0), sub: `${activeMetrics?.verifiedSuppliers ?? 0} suppliers · ${activeMetrics?.verifiedNgos ?? 0} NGOs` },
                { label: "Est. Food Rescued", value: `${activeMetrics?.estimatedWeightKg ?? 0} kg`, sub: `~${activeMetrics?.estimatedCo2eKg ?? 0} kg CO₂e (est.)` },
              ].map((m) => (
                <Card key={m.label} className="p-5">
                  <p className="text-xs font-medium text-[#5D6B63] uppercase tracking-wide">{m.label}</p>
                  <p className="mt-2 text-3xl font-heading font-bold text-[#173F32] tabular-nums">{m.value}</p>
                  <p className="mt-1 text-xs text-[#5D6B63]">{m.sub}</p>
                </Card>
              ))}
            </div>

            <p className="mt-4 text-xs text-[#5D6B63] leading-relaxed">
              {t.impactSection.methodology}
            </p>

            {/* Sample Traceability Link */}
            <div className="mt-8 rounded-xl bg-white border border-[#DCE4DD] p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-lg bg-[#E3F1E7] text-[#173F32] flex items-center justify-center shrink-0">
                  <QrCode className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-[#173F32]">
                    {t.impactSection.traceTitle}
                  </h3>
                  <p className="text-xs text-[#5D6B63] mt-1 leading-relaxed">
                    {t.impactSection.traceDesc}{" "}
                    <Link
                      href="/trace"
                      className="font-medium text-[#216A4A] underline underline-offset-2"
                    >
                      {t.nav.trace}
                    </Link>
                  </p>
                </div>
              </div>
              <Link href="/trace/BTH-BLR-DEMO-00" className="shrink-0">
                <Button variant="outline" size="sm">
                  {t.impactSection.traceCta} <ArrowRight className="w-3.5 h-3.5" />
                </Button>
              </Link>
            </div>
          </div>
        </section>

        {/* ROADMAP TRANSPARENCY (NO FAKE PHASE 2 UI) */}
        <section className="py-12 bg-white border-y border-[#DCE4DD]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="max-w-2xl">
              <p className="text-xs font-bold uppercase tracking-widest text-[#5D6B63]">
                Phased Roadmap
              </p>
              <h3 className="mt-1 text-xl font-heading font-bold text-[#173F32]">
                Channel A (Free Donation) is live in Phase 1.
              </h3>
              <p className="mt-1.5 text-sm text-[#5D6B63]">
                Channel B (discounted surplus marketplace, UPI, cross-subsidy ledger) and Phase 3 (WhatsApp Business, voice/missed-call, offline-first volunteer mode) are intentionally deferred pending dedicated legal, operational, and food-safety review.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="px-3 py-1 rounded-full text-xs font-semibold bg-[#E3F1E7] text-[#173F32]">
                Phase 1 Active
              </span>
              <span className="px-3 py-1 rounded-full text-xs font-medium bg-[#F6F4EC] text-[#5D6B63] border border-[#DCE4DD]">
                Phase 2 Planned
              </span>
            </div>
          </div>
        </section>

        {/* FINAL CTA */}
        <section className="py-16 sm:py-20">
          <div className="relative isolate max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="relative overflow-hidden rounded-2xl border border-[#DCE4DD] bg-[#173F32] px-6 py-12 sm:px-12 sm:py-14 text-center shadow-[0_14px_40px_rgba(23,63,50,0.16)]">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 opacity-[0.16] bg-[radial-gradient(circle_at_18%_22%,#8FD1A9_0,transparent_42%),radial-gradient(circle_at_82%_78%,#8FD1A9_0,transparent_45%)]"
              />
              <div className="relative">
                <h2 className="text-3xl sm:text-4xl font-heading font-bold text-white leading-tight">
                  {t.finalCta.title}
                </h2>
                <p className="mt-3 text-base text-white/85 max-w-2xl mx-auto">
                  {t.finalCta.subtitle}
                </p>
                <div className="mt-8 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3">
                  <Link href="/auth?role=supplier">
                    <Button size="lg" variant="onDark" className="w-full sm:w-auto">
                      {t.finalCta.supplier}
                    </Button>
                  </Link>
                  <Link href="/auth?role=ngo">
                    <Button size="lg" variant="outlineOnDark" className="w-full sm:w-auto">
                      {t.finalCta.ngo}
                    </Button>
                  </Link>
                  <Link href="/auth?role=volunteer">
                    <Button size="lg" variant="mintOnDark" className="w-full sm:w-auto">
                      {t.finalCta.volunteer}
                    </Button>
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* FOOTER */}
      <footer className="bg-[#173F32] text-white/80 py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-8 pb-8 border-b border-white/10">
            <div className="md:col-span-2 space-y-3">
              <BrandLogo label={t.brand} sublabel={t.tagline} inverted />
              <p className="text-xs text-white/70 max-w-md leading-relaxed">
                A donation-first surplus food rescue, allocation, and logistics platform built for India. Food safety, dignity, and verified traceability come first.
              </p>
            </div>
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-white mb-3">Platform</h4>
              <ul className="space-y-2 text-sm">
                <li><Link href="/info/about" className="hover:text-white">About</Link></li>
                <li><Link href="/info/how-it-works" className="hover:text-white">How it works</Link></li>
                <li><Link href="/info/food-safety" className="hover:text-white">Food safety</Link></li>
                <li><Link href="/trace" className="hover:text-white">Trace a batch</Link></li>
              </ul>
            </div>
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-white mb-3">Support & Legal</h4>
              <ul className="space-y-2 text-sm">
                <li><Link href="/info/help" className="hover:text-white">Help</Link></li>
                <li><Link href="/info/contact" className="hover:text-white">Contact</Link></li>
                <li><Link href="/info/privacy" className="hover:text-white">Privacy</Link></li>
                <li><Link href="/info/terms" className="hover:text-white">Terms</Link></li>
              </ul>
            </div>
          </div>
          <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-white/60">
            <p>© 2026 AnnaSetu. All timestamps stored in UTC and shown in IST (Asia/Kolkata).</p>
            <p>Phase 1 MVP · Donation-First Channel</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
