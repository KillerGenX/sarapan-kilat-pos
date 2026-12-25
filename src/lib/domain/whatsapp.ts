import type { ConsignorSlipSummary } from "@/types/database";
import { formatDateID, formatRupiah } from "./pricing";

export function normalizeIndonesianPhone(phone: string): string {
  const digits = phone.replace(/[^\d]/g, "");
  if (!digits) return "";
  if (digits.startsWith("0")) return `62${digits.slice(1)}`;
  if (digits.startsWith("62")) return digits;
  if (digits.startsWith("8")) return `62${digits}`;
  return digits;
}

export function buildConsignorSlipText(
  slip: ConsignorSlipSummary,
  periodLabel: string
): string {
  const lines: string[] = [
    "*SLIP SETORAN — SARAPAN KILAT PEKANBARU*",
    `Penitip : *${slip.consignorName}*`,
    `Periode : ${periodLabel}`,
    "--------------------------------",
  ];

  for (const br of slip.branches) {
    if (br.items.every((it) => it.qtyIn === 0 && it.qtyReturned === 0)) continue;
    lines.push(`*${br.branchName}*`);
    for (const item of br.items) {
      if (item.qtyIn === 0 && item.qtyReturned === 0) continue;
      lines.push(
        `• ${item.tierName}: Masuk ${item.qtyIn}, Sisa ${item.qtyReturned}, Laku ${item.qtySold} × ${formatRupiah(item.costPrice)} = ${formatRupiah(item.subtotalPayout)}`
      );
    }
  }

  lines.push("--------------------------------");
  lines.push(`*TOTAL HAK PENITIP: ${formatRupiah(slip.payoutTotal)}*`);
  if (slip.payoutCashPos > 0) {
    lines.push(`• Sudah Dibayar Tunai : ${formatRupiah(slip.payoutCashPos)}`);
  }
  if (slip.payoutTransfer > 0) {
    lines.push(`• Transfer Owner      : ${formatRupiah(slip.payoutTransfer)}`);
  }
  if (slip.payoutPending > 0) {
    lines.push(`• Sisa Belum Dibayar  : ${formatRupiah(slip.payoutPending)}`);
  }
  if (slip.bankAccount) {
    lines.push(`Rekening: ${slip.bankAccount}`);
  }
  lines.push("");
  lines.push("Terima kasih sudah menitip di Sarapan Kilat Pekanbaru 🙏");

  return lines.join("\n");
}

export function buildWhatsAppUrl(phone: string, text: string): string {
  const normalized = normalizeIndonesianPhone(phone);
  const encoded = encodeURIComponent(text);
  if (normalized) {
    return `https://wa.me/${normalized}?text=${encoded}`;
  }
  return `https://wa.me/?text=${encoded}`;
}

export function buildPeriodLabel(startDate: string, endDate: string): string {
  if (startDate === endDate) return formatDateID(startDate, "full");
  return `${formatDateID(startDate, "short")} – ${formatDateID(endDate, "short")}`;
}

export function buildPortalInviteText(
  consignorName: string,
  phone: string,
  accessCode: string,
  portalUrl: string
): string {
  const digits = accessCode.replace(/[^0-9]/g, "").slice(-4);
  const formattedCode = digits ? `SK-${digits}` : accessCode;
  const linkWithCode = digits ? `${portalUrl}?code=${digits}` : portalUrl;

  return [
    `Halo *${consignorName}* 👋`,
    "",
    "Sekarang Anda bisa cek perkembangan titipan harian langsung dari HP lewat *Portal Cek Penitip Sarapan Kilat*:",
    `🔗 ${linkWithCode}`,
    "",
    `• No. WA Terdaftar : *${phone || "-"}*`,
    `• Kode Unik        : *${formattedCode}* (cukup ketik 4 angka: *${digits || formattedCode}*)`,
    "",
    "Mohon simpan kode ini baik-baik dan jangan dibagikan ke orang lain ya. Terima kasih 🙏",
  ].join("\n");
}
