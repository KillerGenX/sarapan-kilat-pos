"use client";

import React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Clock, PackageCheck, Wallet, Lock, LogOut, Zap } from "lucide-react";
import { RequireAuth, useAuth } from "@/lib/auth/session";
import { cn } from "@/lib/utils";

const POS_TABS = [
  { href: "/pos/shift", label: "Shift", icon: Clock },
  { href: "/pos/titipan", label: "Titipan", icon: PackageCheck },
  { href: "/pos/kas-keluar", label: "Kas Keluar", icon: Wallet },
  { href: "/pos/tutup-shift", label: "Tutup Shift", icon: Lock },
];

function PosShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();

  function handleLogout() {
    logout();
    router.replace("/login");
  }

  return (
    <div className="min-h-screen bg-brand-canvas flex flex-col">
      {/* Compact Sticky Top Bar */}
      <header className="sticky top-0 z-30 bg-brand-navy text-white shadow-sm">
        <div className="h-1 bg-brand-red" />
        <div className="max-w-lg mx-auto px-4 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
              <Zap className="w-4 h-4 text-white fill-white" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold leading-tight truncate">
                {user?.branch_name ?? "POS Cabang"}
              </p>
              <p className="text-[11px] text-slate-300 leading-tight truncate">
                {user?.full_name}
              </p>
            </div>
          </div>

          <button
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 hover:bg-white/20 px-3 py-1.5 text-xs font-semibold transition shrink-0"
            aria-label="Keluar"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Keluar</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-lg mx-auto px-4 pt-4 pb-24">{children}</main>

      {/* Fixed Bottom Navigation (Mobile-First >= 48px Touch Targets) */}
      <nav className="fixed bottom-0 left-0 right-0 z-30 bg-white border-t border-slate-200 shadow-nav safe-pb">
        <div className="max-w-lg mx-auto grid grid-cols-4 h-16">
          {POS_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = pathname === tab.href;
            return (
              <Link
                key={tab.href}
                href={tab.href}
                className={cn(
                  "flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition",
                  active ? "text-brand-royal" : "text-slate-500 hover:text-slate-800"
                )}
              >
                <span
                  className={cn(
                    "px-3 py-1 rounded-full transition",
                    active ? "bg-blue-50" : "bg-transparent"
                  )}
                >
                  <Icon className="w-5 h-5" />
                </span>
                <span>{tab.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

export default function PosLayout({ children }: { children: React.ReactNode }) {
  return (
    <RequireAuth allowedRoles={["staff", "owner"]}>
      <PosShell>{children}</PosShell>
    </RequireAuth>
  );
}
