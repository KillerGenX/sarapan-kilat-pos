"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Lock, Camera, CheckCircle2, AlertCircle, Image as ImageIcon, Loader2, RefreshCw } from "lucide-react";
import { useAuth } from "@/lib/auth/session";
import { useToast } from "@/components/ui/ToastProvider";
import { MoneyInput } from "@/components/ui/MoneyInput";
import { ErrorRetryCard, PosCardSkeleton, RefreshingBar } from "@/components/ui/Skeleton";
import { closeShift, getShiftByDateAndBranch } from "@/lib/services/shifts";
import { listEntriesByShift } from "@/lib/services/consignments";
import { listCashOutsByShift } from "@/lib/services/expenses";
import { trackEvent } from "@/lib/services/tracker";
import { uploadProofPhoto } from "@/lib/supabase/client";
import { calculateShiftCashAudit } from "@/lib/domain/cashAudit";
import { formatRupiah } from "@/lib/domain/pricing";
import { getErrorMessage, getTodayISO, parseNumericInput } from "@/lib/utils";
import type { Shift } from "@/types/database";

export default function PosTutupShiftPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const today = getTodayISO();

  const [shift, setShift] = useState<Shift | null>(null);
  const [totalSales, setTotalSales] = useState(0);
  const [cashPaidConsignors, setCashPaidConsignors] = useState(0);
  const [totalCashOuts, setTotalCashOuts] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const [qrisText, setQrisText] = useState("");
  const [transferText, setTransferText] = useState("");
  const [ownerTfText, setOwnerTfText] = useState("");
  const [actualCashText, setActualCashText] = useState("");
  const [notes, setNotes] = useState("");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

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
      const s = await getShiftByDateAndBranch(today, user.branch_id);
      setShift(s);
      if (s) {
        const [entries, cashOuts] = await Promise.all([
          listEntriesByShift(s.id),
          listCashOutsByShift(s.id),
        ]);
        let sales = 0;
        let cashCons = 0;
        for (const e of entries) {
          const sold = Math.max(0, e.qty_in - e.qty_returned);
          sales += sold * Number(e.selling_price_snapshot);
          if (e.payment_method === "cash_pos") {
            cashCons += sold * Number(e.cost_price_snapshot);
          }
        }
        setTotalSales(sales);
        setCashPaidConsignors(cashCons);
        setTotalCashOuts(cashOuts.reduce((acc, c) => acc + Number(c.amount), 0));

        setQrisText(s.qris_amount ? s.qris_amount.toLocaleString("id-ID") : "");
        setTransferText(s.transfer_amount ? s.transfer_amount.toLocaleString("id-ID") : "");
        setOwnerTfText(s.owner_transfer_amount ? s.owner_transfer_amount.toLocaleString("id-ID") : "");
        setActualCashText(
          s.actual_cash !== null && s.actual_cash !== undefined
            ? s.actual_cash.toLocaleString("id-ID")
            : ""
        );
        setNotes(s.notes ?? "");
      }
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
    loadData(false);
  }, [loadData]);

  useEffect(() => {
    if (!confirmOpen) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !submitting) {
        setConfirmOpen(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [confirmOpen, submitting]);

  const audit = useMemo(() => {
    const actualVal = actualCashText.trim() === "" ? null : parseNumericInput(actualCashText);
    return calculateShiftCashAudit({
      openingCash: shift?.opening_cash ?? 0,
      totalSales,
      qrisAmount: parseNumericInput(qrisText),
      transferAmount: parseNumericInput(transferText),
      cashPaidToConsignors: cashPaidConsignors,
      totalCashOuts,
      ownerTransferAmount: parseNumericInput(ownerTfText),
      actualCash: actualVal,
    });
  }, [shift?.opening_cash, totalSales, qrisText, transferText, cashPaidConsignors, totalCashOuts, ownerTfText, actualCashText]);

  async function handleConfirmClose() {
    if (!shift) return;
    if (actualCashText.trim() === "") {
      showToast("Isi Kas Aktual (uang tunai di laci) terlebih dahulu.", "error");
      return;
    }
    setSubmitting(true);
    try {
      let proofUrl: string | null | undefined = undefined;
      if (photoFile) {
        proofUrl = await uploadProofPhoto(photoFile, "shifts");
      }
      const updated = await closeShift({
        shiftId: shift.id,
        openingCash: shift.opening_cash,
        totalSales,
        qrisAmount: parseNumericInput(qrisText),
        transferAmount: parseNumericInput(transferText),
        cashPaidToConsignors: cashPaidConsignors,
        totalCashOuts,
        ownerTransferAmount: parseNumericInput(ownerTfText),
        actualCash: parseNumericInput(actualCashText),
        proofPhotoUrl: proofUrl,
        notes,
      });
      trackEvent("shift_closed", {
        category: "usage",
        user,
        metadata: { variance: updated.cash_variance },
      });
      setShift(updated);
      setConfirmOpen(false);
      showToast("Shift ditutup & dikunci. Terima kasih!");
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading && !shift) {
    return <PosCardSkeleton count={3} />;
  }

  if (errorMsg && !shift) {
    return <ErrorRetryCard message={errorMsg} onRetry={() => loadData(false)} />;
  }

  if (!shift) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center space-y-3 shadow-card">
        <AlertCircle className="w-10 h-10 text-amber-500 mx-auto" />
        <h2 className="text-base font-bold text-slate-900">Shift Belum Dibuka</h2>
        <Link
          href="/pos/shift"
          className="inline-flex items-center justify-center h-11 px-5 rounded-xl bg-brand-royal text-white text-sm font-semibold transition active:scale-[0.98]"
        >
          Buka Shift Sekarang
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <RefreshingBar active={refreshing} />

      {shift.is_locked && (
        <div className="rounded-xl bg-slate-900 text-white px-4 py-3 text-xs flex items-center gap-2">
          <Lock className="w-4 h-4 shrink-0" />
          <span>Shift ini sudah ditutup &amp; terkunci. Hanya owner yang dapat membuka kunci.</span>
        </div>
      )}

      {/* Auto Summary */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-900">Ringkasan Otomatis</h2>
          <button
            type="button"
            onClick={() => loadData(true)}
            disabled={refreshing}
            aria-label="Segarkan ringkasan shift"
            className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 text-[11px] font-semibold transition active:scale-[0.98] disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>
        <div className="space-y-2 text-sm">
          <div className="flex justify-between">
            <span className="text-slate-600">Kas Awal</span>
            <span className="font-semibold tabular-nums">{formatRupiah(shift.opening_cash)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-600">Total Penjualan</span>
            <span className="font-bold text-brand-navy tabular-nums">{formatRupiah(totalSales)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-600">Penjualan Tunai</span>
            <span className="font-semibold tabular-nums">{formatRupiah(audit.cashSales)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-600">Bayar Penitip (Tunai)</span>
            <span className="font-semibold text-red-700 tabular-nums">
              - {formatRupiah(cashPaidConsignors)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-600">Kas Keluar</span>
            <span className="font-semibold text-red-700 tabular-nums">
              - {formatRupiah(totalCashOuts)}
            </span>
          </div>
          <div className="flex justify-between pt-2.5 border-t border-slate-200 text-base">
            <span className="font-bold text-slate-900">Kas Seharusnya</span>
            <span className="font-extrabold text-brand-navy tabular-nums">
              {formatRupiah(audit.expectedCash)}
            </span>
          </div>
        </div>
      </div>

      {/* Inputs */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card space-y-4">
        <h2 className="text-base font-bold text-slate-900">Input Tutup Shift</h2>
        <MoneyInput
          label="QRIS (Total masuk hari ini)"
          value={qrisText}
          onChange={setQrisText}
          disabled={shift.is_locked}
        />
        <MoneyInput
          label="Transfer (Pembeli bayar via transfer)"
          value={transferText}
          onChange={setTransferText}
          disabled={shift.is_locked}
        />
        <MoneyInput
          label="Setoran Transfer (Uang tunai yang sudah ditransfer ke owner)"
          value={ownerTfText}
          onChange={setOwnerTfText}
          disabled={shift.is_locked}
        />
        <MoneyInput
          label="Kas Aktual (Uang tunai fisik di laci sekarang)"
          hint="Hitung semua uang tunai yang ada di laci saat tutup."
          value={actualCashText}
          onChange={setActualCashText}
          disabled={shift.is_locked}
          highlight
        />

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Catatan (opsional)</label>
          <textarea
            rows={2}
            disabled={shift.is_locked}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Catatan tambahan bila ada selisih..."
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-sm focus:bg-white focus:border-brand-royal outline-none disabled:bg-slate-100"
          />
        </div>

        {!shift.is_locked && (
          <label className="flex items-center gap-2.5 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3.5 py-2.5 text-xs font-semibold text-slate-600 cursor-pointer hover:border-brand-royal">
            <Camera className="w-4 h-4 text-slate-500" />
            <span className="truncate">
              {photoFile ? photoFile.name : "Upload foto bukti QRIS / kas (opsional)"}
            </span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => setPhotoFile(e.target.files?.[0] ?? null)}
            />
          </label>
        )}

        {shift.proof_photo_url && (
          <a
            href={shift.proof_photo_url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-royal"
          >
            <ImageIcon className="w-4 h-4" /> Lihat Foto Bukti Tutup Shift
          </a>
        )}
      </div>

      {/* Live Variance Banner */}
      {audit.status !== "belum_diisi" && (
        <div
          className={`rounded-2xl p-4 border flex items-center justify-between ${
            audit.status === "sesuai"
              ? "bg-emerald-50 border-emerald-200 text-emerald-900"
              : audit.status === "kurang"
              ? "bg-red-50 border-red-200 text-red-900"
              : "bg-amber-50 border-amber-200 text-amber-900"
          }`}
        >
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide">Selisih Kas</p>
            <p className="text-sm font-bold">
              {audit.status === "sesuai"
                ? "Sesuai (Cocok 100%)"
                : audit.status === "kurang"
                ? "Kas Kurang"
                : "Kas Lebih"}
            </p>
          </div>
          <p className="text-2xl font-extrabold tabular-nums">
            {formatRupiah(audit.variance ?? 0)}
          </p>
        </div>
      )}

      {!shift.is_locked && (
        <button
          type="button"
          onClick={() => {
            if (actualCashText.trim() === "") {
              showToast("Isi Kas Aktual terlebih dahulu.", "error");
              return;
            }
            setConfirmOpen(true);
          }}
          className="w-full min-h-[52px] py-3.5 rounded-xl bg-brand-navy hover:bg-brand-navy-light text-white font-bold text-sm flex items-center justify-center gap-2 transition active:scale-[0.98]"
        >
          <Lock className="w-4 h-4" />
          <span>Tutup &amp; Kunci Shift</span>
        </button>
      )}

      {/* Confirmation Modal */}
      {confirmOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onClick={() => {
            if (!submitting) setConfirmOpen(false);
          }}
        >
          <div
            className="bg-white rounded-2xl max-w-sm w-full p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-blue-50 text-brand-royal flex items-center justify-center">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Konfirmasi Tutup Shift</h3>
                <p className="text-xs text-slate-500">Data akan dikunci setelah disimpan.</p>
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-sm space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-600">Kas Seharusnya</span>
                <span className="font-bold tabular-nums">{formatRupiah(audit.expectedCash)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Kas Aktual</span>
                <span className="font-bold tabular-nums">
                  {formatRupiah(parseNumericInput(actualCashText))}
                </span>
              </div>
              <div className="flex justify-between pt-1.5 border-t border-slate-200 font-bold">
                <span>Selisih Kas</span>
                <span
                  className={
                    audit.status === "sesuai"
                      ? "text-emerald-700"
                      : audit.status === "kurang"
                      ? "text-red-700"
                      : "text-amber-700"
                  }
                >
                  {formatRupiah(audit.variance ?? 0)}
                </span>
              </div>
            </div>
            <div className="flex gap-2.5">
              <button
                type="button"
                disabled={submitting}
                onClick={() => !submitting && setConfirmOpen(false)}
                className="h-11 px-5 shrink-0 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 transition active:scale-[0.98] disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmClose}
                disabled={submitting}
                className="h-11 px-3 flex-1 min-w-0 rounded-xl bg-brand-navy hover:bg-brand-navy-light text-white text-sm font-bold flex items-center justify-center gap-2 transition active:scale-[0.98] disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    <span className="truncate text-xs sm:text-sm">
                      {photoFile ? "Mengunggah foto & menutup..." : "Menyimpan & mengunci..."}
                    </span>
                  </>
                ) : (
                  <span>Ya, Tutup</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
