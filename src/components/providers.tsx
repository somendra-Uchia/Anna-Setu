"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { Dictionary, getDictionary, Lang } from "@/lib/i18n";
import { CheckCircle2, AlertTriangle, XCircle, Info, X } from "lucide-react";

export interface ClientUser {
  id: string;
  phone: string;
  fullName: string | null;
  email: string | null;
  role: "supplier" | "ngo" | "volunteer" | "admin" | null;
  preferredLanguage: Lang;
  onboarded: boolean;
  verificationStatus: "pending" | "under_review" | "approved" | "rejected" | "suspended";
  isAvailable: boolean;
  vehicleType: string | null;
  vehicleNumber: string | null;
  city: string | null;
  isDemo: boolean;
}

export interface ClientOrg {
  id: string;
  role: "supplier" | "ngo";
  name: string;
  orgType: string;
  registrationNumber: string | null;
  fssaiLicense: string | null;
  contactName: string;
  contactPhone: string;
  contactEmail: string | null;
  city: string;
  state: string;
  description: string | null;
  verificationStatus: "pending" | "under_review" | "approved" | "rejected" | "suspended";
  verificationNotes: string | null;
  isDemo: boolean;
}

type ToastType = "success" | "error" | "warning" | "info";
interface Toast {
  id: string;
  type: ToastType;
  message: string;
}

interface AppContextValue {
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: Dictionary;
  user: ClientUser | null;
  organisation: ClientOrg | null;
  authLoading: boolean;
  refreshAuth: () => Promise<void>;
  setAuthData: (user: ClientUser | null, org: ClientOrg | null) => void;
  logout: () => Promise<void>;
  toast: (message: string, type?: ToastType) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProviders({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>("en");
  const [user, setUser] = useState<ClientUser | null>(null);
  const [organisation, setOrganisation] = useState<ClientOrg | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [toasts, setToasts] = useState<Toast[]>([]);

  const refreshAuth = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setUser(data.user || null);
        setOrganisation(data.organisation || null);
        if (data.user?.preferredLanguage) {
          setLangState(data.user.preferredLanguage);
        }
      }
    } catch {
      // ignore network error on initial probe
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    const saved = typeof window !== "undefined" ? localStorage.getItem("annasetu_lang") : null;
    if (saved === "en" || saved === "hi") setLangState(saved);
    refreshAuth();
  }, [refreshAuth]);

  const setLang = useCallback(
    (next: Lang) => {
      setLangState(next);
      if (typeof window !== "undefined") {
        localStorage.setItem("annasetu_lang", next);
      }
      if (user) {
        fetch("/api/auth/me", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ preferredLanguage: next }),
        }).catch(() => {});
      }
    },
    [user]
  );

  const setAuthData = useCallback((u: ClientUser | null, o: ClientOrg | null) => {
    setUser(u);
    setOrganisation(o);
    if (u?.preferredLanguage) setLangState(u.preferredLanguage);
  }, []);

  const logout = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setOrganisation(null);
  }, []);

  const toast = useCallback((message: string, type: ToastType = "info") => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  return (
    <AppContext.Provider
      value={{
        lang,
        setLang,
        t: getDictionary(lang),
        user,
        organisation,
        authLoading,
        refreshAuth,
        setAuthData,
        logout,
        toast,
      }}
    >
      {children}
      {/* Toast region */}
      <div
        aria-live="polite"
        aria-atomic="true"
        className="fixed bottom-5 right-5 z-[100] flex flex-col gap-2 max-w-sm w-[calc(100vw-2.5rem)] pointer-events-none"
      >
        {toasts.map((item) => {
          const styles = {
            success: "bg-[#E3F1E7] border-[#2E8058]/30 text-[#173F32]",
            error: "bg-[#FBE9E7] border-[#B8423A]/30 text-[#7A231E]",
            warning: "bg-[#FCEFD7] border-[#6F4B12]/30 text-[#6F4B12]",
            info: "bg-[#E8F0EF] border-[#1B5254]/30 text-[#173F32]",
          }[item.type];
          const Icon = {
            success: CheckCircle2,
            error: XCircle,
            warning: AlertTriangle,
            info: Info,
          }[item.type];
          return (
            <div
              key={item.id}
              role="status"
              className={`pointer-events-auto flex items-start gap-2.5 rounded-xl border px-4 py-3 shadow-lg text-sm font-medium transition-all ${styles}`}
            >
              <Icon className="w-4 h-4 mt-0.5 shrink-0" />
              <span className="flex-1 leading-snug">{item.message}</span>
              <button
                type="button"
                onClick={() => dismissToast(item.id)}
                aria-label="Dismiss notification"
                className="opacity-70 hover:opacity-100 p-0.5 rounded"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProviders");
  return ctx;
}
