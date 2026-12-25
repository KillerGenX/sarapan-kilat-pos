"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  Banknote,
  Building2,
  CalendarDays,
  CheckCircle2,
  Clock,
  CreditCard,
  Loader2,
  LogOut,
  Megaphone,
  PackageCheck,
  PackageOpen,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { PosCardSkeleton, RefreshingBar } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/ToastProvider";
import { lookupConsignorPortal } from "@/lib/services/consignors";
import { trackEvent } from "@/lib/services/tracker";
import {
  formatDateID,
  formatNumber,
  formatPercent,
  formatRupiah,
} from "@/lib/domain/pricing";
import { cn, getErrorMessage, getTodayISO } from "@/lib/utils";
import type {
  EntryPaymentMethod,
  PortalAnnouncement,
  PortalConsignorEntry,
  PortalConsignorProfile,
} from "@/types/database";

const STORAGE_KEY = "sk_portal_saved_v1";

type PeriodKey = "today" | "7d" | "month" | "all";

interface PeriodOption {
  key: PeriodKey;
  label: string;
}

const PERIOD_OPTIONS: PeriodOption[] = [
  { key: "today", label: "Hari Ini" },
  { key: "7d", label: "7 Hari" },
  { key: "month", label: "Bulan Ini" },
  { key: "all", label: "Semua" },
];

interface SavedCredentials {
  phone: string;
  codeDigits: string;
}

interface BranchGroup {
  branchId: string;
  branchName: string;
  entries: PortalConsignorEntry[];
  finalEntries: PortalConsignorEntry[];
  openEntries: PortalConsignorEntry[];
  totalPayout: number;
  totalQtyIn: number;
  totalQtySold: number;
  uniformPayment: EntryPaymentMethod | null;
}

interface DateGroup {
  shiftDate: string;
  branches: BranchGroup[];
}

function sanitizeCodeDigits(raw: string): string {
  return raw.replace(/\D/g, "").slice(0, 4);
}

function toLocalISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getDateRangeForPeriod(period: PeriodKey): {
  startDate?: string;
  endDate?: string;
} {
  const todayISO = getTodayISO();
  if (period === "today") {
    return { startDate: todayISO, endDate: todayISO };
  }
  if (period === "7d") {
    const [y, m, d] = todayISO.split("-").map(Number);
    const start = new Date(y, m - 1, d);
    start.setDate(start.getDate() - 6);
    return { startDate: toLocalISO(start), endDate: todayISO };
  }
  if (period === "month") {
    return { startDate: `${todayISO.slice(0, 7)}-01`, endDate: todayISO };
  }
  return {};
}

function readSavedCredentials(): SavedCredentials | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedCredentials>;
    if (typeof parsed.phone === "string" && typeof parsed.codeDigits === "string") {
      return {
        phone: parsed.phone,
        codeDigits: sanitizeCodeDigits(parsed.codeDigits),
      };
    }
    return null;
  } catch {
    return null;
  }
}

function writeSavedCredentials(creds: SavedCredentials | null): void {
  if (typeof window === "undefined") return;
  try {
    if (!creds) {
      window.localStorage.removeItem(STORAGE_KEY);
    } else {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(creds));
    }
  } catch {
    // Ignore storage quota/privacy errors gracefully
  }
}

function getPaymentBadge(method: EntryPaymentMethod): {
  label: string;
  className: string;
  icon: "cash" | "transfer" | "pending";
} {
  if (method === "cash_pos") {
    return {
      label: "Tunai",
      className: "bg-emerald-50 text-emerald-700 border-emerald-200",
      icon: "cash",
    };
  }
  if (method === "transfer") {
    return {
      label: "Transfer",
      className: "bg-blue-50 text-blue-700 border-blue-200",
      icon: "transfer",
    };
  }
  return {
    label: "Pending",
    className: "bg-amber-50 text-amber-800 border-amber-200",
    icon: "pending",
  };
}

function PaymentIcon({ type }: { type: "cash" | "transfer" | "pending" }) {
  if (type === "cash") return <Banknote className="w-3 h-3" />;
  if (type === "transfer") return <CreditCard className="w-3 h-3" />;
  return <Clock className="w-3 h-3" />;
}

function PortalHeader() {
  return (
    <header className="sticky top-0 z-30 bg-brand-navy shadow-md">
      <div className="h-1 bg-brand-red w-full" />
      <div className="max-w-3xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
        <BrandLogo
          variant="compact"
          size="sm"
          title="Sarapan Kilat"
          subtitle="Portal Cek Penitip"
        />
        <Link
          href="/login"
          className="bg-white/10 hover:bg-white/20 px-3 py-1.5 rounded-lg text-xs font-semibold text-white transition whitespace-nowrap shrink-0 active:scale-95"
        >
          Login Staf
        </Link>
      </div>
    </header>
  );
}

function PortalFooter() {
  return (
    <footer className="py-5 text-center text-[11px] text-slate-500 border-t border-slate-200 bg-white/70">
      Sarapan Kilat Pekanbaru • Built by{" "}
      <a
        href="https://linkedin.com/company/finako-ai"
        target="_blank"
        rel="noopener noreferrer"
        className="text-brand-navy hover:text-brand-royal font-semibold underline-offset-2 hover:underline transition"
      >
        Finako
      </a>
    </footer>
  );
}

function ConsignorPortalInner() {
  const searchParams = useSearchParams();
  const { showToast } = useToast();

  const [phone, setPhone] = useState("");
  const [codeDigits, setCodeDigits] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [hydrated, setHydrated] = useState(false);

  const [profile, setProfile] = useState<PortalConsignorProfile | null>(null);
  const [entries, setEntries] = useState<PortalConsignorEntry[]>([]);
  const [announcements, setAnnouncements] = useState<PortalAnnouncement[]>([]);
  const [activeCreds, setActiveCreds] = useState<SavedCredentials | null>(null);

  const [period, setPeriod] = useState<PeriodKey>("all");
  const [submitting, setSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    const urlCode = sanitizeCodeDigits(searchParams.get("code") ?? "");
    const saved = readSavedCredentials();

    if (saved) {
      setPhone(saved.phone);
      setCodeDigits(urlCode || saved.codeDigits);
      setRememberMe(true);
    } else if (urlCode) {
      setCodeDigits(urlCode);
    }
    setHydrated(true);
  }, [searchParams]);

  const executeLookup = useCallback(
    async (
      creds: SavedCredentials,
      targetPeriod: PeriodKey,
      mode: "submit" | "refresh"
    ) => {
      if (mode === "submit") {
        setSubmitting(true);
        setErrorMsg("");
      } else {
        setRefreshing(true);
      }

      try {
        const range = getDateRangeForPeriod(targetPeriod);
        const res = await lookupConsignorPortal({
          phone: creds.phone,
          codeDigits: creds.codeDigits,
          startDate: range.startDate,
          endDate: range.endDate,
        });

        if (!res.ok) {
          if (mode === "submit") {
            setErrorMsg(res.message);
            trackEvent("portal_lookup_failed", {
              category: "security",
              metadata: { code: res.code },
            });
          } else {
            showToast(res.message, "error");
          }
          return;
        }

        setProfile(res.consignor);
        setEntries(res.entries ?? []);
        setAnnouncements(res.announcements ?? []);
        setActiveCreds(creds);
        setPeriod(targetPeriod);

        if (mode === "submit") {
          if (rememberMe) {
            writeSavedCredentials(creds);
          } else {
            writeSavedCredentials(null);
          }
          trackEvent("portal_lookup", {
            category: "usage",
            metadata: { found: true, entries_count: (res.entries ?? []).length },
          });
        }
      } catch (err) {
        const message = getErrorMessage(err);
        if (mode === "submit") {
          setErrorMsg(message);
        } else {
          showToast(message, "error");
        }
      } finally {
        if (mode === "submit") {
          setSubmitting(false);
        } else {
          setRefreshing(false);
        }
      }
    },
    [rememberMe, showToast]
  );

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleanedPhone = phone.trim();
    const cleanedCode = sanitizeCodeDigits(codeDigits);

    if (cleanedPhone.replace(/\D/g, "").length < 8) {
      setErrorMsg("Masukkan nomor WhatsApp yang valid (minimal 8 digit).");
      return;
    }
    if (cleanedCode.length !== 4) {
      setErrorMsg("Masukkan tepat 4 angka kode unik Anda (setelah SK-).");
      return;
    }

    void executeLookup(
      { phone: cleanedPhone, codeDigits: cleanedCode },
      "all",
      "submit"
    );
  }

  function handleCodeChange(e: React.ChangeEvent<HTMLInputElement>) {
    setCodeDigits(sanitizeCodeDigits(e.target.value));
  }

  function handleCodePaste(e: React.ClipboardEvent<HTMLInputElement>) {
    e.preventDefault();
    const pasted = e.clipboardData.getData("text");
    setCodeDigits(sanitizeCodeDigits(pasted));
  }

  function handlePeriodChange(nextPeriod: PeriodKey) {
    if (!activeCreds || refreshing || nextPeriod === period) return;
    void executeLookup(activeCreds, nextPeriod, "refresh");
  }

  function handleRefresh() {
    if (!activeCreds || refreshing) return;
    void executeLookup(activeCreds, period, "refresh");
  }

  function handleSwitchAccount() {
    setProfile(null);
    setEntries([]);
    setAnnouncements([]);
    setActiveCreds(null);
    setErrorMsg("");
    setPeriod("all");
    writeSavedCredentials(null);
    setPhone("");
    setCodeDigits("");
  }

  // Strictly separate open vs closed entries
  const { openEntries, summary, dateGroups } = useMemo(() => {
    const open: PortalConsignorEntry[] = [];
    const final: PortalConsignorEntry[] = [];

    for (const entry of entries) {
      if (entry.is_final) {
        final.push(entry);
      } else {
        open.push(entry);
      }
    }

    // KPI summary computed ONLY from finalEntries (closed shifts)
    let totalIn = 0;
    let totalSold = 0;
    let totalReturned = 0;
    let totalPayout = 0;
    let payoutCash = 0;
    let payoutTransfer = 0;
    let payoutPending = 0;

    for (const entry of final) {
      const subtotal = entry.qty_sold * entry.cost_price;
      totalIn += entry.qty_in;
      totalSold += entry.qty_sold;
      totalReturned += entry.qty_returned;
      totalPayout += subtotal;

      if (entry.payment_method === "cash_pos") {
        payoutCash += subtotal;
      } else if (entry.payment_method === "transfer") {
        payoutTransfer += subtotal;
      } else {
        payoutPending += subtotal;
      }
    }

    const sellThroughRate = totalIn > 0 ? totalSold / totalIn : 0;

    // Group ALL entries by shift_date DESC, then branch_name ASC
    const byDate = new Map<string, Map<string, PortalConsignorEntry[]>>();
    for (const entry of entries) {
      let branchMap = byDate.get(entry.shift_date);
      if (!branchMap) {
        branchMap = new Map<string, PortalConsignorEntry[]>();
        byDate.set(entry.shift_date, branchMap);
      }
      const list = branchMap.get(entry.branch_name) ?? [];
      list.push(entry);
      branchMap.set(entry.branch_name, list);
    }

    const grouped: DateGroup[] = Array.from(byDate.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([shiftDate, branchMap]) => {
        const branches: BranchGroup[] = Array.from(branchMap.entries())
          .sort((a, b) => a[0].localeCompare(b[0]))
          .map(([branchName, branchEntries]) => {
            const finalItems = branchEntries.filter((e) => e.is_final);
            const openItems = branchEntries.filter((e) => !e.is_final);
            const bTotalPayout = finalItems.reduce(
              (acc, e) => acc + e.qty_sold * e.cost_price,
              0
            );
            const bTotalIn = branchEntries.reduce((acc, e) => acc + e.qty_in, 0);
            const bTotalSold = finalItems.reduce((acc, e) => acc + e.qty_sold, 0);
            const paymentSet = new Set(finalItems.map((e) => e.payment_method));
            const uniformPayment =
              finalItems.length > 0 && paymentSet.size === 1
                ? finalItems[0].payment_method
                : null;

            return {
              branchId: branchEntries[0]?.branch_id ?? branchName,
              branchName,
              entries: branchEntries,
              finalEntries: finalItems,
              openEntries: openItems,
              totalPayout: bTotalPayout,
              totalQtyIn: bTotalIn,
              totalQtySold: bTotalSold,
              uniformPayment,
            };
          });

        return { shiftDate, branches };
      });

    return {
      openEntries: open,
      summary: {
        totalIn,
        totalSold,
        totalReturned,
        totalPayout,
        payoutCash,
        payoutTransfer,
        payoutPending,
        sellThroughRate,
        finalCount: final.length,
      },
      dateGroups: grouped,
    };
  }, [entries]);

  return (
    <div className="min-h-screen bg-brand-canvas flex flex-col">
      <PortalHeader />

      <main className="flex-1 w-full max-w-3xl mx-auto px-4 py-6 sm:py-8">
        {!profile ? (
          /* State A — Verification Form */
          <div className="max-w-md mx-auto space-y-5">
            <div className="bg-white rounded-2xl shadow-card border border-slate-200 overflow-hidden">
              <div className="bg-brand-navy px-5 py-4 text-white">
                <div className="flex items-center gap-2 text-brand-yellow text-xs font-bold mb-1">
                  <ShieldCheck className="w-4 h-4" />
                  <span>Verifikasi Penitip</span>
                </div>
                <h1 className="text-lg font-extrabold tracking-tight">
                  Cek Titipan Harian
                </h1>
                <p className="text-xs text-slate-300 mt-1">
                  Masukkan Nomor WA terdaftar dan 4 angka kode unik Anda.
                </p>
              </div>

              <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4">
                {errorMsg && (
                  <div
                    role="alert"
                    className="rounded-xl bg-red-50 border border-red-200 p-3.5 text-xs text-red-900 flex gap-2.5 items-start"
                  >
                    <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                    <span className="leading-relaxed font-medium">{errorMsg}</span>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="portal-phone"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Nomor HP / WhatsApp
                  </label>
                  <input
                    id="portal-phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    placeholder="081234567890"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full h-12 px-4 rounded-xl border border-slate-300 bg-slate-50 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-brand-royal focus:ring-2 focus:ring-brand-royal/20 outline-none transition"
                  />
                </div>

                <div>
                  <label
                    htmlFor="portal-code"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Kode Unik Penitip
                  </label>
                  <div className="flex items-stretch rounded-xl border border-slate-300 bg-slate-50 focus-within:bg-white focus-within:border-brand-royal focus-within:ring-2 focus-within:ring-brand-royal/20 transition overflow-hidden">
                    <span
                      aria-hidden="true"
                      className="bg-brand-navy text-brand-yellow font-extrabold px-4 flex items-center justify-center rounded-l-xl text-base tracking-wider select-none"
                    >
                      SK-
                    </span>
                    <input
                      id="portal-code"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      placeholder="0000"
                      value={codeDigits}
                      onChange={handleCodeChange}
                      onPaste={handleCodePaste}
                      aria-label="4 angka kode unik setelah SK-"
                      className="flex-1 min-w-0 h-12 px-3 bg-transparent text-slate-900 placeholder:text-slate-300 tracking-[0.35em] text-center text-lg font-extrabold outline-none"
                    />
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1.5">
                    Cukup ketik 4 angka di belakang SK- (bisa tempel langsung seperti{" "}
                    <span className="font-mono font-semibold text-slate-700">
                      SK-4821
                    </span>
                    ).
                  </p>
                </div>

                <label className="flex items-center gap-2.5 cursor-pointer select-none pt-1">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 text-brand-royal focus:ring-brand-royal/30"
                  />
                  <span className="text-xs font-medium text-slate-700">
                    Ingat nomor &amp; kode di HP ini
                  </span>
                </label>

                <button
                  type="submit"
                  disabled={submitting || !hydrated}
                  className="w-full h-12 rounded-xl bg-brand-royal hover:bg-brand-royal-hover text-white font-bold text-sm flex items-center justify-center gap-2 transition active:scale-[0.98] disabled:opacity-60 shadow-sm"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Mencari data...</span>
                    </>
                  ) : (
                    <>
                      <Search className="w-4 h-4" />
                      <span>Cek Titipan Saya</span>
                    </>
                  )}
                </button>

                <div className="pt-2 border-t border-slate-100 text-center">
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    Belum punya kode unik? Hubungi pengelola Sarapan Kilat
                    Pekanbaru lewat WhatsApp.
                  </p>
                </div>
              </form>
            </div>
          </div>
        ) : (
          /* State B — Results View */
          <div className="space-y-4">
            {/* Top Profile Card */}
            <section className="bg-white rounded-2xl border border-slate-200 shadow-card p-4 sm:p-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-lg sm:text-xl font-extrabold text-brand-navy truncate">
                      {profile.name}
                    </h1>
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg bg-brand-navy text-brand-yellow font-mono text-xs font-extrabold tracking-wider shrink-0">
                      {profile.access_code}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    {profile.phone}
                    {profile.bank_account ? ` • ${profile.bank_account}` : ""}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleRefresh}
                    disabled={refreshing}
                    className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 transition active:scale-95 disabled:opacity-60"
                  >
                    <RefreshCw
                      className={cn("w-3.5 h-3.5", refreshing && "animate-spin")}
                    />
                    <span>Muat Ulang</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleSwitchAccount}
                    className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-xs font-semibold text-red-700 transition active:scale-95"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Ganti Akun</span>
                  </button>
                </div>
              </div>

              {/* Period Filter Pills */}
              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {PERIOD_OPTIONS.map((opt) => {
                  const isActive = period === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => handlePeriodChange(opt.key)}
                      disabled={refreshing}
                      className={cn(
                        "h-8 px-3.5 rounded-full text-xs font-bold whitespace-nowrap transition active:scale-95 disabled:opacity-70",
                        isActive
                          ? "bg-brand-navy text-white shadow-sm"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      )}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Refreshing indicator while keeping previous data visible */}
            <RefreshingBar active={refreshing} label="Memperbarui laporan titipan..." />

            <div
              className={cn(
                "space-y-4 transition-opacity duration-200",
                refreshing && "opacity-75 pointer-events-none"
              )}
            >
              {/* Active Announcements */}
              {announcements.length > 0 && (
                <section className="space-y-2">
                  {announcements.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-2xl bg-sky-50 border border-sky-200 p-4 flex gap-3 items-start shadow-card"
                    >
                      <div className="w-8 h-8 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center shrink-0">
                        <Megaphone className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h2 className="text-xs font-extrabold text-sky-950">
                            {item.title}
                          </h2>
                          <span className="text-[10px] font-medium text-sky-700">
                            {formatDateID(item.created_at, "short")}
                          </span>
                        </div>
                        <p className="text-xs text-sky-900 mt-1 whitespace-pre-line leading-relaxed">
                          {item.message}
                        </p>
                      </div>
                    </div>
                  ))}
                </section>
              )}

              {/* Open-Shift Notice Card (CRITICAL BUSINESS RULE) */}
              {openEntries.length > 0 && (
                <section className="rounded-2xl bg-amber-50 border border-amber-200 p-4 shadow-card space-y-3">
                  <div className="flex items-start gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                      <Clock className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="text-sm font-extrabold text-amber-950">
                          Sedang Dijual
                        </h2>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-200/80 text-amber-900">
                          {openEntries.length} titipan aktif
                        </span>
                      </div>
                      <p className="text-xs text-amber-900 mt-0.5 leading-relaxed">
                        Shift masih berjalan — jumlah laku &amp; hak penitip (Rp) akan
                        tampil otomatis setelah tutup shift.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {openEntries.map((entry) => (
                      <div
                        key={entry.id}
                        className="rounded-xl bg-white/90 border border-amber-200/80 px-3 py-2.5 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 truncate">
                            {entry.branch_name}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">
                            {entry.tier_name} • {formatDateID(entry.shift_date, "day")}
                          </p>
                        </div>
                        <span className="text-xs font-extrabold text-amber-800 bg-amber-100 px-2.5 py-1 rounded-lg whitespace-nowrap shrink-0">
                          Masuk {formatNumber(entry.qty_in)} box
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* 4 KPI Summary Cards (computed ONLY from finalEntries) */}
              <section className="space-y-2.5">
                <div className="flex items-center justify-between px-0.5">
                  <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                    Ringkasan Shift Selesai
                  </h2>
                  <span className="text-[11px] font-medium text-slate-500">
                    {PERIOD_OPTIONS.find((p) => p.key === period)?.label}
                  </span>
                </div>

                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  {/* KPI 1: Total Masuk */}
                  <div className="bg-white rounded-2xl border border-slate-200 shadow-card p-3.5 sm:p-4">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                      <PackageOpen className="w-3.5 h-3.5 text-brand-royal" />
                      <span>Total Masuk</span>
                    </div>
                    <p className="text-lg sm:text-xl font-extrabold text-slate-900 mt-1.5">
                      {formatNumber(summary.totalIn)}
                      <span className="text-xs font-semibold text-slate-500 ml-1">
                        pcs
                      </span>
                    </p>
                  </div>

                  {/* KPI 2: Total Laku */}
                  <div className="bg-white rounded-2xl border border-slate-200 shadow-card p-3.5 sm:p-4">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                      <TrendingUp className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Total Laku</span>
                    </div>
                    <p className="text-lg sm:text-xl font-extrabold text-emerald-700 mt-1.5">
                      {formatNumber(summary.totalSold)}
                      <span className="text-xs font-semibold text-emerald-600/80 ml-1">
                        pcs
                      </span>
                    </p>
                    <p className="text-[11px] font-semibold text-slate-500 mt-0.5">
                      Laku {formatPercent(summary.sellThroughRate)}
                    </p>
                  </div>

                  {/* KPI 3: Total Sisa */}
                  <div className="bg-white rounded-2xl border border-slate-200 shadow-card p-3.5 sm:p-4">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                      <RotateCcw className="w-3.5 h-3.5 text-amber-600" />
                      <span>Total Sisa</span>
                    </div>
                    <p className="text-lg sm:text-xl font-extrabold text-slate-900 mt-1.5">
                      {formatNumber(summary.totalReturned)}
                      <span className="text-xs font-semibold text-slate-500 ml-1">
                        pcs
                      </span>
                    </p>
                  </div>

                  {/* KPI 4: Total Hak Penitip */}
                  <div className="col-span-2 lg:col-span-1 bg-brand-navy rounded-2xl shadow-card p-3.5 sm:p-4 text-white">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-brand-yellow">
                      <PackageCheck className="w-3.5 h-3.5" />
                      <span>Total Hak Penitip</span>
                    </div>
                    <p className="text-xl font-extrabold text-white mt-1.5">
                      {formatRupiah(summary.totalPayout)}
                    </p>
                  </div>
                </div>

                {/* Payment Status Breakdown Pills */}
                <div className="flex flex-wrap gap-2">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-emerald-800">
                    <Banknote className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Sudah Tunai:</span>
                    <span>{formatRupiah(summary.payoutCash)}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 border border-blue-200 text-[11px] font-bold text-blue-800">
                    <CreditCard className="w-3.5 h-3.5 text-blue-600" />
                    <span>Transfer:</span>
                    <span>{formatRupiah(summary.payoutTransfer)}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] font-bold text-amber-800">
                    <Clock className="w-3.5 h-3.5 text-amber-600" />
                    <span>Menunggu Bayar:</span>
                    <span>{formatRupiah(summary.payoutPending)}</span>
                  </span>
                </div>
              </section>

              {/* Rincian Per Tanggal & Cabang */}
              <section className="space-y-3">
                <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 px-0.5">
                  Rincian Per Tanggal &amp; Cabang
                </h2>

                {dateGroups.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-slate-200 shadow-card p-8 text-center space-y-2">
                    <CalendarDays className="w-8 h-8 text-slate-300 mx-auto" />
                    <p className="text-sm font-bold text-slate-800">
                      Belum ada data titipan pada periode ini
                    </p>
                    <p className="text-xs text-slate-500">
                      {period !== "all"
                        ? "Coba pilih filter \"Semua\" untuk melihat riwayat sebelumnya."
                        : "Titipan Anda akan muncul di sini setelah dicatat oleh kasir."}
                    </p>
                    {period !== "all" && (
                      <button
                        type="button"
                        onClick={() => handlePeriodChange("all")}
                        className="mt-2 inline-flex items-center justify-center h-9 px-4 rounded-xl bg-brand-navy text-white text-xs font-bold hover:bg-brand-navy-light transition active:scale-95"
                      >
                        Lihat Semua Periode
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-4">
                    {dateGroups.map((group) => (
                      <div key={group.shiftDate} className="space-y-2.5">
                        <div className="flex items-center gap-2 px-1">
                          <CalendarDays className="w-3.5 h-3.5 text-brand-royal" />
                          <h3 className="text-xs font-extrabold text-brand-navy">
                            {formatDateID(group.shiftDate, "full")}
                          </h3>
                        </div>

                        <div className="space-y-2.5">
                          {group.branches.map((branch) => {
                            const isFullyOpen = branch.finalEntries.length === 0;
                            const isFullyFinal = branch.openEntries.length === 0;
                            const uniformBadge = branch.uniformPayment
                              ? getPaymentBadge(branch.uniformPayment)
                              : null;

                            return (
                              <article
                                key={`${group.shiftDate}-${branch.branchId}`}
                                className="bg-white rounded-2xl border border-slate-200 shadow-card overflow-hidden"
                              >
                                {/* Branch Card Header */}
                                <div className="px-4 py-3 bg-slate-50/80 border-b border-slate-100 flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <Building2 className="w-4 h-4 text-slate-500 shrink-0" />
                                    <span className="text-sm font-extrabold text-slate-900 truncate">
                                      {branch.branchName}
                                    </span>
                                  </div>

                                  {isFullyOpen ? (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border bg-amber-50 text-amber-800 border-amber-200 shrink-0">
                                      <Clock className="w-3 h-3" />
                                      <span>Sedang Dijual</span>
                                    </span>
                                  ) : isFullyFinal && uniformBadge ? (
                                    <span
                                      className={cn(
                                        "inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border shrink-0",
                                        uniformBadge.className
                                      )}
                                    >
                                      <PaymentIcon type={uniformBadge.icon} />
                                      <span>{uniformBadge.label}</span>
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border bg-slate-100 text-slate-700 border-slate-200 shrink-0">
                                      <CheckCircle2 className="w-3 h-3" />
                                      <span>
                                        {isFullyFinal ? "Campuran" : "Sebagian Selesai"}
                                      </span>
                                    </span>
                                  )}
                                </div>

                                {/* Tier Entries */}
                                <div className="divide-y divide-slate-100">
                                  {branch.entries.map((entry) => {
                                    if (!entry.is_final) {
                                      return (
                                        <div
                                          key={entry.id}
                                          className="px-4 py-3 flex items-center justify-between gap-3"
                                        >
                                          <div className="min-w-0">
                                            <p className="text-xs font-bold text-slate-900">
                                              {entry.tier_name}
                                            </p>
                                            <p className="text-[11px] text-amber-800 font-medium mt-0.5">
                                              Shift masih berjalan
                                            </p>
                                          </div>
                                          <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-xs font-extrabold text-amber-800 whitespace-nowrap shrink-0">
                                            Masuk {formatNumber(entry.qty_in)} box
                                          </span>
                                        </div>
                                      );
                                    }

                                    const subtotal = entry.qty_sold * entry.cost_price;
                                    const entryBadge = getPaymentBadge(
                                      entry.payment_method
                                    );

                                    return (
                                      <div
                                        key={entry.id}
                                        className="px-4 py-3 flex items-start justify-between gap-3"
                                      >
                                        <div className="min-w-0 space-y-1">
                                          <div className="flex flex-wrap items-center gap-2">
                                            <p className="text-xs font-bold text-slate-900">
                                              {entry.tier_name}
                                            </p>
                                            {!(isFullyFinal && uniformBadge) && (
                                              <span
                                                className={cn(
                                                  "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border",
                                                  entryBadge.className
                                                )}
                                              >
                                                <PaymentIcon type={entryBadge.icon} />
                                                <span>{entryBadge.label}</span>
                                              </span>
                                            )}
                                          </div>
                                          <p className="text-[11px] text-slate-600 leading-relaxed">
                                            Masuk{" "}
                                            <span className="font-bold text-slate-900">
                                              {formatNumber(entry.qty_in)}
                                            </span>{" "}
                                            • Sisa{" "}
                                            <span className="font-bold text-slate-900">
                                              {formatNumber(entry.qty_returned)}
                                            </span>{" "}
                                            • Laku{" "}
                                            <span className="font-bold text-emerald-700">
                                              {formatNumber(entry.qty_sold)}
                                            </span>{" "}
                                            × {formatRupiah(entry.cost_price)}
                                          </p>
                                        </div>

                                        <div className="text-right shrink-0">
                                          <p className="text-xs font-extrabold text-brand-navy">
                                            {formatRupiah(subtotal)}
                                          </p>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>

                                {/* Branch Footer Total (only when there are closed entries) */}
                                {branch.finalEntries.length > 0 && (
                                  <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-2">
                                    <span className="text-[11px] font-bold text-slate-600">
                                      Total Hak Cabang
                                    </span>
                                    <span className="text-sm font-extrabold text-emerald-700">
                                      {formatRupiah(branch.totalPayout)}
                                    </span>
                                  </div>
                                )}
                              </article>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </div>
        )}
      </main>

      <PortalFooter />
    </div>
  );
}

function PortalLoadingFallback() {
  return (
    <div className="min-h-screen bg-brand-canvas flex flex-col">
      <PortalHeader />
      <main className="flex-1 w-full max-w-3xl mx-auto px-4 py-6 sm:py-8">
        <div className="max-w-md mx-auto">
          <PosCardSkeleton count={2} />
        </div>
      </main>
      <PortalFooter />
    </div>
  );
}

export default function ConsignorPortalPage() {
  return (
    <Suspense fallback={<PortalLoadingFallback />}>
      <ConsignorPortalInner />
    </Suspense>
  );
}
