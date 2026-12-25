"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Lock, Unlock, Image as ImageIcon, Edit3, X, RefreshCw, Loader2 } from "lucide-react";
import { useToast } from "@/components/ui/ToastProvider";
import { Pagination } from "@/components/ui/Pagination";
import { ErrorRetryCard, RefreshingBar, TableSkeleton } from "@/components/ui/Skeleton";
import { listBranches } from "@/lib/services/branches";
import { listShifts, toggleShiftLock, updateShiftAuditAmounts } from "@/lib/services/shifts";
import { listEntriesByShift } from "@/lib/services/consignments";
import { listCashOutsByShift } from "@/lib/services/expenses";
import { formatDateID, formatRupiah, formatTimeID } from "@/lib/domain/pricing";
import { getErrorMessage, parseNumericInput } from "@/lib/utils";
import type { Branch, Shift } from "@/types/database";

export default function AdminShiftsPage() {
  const { showToast } = useToast();
  const [branches, setBranches] = useState<Branch[]>([]);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [branchId, setBranchId] = useState("all");
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [loadingEditId, setLoadingEditId] = useState<string | null>(null);

  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [editing, setEditing] = useState<Shift | null>(null);
  const [editTotals, setEditTotals] = useState({ totalSales: 0, cashConsignors: 0, cashOuts: 0 });
  const [editForm, setEditForm] = useState({
    openingCash: "",
    qrisAmount: "",
    transferAmount: "",
    ownerTransferAmount: "",
    actualCash: "",
    notes: "",
  });
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [br, sh] = await Promise.all([listBranches(true), listShifts({ branchId })]);
      setBranches(br);
      setShifts(sh);
    } catch (err) {
      const msg = getErrorMessage(err);
      setErrorMsg(msg);
      showToast(msg, "error");
    } finally {
      setLoading(false);
    }
  }, [branchId, showToast]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!photoPreview && !editing) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (photoPreview) {
        setPhotoPreview(null);
      } else if (editing && !saving) {
        setEditing(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [photoPreview, editing, saving]);

  async function handleToggleLock(s: Shift) {
    if (togglingId) return;
    setTogglingId(s.id);
    try {
      await toggleShiftLock(s.id, !s.is_locked);
      showToast(s.is_locked ? "Kunci shift dibuka untuk koreksi." : "Shift berhasil dikunci kembali.");
      load();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setTogglingId(null);
    }
  }

  async function openEditModal(s: Shift) {
    if (loadingEditId) return;
    setLoadingEditId(s.id);
    try {
      const [entries, cos] = await Promise.all([listEntriesByShift(s.id), listCashOutsByShift(s.id)]);
      let totalSales = 0;
      let cashConsignors = 0;
      for (const e of entries) {
        const sold = Math.max(0, e.qty_in - e.qty_returned);
        totalSales += sold * Number(e.selling_price_snapshot);
        if (e.payment_method === "cash_pos") cashConsignors += sold * Number(e.cost_price_snapshot);
      }
      const cashOuts = cos.reduce((acc, c) => acc + Number(c.amount), 0);
      setEditTotals({ totalSales, cashConsignors, cashOuts });
      setEditForm({
        openingCash: String(s.opening_cash || 0),
        qrisAmount: String(s.qris_amount || 0),
        transferAmount: String(s.transfer_amount || 0),
        ownerTransferAmount: String(s.owner_transfer_amount || 0),
        actualCash: s.actual_cash === null ? "" : String(s.actual_cash),
        notes: s.notes ?? "",
      });
      setEditing(s);
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setLoadingEditId(null);
    }
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      await updateShiftAuditAmounts(editing.id, {
        openingCash: parseNumericInput(editForm.openingCash),
        qrisAmount: parseNumericInput(editForm.qrisAmount),
        transferAmount: parseNumericInput(editForm.transferAmount),
        ownerTransferAmount: parseNumericInput(editForm.ownerTransferAmount),
        actualCash: editForm.actualCash.trim() === "" ? null : parseNumericInput(editForm.actualCash),
        totalSales: editTotals.totalSales,
        cashPaidToConsignors: editTotals.cashConsignors,
        totalCashOuts: editTotals.cashOuts,
        notes: editForm.notes,
      });
      showToast("Audit kas shift diperbarui.");
      setEditing(null);
      load();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setSaving(false);
    }
  }

  const paginatedShifts = shifts.slice((page - 1) * pageSize, page * pageSize);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl lg:text-2xl font-extrabold text-brand-navy">Monitor Shift &amp; Audit Kas</h1>
          <p className="text-sm text-slate-500">
            Pantau jam buka/tutup, selisih kas, foto bukti, dan buka kunci shift untuk koreksi.
          </p>
        </div>
        <div className="flex gap-2">
          <select
            value={branchId}
            onChange={(e) => {
              setBranchId(e.target.value);
              setPage(1);
            }}
            className="h-10 px-3 rounded-xl border border-slate-300 bg-white text-xs font-semibold"
          >
            <option value="all">Semua Cabang</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
          <button
            onClick={load}
            disabled={loading}
            className="h-10 px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 inline-flex items-center gap-1.5 text-xs font-semibold transition active:scale-[0.98] disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {loading && shifts.length === 0 && !errorMsg ? (
        <TableSkeleton rows={6} cols={8} />
      ) : errorMsg && shifts.length === 0 ? (
        <ErrorRetryCard message={errorMsg} onRetry={load} />
      ) : (
        <>
          <RefreshingBar active={loading && shifts.length > 0} label="Memperbarui data shift..." />
          <div className={`bg-white rounded-2xl border border-slate-200 shadow-card overflow-hidden transition-opacity ${loading && shifts.length > 0 ? "opacity-75" : "opacity-100"}`}>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <th className="text-left font-bold px-4 py-3">Tanggal</th>
                    <th className="text-left font-bold px-3 py-3">Cabang &amp; Penjaga</th>
                    <th className="text-center font-bold px-3 py-3">Jam</th>
                    <th className="text-right font-bold px-3 py-3">Kas Seharusnya</th>
                    <th className="text-right font-bold px-3 py-3">Kas Aktual</th>
                    <th className="text-right font-bold px-3 py-3">Selisih</th>
                    <th className="text-center font-bold px-3 py-3">Status</th>
                    <th className="text-right font-bold px-4 py-3">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {shifts.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="text-center py-8 text-slate-400">
                        Belum ada riwayat shift.
                      </td>
                    </tr>
                  ) : (
                    paginatedShifts.map((s) => (
                      <tr key={s.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-semibold text-slate-900 whitespace-nowrap">
                          {formatDateID(s.shift_date, "short")}
                        </td>
                        <td className="px-3 py-3">
                          <p className="font-bold text-slate-900">{s.branch?.name ?? "-"}</p>
                          <p className="text-[11px] text-slate-500">{s.staff_name}</p>
                        </td>
                        <td className="px-3 py-3 text-center whitespace-nowrap text-slate-600">
                          {formatTimeID(s.opened_at)} – {formatTimeID(s.closed_at)}
                        </td>
                        <td className="px-3 py-3 text-right font-semibold">
                          {formatRupiah(s.expected_cash)}
                        </td>
                        <td className="px-3 py-3 text-right">
                          {s.actual_cash === null ? (
                            <span className="text-slate-400">-</span>
                          ) : (
                            formatRupiah(s.actual_cash)
                          )}
                        </td>
                        <td className="px-3 py-3 text-right font-bold">
                          {s.cash_variance === null ? (
                            <span className="text-slate-400">-</span>
                          ) : (
                            <span
                              className={
                                s.cash_variance === 0
                                  ? "text-emerald-700"
                                  : s.cash_variance < 0
                                  ? "text-red-600"
                                  : "text-amber-600"
                              }
                            >
                              {formatRupiah(s.cash_variance)}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3 text-center">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                              s.is_locked
                                ? "bg-slate-900 text-white"
                                : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            }`}
                          >
                            {s.is_locked ? "Terkunci" : "Terbuka"}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {s.proof_photo_url && (
                              <button
                                onClick={() => setPhotoPreview(s.proof_photo_url)}
                                className="p-1.5 rounded-lg bg-blue-50 text-brand-royal hover:bg-blue-100 transition active:scale-[0.98]"
                                title="Lihat Foto Bukti"
                              >
                                <ImageIcon className="w-4 h-4" />
                              </button>
                            )}
                            <button
                              onClick={() => openEditModal(s)}
                              disabled={loadingEditId === s.id}
                              className="p-1.5 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 transition active:scale-[0.98] disabled:opacity-60"
                              title="Koreksi Audit Kas"
                            >
                              {loadingEditId === s.id ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <Edit3 className="w-4 h-4" />
                              )}
                            </button>
                            <button
                              onClick={() => handleToggleLock(s)}
                              disabled={togglingId === s.id}
                              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition active:scale-[0.98] disabled:opacity-60 ${
                                s.is_locked
                                  ? "bg-amber-50 text-amber-800 border border-amber-200"
                                  : "bg-slate-100 text-slate-700"
                              }`}
                            >
                              {togglingId === s.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : s.is_locked ? (
                                <Unlock className="w-3.5 h-3.5" />
                              ) : (
                                <Lock className="w-3.5 h-3.5" />
                              )}
                              <span>{s.is_locked ? "Buka" : "Kunci"}</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <Pagination
              totalItems={shifts.length}
              currentPage={page}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={setPageSize}
              pageSizeOptions={[15, 25, 50]}
              itemLabel="shift"
            />
          </div>
        </>
      )}

      {/* Photo Preview Lightbox */}
      {photoPreview && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/80 flex items-center justify-center p-4"
          onClick={() => setPhotoPreview(null)}
        >
          <div className="relative max-w-2xl w-full bg-white rounded-2xl p-2" onClick={(e) => e.stopPropagation()}>
            <button
              onClick={() => setPhotoPreview(null)}
              aria-label="Tutup foto"
              className="absolute top-3 right-3 w-8 h-8 rounded-full bg-slate-900/70 text-white flex items-center justify-center transition active:scale-[0.98]"
            >
              <X className="w-4 h-4" />
            </button>
            <img src={photoPreview} alt="Bukti tutup shift" className="w-full max-h-[80vh] object-contain rounded-xl" />
          </div>
        </div>
      )}

      {/* Edit Audit Modal */}
      {editing && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onClick={() => {
            if (!saving) setEditing(null);
          }}
        >
          <form
            onSubmit={handleSaveEdit}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">Koreksi Audit Kas</h3>
                <p className="text-xs text-slate-500">
                  {editing.branch?.name} • {formatDateID(editing.shift_date, "short")}
                </p>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => setEditing(null)}
                aria-label="Tutup"
                className="p-1 text-slate-500 hover:text-slate-800 transition active:scale-[0.98] disabled:opacity-40"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs space-y-1">
              <div className="flex justify-between">
                <span>Total Penjualan</span>
                <span className="font-bold">{formatRupiah(editTotals.totalSales)}</span>
              </div>
              <div className="flex justify-between">
                <span>Bayar Member (Tunai)</span>
                <span className="font-bold">{formatRupiah(editTotals.cashConsignors)}</span>
              </div>
              <div className="flex justify-between">
                <span>Kas Keluar Laci</span>
                <span className="font-bold">{formatRupiah(editTotals.cashOuts)}</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              {[
                { key: "openingCash" as const, label: "Kas Awal" },
                { key: "qrisAmount" as const, label: "QRIS" },
                { key: "transferAmount" as const, label: "Transfer" },
                { key: "ownerTransferAmount" as const, label: "Setoran Transfer" },
              ].map((fld) => (
                <div key={fld.key}>
                  <label className="block font-semibold text-slate-600 mb-1">{fld.label}</label>
                  <input
                    type="number"
                    value={editForm[fld.key]}
                    onChange={(e) => setEditForm((p) => ({ ...p, [fld.key]: e.target.value }))}
                    className="w-full h-10 px-3 rounded-xl border border-slate-300 tabular-nums"
                  />
                </div>
              ))}
              <div className="col-span-2">
                <label className="block font-semibold text-slate-600 mb-1">Kas Aktual (kosongkan jika belum)</label>
                <input
                  type="number"
                  value={editForm.actualCash}
                  onChange={(e) => setEditForm((p) => ({ ...p, actualCash: e.target.value }))}
                  className="w-full h-10 px-3 rounded-xl border border-brand-royal tabular-nums font-bold"
                />
              </div>
              <div className="col-span-2">
                <label className="block font-semibold text-slate-600 mb-1">Catatan</label>
                <input
                  type="text"
                  value={editForm.notes}
                  onChange={(e) => setEditForm((p) => ({ ...p, notes: e.target.value }))}
                  className="w-full h-10 px-3 rounded-xl border border-slate-300"
                />
              </div>
            </div>

            <div className="flex gap-2 justify-end">
              <button
                type="button"
                disabled={saving}
                onClick={() => setEditing(null)}
                className="h-10 px-4 rounded-xl border border-slate-300 text-xs font-semibold transition active:scale-[0.98] disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="h-10 px-4 rounded-xl bg-brand-royal text-white text-xs font-bold inline-flex items-center gap-1.5 transition active:scale-[0.98] disabled:opacity-60"
              >
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{saving ? "Menyimpan..." : "Simpan Koreksi"}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
