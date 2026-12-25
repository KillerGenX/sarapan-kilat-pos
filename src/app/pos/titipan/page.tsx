"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Search,
  Lock,
  Check,
  AlertCircle,
  Banknote,
  Clock,
  Send,
  X,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { useAuth } from "@/lib/auth/session";
import { useToast } from "@/components/ui/ToastProvider";
import { ErrorRetryCard, PosCardSkeleton, RefreshingBar } from "@/components/ui/Skeleton";
import { getShiftByDateAndBranch } from "@/lib/services/shifts";
import { listConsignors } from "@/lib/services/consignors";
import { listPriceTiers } from "@/lib/services/pricing";
import {
  listEntriesByShift,
  updateConsignorPaymentMethodForShift,
  upsertConsignmentEntry,
} from "@/lib/services/consignments";
import { trackEvent } from "@/lib/services/tracker";
import { formatRupiah, resolveConsignorTierPricing } from "@/lib/domain/pricing";
import { getErrorMessage, getTodayISO, parseNumericInput } from "@/lib/utils";
import type {
  ConsignmentEntry,
  Consignor,
  EntryPaymentMethod,
  PriceTier,
  Shift,
} from "@/types/database";

type FilterTab = "today" | "all";

interface DraftRow {
  qtyIn: string;
  qtyRet: string;
}

export default function PosTitipanPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const today = getTodayISO();

  const [shift, setShift] = useState<Shift | null>(null);
  const [consignors, setConsignors] = useState<Consignor[]>([]);
  const [tiers, setTiers] = useState<PriceTier[]>([]);
  const [entries, setEntries] = useState<ConsignmentEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const initializedTabRef = useRef(false);

  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<FilterTab>("all");
  const [visibleCount, setVisibleCount] = useState(25);
  const [selected, setSelected] = useState<Consignor | null>(null);
  const [draft, setDraft] = useState<Record<string, DraftRow>>({});
  const [payMethod, setPayMethod] = useState<EntryPaymentMethod>("transfer");
  const [saving, setSaving] = useState(false);

  const loadAll = useCallback(async (isRefresh = false) => {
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
      const [s, cons, trs] = await Promise.all([
        getShiftByDateAndBranch(today, user.branch_id),
        listConsignors(false),
        listPriceTiers(false),
      ]);
      setShift(s);
      setConsignors(cons);
      setTiers(trs);
      if (s) {
        const list = await listEntriesByShift(s.id);
        setEntries(list);
        if (!initializedTabRef.current && list.length > 0) {
          setTab("today");
        }
      }
      initializedTabRef.current = true;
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
    loadAll(false);
  }, [loadAll]);

  useEffect(() => {
    setVisibleCount(25);
  }, [tab]);

  useEffect(() => {
    if (!selected) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !saving) {
        setSelected(null);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selected, saving]);

  // Index entries by consignor_id -> tier_id
  const entryMap = useMemo(() => {
    const map = new Map<string, Map<string, ConsignmentEntry>>();
    for (const e of entries) {
      let inner = map.get(e.consignor_id);
      if (!inner) {
        inner = new Map();
        map.set(e.consignor_id, inner);
      }
      inner.set(e.tier_id, e);
    }
    return map;
  }, [entries]);

  const filteredConsignors = useMemo(() => {
    const q = search.trim().toLowerCase();
    return consignors.filter((c) => {
      if (tab === "today") {
        const inner = entryMap.get(c.id);
        const hasToday = inner && Array.from(inner.values()).some((e) => e.qty_in > 0);
        if (!hasToday) return false;
      }
      if (q && !c.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [consignors, entryMap, search, tab]);

  const isSearching = search.trim() !== "";
  const visibleConsignors = isSearching
    ? filteredConsignors
    : filteredConsignors.slice(0, visibleCount);

  function openEditor(c: Consignor) {
    const inner = entryMap.get(c.id);
    const nextDraft: Record<string, DraftRow> = {};
    let currentMethod: EntryPaymentMethod = "transfer";
    for (const t of tiers) {
      const existing = inner?.get(t.id);
      nextDraft[t.id] = {
        qtyIn: existing ? String(existing.qty_in) : "",
        qtyRet: existing ? String(existing.qty_returned) : "",
      };
      if (existing) currentMethod = existing.payment_method;
    }
    setDraft(nextDraft);
    setPayMethod(currentMethod);
    setSelected(c);
  }

  async function handleSave() {
    if (!shift || !selected || !user?.branch_id) return;
    if (shift.is_locked) {
      showToast("Shift sudah ditutup dan terkunci.", "error");
      return;
    }

    // Validate anti-minus before saving
    for (const t of tiers) {
      const d = draft[t.id] ?? { qtyIn: "", qtyRet: "" };
      const qIn = parseNumericInput(d.qtyIn);
      const qRet = parseNumericInput(d.qtyRet);
      if (qRet > qIn) {
        showToast(`${t.name}: Sisa (${qRet}) tidak boleh lebih besar dari Masuk (${qIn}).`, "error");
        return;
      }
    }

    setSaving(true);
    try {
      for (const t of tiers) {
        const d = draft[t.id] ?? { qtyIn: "", qtyRet: "" };
        const qIn = parseNumericInput(d.qtyIn);
        const qRet = parseNumericInput(d.qtyRet);
        const existing = entryMap.get(selected.id)?.get(t.id);
        if (qIn === 0 && qRet === 0 && !existing) continue;

        const pricing = resolveConsignorTierPricing(selected, selected.scheme, t);
        await upsertConsignmentEntry({
          shiftId: shift.id,
          shiftDate: shift.shift_date,
          branchId: shift.branch_id,
          consignorId: selected.id,
          tierId: t.id,
          qtyIn: qIn,
          qtyReturned: qRet,
          sellingPriceSnapshot: pricing.sellingPrice,
          costPriceSnapshot: pricing.costPrice,
          marginSnapshot: pricing.marginAmount,
          paymentMethod: payMethod,
        });
      }
      await updateConsignorPaymentMethodForShift(shift.id, selected.id, payMethod);

      const updated = await listEntriesByShift(shift.id);
      setEntries(updated);
      trackEvent("titipan_saved", {
        category: "usage",
        user,
        metadata: { consignor: selected.name, pay_method: payMethod },
      });
      setSelected(null);
      showToast(`Titipan ${selected.name} tersimpan.`);
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setSaving(false);
    }
  }

  // Live payout calculation inside editor modal (ONLY shows Harga Modal / Hak Penitip — NO Owner margin!)
  const editorPayout = useMemo(() => {
    if (!selected) return { totalPayout: 0, totalSold: 0, hasError: false };
    let totalPayout = 0;
    let totalSold = 0;
    let hasError = false;
    for (const t of tiers) {
      const d = draft[t.id] ?? { qtyIn: "", qtyRet: "" };
      const qIn = parseNumericInput(d.qtyIn);
      const qRet = parseNumericInput(d.qtyRet);
      if (qRet > qIn) hasError = true;
      const sold = Math.max(0, qIn - qRet);
      const existing = entryMap.get(selected.id)?.get(t.id);
      const costPrice = existing
        ? Number(existing.cost_price_snapshot)
        : resolveConsignorTierPricing(selected, selected.scheme, t).costPrice;
      totalSold += sold;
      totalPayout += sold * costPrice;
    }
    return { totalPayout, totalSold, hasError };
  }, [selected, tiers, draft, entryMap]);

  if (loading && !hasLoaded) {
    return <PosCardSkeleton count={4} />;
  }

  if (errorMsg && !hasLoaded) {
    return <ErrorRetryCard message={errorMsg} onRetry={() => loadAll(false)} />;
  }

  if (!shift) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center space-y-3 shadow-card">
        <AlertCircle className="w-10 h-10 text-amber-500 mx-auto" />
        <h2 className="text-base font-bold text-slate-900">Shift Belum Dibuka</h2>
        <p className="text-sm text-slate-600">
          Silakan buka shift pagi terlebih dahulu sebelum mencatat titipan.
        </p>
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
    <div className="space-y-3">
      <RefreshingBar active={refreshing} />

      {shift.is_locked && (
        <div className="rounded-xl bg-slate-900 text-white px-4 py-3 text-xs flex items-center gap-2">
          <Lock className="w-4 h-4 shrink-0" />
          <span>Shift hari ini sudah ditutup &amp; terkunci (hanya baca). Hubungi owner jika perlu koreksi.</span>
        </div>
      )}

      {/* Search + Tabs */}
      <div className="sticky top-[60px] z-20 bg-brand-canvas pb-2 space-y-2.5">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama member..."
              className="w-full h-11 pl-10 pr-10 rounded-xl border border-slate-300 bg-white text-sm focus:border-brand-royal focus:ring-2 focus:ring-brand-royal/20 outline-none shadow-card"
            />
            {search.trim() !== "" && (
              <button
                type="button"
                aria-label="Hapus pencarian"
                onClick={() => setSearch("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-slate-200/80 hover:bg-slate-300 text-slate-600 flex items-center justify-center transition active:scale-90"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => loadAll(true)}
            disabled={refreshing}
            aria-label="Segarkan daftar titipan"
            className="w-11 h-11 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-600 flex items-center justify-center shadow-card shrink-0 transition active:scale-[0.98] disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2 bg-slate-200/70 p-1 rounded-xl">
          <button
            type="button"
            onClick={() => setTab("today")}
            className={`h-9 rounded-lg text-xs font-bold transition active:scale-[0.98] ${
              tab === "today" ? "bg-white text-brand-navy shadow-sm" : "text-slate-600"
            }`}
          >
            Titipan Hari Ini (
            {new Set(entries.filter((e) => e.qty_in > 0).map((e) => e.consignor_id)).size})
          </button>
          <button
            type="button"
            onClick={() => setTab("all")}
            className={`h-9 rounded-lg text-xs font-bold transition active:scale-[0.98] ${
              tab === "all" ? "bg-white text-brand-navy shadow-sm" : "text-slate-600"
            }`}
          >
            Semua Member ({consignors.length})
          </button>
        </div>
      </div>

      {/* Consignor Cards */}
      {filteredConsignors.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center text-sm text-slate-500 shadow-card">
          {tab === "today"
            ? "Belum ada titipan hari ini. Buka tab 'Semua Member' untuk menambah."
            : "Nama member tidak ditemukan."}
        </div>
      ) : (
        <div className="space-y-2.5">
          {visibleConsignors.map((c) => {
            const inner = entryMap.get(c.id);
            const rowEntries = inner ? Array.from(inner.values()) : [];
            const totalIn = rowEntries.reduce((a, e) => a + e.qty_in, 0);
            const totalRet = rowEntries.reduce((a, e) => a + e.qty_returned, 0);
            const totalSold = Math.max(0, totalIn - totalRet);
            const totalPayout = rowEntries.reduce(
              (a, e) => a + Math.max(0, e.qty_in - e.qty_returned) * Number(e.cost_price_snapshot),
              0
            );
            const pm = rowEntries[0]?.payment_method;

            return (
              <button
                key={c.id}
                type="button"
                onClick={() => !shift.is_locked && openEditor(c)}
                disabled={shift.is_locked}
                className="w-full text-left bg-white rounded-2xl border border-slate-200 p-4 shadow-card hover:border-brand-royal transition active:scale-[0.98] disabled:opacity-80"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-slate-900">{c.name}</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {totalIn > 0
                        ? `Masuk ${totalIn} • Sisa ${totalRet} • Laku ${totalSold}`
                        : "Ketuk untuk catat titipan"}
                    </p>
                  </div>

                  {totalIn > 0 && (
                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 ${
                        pm === "cash_pos"
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          : pm === "pending"
                          ? "bg-amber-50 text-amber-700 border border-amber-200"
                          : "bg-blue-50 text-blue-700 border border-blue-200"
                      }`}
                    >
                      {pm === "cash_pos"
                        ? "Tunai"
                        : pm === "pending"
                        ? "Pending"
                        : "Transfer"}
                    </span>
                  )}
                </div>

                {totalIn > 0 && (
                  <div className="mt-2.5 pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs">
                    <div className="flex gap-2 flex-wrap">
                      {rowEntries.map((e) => (
                        <span
                          key={e.id}
                          className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-medium tabular-nums"
                        >
                          {e.tier?.name}: {e.qty_in}/{e.qty_returned}
                        </span>
                      ))}
                    </div>
                    <span className="font-bold text-brand-navy tabular-nums">
                      {formatRupiah(totalPayout)}
                    </span>
                  </div>
                )}
              </button>
            );
          })}

          {!isSearching && filteredConsignors.length > visibleCount && (
            <button
              type="button"
              onClick={() => setVisibleCount((v) => v + 25)}
              className="w-full h-12 rounded-2xl border border-slate-300 bg-white hover:bg-slate-50 text-brand-navy text-xs font-bold shadow-card transition active:scale-[0.98]"
            >
              Tampilkan Lebih Banyak (sisa {filteredConsignors.length - visibleCount} member)
            </button>
          )}
        </div>
      )}

      {/* Bottom Sheet Editor Modal */}
      {selected && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => {
            if (!saving) setSelected(null);
          }}
        >
          <div
            className="bg-white w-full max-w-lg rounded-t-3xl sm:rounded-2xl max-h-[92vh] overflow-y-auto shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 bg-white border-b border-slate-100 px-5 py-4 flex items-center justify-between rounded-t-3xl sm:rounded-t-2xl">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">{selected.name}</h3>
                <p className="text-xs text-slate-500">Isi jumlah Masuk (pagi) &amp; Sisa (siang)</p>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => !saving && setSelected(null)}
                aria-label="Tutup modal"
                className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600 transition active:scale-[0.98] disabled:opacity-50"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-5">
              {/* Tier Inputs */}
              <div className="space-y-3">
                {tiers.map((t) => {
                  const row = draft[t.id] ?? { qtyIn: "", qtyRet: "" };
                  const qIn = parseNumericInput(row.qtyIn);
                  const qRet = parseNumericInput(row.qtyRet);
                  const invalid = qRet > qIn;
                  const sold = Math.max(0, qIn - qRet);
                  const existing = entryMap.get(selected.id)?.get(t.id);
                  const costPrice = existing
                    ? Number(existing.cost_price_snapshot)
                    : resolveConsignorTierPricing(selected, selected.scheme, t).costPrice;

                  return (
                    <div
                      key={t.id}
                      className={`rounded-2xl border p-4 space-y-3 ${
                        invalid ? "border-red-300 bg-red-50/60" : "border-slate-200 bg-slate-50/60"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold text-slate-900">{t.name}</span>
                        <span className="text-xs font-semibold text-slate-500 tabular-nums">
                          Harga Modal: {formatRupiah(costPrice)}/pcs
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Masuk (Pagi)
                          </label>
                          <input
                            type="number"
                            inputMode="numeric"
                            min={0}
                            placeholder="0"
                            value={row.qtyIn}
                            onChange={(e) =>
                              setDraft((prev) => ({
                                ...prev,
                                [t.id]: { ...row, qtyIn: e.target.value },
                              }))
                            }
                            className="w-full h-12 px-3 rounded-xl border border-slate-300 bg-white text-lg font-extrabold text-center tabular-nums focus:border-brand-royal focus:ring-2 focus:ring-brand-royal/20 outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Sisa (Siang)
                          </label>
                          <input
                            type="number"
                            inputMode="numeric"
                            min={0}
                            placeholder="0"
                            value={row.qtyRet}
                            onChange={(e) =>
                              setDraft((prev) => ({
                                ...prev,
                                [t.id]: { ...row, qtyRet: e.target.value },
                              }))
                            }
                            className={`w-full h-12 px-3 rounded-xl border bg-white text-lg font-extrabold text-center tabular-nums outline-none ${
                              invalid
                                ? "border-red-500 text-red-700"
                                : "border-slate-300 focus:border-brand-royal focus:ring-2 focus:ring-brand-royal/20"
                            }`}
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-xs pt-1">
                        {invalid ? (
                          <span className="text-red-700 font-semibold">
                            Sisa tidak boleh melebihi Masuk!
                          </span>
                        ) : (
                          <span className="text-slate-600 font-medium">
                            Laku: <strong className="text-slate-900">{sold} pcs</strong>
                          </span>
                        )}
                        <span className="font-bold text-brand-navy tabular-nums">
                          {formatRupiah(sold * costPrice)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Payment Method */}
              <div>
                <p className="text-xs font-bold text-slate-700 mb-2">Cara Bayar ke Member</p>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { key: "transfer" as const, label: "Transfer", icon: Send },
                    { key: "cash_pos" as const, label: "Bayar Tunai", icon: Banknote },
                    { key: "pending" as const, label: "Pending", icon: Clock },
                  ].map((opt) => {
                    const Icon = opt.icon;
                    const active = payMethod === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => setPayMethod(opt.key)}
                        className={`h-14 rounded-xl border text-xs font-bold flex flex-col items-center justify-center gap-1 transition active:scale-[0.98] ${
                          active
                            ? opt.key === "cash_pos"
                              ? "bg-emerald-600 text-white border-emerald-600"
                              : opt.key === "pending"
                              ? "bg-amber-500 text-white border-amber-500"
                              : "bg-brand-royal text-white border-brand-royal"
                            : "bg-white text-slate-700 border-slate-300"
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Total Bayar ke Member (NO owner margin shown!) */}
              <div className="rounded-2xl bg-brand-navy text-white p-4 flex items-center justify-between">
                <div>
                  <p className="text-[11px] text-slate-300 font-medium">
                    {payMethod === "cash_pos"
                      ? "Bayar Tunai ke Member"
                      : "Total Bayar Member"}
                  </p>
                  <p className="text-xs text-slate-300 mt-0.5">{editorPayout.totalSold} pcs laku</p>
                </div>
                <p className="text-2xl font-extrabold tabular-nums">
                  {formatRupiah(editorPayout.totalPayout)}
                </p>
              </div>

              <button
                type="button"
                onClick={handleSave}
                disabled={saving || editorPayout.hasError}
                className="w-full h-12 rounded-xl bg-brand-emerald hover:bg-emerald-700 text-white font-bold text-sm flex items-center justify-center gap-2 transition active:scale-[0.98] disabled:opacity-50"
              >
                {saving ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Menyimpan...</span>
                  </>
                ) : (
                  <>
                    <Check className="w-5 h-5" />
                    <span>Simpan Titipan</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
