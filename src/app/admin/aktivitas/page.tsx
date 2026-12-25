"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import {
  Activity,
  RefreshCw,
  ShieldAlert,
  Smartphone,
  Tablet,
  Monitor,
  Database,
  ExternalLink,
  CheckCircle2,
} from "lucide-react";
import { useToast } from "@/components/ui/ToastProvider";
import { DashboardSkeleton, ErrorRetryCard, RefreshingBar } from "@/components/ui/Skeleton";
import { Pagination } from "@/components/ui/Pagination";
import { getActivityAnalytics } from "@/lib/services/tracker";
import {
  formatDateID,
  formatNumber,
  formatPercent,
  formatTimeID,
} from "@/lib/domain/pricing";
import { getErrorMessage } from "@/lib/utils";
import type { ActivityAnalyticsData, AppEvent, DeviceType } from "@/types/database";

const PERIOD_OPTIONS = [
  { value: 7, label: "7 Hari" },
  { value: 30, label: "30 Hari" },
  { value: 90, label: "90 Hari" },
] as const;

type LogCategoryFilter = "all" | "security" | "usage" | "navigation";

const LOG_CATEGORY_OPTIONS: { value: LogCategoryFilter; label: string }[] = [
  { value: "all", label: "Semua" },
  { value: "security", label: "Keamanan" },
  { value: "usage", label: "Operasional" },
  { value: "navigation", label: "Navigasi" },
];

const EVENT_META: Record<string, { label: string; className: string }> = {
  login_success: {
    label: "Login Berhasil",
    className: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  login_failed: {
    label: "Login Gagal",
    className: "bg-red-50 text-red-700 border-red-200",
  },
  account_locked: {
    label: "Akun Terkunci",
    className: "bg-red-100 text-red-800 border-red-300",
  },
  shift_opened: {
    label: "Shift Dibuka",
    className: "bg-blue-50 text-blue-700 border-blue-200",
  },
  shift_closed: {
    label: "Shift Ditutup",
    className: "bg-slate-100 text-slate-800 border-slate-200",
  },
  titipan_saved: {
    label: "Titipan Disimpan",
    className: "bg-indigo-50 text-indigo-700 border-indigo-200",
  },
  cash_out_saved: {
    label: "Kas Keluar",
    className: "bg-amber-50 text-amber-800 border-amber-200",
  },
  wa_slip_clicked: {
    label: "Slip WA",
    className: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  excel_exported: {
    label: "Export Excel",
    className: "bg-sky-50 text-sky-700 border-sky-200",
  },
  portal_lookup: {
    label: "Cek Portal Member",
    className: "bg-sky-50 text-sky-700 border border-sky-200",
  },
  portal_lookup_failed: {
    label: "Gagal Cek Portal",
    className: "bg-amber-50 text-amber-700 border border-amber-200",
  },
  page_view: {
    label: "Buka Halaman",
    className: "bg-slate-50 text-slate-600 border-slate-200",
  },
};

function getEventBadge(eventName: string) {
  return (
    EVENT_META[eventName] ?? {
      label: eventName.replace(/_/g, " "),
      className: "bg-slate-50 text-slate-700 border-slate-200",
    }
  );
}

function formatEventDetail(ev: AppEvent): string {
  const parts: string[] = [];
  if (ev.path) parts.push(ev.path);
  const meta = ev.metadata;
  if (meta && typeof meta === "object") {
    const entries = Object.entries(meta)
      .filter(([, v]) => v !== null && v !== undefined && String(v).trim() !== "")
      .slice(0, 3)
      .map(([k, v]) => `${k}: ${String(v)}`);
    if (entries.length > 0) parts.push(entries.join(" • "));
  }
  return parts.length > 0 ? parts.join(" — ") : "-";
}

function DevicePill({ type }: { type: DeviceType }) {
  if (type === "mobile") {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
        <Smartphone className="w-3 h-3" /> Mobile
      </span>
    );
  }
  if (type === "tablet") {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-50 text-sky-700 border border-sky-200">
        <Tablet className="w-3 h-3" /> Tablet
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
      <Monitor className="w-3 h-3" /> Desktop
    </span>
  );
}

export default function AdminAktivitasPage() {
  const { showToast } = useToast();
  const [days, setDays] = useState<number>(30);
  const [catFilter, setCatFilter] = useState<LogCategoryFilter>("all");
  const [logPage, setLogPage] = useState<number>(1);
  const [logPageSize, setLogPageSize] = useState<number>(15);
  const [tableReady, setTableReady] = useState(true);
  const [data, setData] = useState<ActivityAnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await getActivityAnalytics(days);
      setTableReady(res.tableReady);
      setData(res.data);
    } catch (err) {
      const msg = getErrorMessage(err);
      setErrorMsg(msg);
      showToast(msg, "error");
    } finally {
      setLoading(false);
    }
  }, [days, showToast]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    setLogPage(1);
  }, [days, catFilter]);

  const maxFeatureCount = useMemo(() => {
    if (!data || data.featureBreakdown.length === 0) return 1;
    return Math.max(1, ...data.featureBreakdown.map((f) => f.count));
  }, [data]);

  const portalLookupCount = useMemo(() => {
    if (!data) return 0;
    return data.recentEvents.filter((ev) => ev.event_name === "portal_lookup").length;
  }, [data]);

  const filteredEvents = useMemo(() => {
    if (!data) return [];
    if (catFilter === "all") return data.recentEvents;
    if (catFilter === "usage") {
      return data.recentEvents.filter(
        (ev) => ev.category === "usage" || ev.category === "export"
      );
    }
    return data.recentEvents.filter((ev) => ev.category === catFilter);
  }, [data, catFilter]);

  const paginatedEvents = useMemo(() => {
    const start = (logPage - 1) * logPageSize;
    return filteredEvents.slice(start, start + logPageSize);
  }, [filteredEvents, logPage, logPageSize]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl lg:text-2xl font-extrabold text-brand-navy tracking-tight">
              Aktivitas &amp; Keamanan Sistem
            </h1>
            <a
              href="https://linkedin.com/company/finako-ai"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-full bg-brand-navy/5 hover:bg-brand-navy/10 border border-slate-200 px-2.5 py-0.5 text-[10px] font-bold text-slate-600 hover:text-brand-navy transition"
            >
              <span>Built by Finako</span>
              <ExternalLink className="w-2.5 h-2.5" />
            </a>
          </div>
          <p className="text-sm text-slate-500">
            Analitik pemakaian aplikasi, perangkat pengguna, &amp; audit percobaan login.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex rounded-xl bg-white border border-slate-300 p-0.5">
            {PERIOD_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setDays(opt.value)}
                className={`h-8 px-3 rounded-lg text-xs font-bold transition active:scale-[0.98] ${
                  days === opt.value
                    ? "bg-brand-navy text-white shadow-sm"
                    : "text-slate-600 hover:text-brand-navy"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={load}
            disabled={loading}
            className="h-9 px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap transition active:scale-[0.98] disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Muat Ulang</span>
          </button>
        </div>
      </div>

      {loading && !data ? (
        <DashboardSkeleton />
      ) : errorMsg && !data ? (
        <ErrorRetryCard message={errorMsg} onRetry={load} />
      ) : !tableReady ? (
        <div className="bg-white rounded-2xl border border-amber-200 shadow-card overflow-hidden">
          <div className="bg-brand-navy px-5 py-4 text-white flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-400/20 text-amber-300 flex items-center justify-center shrink-0">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold">Setup Log Aktivitas &amp; Keamanan Diperlukan</h2>
              <p className="text-xs text-slate-300">
                Tabel <code className="text-amber-300">app_events</code> &amp; fungsi keamanan PIN belum ditemukan di database Supabase.
              </p>
            </div>
          </div>
          <div className="p-5 space-y-4 text-xs text-slate-700">
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 space-y-2">
              <p className="font-bold text-amber-900">Langkah aktivasi:</p>
              <ol className="list-decimal list-inside space-y-1.5 text-amber-900/90">
                <li>
                  Buka <strong>Supabase Dashboard → SQL Editor</strong>.
                </li>
                <li>
                  Jalankan isi file{" "}
                  <code className="px-1.5 py-0.5 rounded bg-amber-100 font-bold text-amber-950">
                    supabase/03_security_and_analytics.sql
                  </code>
                  .
                </li>
                <li>Kembali ke halaman ini lalu tekan <strong>Muat Ulang</strong>.</li>
              </ol>
            </div>
            <div className="flex items-start gap-2.5 rounded-xl bg-slate-50 border border-slate-200 px-4 py-3 text-slate-600">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <p>
                Catatan: Integrasi <strong>@vercel/analytics</strong> &amp;{" "}
                <strong>@vercel/speed-insights</strong> sudah terpasang di aplikasi untuk memantau traffic &amp; performa secara otomatis di dashboard Vercel.
              </p>
            </div>
          </div>
        </div>
      ) : data ? (
        <>
          <RefreshingBar active={loading} label="Memperbarui log aktivitas..." />
          <div className={`space-y-5 transition-opacity ${loading ? "opacity-75" : "opacity-100"}`}>
            {/* 4 KPI Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div className="bg-white rounded-2xl border border-slate-200 border-t-4 border-t-brand-royal p-4 shadow-card min-w-0">
                <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">
                  Total Aktivitas
                </p>
                <p className="text-xl font-extrabold text-brand-navy tabular-nums mt-1">
                  {formatNumber(data.totalEvents)}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {formatNumber(data.successLogins)} login berhasil
                </p>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 border-t-4 border-t-brand-sky p-4 shadow-card min-w-0">
                <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">
                  Akses Mobile
                </p>
                <p className="text-xl font-extrabold text-brand-royal tabular-nums mt-1">
                  {formatPercent(data.mobileRatio)}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                  {formatNumber(data.mobileCount)} mobile • {formatNumber(data.desktopCount)} desktop
                </p>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 border-t-4 border-t-brand-emerald p-4 shadow-card min-w-0">
                <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">
                  Slip WA &amp; Export Excel
                </p>
                <p className="text-xl font-extrabold text-emerald-700 tabular-nums mt-1">
                  {formatNumber(data.waClicks + data.excelExports)}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                  {formatNumber(data.waClicks)} WA • {formatNumber(data.excelExports)} Excel
                </p>
              </div>

              <div
                className={`bg-white rounded-2xl border border-t-4 p-4 shadow-card min-w-0 ${
                  data.failedLogins > 0
                    ? "border-red-200 border-t-red-600"
                    : "border-slate-200 border-t-brand-amber"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">
                    Login Gagal
                  </p>
                  {data.failedLogins > 0 && <ShieldAlert className="w-4 h-4 text-red-600 shrink-0" />}
                </div>
                <p
                  className={`text-xl font-extrabold tabular-nums mt-1 ${
                    data.failedLogins > 0 ? "text-red-600" : "text-brand-navy"
                  }`}
                >
                  {formatNumber(data.failedLogins)}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">Audit brute-force</p>
              </div>
            </div>

            {/* Charts Row */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
              {/* Daily Activity BarChart */}
              <div className="xl:col-span-7 bg-white rounded-2xl border border-slate-200 p-4 lg:p-5 shadow-card">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <h2 className="text-sm font-bold text-brand-navy">Tren Aktivitas Harian</h2>
                    <p className="text-[11px] text-slate-500">
                      Perbandingan aktivitas pemakaian vs event keamanan ({days} hari terakhir)
                    </p>
                  </div>
                  <Activity className="w-4 h-4 text-slate-400" />
                </div>
                <div className="h-72 w-full">
                  {data.dailyActivity.length > 0 ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={data.dailyActivity}
                        margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                        <XAxis
                          dataKey="label"
                          tick={{ fontSize: 11, fill: "#475569" }}
                          axisLine={{ stroke: "#CBD5E1" }}
                        />
                        <YAxis
                          allowDecimals={false}
                          tick={{ fontSize: 11, fill: "#475569" }}
                          axisLine={false}
                          tickLine={false}
                          width={34}
                        />
                        <Tooltip
                          contentStyle={{ borderRadius: 12, borderColor: "#CBD5E1", fontSize: 12 }}
                        />
                        <Legend wrapperStyle={{ fontSize: 12 }} />
                        <Bar
                          dataKey="usage"
                          name="Pemakaian"
                          fill="#1D4ED8"
                          radius={[6, 6, 0, 0]}
                          maxBarSize={32}
                        />
                        <Bar
                          dataKey="security"
                          name="Keamanan"
                          fill="#D97706"
                          radius={[6, 6, 0, 0]}
                          maxBarSize={32}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  ) : (
                    <EmptyChart text="Belum ada aktivitas tercatat pada periode ini." />
                  )}
                </div>
              </div>

              {/* Device Mix + Feature Breakdown */}
              <div className="xl:col-span-5 bg-white rounded-2xl border border-slate-200 p-4 lg:p-5 shadow-card flex flex-col gap-4">
                <div>
                  <h2 className="text-sm font-bold text-brand-navy">Distribusi Perangkat</h2>
                  <p className="text-[11px] text-slate-500">Proporsi Mobile, Tablet &amp; Desktop</p>
                </div>

                <div className="h-44 w-full">
                  {data.deviceMix.length > 0 ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={data.deviceMix}
                          dataKey="value"
                          nameKey="name"
                          innerRadius={42}
                          outerRadius={66}
                          paddingAngle={2}
                        >
                          {data.deviceMix.map((entry) => (
                            <Cell key={entry.name} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip formatter={(value: number) => `${formatNumber(value)} event`} />
                        <Legend wrapperStyle={{ fontSize: 11.5 }} />
                      </PieChart>
                    </ResponsiveContainer>
                  ) : (
                    <EmptyChart text="Belum ada data perangkat." />
                  )}
                </div>

                <div className="border-t border-slate-100 pt-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-brand-navy">Fitur Terpakai</p>
                    {portalLookupCount > 0 && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-50 text-sky-700 border border-sky-200 tabular-nums">
                        Cek Portal Member: {formatNumber(portalLookupCount)}
                      </span>
                    )}
                  </div>
                  <div className="space-y-2">
                    {data.featureBreakdown.map((feat) => {
                      const pct = Math.round((feat.count / maxFeatureCount) * 100);
                      return (
                        <div key={feat.name} className="space-y-1">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-semibold text-slate-700">{feat.name}</span>
                            <span className="font-bold text-slate-900 tabular-nums">
                              {formatNumber(feat.count)}
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all"
                              style={{
                                width: `${feat.count > 0 ? Math.max(6, pct) : 0}%`,
                                backgroundColor: feat.color,
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* Recent Events Table */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-card overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-brand-navy">Log Aktivitas</h2>
                  <p className="text-[11px] text-slate-500">
                    {catFilter === "all"
                      ? `Total ${formatNumber(filteredEvents.length)} event pada periode ini`
                      : `${formatNumber(filteredEvents.length)} dari ${formatNumber(data.recentEvents.length)} event sesuai filter`}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {LOG_CATEGORY_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setCatFilter(opt.value)}
                      className={`h-7 px-2.5 rounded-lg text-[11px] font-bold transition active:scale-[0.98] border ${
                        catFilter === opt.value
                          ? "bg-brand-navy text-white border-brand-navy shadow-sm"
                          : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100 hover:text-brand-navy"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                      <th className="text-left font-bold px-4 py-3 whitespace-nowrap">Waktu (WIB)</th>
                      <th className="text-left font-bold px-3 py-3 whitespace-nowrap">Aktivitas</th>
                      <th className="text-left font-bold px-3 py-3 whitespace-nowrap">Pengguna &amp; Cabang</th>
                      <th className="text-center font-bold px-3 py-3 whitespace-nowrap">Perangkat</th>
                      <th className="text-left font-bold px-4 py-3">Detail</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {paginatedEvents.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="text-center py-8 text-slate-400">
                          {catFilter === "all"
                            ? "Belum ada event aktivitas pada rentang waktu ini."
                            : "Tidak ada event untuk kategori ini."}
                        </td>
                      </tr>
                    ) : (
                      paginatedEvents.map((ev) => {
                        const badge = getEventBadge(ev.event_name);
                        return (
                          <tr key={ev.id} className="hover:bg-slate-50/70">
                            <td className="px-4 py-2.5 whitespace-nowrap tabular-nums text-slate-600">
                              <span className="font-semibold text-slate-900">
                                {formatDateID(ev.created_at, "short")}
                              </span>{" "}
                              {formatTimeID(ev.created_at)}
                            </td>
                            <td className="px-3 py-2.5 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${badge.className}`}
                              >
                                {badge.label}
                              </span>
                            </td>
                            <td className="px-3 py-2.5 whitespace-nowrap">
                              <p className="font-bold text-slate-900">
                                {ev.username ? `@${ev.username}` : "Sistem / Tamu"}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {ev.role === "owner"
                                  ? "Owner"
                                  : ev.branch_name || ev.role || "-"}
                              </p>
                            </td>
                            <td className="px-3 py-2.5 text-center whitespace-nowrap">
                              <DevicePill type={ev.device_type} />
                            </td>
                            <td className="px-4 py-2.5 text-slate-600 max-w-xs truncate" title={formatEventDetail(ev)}>
                              {formatEventDetail(ev)}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
              <Pagination
                totalItems={filteredEvents.length}
                currentPage={logPage}
                pageSize={logPageSize}
                onPageChange={setLogPage}
                onPageSizeChange={setLogPageSize}
                pageSizeOptions={[15, 25, 50]}
                itemLabel="log"
              />
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}

function EmptyChart({ text }: { text: string }) {
  return (
    <div className="h-full flex items-center justify-center rounded-xl bg-slate-50 text-xs text-slate-400">
      {text}
    </div>
  );
}
