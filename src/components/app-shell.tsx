"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import clsx from "clsx";
import {
  Bell,
  Globe,
  LogOut,
  Menu,
  X,
  AlertTriangle,
  Check,
  ShieldAlert,
} from "lucide-react";
import { BrandLogo } from "./brand";
import { useApp } from "./providers";
import { DemoTag, StatusBadge } from "./ui";

export interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
}

interface NotificationItem {
  id: string;
  title: string;
  message: string;
  linkUrl: string | null;
  isRead: boolean;
  createdAt: string;
}

export function AppShell({
  role,
  navItems,
  bottomNavItems,
  children,
}: {
  role: "supplier" | "ngo" | "volunteer" | "admin";
  navItems: NavItem[];
  bottomNavItems?: NavItem[];
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, organisation, authLoading, lang, setLang, t, logout } = useApp();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifs, setNotifs] = useState<NotificationItem[]>([]);
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace(`/auth?next=${encodeURIComponent(pathname)}`);
      return;
    }
    if (!user.onboarded) {
      router.replace("/onboarding");
      return;
    }
    if (user.role !== role) {
      router.replace(`/${user.role || "onboarding"}`);
    }
  }, [authLoading, user, role, pathname, router]);

  useEffect(() => {
    if (!user) return;
    const loadNotifs = async () => {
      try {
        const res = await fetch("/api/notifications", { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          setNotifs(data.notifications || []);
          setUnread(data.unreadCount || 0);
        }
      } catch {
        // ignore
      }
    };
    loadNotifs();
    const interval = setInterval(loadNotifs, 30000);
    return () => clearInterval(interval);
  }, [user]);

  const markAllRead = async () => {
    await fetch("/api/notifications", { method: "PATCH", body: JSON.stringify({}) });
    setNotifs((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnread(0);
  };

  const handleLogout = async () => {
    await logout();
    router.push("/");
  };

  if (authLoading || !user || user.role !== role) {
    return (
      <div className="min-h-screen bg-[#F6F4EC] flex items-center justify-center">
        <div className="text-center">
          <div className="w-10 h-10 border-3 border-[#216A4A] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="mt-3 text-sm text-[#5D6B63]">{t.common.loading}</p>
        </div>
      </div>
    );
  }

  const verificationStatus =
    role === "supplier" || role === "ngo"
      ? organisation?.verificationStatus || user.verificationStatus
      : user.verificationStatus;

  const isUnverified = role !== "admin" && verificationStatus !== "approved";

  const renderNavLinks = (onClick?: () => void) => (
    <nav className="space-y-1" aria-label="Dashboard navigation">
      {navItems.map((item) => {
        const active =
          item.href === `/${role}`
            ? pathname === `/${role}`
            : pathname.startsWith(item.href);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onClick}
            className={clsx(
              "flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors",
              active
                ? "bg-[#216A4A] text-white"
                : "text-white/80 hover:bg-white/10 hover:text-white"
            )}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </span>
            {item.badge !== undefined && item.badge > 0 && (
              <span className="px-1.5 py-0.5 text-[11px] font-semibold rounded-full bg-[#FCEFD7] text-[#6F4B12]">
                {item.badge}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen bg-[#F6F4EC] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-[#173F32] text-white">
        <div className="px-5 py-5 border-b border-white/10">
          <BrandLogo
            href="/"
            label={t.brand}
            sublabel={t.roles[role]}
            inverted
          />
        </div>
        <div className="flex-1 overflow-y-auto px-3 py-4">{renderNavLinks()}</div>
        <div className="p-4 border-t border-white/10 space-y-3">
          <div className="text-xs text-white/75">
            <p className="font-semibold text-white truncate">
              {organisation?.name || user.fullName || user.phone}
            </p>
            <p className="truncate mt-0.5">{user.phone}</p>
            <div className="mt-2 flex items-center gap-1.5 flex-wrap">
              <StatusBadge status={verificationStatus} />
              {user.isDemo && <DemoTag />}
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-white/80 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            {t.nav.signOut}
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#17231D]/50"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-[#173F32] text-white flex flex-col h-full shadow-2xl">
            <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
              <BrandLogo href="/" label={t.brand} sublabel={t.roles[role]} inverted />
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close menu"
                className="p-1.5 rounded-lg text-white/80 hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-3 py-4">
              {renderNavLinks(() => setDrawerOpen(false))}
            </div>
            <div className="p-4 border-t border-white/10">
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-white/80 hover:bg-white/10"
              >
                <LogOut className="w-4 h-4" />
                {t.nav.signOut}
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur border-b border-[#DCE4DD] px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 rounded-lg text-[#173F32] hover:bg-[#F6F4EC]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="truncate">
              <p className="text-sm font-semibold text-[#173F32] truncate">
                {organisation?.name || user.fullName || t.roles[role]}
              </p>
              <p className="text-xs text-[#5D6B63] hidden sm:block">
                {organisation?.city || user.city || "India"} · Asia/Kolkata (IST)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Language Toggle */}
            <button
              type="button"
              onClick={() => setLang(lang === "en" ? "hi" : "en")}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DCE4DD] bg-[#F6F4EC] hover:bg-[#E3F1E7] text-xs font-semibold text-[#173F32] transition-colors cursor-pointer"
              aria-label="Switch language"
            >
              <Globe className="w-3.5 h-3.5" />
              {lang === "en" ? "हिन्दी" : "English"}
            </button>

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                aria-label="Notifications"
                className="relative p-2 rounded-lg border border-[#DCE4DD] bg-white hover:bg-[#F6F4EC] text-[#173F32] cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {unread > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#B8423A] text-white text-[10px] font-bold flex items-center justify-center">
                    {unread > 9 ? "9+" : unread}
                  </span>
                )}
              </button>
              {notifOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setNotifOpen(false)}
                  />
                  <div className="absolute right-0 mt-2 w-80 max-w-[90vw] bg-white rounded-xl border border-[#DCE4DD] shadow-xl z-50 overflow-hidden">
                    <div className="px-4 py-3 border-b border-[#DCE4DD] flex items-center justify-between">
                      <span className="text-sm font-semibold text-[#173F32]">Notifications</span>
                      {unread > 0 && (
                        <button
                          type="button"
                          onClick={markAllRead}
                          className="text-xs text-[#216A4A] hover:underline inline-flex items-center gap-1"
                        >
                          <Check className="w-3 h-3" /> Mark all read
                        </button>
                      )}
                    </div>
                    <div className="max-h-80 overflow-y-auto divide-y divide-[#DCE4DD]">
                      {notifs.length === 0 ? (
                        <p className="p-6 text-center text-xs text-[#5D6B63]">
                          No notifications yet.
                        </p>
                      ) : (
                        notifs.map((n) => (
                          <Link
                            key={n.id}
                            href={n.linkUrl || "#"}
                            onClick={() => setNotifOpen(false)}
                            className={clsx(
                              "block px-4 py-3 hover:bg-[#F6F4EC] transition-colors",
                              !n.isRead && "bg-[#E3F1E7]/45"
                            )}
                          >
                            <p className="text-xs font-semibold text-[#173F32]">{n.title}</p>
                            <p className="text-xs text-[#5D6B63] mt-0.5 leading-relaxed">
                              {n.message}
                            </p>
                          </Link>
                        ))
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        {/* Demo & Verification Banners */}
        {user.isDemo && (
          <div className="bg-[#FCEFD7] border-b border-[#6F4B12]/15 px-4 sm:px-6 py-2 text-xs text-[#6F4B12] flex items-center gap-2">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>{t.common.demoBanner}</span>
          </div>
        )}
        {isUnverified && (
          <div className="bg-[#FBE9E7] border-b border-[#B8423A]/20 px-4 sm:px-6 py-2.5 text-xs sm:text-sm text-[#7A231E] flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>
                <strong>Account {verificationStatus.replaceAll("_", " ")}:</strong>{" "}
                Operational actions (listing, claiming, or accepting pickups) are restricted until an administrator verifies your profile.
              </span>
            </div>
            {(role === "supplier" || role === "ngo") && (
              <Link
                href={`/${role}/profile`}
                className="font-semibold underline whitespace-nowrap"
              >
                Upload Documents
              </Link>
            )}
          </div>
        )}

        <main className={clsx("flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto", bottomNavItems && "pb-24 lg:pb-8")}>
          {children}
        </main>
      </div>

      {/* Optional Mobile Bottom Nav (Volunteer mobile-first) */}
      {bottomNavItems && (
        <nav
          aria-label="Mobile quick navigation"
          className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-[#DCE4DD] grid grid-cols-4 px-1 py-1.5"
        >
          {bottomNavItems.map((item) => {
            const active =
              item.href === `/${role}`
                ? pathname === `/${role}`
                : pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={clsx(
                  "flex flex-col items-center justify-center py-1.5 rounded-lg text-[11px] font-medium gap-0.5",
                  active ? "text-[#216A4A] bg-[#E3F1E7]/70" : "text-[#5D6B63]"
                )}
              >
                <Icon className="w-5 h-5" />
                <span className="truncate max-w-[72px]">{item.label}</span>
              </Link>
            );
          })}
        </nav>
      )}
    </div>
  );
}
