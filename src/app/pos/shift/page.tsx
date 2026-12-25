"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Clock,
  CheckCircle2,
  Lock,
  PackageCheck,
  Wallet,
  ArrowRight,
  AlertCircle,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { useAuth } from "@/lib/auth/session";
import { useToast } from "@/components/ui/ToastProvider";
import { MoneyInput } from "@/components/ui/MoneyInput";
import { ErrorRetryCard, PosCardSkeleton, RefreshingBar } from "@/components/ui/Skeleton";
import { getShiftByDateAndBranch, openShift } from "@/lib/services/shifts";
import { listEntriesByShift } from "@/lib/services/consignments";
import { listCashOutsByShift } from "@/lib/services/expenses";
import { trackEvent } from "@/lib/services/tracker";
import { formatDateID, formatNumber, formatRupiah, formatTimeID } from "@/lib/domain/pricing";
import { getErrorMessage, getTodayISO, parseNumericInput } from "@/lib/utils";
import type { Shift } from "@/types/database";

export default function PosShiftPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const today = getTodayISO();

  const [shift, setShift] = useState<Shift | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [staffName, setStaffName] = useState(user?.full_name ?? "");
  const [openingCashText, setOpeningCashText] = useState("0");

  const [stats, setStats] = useState({
    consignorCount: 0,
    totalIn: 0,
    totalSold: 0,
    totalSales: 0,
    totalCashOuts: 0,
  });

  const loadData = useCallback(async (isRefresh = false) => {
    if (!user?.branch_id) {
      setLoading(false);
      return;
    }
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setErrorMsg("");
    try {
      const current = await getShiftByDateAndBranch(today, user.branch_id);
      setShift(current);
      if (current) {
        const [entries, cashOuts] = await Promise.all([
          listEntriesByShift(current.id),
          listCashOutsByShift(current.id),
        ]);
        const uniqueConsignors = new Set(entries.filter((e) => e.qty_in > 0).map((e) => e.consignor_id));
        let totalIn = 0;
        let totalSold = 0;
        let totalSales = 0;
        for (const e of entries) {
          const sold = Math.max(0, e.qty_in - e.qty_returned);
          totalIn += e.qty_in;
          totalSold += sold;
          totalSales += sold * Number(e.selling_price_snapshot);
        }
        const totalCashOuts = cashOuts.reduce((acc, c) => acc + Number(c.amount), 0);
        setStats({
          consignorCount: uniqueConsignors.size,
          totalIn,
          totalSold,
          totalSales,
          totalCashOuts,
        });
      }
      setHasLoaded(true);
    } catch (err) {
      const msg = getErrorMessage(err);
      setErrorMsg(msg);
      showToast(msg, "error");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user?.branch_id, today, showToast]);

  useEffect(() => {
    setStaffName(user?.full_name ?? "");
    loadData(false);
  }, [user?.full_name, loadData]);

  async function handleOpenShift(e: React.FormEvent) {
    e.preventDefault();
    if (!user?.branch_id) return;
    if (!staffName.trim()) {
      showToast("Isi nama penjaga yang bertugas hari ini.", "error");
      return;
    }
    setSubmitting(true);
    try {
      const created = await openShift({
        shiftDate: today,
        branchId: user.branch_id,
        staffName: staffName.trim(),
        openedBy: user.id,
        openingCash: parseNumericInput(openingCashText),
      });
      trackEvent("shift_opened", {
        category: "usage",
        user,
        metadata: { opening_cash: created.opening_cash },
      });
      setShift(created);
      setHasLoaded(true);
      showToast("Shift berhasil dibuka. Selamat bekerja!");
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setSubmitting(false);
    }
  }

  if (!user?.branch_id) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center space-y-3 shadow-card">
        <AlertCircle className="w-10 h-10 text-amber-500 mx-auto" />
        <h2 className="text-base font-bold text-slate-900">Akun Belum Terhubung ke Cabang</h2>
        <p className="text-sm text-slate-600">
          Akun owner dapat memantau seluruh cabang dari Dashboard BI.
        </p>
        <Link
          href="/admin/dashboard"
          className="inline-flex items-center justify-center h-11 px-5 rounded-xl bg-brand-royal text-white text-sm font-semibold transition active:scale-[0.98]"
        >
          Ke Dashboard BI
        </Link>
      </div>
    );
  }

  if (loading && !hasLoaded) {
    return <PosCardSkeleton count={3} />;
  }

  if (errorMsg && !hasLoaded) {
    return <ErrorRetryCard message={errorMsg} onRetry={() => loadData(false)} />;
  }

  return (
    <div className="space-y-4">
      <RefreshingBar active={refreshing} />

      {/* Date Card */}
      <div className="flex items-center justify-between gap-2 bg-white rounded-2xl border border-slate-200 px-4 py-3 shadow-card">
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-500">Hari Ini</p>
          <p className="text-sm font-bold text-slate-900 truncate">{formatDateID(today, "full")}</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => loadData(true)}
            disabled={refreshing}
            aria-label="Segarkan data shift"
            className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center transition active:scale-[0.98] disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
          </button>
          <span
            className={`px-3 py-1 rounded-full text-xs font-bold ${
              !shift
                ? "bg-slate-100 text-slate-600"
                : shift.is_locked
                ? "bg-slate-900 text-white"
                : "bg-emerald-50 text-emerald-700 border border-emerald-200"
            }`}
          >
            {!shift ? "Belum Buka" : shift.is_locked ? "Sudah Ditutup" : "Shift Aktif"}
          </span>
        </div>
      </div>

      {/* State 1: Belum Buka Shift */}
      {!shift && (
        <form
          onSubmit={handleOpenShift}
          className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card space-y-5"
        >
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-blue-50 text-brand-royal flex items-center justify-center shrink-0">
              <Clock className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900">Buka Shift Pagi</h1>
              <p className="text-xs text-slate-500">
                Catat nama penjaga &amp; uang kembalian awal di laci.
              </p>
            </div>
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Nama Penjaga Bertugas
              </label>
              <input
                type="text"
                value={staffName}
                onChange={(e) => setStaffName(e.target.value)}
                placeholder="Nama lengkap / panggilan"
                className="w-full h-12 px-4 rounded-xl border border-slate-300 bg-slate-50 text-sm focus:bg-white focus:border-brand-royal focus:ring-2 focus:ring-brand-royal/20 outline-none"
              />
            </div>

            <MoneyInput
              id="opening-cash"
              label="Kas Awal (Uang Kembalian di Laci)"
              value={openingCashText}
              onChange={setOpeningCashText}
              presets={[0, 100000, 200000, 300000]}
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[52px] py-3.5 rounded-xl bg-brand-royal hover:bg-brand-royal-hover text-white font-bold text-sm flex items-center justify-center gap-2 transition active:scale-[0.98] disabled:opacity-60"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Membuka shift...</span>
              </>
            ) : (
              <>
                <span>Buka Shift Sekarang</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>
      )}

      {/* State 2 & 3: Shift Aktif atau Sudah Ditutup */}
      {shift && (
        <>
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-3">
                <div
                  className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                    shift.is_locked
                      ? "bg-slate-100 text-slate-700"
                      : "bg-emerald-50 text-emerald-600"
                  }`}
                >
                  {shift.is_locked ? (
                    <Lock className="w-5 h-5" />
                  ) : (
                    <CheckCircle2 className="w-6 h-6" />
                  )}
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    {shift.is_locked ? "Shift Hari Ini Terkunci" : "Shift Sedang Berjalan"}
                  </h2>
                  <p className="text-xs text-slate-500">
                    Penjaga: {shift.staff_name} • Buka {formatTimeID(shift.opened_at)}
                    {shift.closed_at ? ` • Tutup ${formatTimeID(shift.closed_at)}` : ""}
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                <p className="text-[11px] font-medium text-slate-500">Kas Awal</p>
                <p className="text-base font-extrabold text-slate-900 tabular-nums mt-0.5">
                  {formatRupiah(shift.opening_cash)}
                </p>
              </div>
              <div className="rounded-xl bg-blue-50 border border-blue-200 p-3">
                <p className="text-[11px] font-medium text-blue-700">Total Penjualan</p>
                <p className="text-base font-extrabold text-brand-navy tabular-nums mt-0.5">
                  {formatRupiah(stats.totalSales)}
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                <p className="text-[11px] font-medium text-slate-500">Penitip Aktif</p>
                <p className="text-base font-extrabold text-slate-900 tabular-nums mt-0.5">
                  {formatNumber(stats.consignorCount)} orang
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                <p className="text-[11px] font-medium text-slate-500">Box Laku / Masuk</p>
                <p className="text-base font-extrabold text-slate-900 tabular-nums mt-0.5">
                  {formatNumber(stats.totalSold)} / {formatNumber(stats.totalIn)}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs">
              <span className="font-medium text-amber-900">Kas Keluar Hari Ini</span>
              <span className="font-bold text-amber-900 tabular-nums">
                {formatRupiah(stats.totalCashOuts)}
              </span>
            </div>

            {shift.is_locked && shift.cash_variance !== null && (
              <div
                className={`rounded-xl px-4 py-3 text-sm font-bold flex items-center justify-between border ${
                  shift.cash_variance === 0
                    ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                    : shift.cash_variance < 0
                    ? "bg-red-50 border-red-200 text-red-800"
                    : "bg-amber-50 border-amber-200 text-amber-800"
                }`}
              >
                <span>
                  Selisih Kas (
                  {shift.cash_variance === 0
                    ? "Sesuai"
                    : shift.cash_variance < 0
                    ? "Kurang"
                    : "Lebih"}
                  )
                </span>
                <span className="tabular-nums">{formatRupiah(shift.cash_variance)}</span>
              </div>
            )}
          </div>

          {/* Quick Actions */}
          <div className="grid grid-cols-2 gap-3">
            <Link
              href="/pos/titipan"
              className="bg-white rounded-2xl border border-slate-200 p-4 shadow-card hover:border-brand-royal transition active:scale-[0.98] flex flex-col gap-2"
            >
              <div className="w-10 h-10 rounded-xl bg-blue-50 text-brand-royal flex items-center justify-center">
                <PackageCheck className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm font-bold text-slate-900">Input Titipan</p>
                <p className="text-[11px] text-slate-500">Masuk, sisa &amp; bayar tunai</p>
              </div>
            </Link>

            <Link
              href="/pos/kas-keluar"
              className="bg-white rounded-2xl border border-slate-200 p-4 shadow-card hover:border-amber-500 transition active:scale-[0.98] flex flex-col gap-2"
            >
              <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                <Wallet className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm font-bold text-slate-900">Kas Keluar</p>
                <p className="text-[11px] text-slate-500">Uang makan / gaji harian</p>
              </div>
            </Link>
          </div>
        </>
      )}
    </div>
  );
}
