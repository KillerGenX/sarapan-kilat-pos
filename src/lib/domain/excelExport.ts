import * as XLSX from "xlsx";
import type { ConsignorSlipSummary, DashboardData } from "@/types/database";

export function exportDashboardExcel(data: DashboardData, periodLabel: string) {
  const wb = XLSX.utils.book_new();

  const kpiRows = [
    ["Metrik", "Nilai"],
    ["Periode", periodLabel],
    ["Total Omzet (Rp)", data.kpi.revenue],
    ["Total Hak Penitip (Rp)", data.kpi.consignorPayout],
    ["Untung Kotor / Margin (Rp)", data.kpi.grossMargin],
    ["Kas Keluar Cabang (Rp)", data.kpi.totalCashOuts],
    ["Pengeluaran Lain Owner (Rp)", data.kpi.totalOwnerExpenses],
    ["Total Pengeluaran (Rp)", data.kpi.totalExpenses],
    ["Laba Bersih (Rp)", data.kpi.netProfit],
    ["Total Masuk (pcs)", data.kpi.qtyIn],
    ["Total Sisa (pcs)", data.kpi.qtyReturned],
    ["Total Terjual (pcs)", data.kpi.qtySold],
    ["Tingkat Laku (%)", Number((data.kpi.sellThroughRate * 100).toFixed(2))],
    ["Total Selisih Kas (Rp)", data.kpi.totalVariance],
    ["Pending Bayar Penitip (Rp)", data.kpi.pendingPayout],
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(kpiRows), "Ringkasan_KPI");

  const branchRows = data.branchPerformance.map((b) => ({
    Cabang: b.branchName,
    "Masuk (pcs)": b.qtyIn,
    "Terjual (pcs)": b.qtySold,
    "Tingkat Laku (%)": Number((b.sellThroughRate * 100).toFixed(1)),
    "Omzet (Rp)": b.revenue,
    "Untung Kotor (Rp)": b.grossMargin,
    "Pengeluaran (Rp)": b.expenses,
    "Laba Bersih (Rp)": b.netProfit,
    "Target Bulanan (Rp)": b.monthlyTarget,
    "Selisih Kas (Rp)": b.variance,
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(branchRows), "Performa_Cabang");

  const trendRows = data.dailyTrend.map((d) => ({
    Tanggal: d.date,
    "Omzet (Rp)": d.revenue,
    "Untung Kotor (Rp)": d.grossMargin,
    "Laba Bersih (Rp)": d.netProfit,
    "Terjual (pcs)": d.qtySold,
    "Tingkat Laku (%)": Number((d.sellThroughRate * 100).toFixed(1)),
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(trendRows), "Tren_Harian");

  const topRows = data.topConsignors.map((c, idx) => ({
    Peringkat: idx + 1,
    Penitip: c.name,
    "Terjual (pcs)": c.qtySold,
    "Omzet (Rp)": c.revenue,
    "Margin Toko (Rp)": c.margin,
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(topRows), "Top_Penitip");

  const safePeriod = periodLabel.replace(/[^a-zA-Z0-9]+/g, "_");
  XLSX.writeFile(wb, `Sarapan_Kilat_BI_${safePeriod}.xlsx`);
}

export function exportConsignorRecapExcel(slips: ConsignorSlipSummary[], periodLabel: string) {
  const wb = XLSX.utils.book_new();
  const rows = slips.map((s, idx) => ({
    No: idx + 1,
    "Nama Penitip": s.consignorName,
    "Skema Harga": s.schemeName,
    "No. WA": s.phone,
    "Rekening": s.bankAccount,
    "Masuk (pcs)": s.qtyIn,
    "Sisa (pcs)": s.qtyReturned,
    "Terjual (pcs)": s.qtySold,
    "Omzet (Rp)": s.revenue,
    "Margin Toko (Rp)": s.margin,
    "Total Hak Penitip (Rp)": s.payoutTotal,
    "Bayar Tunai (Rp)": s.payoutCashPos,
    "Transfer Owner (Rp)": s.payoutTransfer,
    "Pending (Rp)": s.payoutPending,
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), "Rekap_Penitip");
  const safePeriod = periodLabel.replace(/[^a-zA-Z0-9]+/g, "_");
  XLSX.writeFile(wb, `Slip_Penitip_${safePeriod}.xlsx`);
}
