"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Plus, Trash2, Lock, AlertCircle, Camera, Image as ImageIcon } from "lucide-react";
import { useAuth } from "@/lib/auth/session";
import { useToast } from "@/components/ui/ToastProvider";
import { getShiftByDateAndBranch } from "@/lib/services/shifts";
import { createCashOut, deleteCashOut, listCashOutsByShift } from "@/lib/services/expenses";
import { uploadProofPhoto } from "@/lib/supabase/client";
import { formatRupiah, formatTimeID } from "@/lib/domain/pricing";
import { getErrorMessage, getTodayISO, parseNumericInput } from "@/lib/utils";
import type { CashOut, Shift } from "@/types/database";

const CATEGORIES = ["Uang Makan", "Gaji Harian", "Plastik & Kemasan", "Lainnya"];

export default function PosKasKeluarPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const today = getTodayISO();

  const [shift, setShift] = useState<Shift | null>(null);
  const [items, setItems] = useState<CashOut[]>([]);
  const [loading, setLoading] = useState(true);

  const [category, setCategory] = useState("Uang Makan");
  const [description, setDescription] = useState("");
  const [amountText, setAmountText] = useState("10.000");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    if (!user?.branch_id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const s = await getShiftByDateAndBranch(today, user.branch_id);
      setShift(s);
      if (s) {
        setItems(await listCashOutsByShift(s.id));
      }
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setLoading(false);
    }
  }, [user?.branch_id, today, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!shift || shift.is_locked) return;
    const amount = parseNumericInput(amountText);
    if (amount <= 0) {
      showToast("Masukkan nominal kas keluar yang valid.", "error");
      return;
    }
    setSaving(true);
    try {
      let proofUrl: string | null = null;
      if (photoFile) {
        proofUrl = await uploadProofPhoto(photoFile, "cash-outs");
      }
      await createCashOut({
        shiftId: shift.id,
        shiftDate: shift.shift_date,
        branchId: shift.branch_id,
        category,
        description,
        amount,
        proofPhotoUrl: proofUrl,
      });
      setDescription("");
      setAmountText("");
      setPhotoFile(null);
      setItems(await listCashOutsByShift(shift.id));
      showToast("Kas keluar berhasil dicatat.");
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    if (!shift || shift.is_locked) return;
    try {
      await deleteCashOut(id);
      setItems((prev) => prev.filter((item) => item.id !== id));
      showToast("Catatan dihapus.");
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    }
  }

  const totalOut = items.reduce((acc, i) => acc + Number(i.amount), 0);

  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center shadow-card">
        <div className="w-7 h-7 border-2 border-brand-royal border-t-transparent rounded-full animate-spin mx-auto" />
      </div>
    );
  }

  if (!shift) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center space-y-3 shadow-card">
        <AlertCircle className="w-10 h-10 text-amber-500 mx-auto" />
        <h2 className="text-base font-bold text-slate-900">Shift Belum Dibuka</h2>
        <Link
          href="/pos/shift"
          className="inline-flex items-center justify-center h-11 px-5 rounded-xl bg-brand-royal text-white text-sm font-semibold"
        >
          Buka Shift Sekarang
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-center justify-between">
        <div>
          <p className="text-xs font-semibold text-amber-800">Total Kas Keluar Hari Ini</p>
          <p className="text-[11px] text-amber-700">Diambil dari uang laci cabang</p>
        </div>
        <p className="text-xl font-extrabold text-amber-900 tabular-nums">
          {formatRupiah(totalOut)}
        </p>
      </div>

      {!shift.is_locked ? (
        <form
          onSubmit={handleSubmit}
          className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card space-y-4"
        >
          <h2 className="text-base font-bold text-slate-900">Catat Kas Keluar</h2>

          <div>
            <p className="text-xs font-semibold text-slate-600 mb-1.5">Kategori</p>
            <div className="grid grid-cols-2 gap-2">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setCategory(cat);
                    if (cat === "Uang Makan" && !amountText) setAmountText("10.000");
                  }}
                  className={`h-10 rounded-xl border text-xs font-bold transition ${
                    category === cat
                      ? "bg-brand-navy text-white border-brand-navy"
                      : "bg-slate-50 text-slate-700 border-slate-200"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Nominal</label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-500">
                Rp
              </span>
              <input
                type="text"
                inputMode="numeric"
                placeholder="0"
                value={amountText}
                onChange={(e) => {
                  const num = parseNumericInput(e.target.value);
                  setAmountText(num ? num.toLocaleString("id-ID") : "");
                }}
                className="w-full h-12 pl-10 pr-4 rounded-xl border border-slate-300 bg-slate-50 text-base font-bold tabular-nums focus:bg-white focus:border-brand-royal focus:ring-2 focus:ring-brand-royal/20 outline-none"
              />
            </div>
            <div className="flex gap-2 mt-2">
              {[10000, 15000, 20000, 50000].map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setAmountText(v.toLocaleString("id-ID"))}
                  className="flex-1 py-1.5 rounded-lg bg-slate-100 text-[11px] font-semibold text-slate-700"
                >
                  {v / 1000}rb
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Keterangan (opsional)
            </label>
            <input
              type="text"
              placeholder="Contoh: Uang makan Dilla"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl border border-slate-300 bg-slate-50 text-sm focus:bg-white focus:border-brand-royal outline-none"
            />
          </div>

          <div>
            <label className="flex items-center gap-2.5 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3.5 py-2.5 text-xs font-semibold text-slate-600 cursor-pointer hover:border-brand-royal">
              <Camera className="w-4 h-4 text-slate-500" />
              <span className="truncate">
                {photoFile ? photoFile.name : "Upload foto nota (opsional)"}
              </span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => setPhotoFile(e.target.files?.[0] ?? null)}
              />
            </label>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full h-12 rounded-xl bg-brand-amber hover:bg-amber-700 text-white font-bold text-sm flex items-center justify-center gap-1.5 transition disabled:opacity-60"
          >
            <Plus className="w-4 h-4" />
            <span>{saving ? "Menyimpan..." : "Simpan Kas Keluar"}</span>
          </button>
        </form>
      ) : (
        <div className="rounded-xl bg-slate-900 text-white px-4 py-3 text-xs flex items-center gap-2">
          <Lock className="w-4 h-4 shrink-0" />
          <span>Shift sudah terkunci. Tidak dapat menambah atau menghapus kas keluar.</span>
        </div>
      )}

      {/* List Today's Cash Outs */}
      <div className="space-y-2">
        <h3 className="text-xs font-bold text-slate-500 px-1">Riwayat Hari Ini</h3>
        {items.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-5 text-center text-xs text-slate-500">
            Belum ada kas keluar hari ini.
          </div>
        ) : (
          items.map((item) => (
            <div
              key={item.id}
              className="bg-white rounded-2xl border border-slate-200 px-4 py-3 flex items-center justify-between gap-3 shadow-card"
            >
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900">{item.category}</p>
                <p className="text-xs text-slate-500 truncate">
                  {item.description || "Tanpa keterangan"} • {formatTimeID(item.created_at)}
                </p>
                {item.proof_photo_url && (
                  <a
                    href={item.proof_photo_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-royal mt-1"
                  >
                    <ImageIcon className="w-3.5 h-3.5" /> Lihat Foto
                  </a>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-sm font-extrabold text-slate-900 tabular-nums">
                  {formatRupiah(item.amount)}
                </span>
                {!shift.is_locked && (
                  <button
                    onClick={() => handleDelete(item.id)}
                    className="w-8 h-8 rounded-lg bg-red-50 text-red-600 flex items-center justify-center hover:bg-red-100"
                    aria-label="Hapus"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
