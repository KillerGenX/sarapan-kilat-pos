"use client";

import React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Clock,
  MessageCircle,
  Wallet,
  Database,
  LogOut,
  Zap,
} from "lucide-react";
import { RequireAuth, useAuth } from "@/lib/auth/session";
import { cn } from "@/lib/utils";

const ADMIN_NAV = [
  { href: "/admin/dashboard", label: "Dashboard BI", short: "BI", icon: LayoutDashboard },
  { href: "/admin/shifts", label: "Monitor Shift", short: "Shift", icon: Clock },
  { href: "/admin/slip", label: "Slip & WA", short: "Slip WA", icon: MessageCircle },
  { href: "/admin/pengeluaran", label: "Pengeluaran", short: "Biaya", icon: Wallet },
  { href: "/admin/master", label: "Master Data", short: "Master", icon: Database },
];

function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();

  function handleLogout() {
    logout();
    router.replace("/login");
  }

  return (
    <div className="min-h-screen bg-brand-canvas flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-brand-navy text-white z-30">
        <div className="h-1 bg-brand-red" />
        <div className="px-5 py-5 flex items-center gap-3 border-b border-white/10">
          <div className="w-10 h-10 rounded-xl bg-brand-royal flex items-center justify-center shrink-0">
            <Zap className="w-5 h-5 text-white fill-white" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-extrabold leading-tight truncate">Sarapan Kilat</p>
            <p className="text-[11px] text-slate-300 leading-tight truncate">Owner &amp; BI Panel</p>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1">
          {ADMIN_NAV.map((item) => {
            const Icon = item.icon;
            const active = pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition",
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
            className="w-full h-10 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold flex items-center justify-center gap-2 transition"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Keluar</span>
          </button>
        </div>
      </aside>

      {/* Mobile Top Bar */}
      <header className="lg:hidden sticky top-0 z-30 bg-brand-navy text-white shadow-sm">
        <div className="h-1 bg-brand-red" />
        <div className="px-4 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-brand-royal flex items-center justify-center shrink-0">
              <Zap className="w-4 h-4 text-white fill-white" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold leading-tight truncate">Sarapan Kilat BI</p>
              <p className="text-[11px] text-slate-300 leading-tight truncate">
                {user?.full_name}
              </p>
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-semibold"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Keluar</span>
          </button>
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
                  "flex flex-col items-center justify-center gap-1 text-[10px] font-semibold transition",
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
