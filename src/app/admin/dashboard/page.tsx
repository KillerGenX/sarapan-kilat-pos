"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ResponsiveContainer,
  ComposedChart,
  BarChart,
  Bar,
  Line,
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
  Download,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Clock,
  TrendingUp,
  Loader2,
} from "lucide-react";
import { useToast } from "@/components/ui/ToastProvider";
import { DashboardSkeleton, ErrorRetryCard, RefreshingBar } from "@/components/ui/Skeleton";
import { getDashboardData } from "@/lib/services/analytics";
import { trackEvent } from "@/lib/services/tracker";
import { exportDashboardExcel } from "@/lib/domain/excelExport";
import { formatNumber, formatPercent, formatRupiah, formatTimeID } from "@/lib/domain/pricing";
import { buildPeriodLabel } from "@/lib/domain/whatsapp";
import { getErrorMessage, getTodayISO } from "@/lib/utils";
import type { DashboardData } from "@/types/database";

type PeriodPreset = "all" | "today" | "7d" | "month" | "custom";

function getPresetDates(preset: PeriodPreset): { startDate?: string; endDate?: string } {
  const today = getTodayISO();
  if (preset === "all") return {};
  if (preset === "today") return { startDate: today, endDate: today };
  if (preset === "7d") {
    const dt = new Date();
    dt.setDate(dt.getDate() - 6);
    const start = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
    return { startDate: start, endDate: today };
  }
  if (preset === "month") {
    return { startDate: `${today.slice(0, 7)}-01`, endDate: today };
  }
  return {};
}

export default function AdminDashboardPage() {
  const { showToast } = useToast();
  const [preset, setPreset] = useState<PeriodPreset>("all");
  const [customStart, setCustomStart] = useState(`${getTodayISO().slice(0, 7)}-01`);
  const [customEnd, setCustomEnd] = useState(getTodayISO());
  const [branchId, setBranchId] = useState("all");

  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const activeRange = useMemo(() => {
    if (preset === "custom") return { startDate: customStart, endDate: customEnd };
    return getPresetDates(preset);
  }, [preset, customStart, customEnd]);

  const periodLabel = useMemo(() => {
    if (preset === "all") return "Semua Periode";
    if (activeRange.startDate && activeRange.endDate) {
      return buildPeriodLabel(activeRange.startDate, activeRange.endDate);
    }
    return "Periode Dipilih";
  }, [preset, activeRange]);

  const load = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await getDashboardData({
        startDate: activeRange.startDate,
        endDate: activeRange.endDate,
        branchId,
      });
      setData(res);
    } catch (err) {
      const msg = getErrorMessage(err);
      setErrorMsg(msg);
      showToast(msg, "error");
    } finally {
      setLoading(false);
    }
  }, [activeRange.startDate, activeRange.endDate, branchId, showToast]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleExport() {
    if (!data || exporting) return;
    setExporting(true);
    try {
      const selectedBranchName =
        branchId === "all"
          ? "Semua Cabang"
          : data.branches.find((b) => b.id === branchId)?.name ?? "Cabang";
      await exportDashboardExcel(data, periodLabel, selectedBranchName);
      trackEvent("excel_exported", {
        category: "export",
        metadata: { report: "dashboard_bi", period: periodLabel, branch: selectedBranchName },
      });
      showToast("File Excel BI profesional berhasil diunduh.");
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Header & Controls */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl lg:text-2xl font-extrabold text-brand-navy tracking-tight">
            Dashboard BI
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Ringkasan omzet, margin, dan audit kas seluruh cabang • {periodLabel}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            value={preset}
            onChange={(e) => setPreset(e.target.value as PeriodPreset)}
            className="h-9 px-3 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800 outline-none focus:border-brand-royal"
          >
            <option value="all">Semua Periode</option>
            <option value="today">Hari Ini</option>
            <option value="7d">7 Hari Terakhir</option>
            <option value="month">Bulan Ini</option>
            <option value="custom">Pilih Tanggal...</option>
          </select>

          {preset === "custom" && (
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="h-9 px-2.5 rounded-xl border border-slate-300 bg-white text-xs font-medium"
              />
              <span className="text-xs text-slate-400">–</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="h-9 px-2.5 rounded-xl border border-slate-300 bg-white text-xs font-medium"
              />
            </div>
          )}

          <select
            value={branchId}
            onChange={(e) => setBranchId(e.target.value)}
            className="h-9 px-3 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800 outline-none focus:border-brand-royal"
          >
            <option value="all">Semua Cabang</option>
            {data?.branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>

          <button
            onClick={load}
            disabled={loading}
            className="h-9 px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap transition active:scale-[0.98] disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span className="hidden sm:inline">Muat Ulang</span>
          </button>

          <button
            onClick={handleExport}
            disabled={!data || exporting}
            className="h-9 px-3.5 rounded-xl bg-brand-navy hover:bg-brand-navy-light text-white inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap transition active:scale-[0.98] disabled:opacity-50"
          >
            {exporting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            <span>{exporting ? "Menyiapkan Excel..." : "Export Excel"}</span>
          </button>
        </div>
      </div>

      {loading && !data ? (
        <DashboardSkeleton />
      ) : errorMsg && !data ? (
        <ErrorRetryCard message={errorMsg} onRetry={load} />
      ) : (
        <>
          <RefreshingBar active={loading && !!data} label="Memperbarui data dashboard..." />
          <div className={`space-y-5 transition-opacity ${loading && data ? "opacity-75" : "opacity-100"}`}>
      {/* Live Branch Shift Status Strip */}
      {data && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {data.branches.map((b) => {
            const s = data.todayShifts.find((sh) => sh.branch_id === b.id);
            return (
              <div
                key={b.id}
                className="bg-white rounded-xl border border-slate-200 px-3.5 py-2.5 flex items-center justify-between gap-2 shadow-card"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 truncate">{b.name}</p>
                  <p className="text-[11px] text-slate-500 truncate">
                    {!s
                      ? "Belum buka shift hari ini"
                      : s.is_locked
                      ? `Tutup ${formatTimeID(s.closed_at)}`
                      : `Buka ${formatTimeID(s.opened_at)}`}
                  </p>
                </div>
                {!s ? (
                  <Clock className="w-4 h-4 text-slate-400 shrink-0" />
                ) : s.cash_variance && s.cash_variance !== 0 ? (
                  <AlertTriangle className="w-4 h-4 text-red-500 shrink-0" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* 6 KPI Cards — 3x2 on standard laptops (no Rp truncation!), 6x1 on wide screens */}
      <div className="grid grid-cols-2 md:grid-cols-3 2xl:grid-cols-6 gap-3.5">
        <KpiCard
          label="Total Omzet"
          value={data ? formatRupiah(data.kpi.revenue) : "-"}
          sub={data ? `${formatNumber(data.kpi.qtySold)} pcs terjual` : "..."}
          accent="border-t-brand-royal"
        />
        <KpiCard
          label="Bayar Member"
          value={data ? formatRupiah(data.kpi.consignorPayout) : "-"}
          sub={
            data && data.kpi.revenue > 0
              ? `${formatPercent(data.kpi.consignorPayout / data.kpi.revenue)} dari omzet`
              : "0% dari omzet"
          }
          accent="border-t-brand-sky"
        />
        <KpiCard
          label="Untung Kotor"
          value={data ? formatRupiah(data.kpi.grossMargin) : "-"}
          sub={
            data && data.kpi.revenue > 0
              ? `Margin ${formatPercent(data.kpi.grossMargin / data.kpi.revenue)}`
              : "Margin 0%"
          }
          accent="border-t-brand-navy"
          valueClass="text-brand-royal"
        />
        <KpiCard
          label="Total Pengeluaran"
          value={data ? formatRupiah(data.kpi.totalExpenses) : "-"}
          sub={
            data
              ? `Laci ${formatRupiah(data.kpi.totalCashOuts, false)} • Owner ${formatRupiah(data.kpi.totalOwnerExpenses, false)}`
              : "..."
          }
          accent="border-t-brand-amber"
          valueClass="text-amber-700"
        />
        <KpiCard
          label="Laba Bersih"
          value={data ? formatRupiah(data.kpi.netProfit) : "-"}
          sub={
            data && data.kpi.revenue > 0
              ? `Net ${formatPercent(data.kpi.netProfit / data.kpi.revenue)}`
              : "Net 0%"
          }
          accent="border-t-brand-emerald"
          valueClass="text-emerald-700"
        />
        <KpiCard
          label="Tingkat Laku"
          value={data ? formatPercent(data.kpi.sellThroughRate) : "-"}
          sub={data ? `Sisa ${formatNumber(data.kpi.qtyReturned)} pcs` : "..."}
          accent="border-t-brand-red"
        />
      </div>

      {/* Audit Alert Row */}
      {data && (data.kpi.varianceCount > 0 || data.kpi.pendingPayout > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {data.kpi.varianceCount > 0 && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 flex items-center justify-between text-xs text-red-900">
              <div className="flex items-center gap-2 font-semibold">
                <AlertTriangle className="w-4 h-4 text-red-600" />
                <span>{data.kpi.varianceCount} shift tercatat memiliki selisih kas</span>
              </div>
              <span className="font-extrabold tabular-nums">
                {formatRupiah(data.kpi.totalVariance)}
              </span>
            </div>
          )}
          {data.kpi.pendingPayout > 0 && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 flex items-center justify-between text-xs text-amber-900">
              <div className="flex items-center gap-2 font-semibold">
                <Clock className="w-4 h-4 text-amber-600" />
                <span>Bayar member masih berstatus Pending</span>
              </div>
              <span className="font-extrabold tabular-nums">
                {formatRupiah(data.kpi.pendingPayout)}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-8 bg-white rounded-2xl border border-slate-200 p-4 lg:p-5 shadow-card">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-sm font-bold text-brand-navy">Tren Harian: Omzet, Untung Kotor &amp; Laba Bersih</h2>
              <p className="text-[11px] text-slate-500">Perbandingan omzet kotor vs laba bersih setelah pengeluaran</p>
            </div>
            <TrendingUp className="w-4 h-4 text-slate-400" />
          </div>
          <div className="h-72 w-full">
            {data && data.dailyTrend.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={data.dailyTrend} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#475569" }} axisLine={{ stroke: "#CBD5E1" }} />
                  <YAxis
                    tickFormatter={(v) => `${Math.round(v / 1000000)}jt`}
                    tick={{ fontSize: 11, fill: "#475569" }}
                    axisLine={false}
                    tickLine={false}
                    width={46}
                  />
                  <Tooltip
                    formatter={(value: number, name: string) => [formatRupiah(value), name]}
                    contentStyle={{ borderRadius: 12, borderColor: "#CBD5E1", fontSize: 12 }}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="revenue" name="Omzet" fill="#1D4ED8" radius={[6, 6, 0, 0]} maxBarSize={38} />
                  <Bar dataKey="grossMargin" name="Untung Kotor" fill="#0EA5E9" radius={[6, 6, 0, 0]} maxBarSize={38} />
                  <Line type="monotone" dataKey="netProfit" name="Laba Bersih" stroke="#059669" strokeWidth={2.5} dot={{ r: 4 }} />
                </ComposedChart>
              </ResponsiveContainer>
            ) : (
              <EmptyChart text={loading ? "Memuat grafik..." : "Belum ada data transaksi pada periode ini."} />
            )}
          </div>
        </div>

        <div className="xl:col-span-4 bg-white rounded-2xl border border-slate-200 p-4 lg:p-5 shadow-card">
          <div className="mb-3">
            <h2 className="text-sm font-bold text-brand-navy">Perbandingan Cabang</h2>
            <p className="text-[11px] text-slate-500">Omzet dan untung kotor per lapak</p>
          </div>
          <div className="h-72 w-full">
            {data && data.branchPerformance.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.branchPerformance} margin={{ top: 8, right: 12, left: 0, bottom: 0 }} barCategoryGap="24%">
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="branchName" interval={0} tick={{ fontSize: 10.5, fill: "#334155" }} axisLine={{ stroke: "#CBD5E1" }} />
                  <YAxis
                    tickFormatter={(v) => `${Math.round(v / 1000000)}jt`}
                    tick={{ fontSize: 11, fill: "#475569" }}
                    axisLine={false}
                    tickLine={false}
                    width={44}
                  />
                  <Tooltip
                    formatter={(value: number, name: string) => [formatRupiah(value), name]}
                    contentStyle={{ borderRadius: 12, borderColor: "#CBD5E1", fontSize: 12 }}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="revenue" name="Omzet" fill="#1D4ED8" radius={[6, 6, 0, 0]} maxBarSize={26} isAnimationActive={false} />
                  <Bar dataKey="grossMargin" name="Untung Kotor" fill="#059669" radius={[6, 6, 0, 0]} maxBarSize={26} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <EmptyChart text={loading ? "Memuat..." : "Belum ada data cabang."} />
            )}
          </div>
        </div>
      </div>

      {/* Charts Row 2 */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-6 bg-white rounded-2xl border border-slate-200 p-4 lg:p-5 shadow-card">
          <div className="mb-3">
            <h2 className="text-sm font-bold text-brand-navy">Top 10 Member (Kontribusi Margin Toko)</h2>
            <p className="text-[11px] text-slate-500">Diurutkan berdasarkan margin terbesar</p>
          </div>
          <div className="h-72 w-full">
            {data && data.topConsignors.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.topConsignors}
                  layout="vertical"
                  margin={{ top: 4, right: 20, left: 4, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                  <XAxis
                    type="number"
                    tickFormatter={(v) => `${Math.round(v / 1000)}rb`}
                    tick={{ fontSize: 10, fill: "#475569" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={108}
                    tick={{ fontSize: 10.5, fill: "#0F172A" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(value: number) => [formatRupiah(value), "Margin Toko"]}
                    contentStyle={{ borderRadius: 12, borderColor: "#CBD5E1", fontSize: 12 }}
                  />
                  <Bar dataKey="margin" fill="#1D4ED8" radius={[0, 6, 6, 0]} barSize={16} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <EmptyChart text={loading ? "Memuat..." : "Belum ada data member."} />
            )}
          </div>
        </div>

        <div className="xl:col-span-3 bg-white rounded-2xl border border-slate-200 p-4 lg:p-5 shadow-card">
          <div className="mb-3">
            <h2 className="text-sm font-bold text-brand-navy">Komposisi Tier Harga</h2>
            <p className="text-[11px] text-slate-500">Porsi omzet Box 10K vs 5K</p>
          </div>
          <div className="h-60 w-full">
            {data && data.tierMix.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data.tierMix}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={52}
                    outerRadius={80}
                    paddingAngle={2}
                  >
                    {data.tierMix.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value: number) => formatRupiah(value)} />
                  <Legend wrapperStyle={{ fontSize: 11.5 }} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <EmptyChart text="Belum ada data." />
            )}
          </div>
        </div>

        <div className="xl:col-span-3 bg-white rounded-2xl border border-slate-200 p-4 lg:p-5 shadow-card">
          <div className="mb-3">
            <h2 className="text-sm font-bold text-brand-navy">Metode Bayar Pembeli</h2>
            <p className="text-[11px] text-slate-500">Tunai, QRIS &amp; Transfer</p>
          </div>
          <div className="h-60 w-full">
            {data && data.paymentMix.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data.paymentMix}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={52}
                    outerRadius={80}
                    paddingAngle={2}
                  >
                    {data.paymentMix.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value: number) => formatRupiah(value)} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <EmptyChart text="Belum ada data." />
            )}
          </div>
        </div>
      </div>

      {/* Scorecard Table */}
      {data && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-card overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100">
            <h2 className="text-sm font-bold text-brand-navy">Scorecard Performa Cabang</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <th className="text-left font-bold px-4 py-3">Cabang</th>
                  <th className="text-right font-bold px-3 py-3">Masuk</th>
                  <th className="text-right font-bold px-3 py-3">Terjual</th>
                  <th className="text-right font-bold px-3 py-3">% Laku</th>
                  <th className="text-right font-bold px-3 py-3">Omzet</th>
                  <th className="text-right font-bold px-3 py-3">Untung Kotor</th>
                  <th className="text-right font-bold px-3 py-3">Pengeluaran</th>
                  <th className="text-right font-bold px-3 py-3">Laba Bersih</th>
                  <th className="text-right font-bold px-4 py-3">Selisih Kas</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {data.branchPerformance.map((b) => (
                  <tr key={b.branchId} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-bold text-slate-900">{b.branchName}</td>
                    <td className="px-3 py-3 text-right">{formatNumber(b.qtyIn)}</td>
                    <td className="px-3 py-3 text-right">{formatNumber(b.qtySold)}</td>
                    <td className="px-3 py-3 text-right">{formatPercent(b.sellThroughRate)}</td>
                    <td className="px-3 py-3 text-right font-semibold text-brand-navy">
                      {formatRupiah(b.revenue)}
                    </td>
                    <td className="px-3 py-3 text-right text-brand-royal font-semibold">
                      {formatRupiah(b.grossMargin)}
                    </td>
                    <td className="px-3 py-3 text-right text-amber-700">
                      {formatRupiah(b.expenses)}
                    </td>
                    <td className="px-3 py-3 text-right text-emerald-700 font-bold">
                      {formatRupiah(b.netProfit)}
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-bold ${
                        b.variance < 0
                          ? "text-red-600"
                          : b.variance > 0
                          ? "text-amber-600"
                          : "text-slate-500"
                      }`}
                    >
                      {formatRupiah(b.variance)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
          </div>
        </>
      )}
    </div>
  );
}

function KpiCard({
  label,
  value,
  sub,
  accent,
  valueClass = "text-brand-navy",
}: {
  label: string;
  value: string;
  sub: string;
  accent: string;
  valueClass?: string;
}) {
  return (
    <div
      className={`bg-white rounded-2xl border border-slate-200 border-t-4 ${accent} p-4 shadow-card min-w-0`}
    >
      <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">
        {label}
      </p>
      <p className={`text-lg xl:text-xl font-extrabold tabular-nums mt-1 ${valueClass}`}>{value}</p>
      <p className="text-[11px] text-slate-500 mt-0.5">{sub}</p>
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
