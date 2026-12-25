"""
Generates supabase/seed_real_private.sql (GITIGNORED!) from the legacy Excel workbook.
Contains 120 real consignors + 5 closed LATANSA shifts (21–25 Des 2026) + 349 member-day rows
split cleanly into BOX_10K and BOX_5K consignment_entries with exact price snapshots.
"""
import os
import re
import xml.etree.ElementTree as ET
import zipfile

SOURCE_XLSX = r"C:\Users\DELL\Downloads\PEMBUKUAN SARAPAN KILAT .xlsx"
BASE_SEED_SQL = r"C:\Users\DELL\.gemini\antigravity\scratch\sarapan-kilat-pos\supabase\02_seed_base.sql"
OUT_SQL = r"C:\Users\DELL\.gemini\antigravity\scratch\sarapan-kilat-pos\supabase\seed_real_private.sql"

NS = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
REL_NS = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}"

SCHEME_MAP = {
    "NORMAL": ("TANPA_MARGIN", 0, 0),
    "POTONGAN 1000": ("MARGIN_1000", 1000, 1000),
    "STANDAR": ("MARGIN_REGULER", 1500, 1000),
}


def sql_str(s: str) -> str:
    return "'" + s.replace("'", "''") + "'"


def main():
    assert os.path.exists(SOURCE_XLSX), f"Missing source Excel: {SOURCE_XLSX}"
    with open(BASE_SEED_SQL, "r", encoding="utf-8") as bf:
        base_sql = bf.read()

    with zipfile.ZipFile(SOURCE_XLSX, "r") as z:
        ss_root = ET.fromstring(z.read("xl/sharedStrings.xml"))
        ss = ["".join(t.text or "" for t in si.iter(NS + "t")) for si in ss_root.findall(NS + "si")]

        def cell_map(row_el):
            d = {}
            for c in row_el.findall(NS + "c"):
                col = re.match(r"([A-Z]+)", c.attrib["r"]).group(1)
                t = c.attrib.get("t", "")
                v = c.find(NS + "v")
                if v is not None and v.text is not None:
                    d[col] = ss[int(v.text)] if t == "s" else v.text
            return d

        # 120 consignors from HARGA rows 18..137
        hroot = ET.fromstring(z.read("xl/worksheets/sheet3.xml"))
        members = []
        mcat = {}
        for row in hroot.iter(NS + "row"):
            rnum = int(row.attrib.get("r", 0))
            if 18 <= rnum <= 137:
                d = cell_map(row)
                nm = (d.get("A") or "").strip()
                cat = (d.get("B") or "STANDAR").strip()
                status = (d.get("C") or "AKTIF").strip().upper()
                if nm:
                    members.append((nm, cat, status == "AKTIF"))
                    mcat[nm] = cat

        assert len(members) == 120, f"Expected 120 consignors, got {len(members)}"

        # Map workbook sheet names -> xml paths
        wb_xml = ET.fromstring(z.read("xl/workbook.xml"))
        rels_xml = ET.fromstring(z.read("xl/_rels/workbook.xml.rels"))
        rmap = {r.attrib["Id"]: r.attrib["Target"] for r in rels_xml}
        smap = {
            s.attrib["name"]: "xl/" + rmap[s.attrib[f"{REL_NS}id"]].lstrip("/")
            for s in wb_xml.findall(f".//{NS}sheets/{NS}sheet")
        }

        day_sheets = [
            ("2026-12-21", "21 Des"),
            ("2026-12-22", "22 des"),
            ("2026-12-23", "23 des"),
            ("2026-12-24", "24 DES"),
            ("2026-12-25", "25 des"),
        ]

        shifts_summary = []
        entries = []
        member_day_count = 0
        sum_omzet = sum_margin = sum_hak = sum_sold = 0

        for iso_date, sname in day_sheets:
            root = ET.fromstring(z.read(smap[sname]))
            day_omzet = 0
            day_rows = 0
            for row in root.iter(NS + "row"):
                rnum = int(row.attrib.get("r", 0))
                if 6 <= rnum <= 160:
                    d = cell_map(row)
                    nm = (d.get("B") or "").strip()
                    a10 = int(round(float(d.get("F", 0) or 0)))
                    a5 = int(round(float(d.get("G", 0) or 0)))
                    s10 = int(round(float(d.get("J", 0) or 0)))
                    s5 = int(round(float(d.get("K", 0) or 0)))
                    if a10 or a5 or s10 or s5:
                        assert nm in mcat, f"Unknown member: {nm}"
                        assert s10 <= a10 and s5 <= a5, f"Negative sales {sname} {nm}"
                        _, m10, m5 = SCHEME_MAP[mcat[nm]]
                        member_day_count += 1
                        day_rows += 1
                        if a10 or s10:
                            t10 = a10 - s10
                            day_omzet += t10 * 10000
                            sum_omzet += t10 * 10000
                            sum_margin += t10 * m10
                            sum_hak += t10 * (10000 - m10)
                            sum_sold += t10
                            entries.append((iso_date, nm, "BOX_10K", a10, s10, 10000, 10000 - m10, m10))
                        if a5 or s5:
                            t5 = a5 - s5
                            day_omzet += t5 * 5000
                            sum_omzet += t5 * 5000
                            sum_margin += t5 * m5
                            sum_hak += t5 * (5000 - m5)
                            sum_sold += t5
                            entries.append((iso_date, nm, "BOX_5K", a5, s5, 5000, 5000 - m5, m5))
            shifts_summary.append((iso_date, day_omzet, day_rows))

    assert member_day_count == 349, f"Expected 349 member-day rows, got {member_day_count}"
    assert sum_omzet == 30_945_000, f"Omzet mismatch: {sum_omzet}"
    assert sum_margin == 4_845_000, f"Margin mismatch: {sum_margin}"
    assert sum_hak == 26_100_000, f"Hak mismatch: {sum_hak}"
    assert sum_sold == 3750, f"Sold mismatch: {sum_sold}"

    lines = [
        "-- ============================================================================",
        "-- PRIVATE PRODUCTION MIGRATION — JANGAN DI-UPLOAD KE GITHUB!",
        "-- File ini berisi 120 penitip asli & 349 baris transaksi 21-25 Des 2026 (LATANSA).",
        "-- File ini otomatis diabaikan oleh .gitignore.",
        "-- ============================================================================",
        "",
        base_sql.strip(),
        "",
        "-- 6. Migrasi 120 Penitip Asli (dipetakan ke skema harga standar POS)",
    ]

    for nm, cat, is_act in members:
        scheme_code, _, _ = SCHEME_MAP[cat]
        act_str = "TRUE" if is_act else "FALSE"
        lines.append(
            f"INSERT INTO consignors (name, scheme_id, notes, broadcast_opt_in, is_active) "
            f"SELECT {sql_str(nm)}, ps.id, 'Migrasi data asli', TRUE, {act_str} "
            f"FROM pricing_schemes ps WHERE ps.code = {sql_str(scheme_code)} "
            f"ON CONFLICT (name) DO NOTHING;"
        )

    lines.append("")
    lines.append("-- 7. Migrasi 5 Shift LATANSA (21-25 Des 2026, status closed & terkunci)")
    for iso_date, day_omzet, day_rows in shifts_summary:
        lines.append(
            f"INSERT INTO shifts ("
            f"  shift_date, branch_id, staff_name, opened_at, closed_at, "
            f"  opening_cash, qris_amount, transfer_amount, owner_transfer_amount, "
            f"  actual_cash, expected_cash, cash_variance, status, is_locked, notes"
            f") SELECT "
            f"  DATE '{iso_date}', b.id, 'Penjaga LATANSA', "
            f"  '{iso_date}T06:30:00+07:00'::timestamptz, '{iso_date}T12:30:00+07:00'::timestamptz, "
            f"  0, 0, 0, 0, NULL, {day_omzet}, NULL, 'closed', TRUE, "
            f"  'Migrasi Excel asli ({day_rows} penitip; input kas WA belum tercatat di file lama)' "
            f"FROM branches b WHERE b.code = 'LATANSA' "
            f"ON CONFLICT (shift_date, branch_id) DO NOTHING;"
        )

    lines.append("")
    lines.append(f"-- 8. Migrasi {len(entries)} Baris consignment_entries ({member_day_count} penitip-hari)")
    for iso_date, nm, tier_code, q_in, q_ret, sell_p, cost_p, marg_p in entries:
        lines.append(
            f"INSERT INTO consignment_entries ("
            f"  shift_id, shift_date, branch_id, consignor_id, tier_id, "
            f"  qty_in, qty_returned, selling_price_snapshot, cost_price_snapshot, margin_snapshot, payment_method"
            f") SELECT "
            f"  s.id, s.shift_date, s.branch_id, c.id, pt.id, "
            f"  {q_in}, {q_ret}, {sell_p}, {cost_p}, {marg_p}, 'transfer' "
            f"FROM shifts s "
            f"JOIN branches b ON b.id = s.branch_id AND b.code = 'LATANSA' "
            f"JOIN consignors c ON c.name = {sql_str(nm)} "
            f"JOIN price_tiers pt ON pt.code = {sql_str(tier_code)} "
            f"WHERE s.shift_date = DATE '{iso_date}' "
            f"ON CONFLICT (shift_id, consignor_id, tier_id) DO NOTHING;"
        )

    with open(OUT_SQL, "w", encoding="utf-8") as out:
        out.write("\n".join(lines) + "\n")

    print(
        f"Generated {OUT_SQL}\n"
        f"  120 consignors | {len(shifts_summary)} shifts | {member_day_count} member-day rows | "
        f"{len(entries)} tier entries | Omzet={sum_omzet:,} | Margin={sum_margin:,} | Hak={sum_hak:,} | Sold={sum_sold:,} pcs"
    )


if __name__ == "__main__":
    main()
