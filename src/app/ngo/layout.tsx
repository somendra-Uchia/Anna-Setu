"use client";

import {
  LayoutDashboard,
  Search,
  Map as MapIcon,
  PackageCheck,
  Truck,
  Sliders,
  History,
  MapPin,
  Building2,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { useApp } from "@/components/providers";

export default function NgoLayout({ children }: { children: React.ReactNode }) {
  const { t } = useApp();
  const nav = [
    { href: "/ngo", label: t.ngoNav.overview, icon: LayoutDashboard },
    { href: "/ngo/discover", label: t.ngoNav.discover, icon: Search },
    { href: "/ngo/map", label: t.ngoNav.map, icon: MapIcon },
    { href: "/ngo/allocations", label: t.ngoNav.allocations, icon: PackageCheck },
    { href: "/ngo/incoming", label: t.ngoNav.incoming, icon: Truck },
    { href: "/ngo/capacity", label: t.ngoNav.capacity, icon: Sliders },
    { href: "/ngo/history", label: t.ngoNav.history, icon: History },
    { href: "/ngo/locations", label: t.ngoNav.locations, icon: MapPin },
    { href: "/ngo/profile", label: t.ngoNav.profile, icon: Building2 },
  ];

  return (
    <AppShell role="ngo" navItems={nav}>
      {children}
    </AppShell>
  );
}
