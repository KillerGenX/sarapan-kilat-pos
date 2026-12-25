"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Clock,
  MessageCircle,
  Wallet,
  Database,
  Activity,
  LogOut,
  Loader2,
} from "lucide-react";
import { RequireAuth, useAuth } from "@/lib/auth/session";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { cn } from "@/lib/utils";

const ADMIN_NAV = [
  { href: "/admin/dashboard", label: "Dashboard BI", short: "BI", icon: LayoutDashboard },
  { href: "/admin/shifts", label: "Monitor Shift", short: "Shift", icon: Clock },
  { href: "/admin/slip", label: "Slip & WA", short: "Slip WA", icon: MessageCircle },
  { href: "/admin/pengeluaran", label: "Pengeluaran", short: "Biaya", icon: Wallet },
  { href: "/admin/master", label: "Master Data", short: "Master", icon: Database },
];

const SIDEBAR_NAV = [
  ...ADMIN_NAV,
  { href: "/admin/aktivitas", label: "Aktivitas & Log", short: "Log", icon: Activity },
];

function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();
  const [loggingOut, setLoggingOut] = useState(false);

  function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    logout();
    router.replace("/login");
  }

  return (
    <div className="min-h-screen bg-brand-canvas flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-brand-navy text-white z-30">
        <div className="h-1 bg-brand-red" />
        <div className="px-5 py-5 border-b border-white/10">
          <BrandLogo variant="compact" title="Sarapan Kilat" subtitle="Panel Owner & BI" />
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1">
          {SIDEBAR_NAV.map((item) => {
            const Icon = item.icon;
            const active = pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition active:scale-[0.98]",
                  active
                    ? "bg-brand-royal text-white shadow-sm"
                    : "text-slate-300 hover:bg-white/10 hover:text-white"
                )}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-3">
          <div className="px-2">
            <p className="text-xs font-bold text-white truncate">{user?.full_name}</p>
            <p className="text-[11px] text-slate-400 truncate">@{user?.username} • Owner</p>
          </div>
          <button
            onClick={handleLogout}
            disabled={loggingOut}
            className="w-full h-10 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold flex items-center justify-center gap-2 transition active:scale-[0.98] disabled:opacity-60"
          >
            {loggingOut ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <LogOut className="w-3.5 h-3.5" />
            )}
            <span>{loggingOut ? "Keluar..." : "Keluar"}</span>
          </button>
          <p className="text-[10px] text-center text-slate-400">
            Built by{" "}
            <a
              href="https://linkedin.com/company/finako-ai"
              target="_blank"
              rel="noopener noreferrer"
              className="text-slate-200 hover:text-brand-yellow font-semibold underline-offset-2 hover:underline transition"
            >
              Finako
            </a>
          </p>
        </div>
      </aside>

      {/* Mobile Top Bar */}
      <header className="lg:hidden sticky top-0 z-30 bg-brand-navy text-white shadow-sm">
        <div className="h-1 bg-brand-red" />
        <div className="px-4 h-14 flex items-center justify-between gap-2">
          <BrandLogo
            variant="compact"
            size="sm"
            title="Sarapan Kilat"
            subtitle="Panel Owner & BI"
          />
          <div className="flex items-center gap-1.5 shrink-0">
            <Link
              href="/admin/aktivitas"
              aria-label="Aktivitas & Log"
              title="Aktivitas & Log"
              className={cn(
                "inline-flex items-center justify-center w-8 h-8 rounded-lg transition active:scale-[0.98]",
                pathname.startsWith("/admin/aktivitas")
                  ? "bg-brand-royal text-white"
                  : "bg-white/10 hover:bg-white/20 text-white"
              )}
            >
              <Activity className="w-4 h-4" />
            </Link>
            <button
              onClick={handleLogout}
              disabled={loggingOut}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 hover:bg-white/20 px-3 py-1.5 text-xs font-semibold shrink-0 transition active:scale-[0.98] disabled:opacity-60"
            >
              {loggingOut ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <LogOut className="w-3.5 h-3.5" />
              )}
              <span>{loggingOut ? "Keluar..." : "Keluar"}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Content */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <main className="flex-1 w-full max-w-[1380px] mx-auto px-4 lg:px-7 pt-5 pb-24 lg:pb-10">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white border-t border-slate-200 shadow-nav safe-pb">
        <div className="grid grid-cols-5 h-16">
          {ADMIN_NAV.map((item) => {
            const Icon = item.icon;
            const active = pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex flex-col items-center justify-center gap-1 text-[10px] font-semibold transition active:scale-[0.98]",
                  active ? "text-brand-royal" : "text-slate-500"
                )}
              >
                <span className={cn("px-2.5 py-1 rounded-full", active && "bg-blue-50")}>
                  <Icon className="w-4 h-4" />
                </span>
                <span>{item.short}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <RequireAuth allowedRoles={["owner"]}>
      <AdminShell>{children}</AdminShell>
    </RequireAuth>
  );
}
