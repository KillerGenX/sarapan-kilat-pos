export type CashAuditStatus = "sesuai" | "kurang" | "lebih" | "belum_diisi";

export interface CashAuditInput {
  openingCash: number;
  totalSales: number;
  qrisAmount: number;
  transferAmount: number;
  cashPaidToConsignors: number;
  totalCashOuts: number;
  ownerTransferAmount: number;
  actualCash: number | null;
}

export interface CashAuditResult {
  cashSales: number;
  expectedCash: number;
  variance: number | null;
  status: CashAuditStatus;
}

/**
 * Standard retail POS shift cash audit formula:
 * Tunai (Penjualan) = Total Penjualan - QRIS - Transfer
 * Kas Seharusnya    = Kas Awal + Tunai - Bayar Penitip (Tunai) - Kas Keluar - Setoran Transfer
 * Selisih Kas       = Kas Aktual - Kas Seharusnya
 */
export function calculateShiftCashAudit(input: CashAuditInput): CashAuditResult {
  const openingCash = Math.round(input.openingCash || 0);
  const totalSales = Math.round(input.totalSales || 0);
  const qrisAmount = Math.round(input.qrisAmount || 0);
  const transferAmount = Math.round(input.transferAmount || 0);
  const cashPaidToConsignors = Math.round(input.cashPaidToConsignors || 0);
  const totalCashOuts = Math.round(input.totalCashOuts || 0);
  const ownerTransferAmount = Math.round(input.ownerTransferAmount || 0);

  const cashSales = totalSales - qrisAmount - transferAmount;
  const expectedCash =
    openingCash + cashSales - cashPaidToConsignors - totalCashOuts - ownerTransferAmount;

  if (input.actualCash === null || input.actualCash === undefined || Number.isNaN(input.actualCash)) {
    return {
      cashSales,
      expectedCash,
      variance: null,
      status: "belum_diisi",
    };
  }

  const actualCash = Math.round(input.actualCash);
  const variance = actualCash - expectedCash;
  const status: CashAuditStatus = variance === 0 ? "sesuai" : variance < 0 ? "kurang" : "lebih";

  return {
    cashSales,
    expectedCash,
    variance,
    status,
  };
}

export function validateStockQty(qtyIn: number, qtyReturned: number): { valid: boolean; sold: number; error?: string } {
  const cleanIn = Math.max(0, Math.round(qtyIn || 0));
  const cleanRet = Math.max(0, Math.round(qtyReturned || 0));
  if (cleanRet > cleanIn) {
    return {
      valid: false,
      sold: 0,
      error: `Sisa (${cleanRet}) tidak boleh melebihi Masuk (${cleanIn}).`,
    };
  }
  return { valid: true, sold: cleanIn - cleanRet };
}
