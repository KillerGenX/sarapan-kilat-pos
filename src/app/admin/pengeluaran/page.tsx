"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, Trash2, Edit3, X, Camera, Image as ImageIcon, Loader2 } from "lucide-react";
import { useToast } from "@/components/ui/ToastProvider";
import { MoneyInput } from "@/components/ui/MoneyInput";
import { Pagination } from "@/components/ui/Pagination";
import { ErrorRetryCard, RefreshingBar, TableSkeleton } from "@/components/ui/Skeleton";
import { listBranches } from "@/lib/services/branches";
import {
  createOwnerExpense,
  deleteOwnerExpense,
  listCashOutsByRange,
  listOwnerExpenses,
  updateOwnerExpense,
} from "@/lib/services/expenses";
import { uploadProofPhoto } from "@/lib/supabase/client";
import { formatDateID, formatRupiah } from "@/lib/domain/pricing";
import { getErrorMessage, getTodayISO, parseNumericInput } from "@/lib/utils";
import type { Branch, CashOut, OwnerExpense } from "@/types/database";

const OWNER_CATS = [
  "Gaji Karyawan",
  "Uang Makan",
  "Sewa / Lahan",
  "Plastik & Kemasan",
  "Listrik & Air",
  "Transportasi / BBM",
  "Peralatan",
  "Lainnya",
];

export default function AdminPengeluaranPage() {
  const { showToast } = useToast();
  const [tab, setTab] = useState<"owner" | "pos">("owner");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [ownerItems, setOwnerItems] = useState<OwnerExpense[]>([]);
  const [posItems, setPosItems] = useState<CashOut[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<OwnerExpense | null>(null);
  const [form, setForm] = useState({
    expenseDate: getTodayISO(),
    branchId: "",
    category: "Gaji Karyawan",
    description: "",
    amountText: "",
  });
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [br, oe, co] = await Promise.all([
        listBranches(true),
        listOwnerExpenses(),
        listCashOutsByRange({}),
      ]);
      setBranches(br);
      setOwnerItems(oe);
      setPosItems(co);
    } catch (err) {
      const msg = getErrorMessage(err);
      setErrorMsg(msg);
      showToast(msg, "error");
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!modalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !saving) setModalOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [modalOpen, saving]);

  function openNew() {
    setEditing(null);
    setForm({
      expenseDate: getTodayISO(),
      branchId: "",
      category: "Gaji Karyawan",
      description: "",
      amountText: "",
    });
    setPhotoFile(null);
    setModalOpen(true);
  }

  function openEdit(item: OwnerExpense) {
    setEditing(item);
    setForm({
      expenseDate: item.expense_date,
      branchId: item.branch_id ?? "",
      category: item.category,
      description: item.description,
      amountText: item.amount.toLocaleString("id-ID"),
    });
    setPhotoFile(null);
    setModalOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const amount = parseNumericInput(form.amountText);
    if (amount <= 0) {
      showToast("Nominal pengeluaran harus lebih dari 0.", "error");
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        await updateOwnerExpense(editing.id, {
          expenseDate: form.expenseDate,
          branchId: form.branchId || null,
          category: form.category,
          description: form.description,
          amount,
        });
        showToast("Pengeluaran diperbarui.");
      } else {
        let proofUrl: string | null = null;
        if (photoFile) {
          proofUrl = await uploadProofPhoto(photoFile, "owner-expenses");
        }
        await createOwnerExpense({
          expenseDate: form.expenseDate,
          branchId: form.branchId || null,
          category: form.category,
          description: form.description,
          amount,
          proofPhotoUrl: proofUrl,
        });
        showToast("Pengeluaran owner dicatat.");
      }
      setModalOpen(false);
      load();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    if (deletingId) return;
    if (!window.confirm("Hapus catatan pengeluaran ini?")) return;
    setDeletingId(id);
    try {
      await deleteOwnerExpense(id);
      showToast("Pengeluaran dihapus.");
      load();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setDeletingId(null);
    }
  }

  const totalOwner = ownerItems.reduce((a, x) => a + Number(x.amount), 0);
  const totalPos = posItems.reduce((a, x) => a + Number(x.amount), 0);
  const hasData = ownerItems.length > 0 || posItems.length > 0;
  const paginatedOwner = ownerItems.slice((page - 1) * pageSize, page * pageSize);
  const paginatedPos = posItems.slice((page - 1) * pageSize, page * pageSize);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl lg:text-2xl font-extrabold text-brand-navy">Pengeluaran</h1>
          <p className="text-sm text-slate-500">
            Kelola pengeluaran di luar laci cabang (gaji transfer, sewa, dll.) &amp; pantau Kas Keluar harian.
          </p>
        </div>
        {tab === "owner" && (
          <button
            onClick={openNew}
            className="h-10 px-4 rounded-xl bg-brand-royal text-white text-xs font-bold inline-flex items-center gap-1.5 self-start sm:self-auto transition active:scale-[0.98]"
          >
            <Plus className="w-4 h-4" /> Tambah Pengeluaran
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-card">
          <p className="text-[11px] font-semibold text-slate-500">Pengeluaran Lain (Owner)</p>
          <p className="text-lg font-extrabold text-brand-navy tabular-nums mt-0.5">
            {formatRupiah(totalOwner)}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-card">
          <p className="text-[11px] font-semibold text-slate-500">Kas Keluar Cabang (Laci)</p>
          <p className="text-lg font-extrabold text-amber-700 tabular-nums mt-0.5">
            {formatRupiah(totalPos)}
          </p>
        </div>
      </div>

      <div className="inline-flex bg-slate-200/70 p-1 rounded-xl">
        <button
          onClick={() => {
            setTab("owner");
            setPage(1);
          }}
          className={`px-4 h-9 rounded-lg text-xs font-bold transition active:scale-[0.98] ${
            tab === "owner" ? "bg-white text-brand-navy shadow-sm" : "text-slate-600"
          }`}
        >
          Pengeluaran Lain (Owner)
        </button>
        <button
          onClick={() => {
            setTab("pos");
            setPage(1);
          }}
          className={`px-4 h-9 rounded-lg text-xs font-bold transition active:scale-[0.98] ${
            tab === "pos" ? "bg-white text-brand-navy shadow-sm" : "text-slate-600"
          }`}
        >
          Audit Kas Keluar Cabang
        </button>
      </div>

      {loading && !hasData && !errorMsg ? (
        <TableSkeleton rows={5} cols={6} />
      ) : errorMsg && !hasData ? (
        <ErrorRetryCard message={errorMsg} onRetry={load} />
      ) : (
        <>
          <RefreshingBar active={loading && hasData} label="Memperbarui data pengeluaran..." />
          <div className={`bg-white rounded-2xl border border-slate-200 shadow-card overflow-hidden transition-opacity ${loading && hasData ? "opacity-75" : "opacity-100"}`}>
            <div className="overflow-x-auto">
              {tab === "owner" ? (
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                      <th className="text-left font-bold px-4 py-3">Tanggal</th>
                      <th className="text-left font-bold px-3 py-3">Cabang / Unit</th>
                      <th className="text-left font-bold px-3 py-3">Kategori</th>
                      <th className="text-left font-bold px-3 py-3">Keterangan</th>
                      <th className="text-right font-bold px-3 py-3">Nominal</th>
                      <th className="text-right font-bold px-4 py-3">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    {ownerItems.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="text-center py-8 text-slate-400">Belum ada pengeluaran owner.</td>
                      </tr>
                    ) : (
                      paginatedOwner.map((it) => (
                        <tr key={it.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3 font-medium whitespace-nowrap">{formatDateID(it.expense_date, "short")}</td>
                          <td className="px-3 py-3 font-semibold">{it.branch?.name ?? "Umum (Pusat)"}</td>
                          <td className="px-3 py-3">{it.category}</td>
                          <td className="px-3 py-3 text-slate-600">{it.description || "-"}</td>
                          <td className="px-3 py-3 text-right font-bold text-slate-900">{formatRupiah(it.amount)}</td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {it.proof_photo_url && (
                                <a href={it.proof_photo_url} target="_blank" rel="noreferrer" className="p-1.5 rounded-lg bg-blue-50 text-brand-royal transition active:scale-[0.98]">
                                  <ImageIcon className="w-4 h-4" />
                                </a>
                              )}
                              <button onClick={() => openEdit(it)} className="p-1.5 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 transition active:scale-[0.98]">
                                <Edit3 className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => handleDelete(it.id)}
                                disabled={deletingId === it.id}
                                className="p-1.5 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 transition active:scale-[0.98] disabled:opacity-60"
                                title="Hapus pengeluaran"
                              >
                                {deletingId === it.id ? (
                                  <Loader2 className="w-4 h-4 animate-spin" />
                                ) : (
                                  <Trash2 className="w-4 h-4" />
                                )}
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              ) : (
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                      <th className="text-left font-bold px-4 py-3">Tanggal</th>
                      <th className="text-left font-bold px-3 py-3">Cabang</th>
                      <th className="text-left font-bold px-3 py-3">Kategori</th>
                      <th className="text-left font-bold px-3 py-3">Keterangan</th>
                      <th className="text-right font-bold px-3 py-3">Nominal</th>
                      <th className="text-right font-bold px-4 py-3">Bukti</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    {posItems.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="text-center py-8 text-slate-400">Belum ada kas keluar dari cabang.</td>
                      </tr>
                    ) : (
                      paginatedPos.map((it) => (
                        <tr key={it.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3 font-medium whitespace-nowrap">{formatDateID(it.shift_date, "short")}</td>
                          <td className="px-3 py-3 font-semibold">{it.branch?.name ?? "-"}</td>
                          <td className="px-3 py-3">{it.category}</td>
                          <td className="px-3 py-3 text-slate-600">{it.description || "-"}</td>
                          <td className="px-3 py-3 text-right font-bold text-amber-800">{formatRupiah(it.amount)}</td>
                          <td className="px-4 py-3 text-right">
                            {it.proof_photo_url ? (
                              <a href={it.proof_photo_url} target="_blank" rel="noreferrer" className="text-brand-royal font-semibold">
                                Foto
                              </a>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              )}
            </div>
            <Pagination
              totalItems={tab === "owner" ? ownerItems.length : posItems.length}
              currentPage={page}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={setPageSize}
              pageSizeOptions={[15, 25, 50]}
              itemLabel="catatan"
            />
          </div>
        </>
      )}

      {/* Add/Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onClick={() => {
            if (!saving) setModalOpen(false);
          }}
        >
          <form
            onSubmit={handleSubmit}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {editing ? "Edit Pengeluaran" : "Tambah Pengeluaran Owner"}
              </h3>
              <button
                type="button"
                disabled={saving}
                onClick={() => setModalOpen(false)}
                aria-label="Tutup"
                className="p-1 text-slate-500 hover:text-slate-800 transition active:scale-[0.98] disabled:opacity-40"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Tanggal</label>
                <input
                  type="date"
                  value={form.expenseDate}
                  onChange={(e) => setForm((p) => ({ ...p, expenseDate: e.target.value }))}
                  className="w-full h-10 px-3 rounded-xl border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Cabang / Unit</label>
                <select
                  value={form.branchId}
                  onChange={(e) => setForm((p) => ({ ...p, branchId: e.target.value }))}
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-white"
                >
                  <option value="">Umum (Semua Cabang / Pusat)</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Kategori</label>
                <select
                  value={form.category}
                  onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-white"
                >
                  {OWNER_CATS.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <MoneyInput
                label="Nominal"
                value={form.amountText}
                onChange={(val) => setForm((p) => ({ ...p, amountText: val }))}
                required
              />
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Keterangan</label>
                <input
                  type="text"
                  placeholder="Contoh: Gaji bulanan / sewa lahan"
                  value={form.description}
                  onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                  className="w-full h-10 px-3 rounded-xl border border-slate-300"
                />
              </div>
              {!editing && (
                <label className="flex items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-2.5 text-slate-600 font-semibold cursor-pointer">
                  <Camera className="w-4 h-4" />
                  <span className="truncate">{photoFile ? photoFile.name : "Upload foto bukti (opsional)"}</span>
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => setPhotoFile(e.target.files?.[0] ?? null)} />
                </label>
              )}
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => setModalOpen(false)}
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
                <span>{saving ? (photoFile ? "Mengunggah foto..." : "Menyimpan...") : "Simpan"}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
