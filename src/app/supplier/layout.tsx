"use client";

import {
  LayoutDashboard,
  PlusCircle,
  CalendarClock,
  Package,
  Truck,
  History,
  MapPin,
  Building2,
  BarChart3,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { useApp } from "@/components/providers";

export default function SupplierLayout({ children }: { children: React.ReactNode }) {
  const { t } = useApp();
  const nav = [
    { href: "/supplier", label: t.supplierNav.overview, icon: LayoutDashboard },
    { href: "/supplier/create", label: t.supplierNav.create, icon: PlusCircle },
    { href: "/supplier/pre-event", label: t.supplierNav.preEvent, icon: CalendarClock },
    { href: "/supplier/listings", label: t.supplierNav.listings, icon: Package },
    { href: "/supplier/pickups", label: t.supplierNav.pickups, icon: Truck },
    { href: "/supplier/history", label: t.supplierNav.history, icon: History },
    { href: "/supplier/locations", label: t.supplierNav.locations, icon: MapPin },
    { href: "/supplier/profile", label: t.supplierNav.profile, icon: Building2 },
    { href: "/supplier/impact", label: t.supplierNav.impact, icon: BarChart3 },
  ];

  return (
    <AppShell role="supplier" navItems={nav}>
      {children}
    </AppShell>
  );
}
