import type { CommissionType, Consignor, PriceTier, PricingScheme } from "@/types/database";

export interface CalculatedTierPricing {
  sellingPrice: number;
  marginAmount: number;
  costPrice: number;
}

/**
 * Pure pricing calculation:
 * - fixed   -> marginValue is Rupiah per pcs (e.g., 1500)
 * - percent -> marginValue is percentage 0..100 (e.g., 15 -> 15% of sellingPrice)
 * - customMarginOverride -> optional Rupiah override stored per consignor (e.g., special family/friend rate)
 */
export function calculateTierPricing(
  sellingPrice: number,
  commissionType: CommissionType,
  marginValue: number,
  customMarginOverride?: number | null
): CalculatedTierPricing {
  const cleanSell = Math.max(0, Math.round(sellingPrice));

  let rawMargin = 0;
  if (customMarginOverride !== null && customMarginOverride !== undefined) {
    rawMargin = Math.round(Number(customMarginOverride));
  } else if (commissionType === "percent") {
    rawMargin = Math.round((cleanSell * Number(marginValue)) / 100);
  } else {
    rawMargin = Math.round(Number(marginValue));
  }

  const marginAmount = Math.min(cleanSell, Math.max(0, rawMargin));
  const costPrice = cleanSell - marginAmount;

  return {
    sellingPrice: cleanSell,
    marginAmount,
    costPrice,
  };
}

/**
 * Resolves effective pricing for a specific consignor + tier using their assigned scheme
 * and optional custom margin override (for BOX_10K / BOX_5K).
 */
export function resolveConsignorTierPricing(
  consignor: Consignor,
  scheme: PricingScheme | undefined,
  tier: PriceTier
): CalculatedTierPricing {
  const rate = scheme?.rates?.find((r) => r.tier_id === tier.id);
  const commissionType: CommissionType = scheme?.commission_type ?? "fixed";
  const marginValue = rate ? Number(rate.margin_value) : 0;

  let customOverride: number | null = null;
  if (tier.code === "BOX_10K" && consignor.custom_margin_10k !== null && consignor.custom_margin_10k !== undefined) {
    customOverride = Number(consignor.custom_margin_10k);
  } else if (tier.code === "BOX_5K" && consignor.custom_margin_5k !== null && consignor.custom_margin_5k !== undefined) {
    customOverride = Number(consignor.custom_margin_5k);
  }

  return calculateTierPricing(Number(tier.selling_price), commissionType, marginValue, customOverride);
}

export function formatRupiah(amount: number, withPrefix = true): string {
  const val = Math.round(Number.isFinite(amount) ? amount : 0);
  const absFormatted = Math.abs(val).toLocaleString("id-ID");
  const sign = val < 0 ? "-" : "";
  return withPrefix ? `${sign}Rp ${absFormatted}` : `${sign}${absFormatted}`;
}

export function formatNumber(value: number): string {
  const val = Number.isFinite(value) ? value : 0;
  return val.toLocaleString("id-ID");
}

export function formatPercent(ratio: number, decimals = 1): string {
  const safe = Number.isFinite(ratio) ? ratio * 100 : 0;
  return `${safe.toFixed(decimals).replace(".", ",")}%`;
}

const MONTHS_SHORT_ID = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const MONTHS_FULL_ID = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];
const DAYS_ID = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];

export function formatDateID(isoDate: string, style: "short" | "full" | "day" = "short"): string {
  if (!isoDate) return "-";
  let y: number;
  let m: number;
  let d: number;
  let dateObj: Date;
  if (isoDate.includes("T")) {
    const parsed = new Date(isoDate);
    if (Number.isNaN(parsed.getTime())) return isoDate;
    y = parsed.getFullYear();
    m = parsed.getMonth() + 1;
    d = parsed.getDate();
    dateObj = parsed;
  } else {
    [y, m, d] = isoDate.slice(0, 10).split("-").map(Number);
    if (!y || !m || !d) return isoDate;
    dateObj = new Date(y, m - 1, d);
  }
  if (style === "day") {
    return `${d} ${MONTHS_SHORT_ID[m - 1]}`;
  }
  if (style === "full") {
    return `${DAYS_ID[dateObj.getDay()]}, ${d} ${MONTHS_FULL_ID[m - 1]} ${y}`;
  }
  return `${d} ${MONTHS_SHORT_ID[m - 1]} ${y}`;
}

export function formatTimeID(isoTimestamp: string | null): string {
  if (!isoTimestamp) return "-";
  const dt = new Date(isoTimestamp);
  if (Number.isNaN(dt.getTime())) return "-";
  return dt.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", hour12: false });
}
