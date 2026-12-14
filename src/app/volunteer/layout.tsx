"use client";

import { ClipboardList, Compass, CheckCircle2, UserCircle } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { useApp } from "@/components/providers";

export default function VolunteerLayout({ children }: { children: React.ReactNode }) {
  const { t } = useApp();
  const nav = [
    { href: "/volunteer", label: t.volunteerNav.overview, icon: ClipboardList },
    { href: "/volunteer/open", label: t.volunteerNav.open, icon: Compass },
    { href: "/volunteer/history", label: t.volunteerNav.history, icon: CheckCircle2 },
    { href: "/volunteer/profile", label: t.volunteerNav.profile, icon: UserCircle },
  ];

  return (
    <AppShell role="volunteer" navItems={nav} bottomNavItems={nav}>
      {children}
    </AppShell>
  );
}
