"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { MessageCircle, Copy, Download, Search, Eye, X } from "lucide-react";
import { useToast } from "@/components/ui/ToastProvider";
import { listBranches } from "@/lib/services/branches";
import { getConsignorSlips } from "@/lib/services/analytics";
import { buildConsignorSlipText, buildPeriodLabel, buildWhatsAppUrl } from "@/lib/domain/whatsapp";
import { exportConsignorRecapExcel } from "@/lib/domain/excelExport";
import { formatNumber, formatRupiah } from "@/lib/domain/pricing";
import { getErrorMessage, getTodayISO } from "@/lib/utils";
import type { Branch, ConsignorSlipSummary } from "@/types/database";

export default function AdminSlipPage() {
  const { showToast } = useToast();
  const [branches, setBranches] = useState<Branch[]>([]);
  const [startDate, setStartDate] = useState("2026-12-21");
  const [endDate, setEndDate] = useState(getTodayISO());
  const [branchId, setBranchId] = useState("all");
  const [search, setSearch] = useState("");
  const [slips, setSlips] = useState<ConsignorSlipSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState<ConsignorSlipSummary | null>(null);

  const periodLabel = useMemo(() => buildPeriodLabel(startDate, endDate), [startDate, endDate]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [br, data] = await Promise.all([
        listBranches(false),
        getConsignorSlips({ startDate, endDate, branchId }),
      ]);
      setBranches(br);
      setSlips(data);
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate, branchId, showToast]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!detail) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDetail(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [detail]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return slips;
    return slips.filter((s) => s.consignorName.toLowerCase().includes(q));
  }, [slips, search]);

  const totals = useMemo(() => {
    return filtered.reduce(
      (acc, s) => ({
        revenue: acc.revenue + s.revenue,
        margin: acc.margin + s.margin,
        payout: acc.payout + s.payoutTotal,
        pending: acc.pending + s.payoutPending,
      }),
      { revenue: 0, margin: 0, payout: 0, pending: 0 }
    );
  }, [filtered]);

  async function handleCopy(slip: ConsignorSlipSummary) {
    const text = buildConsignorSlipText(slip, periodLabel);
    try {
      await navigator.clipboard.writeText(text);
      showToast(`Teks slip ${slip.consignorName} disalin.`);
    } catch {
      showToast("Gagal menyalin teks.", "error");
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div>
          <h1 className="text-xl lg:text-2xl font-extrabold text-brand-navy">Rekap &amp; Slip Penitip</h1>
          <p className="text-sm text-slate-500">
            Kirim rincian setoran 1-klik ke WhatsApp penitip atau unduh Excel.
          </p>
        </div>

        <button
          onClick={() => {
            exportConsignorRecapExcel(filtered, periodLabel);
            showToast("Rekap Excel penitip berhasil diunduh.");
          }}
          disabled={filtered.length === 0}
          className="h-10 px-4 rounded-xl bg-brand-navy text-white text-xs font-semibold inline-flex items-center gap-1.5 self-start md:self-auto disabled:opacity-50"
        >
          <Download className="w-4 h-4" />
          <span>Export Excel</span>
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-card grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">Dari Tanggal</label>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs font-medium"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">Sampai Tanggal</label>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs font-medium"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">Cabang</label>
          <select
            value={branchId}
            onChange={(e) => setBranchId(e.target.value)}
            className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs font-semibold bg-white"
          >
            <option value="all">Semua Cabang</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">Cari Penitip</label>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              placeholder="Nama penitip..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-300 text-xs"
            />
          </div>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-xl border border-slate-200 px-4 py-3 shadow-card">
          <p className="text-[11px] text-slate-500 font-semibold">Penitip Aktif</p>
          <p className="text-lg font-extrabold text-brand-navy tabular-nums">{filtered.length}</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 px-4 py-3 shadow-card">
          <p className="text-[11px] text-slate-500 font-semibold">Total Hak Penitip</p>
          <p className="text-lg font-extrabold text-brand-royal tabular-nums">
            {formatRupiah(totals.payout)}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 px-4 py-3 shadow-card">
          <p className="text-[11px] text-slate-500 font-semibold">Total Margin Toko</p>
          <p className="text-lg font-extrabold text-emerald-700 tabular-nums">
            {formatRupiah(totals.margin)}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 px-4 py-3 shadow-card">
          <p className="text-[11px] text-slate-500 font-semibold">Masih Pending</p>
          <p className="text-lg font-extrabold text-amber-700 tabular-nums">
            {formatRupiah(totals.pending)}
          </p>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <th className="text-left font-bold px-4 py-3">Penitip</th>
                <th className="text-right font-bold px-3 py-3">Masuk</th>
                <th className="text-right font-bold px-3 py-3">Sisa</th>
                <th className="text-right font-bold px-3 py-3">Laku</th>
                <th className="text-right font-bold px-3 py-3">Hak Penitip</th>
                <th className="text-right font-bold px-3 py-3">Margin Toko</th>
                <th className="text-right font-bold px-4 py-3">Kirim Slip</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {loading ? (
                <tr>
                  <td colSpan={7} className="text-center py-8 text-slate-400">
                    Menghitung rekap slip...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-8 text-slate-400">
                    Tidak ada transaksi pada rentang tanggal ini.
                  </td>
                </tr>
              ) : (
                filtered.map((s) => {
                  const waUrl = buildWhatsAppUrl(s.phone, buildConsignorSlipText(s, periodLabel));
                  return (
                    <tr key={s.consignorId} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <p className="font-bold text-slate-900">{s.consignorName}</p>
                        <p className="text-[11px] text-slate-500">
                          {s.schemeName}
                          {s.phone ? ` • ${s.phone}` : ""}
                        </p>
                      </td>
                      <td className="px-3 py-3 text-right">{formatNumber(s.qtyIn)}</td>
                      <td className="px-3 py-3 text-right">{formatNumber(s.qtyReturned)}</td>
                      <td className="px-3 py-3 text-right font-semibold">{formatNumber(s.qtySold)}</td>
                      <td className="px-3 py-3 text-right font-extrabold text-brand-navy">
                        {formatRupiah(s.payoutTotal)}
                      </td>
                      <td className="px-3 py-3 text-right font-semibold text-emerald-700">
                        {formatRupiah(s.margin)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            onClick={() => setDetail(s)}
                            className="p-1.5 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200"
                            title="Lihat Rincian"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleCopy(s)}
                            className="p-1.5 rounded-lg bg-blue-50 text-brand-royal hover:bg-blue-100"
                            title="Salin Teks Slip"
                          >
                            <Copy className="w-4 h-4" />
                          </button>
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px]"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>Kirim WA</span>
                          </a>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Slip Detail Modal */}
      {detail && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-5 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-base font-extrabold text-brand-navy">{detail.consignorName}</h3>
                <p className="text-xs text-slate-500">
                  {periodLabel} • {detail.schemeName}
                </p>
              </div>
              <button
                onClick={() => setDetail(null)}
                aria-label="Tutup"
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              {detail.branches.map((br) => (
                <div key={br.branchId} className="rounded-xl border border-slate-200 overflow-hidden">
                  <div className="bg-slate-50 px-3.5 py-2 flex justify-between items-center text-xs font-bold text-slate-800">
                    <span>{br.branchName}</span>
                    <span className="tabular-nums">{formatRupiah(br.totalPayout)}</span>
                  </div>
                  <div className="divide-y divide-slate-100 text-xs">
                    {br.items.map((it, idx) => (
                      <div key={idx} className="px-3.5 py-2 flex justify-between items-center">
                        <div>
                          <p className="font-semibold text-slate-900">{it.tierName}</p>
                          <p className="text-[11px] text-slate-500 tabular-nums">
                            Masuk {it.qtyIn}, Sisa {it.qtyReturned}, Laku {it.qtySold} × Modal{" "}
                            {formatRupiah(it.costPrice)}
                          </p>
                        </div>
                        <span className="font-bold text-slate-900 tabular-nums">
                          {formatRupiah(it.subtotalPayout)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <div className="rounded-xl bg-brand-navy text-white p-4 space-y-1 text-xs">
              <div className="flex justify-between text-base font-extrabold">
                <span>Total Hak Penitip</span>
                <span className="tabular-nums">{formatRupiah(detail.payoutTotal)}</span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span>Sudah Dibayar Tunai / Transfer</span>
                <span className="tabular-nums">
                  {formatRupiah(detail.payoutCashPos)} / {formatRupiah(detail.payoutTransfer)}
                </span>
              </div>
              {detail.payoutPending > 0 && (
                <div className="flex justify-between text-amber-300 font-bold">
                  <span>Sisa Pending</span>
                  <span className="tabular-nums">{formatRupiah(detail.payoutPending)}</span>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                onClick={() => handleCopy(detail)}
                className="h-11 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 inline-flex items-center justify-center gap-1.5"
              >
                <Copy className="w-4 h-4" /> Salin Teks
              </button>
              <a
                href={buildWhatsAppUrl(detail.phone, buildConsignorSlipText(detail, periodLabel))}
                target="_blank"
                rel="noreferrer"
                className="h-11 rounded-xl bg-emerald-600 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
              >
                <MessageCircle className="w-4 h-4" /> Kirim via WA
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
