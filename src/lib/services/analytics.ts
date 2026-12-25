import { listBranches } from "./branches";
import { listEntriesByRange } from "./consignments";
import { listCashOutsByRange, listOwnerExpenses } from "./expenses";
import { listShifts } from "./shifts";
import { formatDateID } from "@/lib/domain/pricing";
import { getTodayISO } from "@/lib/utils";
import type {
  BranchPerformancePoint,
  ConsignorSlipSummary,
  DailyTrendPoint,
  DashboardData,
  SlipBranchBreakdown,
  TopConsignorPoint,
} from "@/types/database";

const TIER_COLORS = ["#1D4ED8", "#0EA5E9", "#059669", "#D97706", "#DC2626"];

export async function getDashboardData(filters: {
  startDate?: string;
  endDate?: string;
  branchId: string;
}): Promise<DashboardData> {
  const today = getTodayISO();
  const [branches, entries, cashOuts, ownerExpenses, shifts, todayShifts] = await Promise.all([
    listBranches(false),
    listEntriesByRange(filters),
    listCashOutsByRange(filters),
    listOwnerExpenses(filters),
    listShifts(filters),
    listShifts({ startDate: today, endDate: today }),
  ]);

  let revenue = 0;
  let consignorPayout = 0;
  let grossMargin = 0;
  let qtyIn = 0;
  let qtyReturned = 0;
  let qtySold = 0;
  let pendingPayout = 0;

  const dailyMap = new Map<string, { rev: number; gp: number; co: number; oe: number; qIn: number; qSold: number }>();
  const brMap = new Map<string, BranchPerformancePoint>();
  const conMap = new Map<string, TopConsignorPoint>();
  const tierMap = new Map<string, number>();

  for (const b of branches) {
    brMap.set(b.id, {
      branchId: b.id,
      branchName: b.name,
      revenue: 0,
      grossMargin: 0,
      expenses: 0,
      netProfit: 0,
      qtyIn: 0,
      qtySold: 0,
      sellThroughRate: 0,
      monthlyTarget: Number(b.monthly_target || 0),
      variance: 0,
    });
  }

  for (const e of entries) {
    const sold = Math.max(0, Number(e.qty_in) - Number(e.qty_returned));
    const sellP = Number(e.selling_price_snapshot);
    const costP = Number(e.cost_price_snapshot);
    const margP = Number(e.margin_snapshot);
    const disc = Number(e.discount_amount || 0);

    const eRev = Math.max(0, sold * sellP - disc);
    const eCost = sold * costP;
    const eMarg = Math.max(0, sold * margP - disc);

    revenue += eRev;
    consignorPayout += eCost;
    grossMargin += eMarg;
    qtyIn += Number(e.qty_in);
    qtyReturned += Number(e.qty_returned);
    qtySold += sold;
    if (e.payment_method === "pending") {
      pendingPayout += eCost;
    }

    const dm = dailyMap.get(e.shift_date) ?? { rev: 0, gp: 0, co: 0, oe: 0, qIn: 0, qSold: 0 };
    dm.rev += eRev;
    dm.gp += eMarg;
    dm.qIn += Number(e.qty_in);
    dm.qSold += sold;
    dailyMap.set(e.shift_date, dm);

    const bm = brMap.get(e.branch_id);
    if (bm) {
      bm.revenue += eRev;
      bm.grossMargin += eMarg;
      bm.qtyIn += Number(e.qty_in);
      bm.qtySold += sold;
    }

    const conName = e.consignor?.name ?? "Penitip";
    const cm = conMap.get(e.consignor_id) ?? {
      consignorId: e.consignor_id,
      name: conName,
      revenue: 0,
      margin: 0,
      qtySold: 0,
    };
    cm.revenue += eRev;
    cm.margin += eMarg;
    cm.qtySold += sold;
    conMap.set(e.consignor_id, cm);

    const tierName = e.tier?.name ?? "Box";
    tierMap.set(tierName, (tierMap.get(tierName) ?? 0) + eRev);
  }

  let totalCashOuts = 0;
  for (const co of cashOuts) {
    const amt = Number(co.amount);
    totalCashOuts += amt;
    const dm = dailyMap.get(co.shift_date) ?? { rev: 0, gp: 0, co: 0, oe: 0, qIn: 0, qSold: 0 };
    dm.co += amt;
    dailyMap.set(co.shift_date, dm);
    const bm = brMap.get(co.branch_id);
    if (bm) bm.expenses += amt;
  }

  let totalOwnerExpenses = 0;
  for (const oe of ownerExpenses) {
    const amt = Number(oe.amount);
    totalOwnerExpenses += amt;
    const dm = dailyMap.get(oe.expense_date) ?? { rev: 0, gp: 0, co: 0, oe: 0, qIn: 0, qSold: 0 };
    dm.oe += amt;
    dailyMap.set(oe.expense_date, dm);
    if (oe.branch_id) {
      const bm = brMap.get(oe.branch_id);
      if (bm) bm.expenses += amt;
    }
  }

  let totalVariance = 0;
  let varianceCount = 0;
  let qrisTotal = 0;
  let transferTotal = 0;
  let cashRecordedTotal = 0;
  for (const s of shifts) {
    if (s.cash_variance !== null && s.cash_variance !== undefined) {
      const v = Number(s.cash_variance);
      totalVariance += v;
      if (v !== 0) varianceCount++;
      const bm = brMap.get(s.branch_id);
      if (bm) bm.variance += v;
      const qr = Number(s.qris_amount || 0);
      const tf = Number(s.transfer_amount || 0);
      qrisTotal += qr;
      transferTotal += tf;
      cashRecordedTotal += Math.max(0, Number(s.expected_cash || 0) - Number(s.opening_cash || 0) + Number(s.owner_transfer_amount || 0));
    }
  }

  // Better payment mix: cash = sum(shiftSales - qris - tf) for closed shifts with actual_cash
  const shiftSalesById = new Map<string, number>();
  for (const e of entries) {
    const sold = Math.max(0, Number(e.qty_in) - Number(e.qty_returned));
    shiftSalesById.set(e.shift_id, (shiftSalesById.get(e.shift_id) ?? 0) + sold * Number(e.selling_price_snapshot));
  }
  cashRecordedTotal = 0;
  for (const s of shifts) {
    if (s.actual_cash !== null && s.actual_cash !== undefined) {
      const ss = shiftSalesById.get(s.id) ?? 0;
      cashRecordedTotal += Math.max(0, ss - Number(s.qris_amount || 0) - Number(s.transfer_amount || 0));
    }
  }
  const unrecordedCash = Math.max(0, revenue - cashRecordedTotal - qrisTotal - transferTotal);

  const branchPerformance = Array.from(brMap.values()).map((b) => ({
    ...b,
    netProfit: b.grossMargin - b.expenses,
    sellThroughRate: b.qtyIn > 0 ? b.qtySold / b.qtyIn : 0,
  }));

  const dailyTrend: DailyTrendPoint[] = Array.from(dailyMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, d]) => ({
      date,
      label: formatDateID(date, "day"),
      revenue: d.rev,
      grossMargin: d.gp,
      netProfit: d.gp - d.co - d.oe,
      qtySold: d.qSold,
      sellThroughRate: d.qIn > 0 ? d.qSold / d.qIn : 0,
    }));

  const allConsignors = Array.from(conMap.values()).sort(
    (a, b) => b.margin - a.margin || b.revenue - a.revenue
  );
  const topConsignors = allConsignors.slice(0, 10);

  const tierMix = Array.from(tierMap.entries()).map(([name, value], i) => ({
    name,
    value,
    color: TIER_COLORS[i % TIER_COLORS.length],
  }));

  const paymentMix = [
    { name: "Tunai", value: cashRecordedTotal, color: "#059669" },
    { name: "QRIS", value: qrisTotal, color: "#1D4ED8" },
    { name: "Transfer", value: transferTotal, color: "#D97706" },
    { name: "Belum Tutup Shift", value: unrecordedCash, color: "#94A3B8" },
  ].filter((p) => p.value > 0);

  const totalExpenses = totalCashOuts + totalOwnerExpenses;

  return {
    kpi: {
      revenue,
      consignorPayout,
      grossMargin,
      totalCashOuts,
      totalOwnerExpenses,
      totalExpenses,
      netProfit: grossMargin - totalExpenses,
      qtyIn,
      qtyReturned,
      qtySold,
      sellThroughRate: qtyIn > 0 ? qtySold / qtyIn : 0,
      totalVariance,
      varianceCount,
      pendingPayout,
    },
    dailyTrend,
    branchPerformance,
    topConsignors,
    tierMix,
    paymentMix,
    todayShifts,
    branches,
    shifts,
    allConsignors,
  };
}

export async function getConsignorSlips(filters: {
  startDate: string;
  endDate: string;
  branchId: string;
}): Promise<ConsignorSlipSummary[]> {
  const entries = await listEntriesByRange(filters);
  const slipMap = new Map<string, ConsignorSlipSummary>();
  const branchGroupMap = new Map<string, Map<string, SlipBranchBreakdown>>();

  for (const e of entries) {
    const sold = Math.max(0, Number(e.qty_in) - Number(e.qty_returned));
    const sellP = Number(e.selling_price_snapshot);
    const costP = Number(e.cost_price_snapshot);
    const margP = Number(e.margin_snapshot);
    const rev = sold * sellP;
    const payout = sold * costP;
    const margin = sold * margP;

    let slip = slipMap.get(e.consignor_id);
    if (!slip) {
      const schemeObj = e.consignor?.scheme as unknown as { name?: string } | undefined;
      slip = {
        consignorId: e.consignor_id,
        consignorName: e.consignor?.name ?? "Penitip",
        schemeName: schemeObj?.name ?? "-",
        phone: e.consignor?.phone ?? "",
        bankAccount: e.consignor?.bank_account ?? "",
        qtyIn: 0,
        qtyReturned: 0,
        qtySold: 0,
        revenue: 0,
        margin: 0,
        payoutTotal: 0,
        payoutCashPos: 0,
        payoutTransfer: 0,
        payoutPending: 0,
        branches: [],
      };
      slipMap.set(e.consignor_id, slip);
      branchGroupMap.set(e.consignor_id, new Map());
    }

    slip.qtyIn += Number(e.qty_in);
    slip.qtyReturned += Number(e.qty_returned);
    slip.qtySold += sold;
    slip.revenue += rev;
    slip.margin += margin;
    slip.payoutTotal += payout;
    if (e.payment_method === "cash_pos") slip.payoutCashPos += payout;
    else if (e.payment_method === "pending") slip.payoutPending += payout;
    else slip.payoutTransfer += payout;

    const brMaps = branchGroupMap.get(e.consignor_id)!;
    let br = brMaps.get(e.branch_id);
    if (!br) {
      br = {
        branchId: e.branch_id,
        branchName: e.branch?.name ?? "Cabang",
        items: [],
        totalPayout: 0,
        totalRevenue: 0,
        totalMargin: 0,
      };
      brMaps.set(e.branch_id, br);
    }

    const tierName = e.tier?.name ?? "Box";
    const existingItem = br.items.find((it) => it.tierId === e.tier_id && it.costPrice === costP);
    if (existingItem) {
      existingItem.qtyIn += Number(e.qty_in);
      existingItem.qtyReturned += Number(e.qty_returned);
      existingItem.qtySold += sold;
      existingItem.subtotalPayout += payout;
      existingItem.subtotalRevenue += rev;
      existingItem.subtotalMargin += margin;
    } else {
      br.items.push({
        tierId: e.tier_id,
        tierName,
        qtyIn: Number(e.qty_in),
        qtyReturned: Number(e.qty_returned),
        qtySold: sold,
        costPrice: costP,
        sellingPrice: sellP,
        subtotalPayout: payout,
        subtotalRevenue: rev,
        subtotalMargin: margin,
      });
    }
    br.totalPayout += payout;
    br.totalRevenue += rev;
    br.totalMargin += margin;
  }

  for (const [conId, slip] of slipMap.entries()) {
    slip.branches = Array.from(branchGroupMap.get(conId)!.values()).sort((a, b) =>
      a.branchName.localeCompare(b.branchName)
    );
  }

  return Array.from(slipMap.values()).sort((a, b) => b.payoutTotal - a.payoutTotal);
}
