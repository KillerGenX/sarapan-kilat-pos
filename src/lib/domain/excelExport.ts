import type ExcelJS from "exceljs";
import type { ConsignorSlipSummary, DashboardData } from "@/types/database";

const FONT_FAMILY = "Calibri";

const COLORS = {
  navy: "FF0F294A",
  yellow: "FFFACC15",
  metaBg: "FFEFF6FF",
  royalBlue: "FF1D4ED8",
  sectionBg: "FFDBEAFE",
  white: "FFFFFFFF",
  zebra: "FFF8FAFC",
  totalBg: "FFE2E8F0",
  borderGray: "FFCBD5E1",
  textDark: "FF0F172A",
  textMuted: "FF475569",
  posBg: "FFDCFCE7",
  posText: "FF166534",
  negBg: "FFFEE2E2",
  negText: "FF991B1B",
  amberBg: "FFFEF3C7",
  amberText: "FF92400E",
} as const;

const NUM_FMT = {
  rupiah: '"Rp" #,##0;("Rp" #,##0);"-"',
  qty: "#,##0",
  percent: "0.0%",
} as const;

const THIN_BORDER: ExcelJS.Border = {
  style: "thin",
  color: { argb: COLORS.borderGray },
};

const DATA_BORDERS: Partial<ExcelJS.Borders> = {
  top: THIN_BORDER,
  left: THIN_BORDER,
  bottom: THIN_BORDER,
  right: THIN_BORDER,
};

const TOTAL_BORDERS: Partial<ExcelJS.Borders> = {
  top: { style: "thin", color: { argb: COLORS.navy } },
  left: THIN_BORDER,
  bottom: { style: "double", color: { argb: COLORS.navy } },
  right: THIN_BORDER,
};

function makeFill(argb: string): ExcelJS.Fill {
  return {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb },
  };
}

function makeFont(opts: {
  size?: number;
  bold?: boolean;
  italic?: boolean;
  color?: string;
} = {}): Partial<ExcelJS.Font> {
  return {
    name: FONT_FAMILY,
    size: opts.size ?? 10,
    bold: opts.bold ?? false,
    italic: opts.italic ?? false,
    color: { argb: opts.color ?? COLORS.textDark },
  };
}

function formatPrintedAt(date: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat("id-ID", {
      dateStyle: "long",
      timeStyle: "short",
      timeZone: "Asia/Jakarta",
    }).format(date) + " WIB";
  } catch {
    return date.toISOString().replace("T", " ").slice(0, 16);
  }
}

function formatTimeID(iso: string | null | undefined): string {
  if (!iso) return "-";
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return new Intl.DateTimeFormat("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone: "Asia/Jakarta",
    }).format(d);
  } catch {
    return iso.slice(11, 16) || "-";
  }
}

function formatShortDateID(iso: string): string {
  if (!iso) return "-";
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  return iso;
}

function safeFileSegment(label: string): string {
  return label.replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_+|_+$/g, "") || "Laporan";
}

function colLetter(index: number): string {
  let n = index;
  let result = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result;
}

function applySheetPrintSetup(ws: ExcelJS.Worksheet) {
  ws.pageSetup = {
    orientation: "landscape",
    paperSize: 9, // A4
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    horizontalCentered: false,
    margins: {
      left: 0.3,
      right: 0.3,
      top: 0.4,
      bottom: 0.4,
      header: 0.2,
      footer: 0.2,
    },
  };
}

function applyHeaderBanner(
  ws: ExcelJS.Worksheet,
  totalCols: number,
  title: string,
  periodLabel: string,
  branchLabel: string,
  printedAt: string
): number {
  const lastCol = colLetter(totalCols);

  // Row 1: Navy Title Banner
  ws.mergeCells(`A1:${lastCol}1`);
  const titleRow = ws.getRow(1);
  titleRow.height = 34;
  const titleCell = ws.getCell("A1");
  titleCell.value = title;
  titleCell.font = makeFont({ size: 15, bold: true, color: COLORS.white });
  titleCell.fill = makeFill(COLORS.navy);
  titleCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };

  // Row 2: Yellow Accent Divider
  ws.mergeCells(`A2:${lastCol}2`);
  const dividerRow = ws.getRow(2);
  dividerRow.height = 5;
  ws.getCell("A2").fill = makeFill(COLORS.yellow);

  // Row 3: Subtitle / Metadata Bar
  ws.mergeCells(`A3:${lastCol}3`);
  const metaRow = ws.getRow(3);
  metaRow.height = 22;
  const metaCell = ws.getCell("A3");
  metaCell.value = `Periode: ${periodLabel}   |   Cabang: ${branchLabel}   |   Dicetak: ${printedAt}`;
  metaCell.font = makeFont({ size: 9.5, italic: true, color: COLORS.navy });
  metaCell.fill = makeFill(COLORS.metaBg);
  metaCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  metaCell.border = { bottom: { style: "thin", color: { argb: COLORS.borderGray } } };

  // Row 4: Blank spacer
  ws.getRow(4).height = 10;

  return 5;
}

function applyTableHeaderRow(
  ws: ExcelJS.Worksheet,
  rowIdx: number,
  headers: string[],
  alignments?: ExcelJS.Alignment["horizontal"][],
  startCol = 1
) {
  const row = ws.getRow(rowIdx);
  row.height = 28;
  headers.forEach((h, i) => {
    const cell = row.getCell(startCol + i);
    cell.value = h;
    cell.font = makeFont({ size: 10, bold: true, color: COLORS.white });
    cell.fill = makeFill(COLORS.royalBlue);
    cell.border = DATA_BORDERS;
    cell.alignment = {
      vertical: "middle",
      horizontal: alignments?.[i] ?? "center",
      wrapText: true,
    };
  });
}

function applyEmptyMessageRow(
  ws: ExcelJS.Worksheet,
  rowIdx: number,
  totalCols: number,
  message = "Belum ada data pada periode ini"
) {
  const lastCol = colLetter(totalCols);
  ws.mergeCells(`A${rowIdx}:${lastCol}${rowIdx}`);
  const row = ws.getRow(rowIdx);
  row.height = 28;
  const cell = ws.getCell(`A${rowIdx}`);
  cell.value = message;
  cell.font = makeFont({ size: 10, italic: true, color: COLORS.textMuted });
  cell.fill = makeFill(COLORS.zebra);
  cell.alignment = { vertical: "middle", horizontal: "center" };
  for (let c = 1; c <= totalCols; c++) {
    row.getCell(c).border = DATA_BORDERS;
  }
}

function applyVarianceStyle(cell: ExcelJS.Cell, value: number | null | undefined) {
  if (value === null || value === undefined) {
    cell.font = makeFont({ size: 10, color: COLORS.textMuted });
    return;
  }
  if (value === 0) {
    cell.fill = makeFill(COLORS.posBg);
    cell.font = makeFont({ size: 10, bold: true, color: COLORS.posText });
  } else if (value < 0) {
    cell.fill = makeFill(COLORS.negBg);
    cell.font = makeFont({ size: 10, bold: true, color: COLORS.negText });
  } else {
    cell.fill = makeFill(COLORS.amberBg);
    cell.font = makeFont({ size: 10, bold: true, color: COLORS.amberText });
  }
}

function estimateValueLength(value: ExcelJS.CellValue, numFmt?: string): number {
  if (value === null || value === undefined) return 0;
  let raw: unknown = value;
  if (typeof value === "object" && value !== null && "result" in value) {
    raw = (value as { result?: unknown }).result;
  } else if (typeof value === "object" && value !== null && "formula" in value) {
    return 14;
  }
  if (raw === null || raw === undefined) return 0;
  if (typeof raw === "number") {
    if (numFmt && numFmt.includes("Rp")) {
      const formatted = Math.abs(Math.round(raw)).toLocaleString("id-ID");
      return `Rp (${formatted})`.length;
    }
    if (numFmt && numFmt.includes("%")) {
      return `${(raw * 100).toFixed(1)}%`.length + 1;
    }
    return Math.round(raw).toLocaleString("id-ID").length;
  }
  const str = String(raw);
  const longestLine = str.split("\n").reduce((max, line) => Math.max(max, line.length), 0);
  return longestLine;
}

function autoSizeColumns(
  ws: ExcelJS.Worksheet,
  minWidths: number[],
  maxWidths?: number[],
  skipMergedRows = new Set<number>([1, 2, 3])
) {
  minWidths.forEach((minW, idx) => {
    const colNum = idx + 1;
    const maxW = maxWidths?.[idx] ?? 42;
    let best = minW;
    ws.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      if (skipMergedRows.has(rowNumber)) return;
      const cell = row.getCell(colNum);
      // Skip cells that span multiple columns so banner/section labels don't blow up col width
      if (cell.isMerged && cell.master.address !== cell.address) return;
      if (cell.isMerged) {
        const mergeCount = ws.model.merges.some((m) => {
          const [start, end] = m.split(":");
          return start === cell.address && start.replace(/\d+/g, "") !== end.replace(/\d+/g, "");
        });
        if (mergeCount) return;
      }
      const len = estimateValueLength(cell.value, cell.numFmt);
      const pad = cell.numFmt && cell.numFmt.includes("Rp") ? 5 : 4;
      if (len + pad > best) {
        best = len + pad;
      }
    });
    ws.getColumn(colNum).width = Math.min(maxW, Math.max(minW, best));
  });
}

async function loadExcelJS(): Promise<typeof ExcelJS> {
  const mod = await import("exceljs");
  // Handle both ESM default export and CJS module namespace cleanly
  const resolved = (mod as unknown as { default?: typeof ExcelJS }).default ?? mod;
  return resolved as typeof ExcelJS;
}

async function downloadWorkbook(wb: ExcelJS.Workbook, filename: string): Promise<void> {
  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// =============================================================================
// WORKBOOK 1: LAPORAN BI EXECUTIVE DASHBOARD (5 SHEETS)
// =============================================================================
export async function buildDashboardWorkbook(
  data: DashboardData,
  periodLabel: string,
  branchLabel = "Semua Cabang"
): Promise<ExcelJS.Workbook> {
  const Excel = await loadExcelJS();
  const wb = new Excel.Workbook();
  const printedAt = formatPrintedAt();

  wb.creator = "Sarapan Kilat POS";
  wb.created = new Date();
  wb.title = `Laporan BI - ${periodLabel}`;

  // ---------------------------------------------------------------------------
  // Sheet 1: Ringkasan_BI (Executive Dashboard Sheet)
  // ---------------------------------------------------------------------------
  const wsSummary = wb.addWorksheet("Ringkasan_BI", {
    views: [{ showGridLines: false }],
  });
  wsSummary.properties.tabColor = { argb: COLORS.navy };
  applySheetPrintSetup(wsSummary);

  const sumCols = 8;
  let curRow = applyHeaderBanner(
    wsSummary,
    sumCols,
    "SARAPAN KILAT PEKANBARU — LAPORAN RINGKASAN BI",
    periodLabel,
    branchLabel,
    printedAt
  );

  // Section 1: 6-KPI Executive Summary Table
  wsSummary.mergeCells(`A${curRow}:H${curRow}`);
  const sec1 = wsSummary.getCell(`A${curRow}`);
  sec1.value = "RINGKASAN EKSEKUTIF (KPI UTAMA)";
  sec1.font = makeFont({ size: 10.5, bold: true, color: COLORS.navy });
  sec1.fill = makeFill(COLORS.sectionBg);
  sec1.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  wsSummary.getRow(curRow).height = 24;
  curRow++;

  // KPI Header (A:C Indikator, D:E Nilai, F:H Rasio / Catatan)
  wsSummary.mergeCells(`A${curRow}:C${curRow}`);
  wsSummary.mergeCells(`D${curRow}:E${curRow}`);
  wsSummary.mergeCells(`F${curRow}:H${curRow}`);
  const kpiHdr = wsSummary.getRow(curRow);
  kpiHdr.height = 26;
  const kpiHdrCells = [
    { addr: `A${curRow}`, text: "Indikator Kinerja", align: "left" as const },
    { addr: `D${curRow}`, text: "Nilai", align: "right" as const },
    { addr: `F${curRow}`, text: "Rasio / Catatan", align: "left" as const },
  ];
  for (const c of kpiHdrCells) {
    const cell = wsSummary.getCell(c.addr);
    cell.value = c.text;
    cell.font = makeFont({ size: 10, bold: true, color: COLORS.white });
    cell.fill = makeFill(COLORS.royalBlue);
    cell.alignment = { vertical: "middle", horizontal: c.align, indent: 1 };
  }
  for (let col = 1; col <= sumCols; col++) {
    kpiHdr.getCell(col).border = DATA_BORDERS;
  }
  curRow++;

  const rowOmzet = curRow;
  const rowPayout = curRow + 1;
  const rowGross = curRow + 2;
  const rowTotalExp = curRow + 3;
  const rowCashOut = curRow + 4;
  const rowOwnerExp = curRow + 5;
  const rowNet = curRow + 6;
  const rowSellThrough = curRow + 7;
  const rowBoxCount = curRow + 8;
  const rowVariance = curRow + 9;
  const rowPending = curRow + 10;

  const kpi = data.kpi;
  const varianceNote =
    kpi.totalVariance === 0
      ? "Sesuai — tidak ada selisih kas"
      : kpi.totalVariance < 0
      ? `Kurang kas (${kpi.varianceCount} shift berselisih)`
      : `Lebih kas (${kpi.varianceCount} shift berselisih)`;

  interface KpiRowSpec {
    row: number;
    label: string;
    value: ExcelJS.CellValue;
    numFmt: string;
    note: ExcelJS.CellValue;
    noteFmt?: string;
    isSub?: boolean;
    isHighlight?: boolean;
    highlightStyle?: "net" | "variance" | "pending";
  }

  const kpiRows: KpiRowSpec[] = [
    {
      row: rowOmzet,
      label: "1. Total Omzet Penjualan",
      value: kpi.revenue,
      numFmt: NUM_FMT.rupiah,
      note: "Basis 100,0% penjualan bersih",
      isHighlight: true,
    },
    {
      row: rowPayout,
      label: "2. Total Hak Penitip",
      value: kpi.consignorPayout,
      numFmt: NUM_FMT.rupiah,
      note: {
        formula: `IFERROR(D${rowPayout}/$D$${rowOmzet},0)`,
        result: kpi.revenue > 0 ? kpi.consignorPayout / kpi.revenue : 0,
      },
      noteFmt: '0.0%" dari Omzet"',
    },
    {
      row: rowGross,
      label: "3. Untung Kotor (Margin Toko)",
      value: kpi.grossMargin,
      numFmt: NUM_FMT.rupiah,
      note: {
        formula: `IFERROR(D${rowGross}/$D$${rowOmzet},0)`,
        result: kpi.revenue > 0 ? kpi.grossMargin / kpi.revenue : 0,
      },
      noteFmt: '0.0%" Margin Kotor"',
      isHighlight: true,
    },
    {
      row: rowTotalExp,
      label: "4. Total Pengeluaran",
      value: {
        formula: `D${rowCashOut}+D${rowOwnerExp}`,
        result: kpi.totalCashOuts + kpi.totalOwnerExpenses,
      },
      numFmt: NUM_FMT.rupiah,
      note: {
        formula: `IFERROR(D${rowTotalExp}/$D$${rowOmzet},0)`,
        result: kpi.revenue > 0 ? kpi.totalExpenses / kpi.revenue : 0,
      },
      noteFmt: '0.0%" Beban thd Omzet"',
    },
    {
      row: rowCashOut,
      label: "      • Kas Keluar Laci Cabang",
      value: kpi.totalCashOuts,
      numFmt: NUM_FMT.rupiah,
      note: "Pengeluaran operasional dari laci kasir",
      isSub: true,
    },
    {
      row: rowOwnerExp,
      label: "      • Pengeluaran Owner",
      value: kpi.totalOwnerExpenses,
      numFmt: NUM_FMT.rupiah,
      note: "Pengeluaran pusat / non-laci",
      isSub: true,
    },
    {
      row: rowNet,
      label: "5. Laba Bersih",
      value: {
        formula: `D${rowGross}-D${rowTotalExp}`,
        result: kpi.netProfit,
      },
      numFmt: NUM_FMT.rupiah,
      note: {
        formula: `IFERROR(D${rowNet}/$D$${rowOmzet},0)`,
        result: kpi.revenue > 0 ? kpi.netProfit / kpi.revenue : 0,
      },
      noteFmt: '0.0%" Margin Bersih"',
      isHighlight: true,
      highlightStyle: "net",
    },
    {
      row: rowSellThrough,
      label: "6. Tingkat Laku (Sell-Through Rate)",
      value: {
        formula: kpi.qtyIn > 0 ? `${kpi.qtySold}/${kpi.qtyIn}` : "0",
        result: kpi.sellThroughRate,
      },
      numFmt: NUM_FMT.percent,
      note: `Terjual ${kpi.qtySold.toLocaleString("id-ID")} / Masuk ${kpi.qtyIn.toLocaleString("id-ID")} / Sisa ${kpi.qtyReturned.toLocaleString("id-ID")} pcs`,
    },
    {
      row: rowBoxCount,
      label: "      • Total Box Terjual (pcs)",
      value: kpi.qtySold,
      numFmt: NUM_FMT.qty,
      note: `Masuk: ${kpi.qtyIn.toLocaleString("id-ID")} pcs   |   Sisa / Retur: ${kpi.qtyReturned.toLocaleString("id-ID")} pcs`,
      isSub: true,
    },
    {
      row: rowVariance,
      label: "7. Total Selisih Kas Shift",
      value: kpi.totalVariance,
      numFmt: NUM_FMT.rupiah,
      note: varianceNote,
      highlightStyle: "variance",
    },
    {
      row: rowPending,
      label: "8. Pending Bayar Penitip",
      value: kpi.pendingPayout,
      numFmt: NUM_FMT.rupiah,
      note: kpi.pendingPayout > 0 ? "Perlu segera diselesaikan" : "Lunas — tidak ada tunggakan",
      highlightStyle: "pending",
    },
  ];

  kpiRows.forEach((spec, idx) => {
    const r = spec.row;
    wsSummary.mergeCells(`A${r}:C${r}`);
    wsSummary.mergeCells(`D${r}:E${r}`);
    wsSummary.mergeCells(`F${r}:H${r}`);

    const row = wsSummary.getRow(r);
    row.height = spec.isSub ? 19 : 22;

    const bg = spec.isHighlight
      ? COLORS.totalBg
      : idx % 2 === 0
      ? COLORS.white
      : COLORS.zebra;

    const labelCell = wsSummary.getCell(`A${r}`);
    labelCell.value = spec.label;
    labelCell.font = makeFont({
      size: spec.isSub ? 9.5 : 10,
      bold: !!spec.isHighlight,
      italic: !!spec.isSub,
      color: spec.isSub ? COLORS.textMuted : COLORS.textDark,
    });
    labelCell.fill = makeFill(bg);
    labelCell.alignment = { vertical: "middle", horizontal: "left", indent: spec.isSub ? 1 : 1 };

    const valCell = wsSummary.getCell(`D${r}`);
    valCell.value = spec.value;
    valCell.numFmt = spec.numFmt;
    valCell.font = makeFont({
      size: spec.isSub ? 9.5 : 10,
      bold: !!spec.isHighlight || !spec.isSub,
      color: spec.isSub ? COLORS.textMuted : COLORS.textDark,
    });
    valCell.fill = makeFill(bg);
    valCell.alignment = { vertical: "middle", horizontal: "right" };

    const noteCell = wsSummary.getCell(`F${r}`);
    noteCell.value = spec.note;
    if (spec.noteFmt) noteCell.numFmt = spec.noteFmt;
    noteCell.font = makeFont({
      size: 9.5,
      italic: !!spec.isSub,
      color: COLORS.textMuted,
    });
    noteCell.fill = makeFill(bg);
    noteCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };

    // Conditional executive highlights
    if (spec.highlightStyle === "net") {
      const isPos = kpi.netProfit >= 0;
      valCell.fill = makeFill(isPos ? COLORS.posBg : COLORS.negBg);
      valCell.font = makeFont({
        size: 10.5,
        bold: true,
        color: isPos ? COLORS.posText : COLORS.negText,
      });
    } else if (spec.highlightStyle === "variance") {
      applyVarianceStyle(valCell, kpi.totalVariance);
    } else if (spec.highlightStyle === "pending") {
      if (kpi.pendingPayout > 0) {
        valCell.fill = makeFill(COLORS.amberBg);
        valCell.font = makeFont({ size: 10, bold: true, color: COLORS.amberText });
      } else {
        valCell.fill = makeFill(COLORS.posBg);
        valCell.font = makeFont({ size: 10, bold: true, color: COLORS.posText });
      }
    }

    const borderStyle = r === rowNet ? TOTAL_BORDERS : DATA_BORDERS;
    for (let col = 1; col <= sumCols; col++) {
      row.getCell(col).border = borderStyle;
    }
  });

  curRow = rowPending + 2;

  // Section 2: Side-by-side Metode Pembayaran (A:C) & Komposisi Tier Harga (E:H)
  wsSummary.getRow(curRow - 1).height = 12;

  // Section headers
  wsSummary.mergeCells(`A${curRow}:C${curRow}`);
  const paySec = wsSummary.getCell(`A${curRow}`);
  paySec.value = "METODE PEMBAYARAN";
  paySec.font = makeFont({ size: 10, bold: true, color: COLORS.navy });
  paySec.fill = makeFill(COLORS.sectionBg);
  paySec.alignment = { vertical: "middle", horizontal: "left", indent: 1 };

  wsSummary.mergeCells(`E${curRow}:H${curRow}`);
  const tierSec = wsSummary.getCell(`E${curRow}`);
  tierSec.value = "KOMPOSISI TIER HARGA";
  tierSec.font = makeFont({ size: 10, bold: true, color: COLORS.navy });
  tierSec.fill = makeFill(COLORS.sectionBg);
  tierSec.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  wsSummary.getRow(curRow).height = 22;
  curRow++;

  const mixHeaderRow = curRow;
  applyTableHeaderRow(wsSummary, mixHeaderRow, ["Metode Pembayaran", "Nominal (Rp)", "% Porsi"], ["left", "right", "right"], 1);
  wsSummary.mergeCells(`E${mixHeaderRow}:F${mixHeaderRow}`);
  const tierHdrName = wsSummary.getCell(`E${mixHeaderRow}`);
  tierHdrName.value = "Tier Harga";
  tierHdrName.font = makeFont({ size: 10, bold: true, color: COLORS.white });
  tierHdrName.fill = makeFill(COLORS.royalBlue);
  tierHdrName.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  wsSummary.getCell(`E${mixHeaderRow}`).border = DATA_BORDERS;
  wsSummary.getCell(`F${mixHeaderRow}`).border = DATA_BORDERS;

  const tierHdrVal = wsSummary.getCell(`G${mixHeaderRow}`);
  tierHdrVal.value = "Nominal (Rp)";
  tierHdrVal.font = makeFont({ size: 10, bold: true, color: COLORS.white });
  tierHdrVal.fill = makeFill(COLORS.royalBlue);
  tierHdrVal.alignment = { vertical: "middle", horizontal: "right" };
  tierHdrVal.border = DATA_BORDERS;

  const tierHdrPct = wsSummary.getCell(`H${mixHeaderRow}`);
  tierHdrPct.value = "% Porsi";
  tierHdrPct.font = makeFont({ size: 10, bold: true, color: COLORS.white });
  tierHdrPct.fill = makeFill(COLORS.royalBlue);
  tierHdrPct.alignment = { vertical: "middle", horizontal: "right" };
  tierHdrPct.border = DATA_BORDERS;

  const mixStart = mixHeaderRow + 1;
  const payList = data.paymentMix ?? [];
  const tierList = data.tierMix ?? [];
  const payDataCount = Math.max(1, payList.length);
  const tierDataCount = Math.max(1, tierList.length);
  const payTotalRow = mixStart + payDataCount;
  const tierTotalRow = mixStart + tierDataCount;

  const paySum = payList.reduce((acc, p) => acc + p.value, 0);
  const tierSum = tierList.reduce((acc, t) => acc + t.value, 0);

  if (payList.length === 0) {
    wsSummary.mergeCells(`A${mixStart}:C${mixStart}`);
    const emptyP = wsSummary.getCell(`A${mixStart}`);
    emptyP.value = "Belum ada data pembayaran";
    emptyP.font = makeFont({ size: 9.5, italic: true, color: COLORS.textMuted });
    emptyP.fill = makeFill(COLORS.zebra);
    emptyP.alignment = { vertical: "middle", horizontal: "center" };
    wsSummary.getRow(mixStart).height = 21;
    for (let c = 1; c <= 3; c++) wsSummary.getCell(mixStart, c).border = DATA_BORDERS;
  } else {
    payList.forEach((p, i) => {
      const r = mixStart + i;
      const row = wsSummary.getRow(r);
      row.height = Math.max(row.height ?? 0, 21);
      const bg = i % 2 === 0 ? COLORS.white : COLORS.zebra;

      const cName = row.getCell(1);
      cName.value = p.name;
      cName.font = makeFont({ size: 10 });
      cName.fill = makeFill(bg);
      cName.alignment = { vertical: "middle", horizontal: "left" };
      cName.border = DATA_BORDERS;

      const cVal = row.getCell(2);
      cVal.value = p.value;
      cVal.numFmt = NUM_FMT.rupiah;
      cVal.font = makeFont({ size: 10 });
      cVal.fill = makeFill(bg);
      cVal.alignment = { vertical: "middle", horizontal: "right" };
      cVal.border = DATA_BORDERS;

      const cPct = row.getCell(3);
      cPct.value = {
        formula: `IFERROR(B${r}/$B$${payTotalRow},0)`,
        result: paySum > 0 ? p.value / paySum : 0,
      };
      cPct.numFmt = NUM_FMT.percent;
      cPct.font = makeFont({ size: 10 });
      cPct.fill = makeFill(bg);
      cPct.alignment = { vertical: "middle", horizontal: "right" };
      cPct.border = DATA_BORDERS;
    });
  }

  // Payment total row
  {
    const row = wsSummary.getRow(payTotalRow);
    row.height = Math.max(row.height ?? 0, 24);
    const cLabel = row.getCell(1);
    cLabel.value = "Total Pembayaran";
    cLabel.font = makeFont({ size: 10, bold: true, color: COLORS.navy });
    cLabel.fill = makeFill(COLORS.totalBg);
    cLabel.alignment = { vertical: "middle", horizontal: "left" };
    cLabel.border = TOTAL_BORDERS;

    const cTot = row.getCell(2);
    cTot.value = payList.length > 0
      ? { formula: `SUM(B${mixStart}:B${payTotalRow - 1})`, result: paySum }
      : 0;
    cTot.numFmt = NUM_FMT.rupiah;
    cTot.font = makeFont({ size: 10, bold: true, color: COLORS.navy });
    cTot.fill = makeFill(COLORS.totalBg);
    cTot.alignment = { vertical: "middle", horizontal: "right" };
    cTot.border = TOTAL_BORDERS;

    const cPct = row.getCell(3);
    cPct.value = payList.length > 0
      ? { formula: `SUM(C${mixStart}:C${payTotalRow - 1})`, result: paySum > 0 ? 1 : 0 }
      : 0;
    cPct.numFmt = NUM_FMT.percent;
    cPct.font = makeFont({ size: 10, bold: true, color: COLORS.navy });
    cPct.fill = makeFill(COLORS.totalBg);
    cPct.alignment = { vertical: "middle", horizontal: "right" };
    cPct.border = TOTAL_BORDERS;
  }

  if (tierList.length === 0) {
    wsSummary.mergeCells(`E${mixStart}:H${mixStart}`);
    const emptyT = wsSummary.getCell(`E${mixStart}`);
    emptyT.value = "Belum ada data tier harga";
    emptyT.font = makeFont({ size: 9.5, italic: true, color: COLORS.textMuted });
    emptyT.fill = makeFill(COLORS.zebra);
    emptyT.alignment = { vertical: "middle", horizontal: "center" };
    wsSummary.getRow(mixStart).height = Math.max(wsSummary.getRow(mixStart).height ?? 0, 21);
    for (let c = 5; c <= 8; c++) wsSummary.getCell(mixStart, c).border = DATA_BORDERS;
  } else {
    tierList.forEach((t, i) => {
      const r = mixStart + i;
      const row = wsSummary.getRow(r);
      row.height = Math.max(row.height ?? 0, 21);
      const bg = i % 2 === 0 ? COLORS.white : COLORS.zebra;

      wsSummary.mergeCells(`E${r}:F${r}`);
      const cName = wsSummary.getCell(`E${r}`);
      cName.value = t.name;
      cName.font = makeFont({ size: 10 });
      cName.fill = makeFill(bg);
      cName.alignment = { vertical: "middle", horizontal: "left" };
      wsSummary.getCell(`E${r}`).border = DATA_BORDERS;
      wsSummary.getCell(`F${r}`).border = DATA_BORDERS;

      const cVal = row.getCell(7);
      cVal.value = t.value;
      cVal.numFmt = NUM_FMT.rupiah;
      cVal.font = makeFont({ size: 10 });
      cVal.fill = makeFill(bg);
      cVal.alignment = { vertical: "middle", horizontal: "right" };
      cVal.border = DATA_BORDERS;

      const cPct = row.getCell(8);
      cPct.value = {
        formula: `IFERROR(G${r}/$G$${tierTotalRow},0)`,
        result: tierSum > 0 ? t.value / tierSum : 0,
      };
      cPct.numFmt = NUM_FMT.percent;
      cPct.font = makeFont({ size: 10 });
      cPct.fill = makeFill(bg);
      cPct.alignment = { vertical: "middle", horizontal: "right" };
      cPct.border = DATA_BORDERS;
    });
  }

  // Tier total row
  {
    const row = wsSummary.getRow(tierTotalRow);
    row.height = Math.max(row.height ?? 0, 24);
    wsSummary.mergeCells(`E${tierTotalRow}:F${tierTotalRow}`);
    const cLabel = wsSummary.getCell(`E${tierTotalRow}`);
    cLabel.value = "Total Tier Harga";
    cLabel.font = makeFont({ size: 10, bold: true, color: COLORS.navy });
    cLabel.fill = makeFill(COLORS.totalBg);
    cLabel.alignment = { vertical: "middle", horizontal: "left" };
    wsSummary.getCell(`E${tierTotalRow}`).border = TOTAL_BORDERS;
    wsSummary.getCell(`F${tierTotalRow}`).border = TOTAL_BORDERS;

    const cTot = row.getCell(7);
    cTot.value = tierList.length > 0
      ? { formula: `SUM(G${mixStart}:G${tierTotalRow - 1})`, result: tierSum }
      : 0;
    cTot.numFmt = NUM_FMT.rupiah;
    cTot.font = makeFont({ size: 10, bold: true, color: COLORS.navy });
    cTot.fill = makeFill(COLORS.totalBg);
    cTot.alignment = { vertical: "middle", horizontal: "right" };
    cTot.border = TOTAL_BORDERS;

    const cPct = row.getCell(8);
    cPct.value = tierList.length > 0
      ? { formula: `SUM(H${mixStart}:H${tierTotalRow - 1})`, result: tierSum > 0 ? 1 : 0 }
      : 0;
    cPct.numFmt = NUM_FMT.percent;
    cPct.font = makeFont({ size: 10, bold: true, color: COLORS.navy });
    cPct.fill = makeFill(COLORS.totalBg);
    cPct.alignment = { vertical: "middle", horizontal: "right" };
    cPct.border = TOTAL_BORDERS;
  }

  curRow = Math.max(payTotalRow, tierTotalRow) + 2;
  wsSummary.getRow(curRow - 1).height = 12;

  // Section 3: Performa Cabang Snapshot
  wsSummary.mergeCells(`A${curRow}:H${curRow}`);
  const brSec = wsSummary.getCell(`A${curRow}`);
  brSec.value = "SNAPSHOT PERFORMA CABANG";
  brSec.font = makeFont({ size: 10.5, bold: true, color: COLORS.navy });
  brSec.fill = makeFill(COLORS.sectionBg);
  brSec.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  wsSummary.getRow(curRow).height = 24;
  curRow++;

  applyTableHeaderRow(
    wsSummary,
    curRow,
    ["Cabang", "Masuk (pcs)", "Terjual (pcs)", "% Laku", "Omzet", "Untung Kotor", "Laba Bersih", "Selisih Kas"],
    ["left", "right", "right", "right", "right", "right", "right", "right"]
  );
  curRow++;

  const snapStart = curRow;
  const brList = data.branchPerformance ?? [];
  if (brList.length === 0) {
    applyEmptyMessageRow(wsSummary, snapStart, 8);
  } else {
    brList.forEach((b, i) => {
      const r = snapStart + i;
      const row = wsSummary.getRow(r);
      row.height = 21;
      const bg = i % 2 === 0 ? COLORS.white : COLORS.zebra;

      const vals: Array<{ v: ExcelJS.CellValue; fmt?: string; align: ExcelJS.Alignment["horizontal"] }> = [
        { v: b.branchName, align: "left" },
        { v: b.qtyIn, fmt: NUM_FMT.qty, align: "right" },
        { v: b.qtySold, fmt: NUM_FMT.qty, align: "right" },
        {
          v: { formula: `IFERROR(C${r}/B${r},0)`, result: b.sellThroughRate },
          fmt: NUM_FMT.percent,
          align: "right",
        },
        { v: b.revenue, fmt: NUM_FMT.rupiah, align: "right" },
        { v: b.grossMargin, fmt: NUM_FMT.rupiah, align: "right" },
        { v: b.netProfit, fmt: NUM_FMT.rupiah, align: "right" },
        { v: b.variance, fmt: NUM_FMT.rupiah, align: "right" },
      ];
      vals.forEach((spec, idx) => {
        const cell = row.getCell(idx + 1);
        cell.value = spec.v;
        if (spec.fmt) cell.numFmt = spec.fmt;
        cell.font = makeFont({ size: 10 });
        cell.fill = makeFill(bg);
        cell.alignment = { vertical: "middle", horizontal: spec.align };
        cell.border = DATA_BORDERS;
      });
      applyVarianceStyle(row.getCell(8), b.variance);
    });

    const snapEnd = snapStart + brList.length - 1;
    const snapTot = snapEnd + 1;
    const totRow = wsSummary.getRow(snapTot);
    totRow.height = 24;

    const sumQtyIn = brList.reduce((a, b) => a + b.qtyIn, 0);
    const sumQtySold = brList.reduce((a, b) => a + b.qtySold, 0);
    const sumRev = brList.reduce((a, b) => a + b.revenue, 0);
    const sumGross = brList.reduce((a, b) => a + b.grossMargin, 0);
    const sumNet = brList.reduce((a, b) => a + b.netProfit, 0);
    const sumVar = brList.reduce((a, b) => a + b.variance, 0);

    const totSpecs: Array<{ v: ExcelJS.CellValue; fmt?: string; align: ExcelJS.Alignment["horizontal"] }> = [
      { v: "TOTAL", align: "left" },
      { v: { formula: `SUM(B${snapStart}:B${snapEnd})`, result: sumQtyIn }, fmt: NUM_FMT.qty, align: "right" },
      { v: { formula: `SUM(C${snapStart}:C${snapEnd})`, result: sumQtySold }, fmt: NUM_FMT.qty, align: "right" },
      {
        v: { formula: `IFERROR(C${snapTot}/B${snapTot},0)`, result: sumQtyIn > 0 ? sumQtySold / sumQtyIn : 0 },
        fmt: NUM_FMT.percent,
        align: "right",
      },
      { v: { formula: `SUM(E${snapStart}:E${snapEnd})`, result: sumRev }, fmt: NUM_FMT.rupiah, align: "right" },
      { v: { formula: `SUM(F${snapStart}:F${snapEnd})`, result: sumGross }, fmt: NUM_FMT.rupiah, align: "right" },
      { v: { formula: `SUM(G${snapStart}:G${snapEnd})`, result: sumNet }, fmt: NUM_FMT.rupiah, align: "right" },
      { v: { formula: `SUM(H${snapStart}:H${snapEnd})`, result: sumVar }, fmt: NUM_FMT.rupiah, align: "right" },
    ];
    totSpecs.forEach((spec, idx) => {
      const cell = totRow.getCell(idx + 1);
      cell.value = spec.v;
      if (spec.fmt) cell.numFmt = spec.fmt;
      cell.font = makeFont({ size: 10, bold: true, color: COLORS.navy });
      cell.fill = makeFill(COLORS.totalBg);
      cell.alignment = { vertical: "middle", horizontal: spec.align };
      cell.border = TOTAL_BORDERS;
    });
  }

  autoSizeColumns(wsSummary, [26, 18, 14, 12, 20, 18, 18, 18], [36, 24, 18, 16, 24, 24, 24, 24]);

  // ---------------------------------------------------------------------------
  // Sheet 2: Performa_Cabang
  // ---------------------------------------------------------------------------
  const wsBranch = wb.addWorksheet("Performa_Cabang");
  wsBranch.properties.tabColor = { argb: COLORS.royalBlue };
  applySheetPrintSetup(wsBranch);

  const brCols = 11;
  const brStartHdr = applyHeaderBanner(
    wsBranch,
    brCols,
    "SARAPAN KILAT PEKANBARU — PERFORMA CABANG",
    periodLabel,
    branchLabel,
    printedAt
  );
  applyTableHeaderRow(
    wsBranch,
    brStartHdr,
    [
      "Cabang",
      "Masuk (pcs)",
      "Terjual (pcs)",
      "% Laku",
      "Omzet",
      "Untung Kotor",
      "Pengeluaran",
      "Laba Bersih",
      "Target Bulanan",
      "% Target",
      "Selisih Kas",
    ],
    ["left", "right", "right", "right", "right", "right", "right", "right", "right", "right", "right"]
  );
  wsBranch.views = [{ state: "frozen", ySplit: brStartHdr }];

  const brDataStart = brStartHdr + 1;
  if (brList.length === 0) {
    applyEmptyMessageRow(wsBranch, brDataStart, brCols);
  } else {
    brList.forEach((b, i) => {
      const r = brDataStart + i;
      const row = wsBranch.getRow(r);
      row.height = 21;
      const bg = i % 2 === 0 ? COLORS.white : COLORS.zebra;
      const specs: Array<{ v: ExcelJS.CellValue; fmt?: string; align: ExcelJS.Alignment["horizontal"] }> = [
        { v: b.branchName, align: "left" },
        { v: b.qtyIn, fmt: NUM_FMT.qty, align: "right" },
        { v: b.qtySold, fmt: NUM_FMT.qty, align: "right" },
        {
          v: { formula: `IFERROR(C${r}/B${r},0)`, result: b.sellThroughRate },
          fmt: NUM_FMT.percent,
          align: "right",
        },
        { v: b.revenue, fmt: NUM_FMT.rupiah, align: "right" },
        { v: b.grossMargin, fmt: NUM_FMT.rupiah, align: "right" },
        { v: b.expenses, fmt: NUM_FMT.rupiah, align: "right" },
        { v: b.netProfit, fmt: NUM_FMT.rupiah, align: "right" },
        { v: b.monthlyTarget, fmt: NUM_FMT.rupiah, align: "right" },
        {
          v: { formula: `IFERROR(E${r}/I${r},0)`, result: b.monthlyTarget > 0 ? b.revenue / b.monthlyTarget : 0 },
          fmt: NUM_FMT.percent,
          align: "right",
        },
        { v: b.variance, fmt: NUM_FMT.rupiah, align: "right" },
      ];
      specs.forEach((s, idx) => {
        const cell = row.getCell(idx + 1);
        cell.value = s.v;
        if (s.fmt) cell.numFmt = s.fmt;
        cell.font = makeFont({ size: 10 });
        cell.fill = makeFill(bg);
        cell.alignment = { vertical: "middle", horizontal: s.align };
        cell.border = DATA_BORDERS;
      });
      applyVarianceStyle(row.getCell(11), b.variance);
    });

    const brEnd = brDataStart + brList.length - 1;
    const brTot = brEnd + 1;
    const totRow = wsBranch.getRow(brTot);
    totRow.height = 24;

    const sumQtyIn = brList.reduce((a, b) => a + b.qtyIn, 0);
    const sumQtySold = brList.reduce((a, b) => a + b.qtySold, 0);
    const sumRev = brList.reduce((a, b) => a + b.revenue, 0);
    const sumGross = brList.reduce((a, b) => a + b.grossMargin, 0);
    const sumExp = brList.reduce((a, b) => a + b.expenses, 0);
    const sumNet = brList.reduce((a, b) => a + b.netProfit, 0);
    const sumTarget = brList.reduce((a, b) => a + b.monthlyTarget, 0);
    const sumVar = brList.reduce((a, b) => a + b.variance, 0);

    const totSpecs: Array<{ v: ExcelJS.CellValue; fmt?: string; align: ExcelJS.Alignment["horizontal"] }> = [
      { v: "TOTAL", align: "left" },
      { v: { formula: `SUM(B${brDataStart}:B${brEnd})`, result: sumQtyIn }, fmt: NUM_FMT.qty, align: "right" },
      { v: { formula: `SUM(C${brDataStart}:C${brEnd})`, result: sumQtySold }, fmt: NUM_FMT.qty, align: "right" },
      {
        v: { formula: `IFERROR(C${brTot}/B${brTot},0)`, result: sumQtyIn > 0 ? sumQtySold / sumQtyIn : 0 },
        fmt: NUM_FMT.percent,
        align: "right",
      },
      { v: { formula: `SUM(E${brDataStart}:E${brEnd})`, result: sumRev }, fmt: NUM_FMT.rupiah, align: "right" },
      { v: { formula: `SUM(F${brDataStart}:F${brEnd})`, result: sumGross }, fmt: NUM_FMT.rupiah, align: "right" },
      { v: { formula: `SUM(G${brDataStart}:G${brEnd})`, result: sumExp }, fmt: NUM_FMT.rupiah, align: "right" },
      { v: { formula: `SUM(H${brDataStart}:H${brEnd})`, result: sumNet }, fmt: NUM_FMT.rupiah, align: "right" },
      { v: { formula: `SUM(I${brDataStart}:I${brEnd})`, result: sumTarget }, fmt: NUM_FMT.rupiah, align: "right" },
      {
        v: { formula: `IFERROR(E${brTot}/I${brTot},0)`, result: sumTarget > 0 ? sumRev / sumTarget : 0 },
        fmt: NUM_FMT.percent,
        align: "right",
      },
      { v: { formula: `SUM(K${brDataStart}:K${brEnd})`, result: sumVar }, fmt: NUM_FMT.rupiah, align: "right" },
    ];
    totSpecs.forEach((s, idx) => {
      const cell = totRow.getCell(idx + 1);
      cell.value = s.v;
      if (s.fmt) cell.numFmt = s.fmt;
      cell.font = makeFont({ size: 10, bold: true, color: COLORS.navy });
      cell.fill = makeFill(COLORS.totalBg);
      cell.alignment = { vertical: "middle", horizontal: s.align };
      cell.border = TOTAL_BORDERS;
    });

    wsBranch.autoFilter = {
      from: { row: brStartHdr, column: 1 },
      to: { row: brEnd, column: brCols },
    };
  }

  autoSizeColumns(wsBranch, [22, 13, 13, 11, 18, 18, 18, 18, 18, 11, 18]);

  // ---------------------------------------------------------------------------
  // Sheet 3: Tren_Harian
  // ---------------------------------------------------------------------------
  const wsTrend = wb.addWorksheet("Tren_Harian");
  wsTrend.properties.tabColor = { argb: "FF0EA5E9" };
  applySheetPrintSetup(wsTrend);

  const trCols = 6;
  const trStartHdr = applyHeaderBanner(
    wsTrend,
    trCols,
    "SARAPAN KILAT PEKANBARU — TREN HARIAN",
    periodLabel,
    branchLabel,
    printedAt
  );
  applyTableHeaderRow(
    wsTrend,
    trStartHdr,
    ["Tanggal", "Omzet", "Untung Kotor", "Laba Bersih", "Terjual (pcs)", "Tingkat Laku (%)"],
    ["center", "right", "right", "right", "right", "right"]
  );
  wsTrend.views = [{ state: "frozen", ySplit: trStartHdr }];

  const trendList = data.dailyTrend ?? [];
  const trDataStart = trStartHdr + 1;
  if (trendList.length === 0) {
    applyEmptyMessageRow(wsTrend, trDataStart, trCols);
  } else {
    trendList.forEach((d, i) => {
      const r = trDataStart + i;
      const row = wsTrend.getRow(r);
      row.height = 21;
      const bg = i % 2 === 0 ? COLORS.white : COLORS.zebra;
      const specs: Array<{ v: ExcelJS.CellValue; fmt?: string; align: ExcelJS.Alignment["horizontal"] }> = [
        { v: formatShortDateID(d.date), align: "center" },
        { v: d.revenue, fmt: NUM_FMT.rupiah, align: "right" },
        { v: d.grossMargin, fmt: NUM_FMT.rupiah, align: "right" },
        { v: d.netProfit, fmt: NUM_FMT.rupiah, align: "right" },
        { v: d.qtySold, fmt: NUM_FMT.qty, align: "right" },
        { v: d.sellThroughRate, fmt: NUM_FMT.percent, align: "right" },
      ];
      specs.forEach((s, idx) => {
        const cell = row.getCell(idx + 1);
        cell.value = s.v;
        if (s.fmt) cell.numFmt = s.fmt;
        cell.font = makeFont({ size: 10 });
        cell.fill = makeFill(bg);
        cell.alignment = { vertical: "middle", horizontal: s.align };
        cell.border = DATA_BORDERS;
      });
    });

    const trEnd = trDataStart + trendList.length - 1;
    const trTot = trEnd + 1;
    const totRow = wsTrend.getRow(trTot);
    totRow.height = 24;

    const sumRev = trendList.reduce((a, d) => a + d.revenue, 0);
    const sumGross = trendList.reduce((a, d) => a + d.grossMargin, 0);
    const sumNet = trendList.reduce((a, d) => a + d.netProfit, 0);
    const sumQty = trendList.reduce((a, d) => a + d.qtySold, 0);
    const avgRate = trendList.reduce((a, d) => a + d.sellThroughRate, 0) / trendList.length;

    const totSpecs: Array<{ v: ExcelJS.CellValue; fmt?: string; align: ExcelJS.Alignment["horizontal"] }> = [
      { v: "TOTAL / RATA-RATA", align: "left" },
      { v: { formula: `SUM(B${trDataStart}:B${trEnd})`, result: sumRev }, fmt: NUM_FMT.rupiah, align: "right" },
      { v: { formula: `SUM(C${trDataStart}:C${trEnd})`, result: sumGross }, fmt: NUM_FMT.rupiah, align: "right" },
      { v: { formula: `SUM(D${trDataStart}:D${trEnd})`, result: sumNet }, fmt: NUM_FMT.rupiah, align: "right" },
      { v: { formula: `SUM(E${trDataStart}:E${trEnd})`, result: sumQty }, fmt: NUM_FMT.qty, align: "right" },
      { v: { formula: `AVERAGE(F${trDataStart}:F${trEnd})`, result: avgRate }, fmt: NUM_FMT.percent, align: "right" },
    ];
    totSpecs.forEach((s, idx) => {
      const cell = totRow.getCell(idx + 1);
      cell.value = s.v;
      if (s.fmt) cell.numFmt = s.fmt;
      cell.font = makeFont({ size: 10, bold: true, color: COLORS.navy });
      cell.fill = makeFill(COLORS.totalBg);
      cell.alignment = { vertical: "middle", horizontal: s.align };
      cell.border = TOTAL_BORDERS;
    });

    wsTrend.autoFilter = {
      from: { row: trStartHdr, column: 1 },
      to: { row: trEnd, column: trCols },
    };
  }

  autoSizeColumns(wsTrend, [18, 20, 20, 20, 15, 16]);

  // ---------------------------------------------------------------------------
  // Sheet 4: Audit_Shift
  // ---------------------------------------------------------------------------
  const wsShift = wb.addWorksheet("Audit_Shift");
  wsShift.properties.tabColor = { argb: "FFD97706" };
  applySheetPrintSetup(wsShift);

  const shCols = 14;
  const shStartHdr = applyHeaderBanner(
    wsShift,
    shCols,
    "SARAPAN KILAT PEKANBARU — AUDIT SHIFT & KAS",
    periodLabel,
    branchLabel,
    printedAt
  );
  applyTableHeaderRow(
    wsShift,
    shStartHdr,
    [
      "Tanggal",
      "Cabang",
      "Penjaga",
      "Buka",
      "Tutup",
      "Kas Awal",
      "QRIS",
      "Transfer",
      "Setoran TF",
      "Kas Seharusnya",
      "Kas Aktual",
      "Selisih Kas",
      "Status",
      "Catatan",
    ],
    [
      "center",
      "left",
      "left",
      "center",
      "center",
      "right",
      "right",
      "right",
      "right",
      "right",
      "right",
      "right",
      "center",
      "left",
    ]
  );
  wsShift.views = [{ state: "frozen", ySplit: shStartHdr }];

  const shiftsList = data.shifts ?? [];
  const shDataStart = shStartHdr + 1;
  if (shiftsList.length === 0) {
    applyEmptyMessageRow(wsShift, shDataStart, shCols);
  } else {
    shiftsList.forEach((s, i) => {
      const r = shDataStart + i;
      const row = wsShift.getRow(r);
      row.height = 21;
      const bg = i % 2 === 0 ? COLORS.white : COLORS.zebra;
      const statusLabel = s.is_locked ? "Terkunci" : "Terbuka";

      const specs: Array<{ v: ExcelJS.CellValue; fmt?: string; align: ExcelJS.Alignment["horizontal"] }> = [
        { v: formatShortDateID(s.shift_date), align: "center" },
        { v: s.branch?.name ?? "-", align: "left" },
        { v: s.staff_name || "-", align: "left" },
        { v: formatTimeID(s.opened_at), align: "center" },
        { v: formatTimeID(s.closed_at), align: "center" },
        { v: Number(s.opening_cash || 0), fmt: NUM_FMT.rupiah, align: "right" },
        { v: Number(s.qris_amount || 0), fmt: NUM_FMT.rupiah, align: "right" },
        { v: Number(s.transfer_amount || 0), fmt: NUM_FMT.rupiah, align: "right" },
        { v: Number(s.owner_transfer_amount || 0), fmt: NUM_FMT.rupiah, align: "right" },
        { v: Number(s.expected_cash || 0), fmt: NUM_FMT.rupiah, align: "right" },
        {
          v: s.actual_cash !== null && s.actual_cash !== undefined ? Number(s.actual_cash) : null,
          fmt: NUM_FMT.rupiah,
          align: "right",
        },
        {
          v: s.cash_variance !== null && s.cash_variance !== undefined ? Number(s.cash_variance) : null,
          fmt: NUM_FMT.rupiah,
          align: "right",
        },
        { v: statusLabel, align: "center" },
        { v: s.notes || "-", align: "left" },
      ];
      specs.forEach((sp, idx) => {
        const cell = row.getCell(idx + 1);
        cell.value = sp.v;
        if (sp.fmt) cell.numFmt = sp.fmt;
        cell.font = makeFont({ size: 9.5 });
        cell.fill = makeFill(bg);
        cell.alignment = { vertical: "middle", horizontal: sp.align };
        cell.border = DATA_BORDERS;
      });
      applyVarianceStyle(row.getCell(12), s.cash_variance);

      const statusCell = row.getCell(13);
      if (s.is_locked) {
        statusCell.fill = makeFill(COLORS.posBg);
        statusCell.font = makeFont({ size: 9.5, bold: true, color: COLORS.posText });
      } else {
        statusCell.fill = makeFill(COLORS.amberBg);
        statusCell.font = makeFont({ size: 9.5, bold: true, color: COLORS.amberText });
      }
    });

    const shEnd = shDataStart + shiftsList.length - 1;
    const shTot = shEnd + 1;
    const totRow = wsShift.getRow(shTot);
    totRow.height = 24;

    const sumOpening = shiftsList.reduce((a, s) => a + Number(s.opening_cash || 0), 0);
    const sumQris = shiftsList.reduce((a, s) => a + Number(s.qris_amount || 0), 0);
    const sumTf = shiftsList.reduce((a, s) => a + Number(s.transfer_amount || 0), 0);
    const sumOwnerTf = shiftsList.reduce((a, s) => a + Number(s.owner_transfer_amount || 0), 0);
    const sumExpected = shiftsList.reduce((a, s) => a + Number(s.expected_cash || 0), 0);
    const sumActual = shiftsList.reduce((a, s) => a + (s.actual_cash ?? 0), 0);
    const sumVar = shiftsList.reduce((a, s) => a + (s.cash_variance ?? 0), 0);

    for (let c = 1; c <= shCols; c++) {
      const cell = totRow.getCell(c);
      cell.fill = makeFill(COLORS.totalBg);
      cell.font = makeFont({ size: 10, bold: true, color: COLORS.navy });
      cell.border = TOTAL_BORDERS;
      cell.alignment = { vertical: "middle", horizontal: c <= 3 ? "left" : c >= 6 && c <= 12 ? "right" : "center" };
    }
    wsShift.mergeCells(`A${shTot}:E${shTot}`);
    totRow.getCell(1).value = `TOTAL (${shiftsList.length} Shift)`;
    totRow.getCell(6).value = { formula: `SUM(F${shDataStart}:F${shEnd})`, result: sumOpening };
    totRow.getCell(7).value = { formula: `SUM(G${shDataStart}:G${shEnd})`, result: sumQris };
    totRow.getCell(8).value = { formula: `SUM(H${shDataStart}:H${shEnd})`, result: sumTf };
    totRow.getCell(9).value = { formula: `SUM(I${shDataStart}:I${shEnd})`, result: sumOwnerTf };
    totRow.getCell(10).value = { formula: `SUM(J${shDataStart}:J${shEnd})`, result: sumExpected };
    totRow.getCell(11).value = { formula: `SUM(K${shDataStart}:K${shEnd})`, result: sumActual };
    totRow.getCell(12).value = { formula: `SUM(L${shDataStart}:L${shEnd})`, result: sumVar };
    for (let c = 6; c <= 12; c++) totRow.getCell(c).numFmt = NUM_FMT.rupiah;
    totRow.getCell(13).value = "-";
    totRow.getCell(14).value = "";

    wsShift.autoFilter = {
      from: { row: shStartHdr, column: 1 },
      to: { row: shEnd, column: shCols },
    };
  }

  autoSizeColumns(wsShift, [12, 18, 16, 9, 9, 16, 16, 16, 16, 17, 16, 16, 12, 24], [14, 26, 22, 12, 12, 20, 20, 20, 20, 22, 20, 20, 14, 38]);

  // ---------------------------------------------------------------------------
  // Sheet 5: Peringkat_Penitip
  // ---------------------------------------------------------------------------
  const wsCon = wb.addWorksheet("Peringkat_Penitip");
  wsCon.properties.tabColor = { argb: "FF059669" };
  applySheetPrintSetup(wsCon);

  const conCols = 6;
  const conStartHdr = applyHeaderBanner(
    wsCon,
    conCols,
    "SARAPAN KILAT PEKANBARU — PERINGKAT PENITIP",
    periodLabel,
    branchLabel,
    printedAt
  );
  applyTableHeaderRow(
    wsCon,
    conStartHdr,
    ["Peringkat", "Nama Penitip", "Terjual (pcs)", "Omzet", "Margin Toko", "% Margin"],
    ["center", "left", "right", "right", "right", "right"]
  );
  wsCon.views = [{ state: "frozen", ySplit: conStartHdr }];

  const conList = data.allConsignors ?? data.topConsignors ?? [];
  const conDataStart = conStartHdr + 1;
  if (conList.length === 0) {
    applyEmptyMessageRow(wsCon, conDataStart, conCols);
  } else {
    conList.forEach((c, i) => {
      const r = conDataStart + i;
      const row = wsCon.getRow(r);
      row.height = 21;
      const bg = i % 2 === 0 ? COLORS.white : COLORS.zebra;
      const specs: Array<{ v: ExcelJS.CellValue; fmt?: string; align: ExcelJS.Alignment["horizontal"] }> = [
        { v: i + 1, fmt: NUM_FMT.qty, align: "center" },
        { v: c.name, align: "left" },
        { v: c.qtySold, fmt: NUM_FMT.qty, align: "right" },
        { v: c.revenue, fmt: NUM_FMT.rupiah, align: "right" },
        { v: c.margin, fmt: NUM_FMT.rupiah, align: "right" },
        {
          v: { formula: `IFERROR(E${r}/D${r},0)`, result: c.revenue > 0 ? c.margin / c.revenue : 0 },
          fmt: NUM_FMT.percent,
          align: "right",
        },
      ];
      specs.forEach((s, idx) => {
        const cell = row.getCell(idx + 1);
        cell.value = s.v;
        if (s.fmt) cell.numFmt = s.fmt;
        cell.font = makeFont({ size: 10 });
        cell.fill = makeFill(bg);
        cell.alignment = { vertical: "middle", horizontal: s.align };
        cell.border = DATA_BORDERS;
      });
    });

    const conEnd = conDataStart + conList.length - 1;
    const conTot = conEnd + 1;
    const totRow = wsCon.getRow(conTot);
    totRow.height = 24;

    const sumQty = conList.reduce((a, c) => a + c.qtySold, 0);
    const sumRev = conList.reduce((a, c) => a + c.revenue, 0);
    const sumMarg = conList.reduce((a, c) => a + c.margin, 0);

    const totSpecs: Array<{ v: ExcelJS.CellValue; fmt?: string; align: ExcelJS.Alignment["horizontal"] }> = [
      { v: "", align: "center" },
      { v: `TOTAL (${conList.length} Penitip)`, align: "left" },
      { v: { formula: `SUM(C${conDataStart}:C${conEnd})`, result: sumQty }, fmt: NUM_FMT.qty, align: "right" },
      { v: { formula: `SUM(D${conDataStart}:D${conEnd})`, result: sumRev }, fmt: NUM_FMT.rupiah, align: "right" },
      { v: { formula: `SUM(E${conDataStart}:E${conEnd})`, result: sumMarg }, fmt: NUM_FMT.rupiah, align: "right" },
      {
        v: { formula: `IFERROR(E${conTot}/D${conTot},0)`, result: sumRev > 0 ? sumMarg / sumRev : 0 },
        fmt: NUM_FMT.percent,
        align: "right",
      },
    ];
    totSpecs.forEach((s, idx) => {
      const cell = totRow.getCell(idx + 1);
      cell.value = s.v;
      if (s.fmt) cell.numFmt = s.fmt;
      cell.font = makeFont({ size: 10, bold: true, color: COLORS.navy });
      cell.fill = makeFill(COLORS.totalBg);
      cell.alignment = { vertical: "middle", horizontal: s.align };
      cell.border = TOTAL_BORDERS;
    });

    wsCon.autoFilter = {
      from: { row: conStartHdr, column: 1 },
      to: { row: conEnd, column: conCols },
    };
  }

  autoSizeColumns(wsCon, [11, 28, 15, 20, 20, 12]);

  return wb;
}

export async function exportDashboardExcel(
  data: DashboardData,
  periodLabel: string,
  branchLabel = "Semua Cabang"
): Promise<void> {
  const wb = await buildDashboardWorkbook(data, periodLabel, branchLabel);
  const safePeriod = safeFileSegment(periodLabel);
  await downloadWorkbook(wb, `Sarapan_Kilat_Laporan_BI_${safePeriod}.xlsx`);
}

// =============================================================================
// WORKBOOK 2: REKAP SLIP PENITIP (2 SHEETS)
// =============================================================================
export async function buildConsignorRecapWorkbook(
  slips: ConsignorSlipSummary[],
  periodLabel: string,
  branchLabel = "Semua Cabang"
): Promise<ExcelJS.Workbook> {
  const Excel = await loadExcelJS();
  const wb = new Excel.Workbook();
  const printedAt = formatPrintedAt();

  wb.creator = "Sarapan Kilat POS";
  wb.created = new Date();
  wb.title = `Rekap Slip Penitip - ${periodLabel}`;

  // ---------------------------------------------------------------------------
  // Sheet 1: Rekap_Penitip (15 columns + compact KPI strip)
  // ---------------------------------------------------------------------------
  const wsRecap = wb.addWorksheet("Rekap_Penitip");
  wsRecap.properties.tabColor = { argb: COLORS.navy };
  applySheetPrintSetup(wsRecap);

  const recCols = 15;
  let curRow = applyHeaderBanner(
    wsRecap,
    recCols,
    "SARAPAN KILAT PEKANBARU — REKAP SLIP PENITIP",
    periodLabel,
    branchLabel,
    printedAt
  );

  // Compact KPI summary strip (rows 5–6)
  const kpiLabelRow = curRow;
  const kpiValRow = curRow + 1;
  const totalPenitip = slips.length;
  const totalSold = slips.reduce((a, s) => a + s.qtySold, 0);
  const totalRev = slips.reduce((a, s) => a + s.revenue, 0);
  const totalMargin = slips.reduce((a, s) => a + s.margin, 0);
  const totalPayout = slips.reduce((a, s) => a + s.payoutTotal, 0);
  const totalPending = slips.reduce((a, s) => a + s.payoutPending, 0);

  const stripDefs = [
    { startCol: 1, endCol: 2, label: "Total Penitip", val: totalPenitip, fmt: NUM_FMT.qty },
    { startCol: 3, endCol: 4, label: "Total Terjual (pcs)", val: totalSold, fmt: NUM_FMT.qty },
    { startCol: 5, endCol: 6, label: "Total Omzet", val: totalRev, fmt: NUM_FMT.rupiah },
    { startCol: 7, endCol: 9, label: "Total Margin Toko", val: totalMargin, fmt: NUM_FMT.rupiah },
    { startCol: 10, endCol: 12, label: "Total Hak Penitip", val: totalPayout, fmt: NUM_FMT.rupiah },
    { startCol: 13, endCol: 15, label: "Total Pending", val: totalPending, fmt: NUM_FMT.rupiah, isPending: true },
  ];

  wsRecap.getRow(kpiLabelRow).height = 18;
  wsRecap.getRow(kpiValRow).height = 24;
  stripDefs.forEach((def) => {
    const sL = colLetter(def.startCol);
    const eL = colLetter(def.endCol);
    wsRecap.mergeCells(`${sL}${kpiLabelRow}:${eL}${kpiLabelRow}`);
    wsRecap.mergeCells(`${sL}${kpiValRow}:${eL}${kpiValRow}`);

    const lc = wsRecap.getCell(`${sL}${kpiLabelRow}`);
    lc.value = def.label;
    lc.font = makeFont({ size: 8.5, bold: true, color: COLORS.navy });
    lc.fill = makeFill(def.isPending && totalPending > 0 ? COLORS.amberBg : COLORS.sectionBg);
    lc.alignment = { vertical: "middle", horizontal: "center" };

    const vc = wsRecap.getCell(`${sL}${kpiValRow}`);
    vc.value = def.val;
    vc.numFmt = def.fmt;
    vc.font = makeFont({
      size: 11,
      bold: true,
      color: def.isPending && totalPending > 0 ? COLORS.amberText : COLORS.navy,
    });
    vc.fill = makeFill(def.isPending && totalPending > 0 ? COLORS.amberBg : COLORS.metaBg);
    vc.alignment = { vertical: "middle", horizontal: "center" };

    for (let c = def.startCol; c <= def.endCol; c++) {
      wsRecap.getCell(kpiLabelRow, c).border = DATA_BORDERS;
      wsRecap.getCell(kpiValRow, c).border = DATA_BORDERS;
    }
  });

  wsRecap.getRow(kpiValRow + 1).height = 10;
  const recHdrRow = kpiValRow + 2;

  applyTableHeaderRow(
    wsRecap,
    recHdrRow,
    [
      "No",
      "Nama Penitip",
      "Skema Harga",
      "No. WA",
      "Rekening",
      "Masuk",
      "Sisa",
      "Terjual",
      "% Laku",
      "Omzet",
      "Margin Toko",
      "Total Hak Penitip",
      "Bayar Tunai",
      "Transfer",
      "Pending",
    ],
    [
      "center",
      "left",
      "left",
      "left",
      "left",
      "right",
      "right",
      "right",
      "right",
      "right",
      "right",
      "right",
      "right",
      "right",
      "right",
    ]
  );
  wsRecap.views = [{ state: "frozen", ySplit: recHdrRow }];

  const recDataStart = recHdrRow + 1;
  if (slips.length === 0) {
    applyEmptyMessageRow(wsRecap, recDataStart, recCols);
  } else {
    slips.forEach((s, i) => {
      const r = recDataStart + i;
      const row = wsRecap.getRow(r);
      row.height = 21;
      const bg = i % 2 === 0 ? COLORS.white : COLORS.zebra;

      const specs: Array<{ v: ExcelJS.CellValue; fmt?: string; align: ExcelJS.Alignment["horizontal"] }> = [
        { v: i + 1, fmt: NUM_FMT.qty, align: "center" },
        { v: s.consignorName, align: "left" },
        { v: s.schemeName || "-", align: "left" },
        { v: s.phone || "-", align: "left" },
        { v: s.bankAccount || "-", align: "left" },
        { v: s.qtyIn, fmt: NUM_FMT.qty, align: "right" },
        { v: s.qtyReturned, fmt: NUM_FMT.qty, align: "right" },
        { v: s.qtySold, fmt: NUM_FMT.qty, align: "right" },
        {
          v: { formula: `IFERROR(H${r}/F${r},0)`, result: s.qtyIn > 0 ? s.qtySold / s.qtyIn : 0 },
          fmt: NUM_FMT.percent,
          align: "right",
        },
        { v: s.revenue, fmt: NUM_FMT.rupiah, align: "right" },
        { v: s.margin, fmt: NUM_FMT.rupiah, align: "right" },
        { v: s.payoutTotal, fmt: NUM_FMT.rupiah, align: "right" },
        { v: s.payoutCashPos, fmt: NUM_FMT.rupiah, align: "right" },
        { v: s.payoutTransfer, fmt: NUM_FMT.rupiah, align: "right" },
        { v: s.payoutPending, fmt: NUM_FMT.rupiah, align: "right" },
      ];
      specs.forEach((sp, idx) => {
        const cell = row.getCell(idx + 1);
        cell.value = sp.v;
        if (sp.fmt) cell.numFmt = sp.fmt;
        cell.font = makeFont({ size: 9.5 });
        cell.fill = makeFill(bg);
        cell.alignment = { vertical: "middle", horizontal: sp.align };
        cell.border = DATA_BORDERS;
      });

      if (s.payoutPending > 0) {
        const pendCell = row.getCell(15);
        pendCell.fill = makeFill(COLORS.amberBg);
        pendCell.font = makeFont({ size: 9.5, bold: true, color: COLORS.amberText });
      }
    });

    const recEnd = recDataStart + slips.length - 1;
    const recTot = recEnd + 1;
    const totRow = wsRecap.getRow(recTot);
    totRow.height = 24;

    const sumIn = slips.reduce((a, s) => a + s.qtyIn, 0);
    const sumRet = slips.reduce((a, s) => a + s.qtyReturned, 0);
    const sumCash = slips.reduce((a, s) => a + s.payoutCashPos, 0);
    const sumTf = slips.reduce((a, s) => a + s.payoutTransfer, 0);

    for (let c = 1; c <= recCols; c++) {
      const cell = totRow.getCell(c);
      cell.fill = makeFill(COLORS.totalBg);
      cell.font = makeFont({ size: 10, bold: true, color: COLORS.navy });
      cell.border = TOTAL_BORDERS;
      cell.alignment = { vertical: "middle", horizontal: c <= 5 ? "left" : "right" };
    }
    wsRecap.mergeCells(`A${recTot}:E${recTot}`);
    totRow.getCell(1).value = `TOTAL (${slips.length} Penitip)`;
    totRow.getCell(6).value = { formula: `SUM(F${recDataStart}:F${recEnd})`, result: sumIn };
    totRow.getCell(7).value = { formula: `SUM(G${recDataStart}:G${recEnd})`, result: sumRet };
    totRow.getCell(8).value = { formula: `SUM(H${recDataStart}:H${recEnd})`, result: totalSold };
    totRow.getCell(9).value = {
      formula: `IFERROR(H${recTot}/F${recTot},0)`,
      result: sumIn > 0 ? totalSold / sumIn : 0,
    };
    totRow.getCell(10).value = { formula: `SUM(J${recDataStart}:J${recEnd})`, result: totalRev };
    totRow.getCell(11).value = { formula: `SUM(K${recDataStart}:K${recEnd})`, result: totalMargin };
    totRow.getCell(12).value = { formula: `SUM(L${recDataStart}:L${recEnd})`, result: totalPayout };
    totRow.getCell(13).value = { formula: `SUM(M${recDataStart}:M${recEnd})`, result: sumCash };
    totRow.getCell(14).value = { formula: `SUM(N${recDataStart}:N${recEnd})`, result: sumTf };
    totRow.getCell(15).value = { formula: `SUM(O${recDataStart}:O${recEnd})`, result: totalPending };

    totRow.getCell(6).numFmt = NUM_FMT.qty;
    totRow.getCell(7).numFmt = NUM_FMT.qty;
    totRow.getCell(8).numFmt = NUM_FMT.qty;
    totRow.getCell(9).numFmt = NUM_FMT.percent;
    for (let c = 10; c <= 15; c++) totRow.getCell(c).numFmt = NUM_FMT.rupiah;

    wsRecap.autoFilter = {
      from: { row: recHdrRow, column: 1 },
      to: { row: recEnd, column: recCols },
    };
  }

  autoSizeColumns(
    wsRecap,
    [6, 24, 18, 15, 22, 10, 10, 10, 10, 17, 17, 18, 16, 16, 16],
    [8, 34, 24, 20, 30, 13, 13, 13, 12, 22, 22, 22, 20, 20, 20]
  );

  // ---------------------------------------------------------------------------
  // Sheet 2: Rincian_Per_Cabang (Flattened Penitip x Cabang x Tier)
  // ---------------------------------------------------------------------------
  const wsDet = wb.addWorksheet("Rincian_Per_Cabang");
  wsDet.properties.tabColor = { argb: COLORS.royalBlue };
  applySheetPrintSetup(wsDet);

  const detCols = 10;
  const detHdrRow = applyHeaderBanner(
    wsDet,
    detCols,
    "SARAPAN KILAT PEKANBARU — RINCIAN PENITIP PER CABANG",
    periodLabel,
    branchLabel,
    printedAt
  );
  applyTableHeaderRow(
    wsDet,
    detHdrRow,
    [
      "Penitip",
      "Cabang",
      "Tier",
      "Masuk (pcs)",
      "Sisa (pcs)",
      "Terjual (pcs)",
      "Harga Modal",
      "Hak Penitip",
      "Omzet",
      "Margin Toko",
    ],
    ["left", "left", "left", "right", "right", "right", "right", "right", "right", "right"]
  );
  wsDet.views = [{ state: "frozen", ySplit: detHdrRow }];

  interface DetailRow {
    consignorName: string;
    branchName: string;
    tierName: string;
    qtyIn: number;
    qtyReturned: number;
    qtySold: number;
    costPrice: number;
    subtotalPayout: number;
    subtotalRevenue: number;
    subtotalMargin: number;
  }

  const detailRows: DetailRow[] = [];
  for (const s of slips) {
    for (const br of s.branches ?? []) {
      for (const it of br.items ?? []) {
        detailRows.push({
          consignorName: s.consignorName,
          branchName: br.branchName,
          tierName: it.tierName,
          qtyIn: it.qtyIn,
          qtyReturned: it.qtyReturned,
          qtySold: it.qtySold,
          costPrice: it.costPrice,
          subtotalPayout: it.subtotalPayout,
          subtotalRevenue: it.subtotalRevenue,
          subtotalMargin: it.subtotalMargin,
        });
      }
    }
  }

  const detDataStart = detHdrRow + 1;
  if (detailRows.length === 0) {
    applyEmptyMessageRow(wsDet, detDataStart, detCols);
  } else {
    detailRows.forEach((d, i) => {
      const r = detDataStart + i;
      const row = wsDet.getRow(r);
      row.height = 21;
      const bg = i % 2 === 0 ? COLORS.white : COLORS.zebra;

      const specs: Array<{ v: ExcelJS.CellValue; fmt?: string; align: ExcelJS.Alignment["horizontal"] }> = [
        { v: d.consignorName, align: "left" },
        { v: d.branchName, align: "left" },
        { v: d.tierName, align: "left" },
        { v: d.qtyIn, fmt: NUM_FMT.qty, align: "right" },
        { v: d.qtyReturned, fmt: NUM_FMT.qty, align: "right" },
        { v: d.qtySold, fmt: NUM_FMT.qty, align: "right" },
        { v: d.costPrice, fmt: NUM_FMT.rupiah, align: "right" },
        { v: d.subtotalPayout, fmt: NUM_FMT.rupiah, align: "right" },
        { v: d.subtotalRevenue, fmt: NUM_FMT.rupiah, align: "right" },
        { v: d.subtotalMargin, fmt: NUM_FMT.rupiah, align: "right" },
      ];
      specs.forEach((sp, idx) => {
        const cell = row.getCell(idx + 1);
        cell.value = sp.v;
        if (sp.fmt) cell.numFmt = sp.fmt;
        cell.font = makeFont({ size: 9.5 });
        cell.fill = makeFill(bg);
        cell.alignment = { vertical: "middle", horizontal: sp.align };
        cell.border = DATA_BORDERS;
      });
    });

    const detEnd = detDataStart + detailRows.length - 1;
    const detTot = detEnd + 1;
    const totRow = wsDet.getRow(detTot);
    totRow.height = 24;

    const dSumIn = detailRows.reduce((a, d) => a + d.qtyIn, 0);
    const dSumRet = detailRows.reduce((a, d) => a + d.qtyReturned, 0);
    const dSumSold = detailRows.reduce((a, d) => a + d.qtySold, 0);
    const dSumPay = detailRows.reduce((a, d) => a + d.subtotalPayout, 0);
    const dSumRev = detailRows.reduce((a, d) => a + d.subtotalRevenue, 0);
    const dSumMarg = detailRows.reduce((a, d) => a + d.subtotalMargin, 0);

    for (let c = 1; c <= detCols; c++) {
      const cell = totRow.getCell(c);
      cell.fill = makeFill(COLORS.totalBg);
      cell.font = makeFont({ size: 10, bold: true, color: COLORS.navy });
      cell.border = TOTAL_BORDERS;
      cell.alignment = { vertical: "middle", horizontal: c <= 3 ? "left" : c === 7 ? "center" : "right" };
    }
    wsDet.mergeCells(`A${detTot}:C${detTot}`);
    totRow.getCell(1).value = `TOTAL (${detailRows.length} Baris)`;
    totRow.getCell(4).value = { formula: `SUM(D${detDataStart}:D${detEnd})`, result: dSumIn };
    totRow.getCell(5).value = { formula: `SUM(E${detDataStart}:E${detEnd})`, result: dSumRet };
    totRow.getCell(6).value = { formula: `SUM(F${detDataStart}:F${detEnd})`, result: dSumSold };
    totRow.getCell(7).value = "-";
    totRow.getCell(8).value = { formula: `SUM(H${detDataStart}:H${detEnd})`, result: dSumPay };
    totRow.getCell(9).value = { formula: `SUM(I${detDataStart}:I${detEnd})`, result: dSumRev };
    totRow.getCell(10).value = { formula: `SUM(J${detDataStart}:J${detEnd})`, result: dSumMarg };

    totRow.getCell(4).numFmt = NUM_FMT.qty;
    totRow.getCell(5).numFmt = NUM_FMT.qty;
    totRow.getCell(6).numFmt = NUM_FMT.qty;
    totRow.getCell(8).numFmt = NUM_FMT.rupiah;
    totRow.getCell(9).numFmt = NUM_FMT.rupiah;
    totRow.getCell(10).numFmt = NUM_FMT.rupiah;

    wsDet.autoFilter = {
      from: { row: detHdrRow, column: 1 },
      to: { row: detEnd, column: detCols },
    };
  }

  autoSizeColumns(wsDet, [24, 20, 16, 13, 13, 13, 16, 18, 18, 18]);

  return wb;
}

export async function exportConsignorRecapExcel(
  slips: ConsignorSlipSummary[],
  periodLabel: string,
  branchLabel = "Semua Cabang"
): Promise<void> {
  const wb = await buildConsignorRecapWorkbook(slips, periodLabel, branchLabel);
  const safePeriod = safeFileSegment(periodLabel);
  await downloadWorkbook(wb, `Sarapan_Kilat_Slip_Penitip_${safePeriod}.xlsx`);
}
