"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MessageCircle, Copy, Check, Download, Search, Eye, X, Loader2 } from "lucide-react";
import { useToast } from "@/components/ui/ToastProvider";
import { ErrorRetryCard, RefreshingBar, TableSkeleton } from "@/components/ui/Skeleton";
import { Pagination } from "@/components/ui/Pagination";
import { listBranches } from "@/lib/services/branches";
import { getConsignorSlips } from "@/lib/services/analytics";
import { trackEvent } from "@/lib/services/tracker";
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
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [slips, setSlips] = useState<ConsignorSlipSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [detail, setDetail] = useState<ConsignorSlipSummary | null>(null);

  const periodLabel = useMemo(() => buildPeriodLabel(startDate, endDate), [startDate, endDate]);

  const selectedBranchName = useMemo(
    () =>
      branchId === "all"
        ? "Semua Cabang"
        : branches.find((b) => b.id === branchId)?.name ?? "Cabang",
    [branchId, branches]
  );

  const load = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [br, data] = await Promise.all([
        listBranches(false),
        getConsignorSlips({ startDate, endDate, branchId }),
      ]);
      setBranches(br);
      setSlips(data);
    } catch (err) {
      const msg = getErrorMessage(err);
      setErrorMsg(msg);
      showToast(msg, "error");
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate, branchId, showToast]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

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

  useEffect(() => {
    setPage(1);
  }, [search, startDate, endDate, branchId]);

  const paginatedSlips = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, page, pageSize]);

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
      setCopiedId(slip.consignorId);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => {
        setCopiedId((prev) => (prev === slip.consignorId ? null : prev));
      }, 1800);
      showToast(`Teks slip ${slip.consignorName} disalin.`);
    } catch {
      showToast("Gagal menyalin teks.", "error");
    }
  }

  async function handleExport() {
    if (filtered.length === 0 || exporting) return;
    setExporting(true);
    try {
      await exportConsignorRecapExcel(filtered, periodLabel, selectedBranchName);
      trackEvent("excel_exported", {
        category: "export",
        metadata: { report: "slip_penitip", period: periodLabel, count: filtered.length },
      });
      showToast("Rekap Excel member berhasil diunduh.");
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div>
          <h1 className="text-xl lg:text-2xl font-extrabold text-brand-navy">Rekap &amp; Slip Member</h1>
          <p className="text-sm text-slate-500">
            Kirim rincian setoran 1-klik ke WhatsApp member atau unduh Excel.
          </p>
        </div>

        <button
          onClick={handleExport}
          disabled={filtered.length === 0 || exporting}
          className="h-10 px-4 rounded-xl bg-brand-navy text-white text-xs font-semibold inline-flex items-center gap-1.5 self-start md:self-auto transition active:scale-[0.98] disabled:opacity-50"
        >
          {exporting ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Download className="w-4 h-4" />
          )}
          <span>{exporting ? "Menyiapkan Excel..." : "Export Excel"}</span>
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
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">Cari Member</label>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Nama member..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full h-10 pl-9 pr-9 rounded-xl border border-slate-300 text-xs"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Hapus pencarian"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-slate-200/80 hover:bg-slate-300 text-slate-600 flex items-center justify-center transition active:scale-[0.98]"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-xl border border-slate-200 px-4 py-3 shadow-card">
          <p className="text-[11px] text-slate-500 font-semibold">Member Aktif</p>
          <p className="text-lg font-extrabold text-brand-navy tabular-nums">{filtered.length}</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 px-4 py-3 shadow-card">
          <p className="text-[11px] text-slate-500 font-semibold">Total Bayar Member</p>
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
      {loading && slips.length === 0 && !errorMsg ? (
        <TableSkeleton rows={6} cols={7} />
      ) : errorMsg && slips.length === 0 ? (
        <ErrorRetryCard message={errorMsg} onRetry={load} />
      ) : (
        <>
          <RefreshingBar active={loading && slips.length > 0} label="Memperbarui rekap slip..." />
          <div className={`bg-white rounded-2xl border border-slate-200 shadow-card overflow-hidden transition-opacity ${loading && slips.length > 0 ? "opacity-75" : "opacity-100"}`}>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <th className="text-left font-bold px-4 py-3">Member</th>
                    <th className="text-right font-bold px-3 py-3">Masuk</th>
                    <th className="text-right font-bold px-3 py-3">Sisa</th>
                    <th className="text-right font-bold px-3 py-3">Laku</th>
                    <th className="text-right font-bold px-3 py-3">Bayar Member</th>
                    <th className="text-right font-bold px-3 py-3">Margin Toko</th>
                    <th className="text-right font-bold px-4 py-3">Kirim Slip</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {filtered.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="text-center py-8 text-slate-400">
                        Tidak ada transaksi pada rentang tanggal ini.
                      </td>
                    </tr>
                  ) : (
                    paginatedSlips.map((s) => {
                      const waUrl = buildWhatsAppUrl(s.phone, buildConsignorSlipText(s, periodLabel));
                      const isCopied = copiedId === s.consignorId;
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
                                className="p-1.5 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 transition active:scale-[0.98]"
                                title="Lihat Rincian"
                              >
                                <Eye className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => handleCopy(s)}
                                className={`p-1.5 rounded-lg transition active:scale-[0.98] ${
                                  isCopied
                                    ? "bg-emerald-50 text-emerald-600"
                                    : "bg-blue-50 text-brand-royal hover:bg-blue-100"
                                }`}
                                title={isCopied ? "Tersalin" : "Salin Teks Slip"}
                              >
                                {isCopied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                              </button>
                              <a
                                href={waUrl}
                                target="_blank"
                                rel="noreferrer"
                                onClick={() => {
                                  trackEvent("wa_slip_clicked", {
                                    category: "usage",
                                    metadata: { consignor: s.consignorName },
                                  });
                                  showToast(`Membuka WhatsApp untuk ${s.consignorName}...`, "info");
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] transition active:scale-[0.98]"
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
            <Pagination
              totalItems={filtered.length}
              currentPage={page}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={setPageSize}
              pageSizeOptions={[20, 50, 100]}
              itemLabel="member"
            />
          </div>
        </>
      )}

      {/* Slip Detail Modal */}
      {detail && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onClick={() => setDetail(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-5 space-y-4 shadow-2xl"
          >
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
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 transition active:scale-[0.98]"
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
                <span>Total Bayar Member</span>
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
                className={`h-11 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition active:scale-[0.98] ${
                  copiedId === detail.consignorId
                    ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                    : "border-slate-300 text-slate-700 hover:bg-slate-50"
                }`}
              >
                {copiedId === detail.consignorId ? (
                  <>
                    <Check className="w-4 h-4" /> Tersalin
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" /> Salin Teks
                  </>
                )}
              </button>
              <a
                href={buildWhatsAppUrl(detail.phone, buildConsignorSlipText(detail, periodLabel))}
                target="_blank"
                rel="noreferrer"
                onClick={() => {
                  trackEvent("wa_slip_clicked", {
                    category: "usage",
                    metadata: { consignor: detail.consignorName },
                  });
                  showToast(`Membuka WhatsApp untuk ${detail.consignorName}...`, "info");
                }}
                className="h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition active:scale-[0.98]"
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
