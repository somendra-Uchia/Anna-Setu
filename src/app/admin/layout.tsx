"use client";

import {
  LayoutDashboard,
  Building2,
  HeartHandshake,
  Users,
  Package,
  ShieldCheck,
  PackageCheck,
  Truck,
  AlertTriangle,
  ScrollText,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { useApp } from "@/components/providers";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { t } = useApp();
  const nav = [
    { href: "/admin", label: t.adminNav.overview, icon: LayoutDashboard },
    { href: "/admin/suppliers", label: t.adminNav.suppliers, icon: Building2 },
    { href: "/admin/ngos", label: t.adminNav.ngos, icon: HeartHandshake },
    { href: "/admin/volunteers", label: t.adminNav.volunteers, icon: Users },
    { href: "/admin/listings", label: t.adminNav.listings, icon: Package },
    { href: "/admin/safety", label: t.adminNav.safety, icon: ShieldCheck },
    { href: "/admin/allocations", label: t.adminNav.allocations, icon: PackageCheck },
    { href: "/admin/deliveries", label: t.adminNav.deliveries, icon: Truck },
    { href: "/admin/disputes", label: t.adminNav.disputes, icon: AlertTriangle },
    { href: "/admin/audit", label: t.adminNav.audit, icon: ScrollText },
  ];

  return (
    <AppShell role="admin" navItems={nav}>
      {children}
    </AppShell>
  );
}
