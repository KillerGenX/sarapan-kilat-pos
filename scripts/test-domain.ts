import assert from "node:assert/strict";
import { calculateTierPricing } from "../src/lib/domain/pricing.ts";
import { calculateShiftCashAudit, validateStockQty } from "../src/lib/domain/cashAudit.ts";
import { buildConsignorSlipText, buildWhatsAppUrl, normalizeIndonesianPhone } from "../src/lib/domain/whatsapp.ts";

// 1. Pricing tests
const reg10 = calculateTierPricing(10000, "fixed", 1500);
assert.deepEqual(reg10, { sellingPrice: 10000, marginAmount: 1500, costPrice: 8500 });

const pct15 = calculateTierPricing(10000, "percent", 15);
assert.deepEqual(pct15, { sellingPrice: 10000, marginAmount: 1500, costPrice: 8500 });

const noMargin = calculateTierPricing(5000, "fixed", 0);
assert.deepEqual(noMargin, { sellingPrice: 5000, marginAmount: 0, costPrice: 5000 });

const custom = calculateTierPricing(10000, "fixed", 1500, 1000);
assert.deepEqual(custom, { sellingPrice: 10000, marginAmount: 1000, costPrice: 9000 });

// 2. Cash audit tests
const exact = calculateShiftCashAudit({
  openingCash: 100000,
  totalSales: 1000000,
  qrisAmount: 300000,
  transferAmount: 200000,
  cashPaidToConsignors: 150000,
  totalCashOuts: 10000,
  ownerTransferAmount: 300000,
  actualCash: 140000,
});
assert.equal(exact.cashSales, 500000);
assert.equal(exact.expectedCash, 140000);
assert.equal(exact.variance, 0);
assert.equal(exact.status, "sesuai");

const short = calculateShiftCashAudit({
  openingCash: 0,
  totalSales: 500000,
  qrisAmount: 100000,
  transferAmount: 0,
  cashPaidToConsignors: 0,
  totalCashOuts: 10000,
  ownerTransferAmount: 0,
  actualCash: 375000,
});
assert.equal(short.expectedCash, 390000);
assert.equal(short.variance, -15000);
assert.equal(short.status, "kurang");

assert.equal(validateStockQty(10, 12).valid, false);
assert.equal(validateStockQty(10, 3).sold, 7);

// 3. WhatsApp helper tests
assert.equal(normalizeIndonesianPhone("0812-3456-7890"), "6281234567890");
const msg = buildConsignorSlipText(
  {
    consignorId: "1",
    consignorName: "BU LEN",
    schemeName: "Margin Reguler",
    phone: "081234567890",
    bankAccount: "BCA 123456",
    qtyIn: 39,
    qtyReturned: 5,
    qtySold: 34,
    revenue: 180000,
    margin: 35000,
    payoutTotal: 145000,
    payoutCashPos: 0,
    payoutTransfer: 145000,
    payoutPending: 0,
    branches: [
      {
        branchId: "b2",
        branchName: "LATANSA",
        totalPayout: 145000,
        totalRevenue: 180000,
        totalMargin: 35000,
        items: [
          {
            tierId: "t1",
            tierName: "Box 10K",
            qtyIn: 3,
            qtyReturned: 1,
            qtySold: 2,
            costPrice: 8500,
            sellingPrice: 10000,
            subtotalPayout: 17000,
            subtotalRevenue: 20000,
            subtotalMargin: 3000,
          },
        ],
      },
    ],
  },
  "25 Des 2026"
);
assert.ok(msg.includes("BU LEN"));
assert.ok(msg.includes("Rp 145.000"));
assert.ok(buildWhatsAppUrl("081234567890", msg).startsWith("https://wa.me/6281234567890?text="));

console.log("ALL DOMAIN TESTS PASSED!");
