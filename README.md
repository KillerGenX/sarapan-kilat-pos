# Sarapan Kilat POS — Multi-Branch Consignment & BI Platform

Mobile-first **Next.js (App Router) + TypeScript + Tailwind CSS + Recharts + Supabase** web application built to solve real daily operational challenges for a **4-branch grab-and-go breakfast consignment business** (`Sarapan Kilat Pekanbaru`) serving **120+ active consignors** across `Box 10K` and `Box 5K` price tiers.

## Business Problem Solved
Previously, operations relied on manual WhatsApp closing chats and a single-day-per-sheet Excel workbook (growing toward 365+ tabs/year) with merged branch returns and no cash-drawer reconciliation — causing daily cash variances across branches.

**Sarapan Kilat POS** replaces that workflow with:
- **Mobile-first POS for branch staff** (no formulas, bottom tab navigation, numeric keyboards, optional proof photo upload).
- **Automated Shift Cash Audit** separating `Kas Awal`, `Tunai`, `QRIS`, `Transfer`, `Bayar Penitip (Tunai)`, `Kas Keluar`, and `Setoran Transfer` -> real-time `Selisih Kas` (`Sesuai / Kurang / Lebih`) and shift locking.
- **Role-based visibility:** branch staff can see `Harga Modal` (`Hak Penitip`) when paying cash on-site, **never** Owner margin or other branches.
- **Owner BI Dashboard:** real-time KPIs, 4-branch shift status strip, interactive Recharts visualizations, **1-click WhatsApp Slip (`wa.me`)**, and **Excel export (`.xlsx`)**.
- **Dynamic Master Data CRUD:** Branches, Price Tiers (`Harga Jual`), Pricing Schemes (`fixed` nominal or `percent` revenue share, previewing `Harga Modal` & `Margin`), Consignors (`120+` with optional custom margin overrides), and User Accounts.

## Tech Stack
- **Frontend:** Next.js 15 (App Router), React 19, TypeScript (strict), Tailwind CSS, Lucide Icons
- **Charts & Export:** Recharts, ExcelJS (styled `.xlsx` reports with live formulas)
- **Analytics & Security:** Vercel Analytics & Speed Insights, Supabase `app_events` tracker, `pgcrypto` `bcrypt` PIN hashing + RPC verification + brute-force lockout (5x / 15 min)
- **Database & Storage:** Supabase (PostgreSQL + Storage bucket `proof-photos`)
- **Architecture:** Clean separation of pure domain logic (`src/lib/domain/`), modular data services (`src/lib/services/`), and role-scoped App Router routes (`/login`, `/pos/*`, `/admin/*`).

## Folder Structure
```text
src/
├── app/
│   ├── login/              # Simple username + PIN login (v2-ready for Supabase Auth)
│   ├── pos/                # Mobile-first staff routes (branch-isolated)
│   │   ├── shift/          # Open shift & live shift summary
│   │   ├── titipan/        # Morning stock in / midday returns & cash payout
│   │   ├── kas-keluar/     # Booth drawer expenses (uang makan, gaji harian, etc.)
│   │   └── tutup-shift/    # Cash audit reconciliation, optional photo & shift lock
│   └── admin/              # Owner BI & operations routes
│       ├── dashboard/      # Real-time KPIs, charts, Excel export
│       ├── shifts/         # Shift monitor, photo proofs, unlock/edit audit
│       ├── slip/           # Consignor recap, 1-click WA slip & Excel export
│       ├── pengeluaran/    # Owner expenses CRUD + booth cash-out audit log
│       ├── master/         # Full CRUD: Branches, Tiers, Schemes, Consignors, Users
│       └── aktivitas/      # Portfolio usage analytics & security audit log
├── components/ui/          # Reusable UI helpers (ToastProvider)
├── lib/
│   ├── auth/               # Session context & route guard
│   ├── domain/             # Pure business logic: pricing, cashAudit, whatsapp, excelExport
│   ├── services/           # Modular Supabase repository layer
│   └── supabase/           # Typed client & optional Storage uploader
└── types/database.ts       # Strict TypeScript database models
supabase/
├── 01_schema.sql               # PostgreSQL schema + v2 hooks + proof-photos bucket
├── 02_seed_base.sql            # Clean starter seed (no fake demo data, placeholder PINs)
└── 03_security_and_analytics.sql # bcrypt PIN hashing, lockout RPCs, app_events tracker
```

## Quick Start (Local Development)
1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Configure environment:**
   Copy `.env.example` to `.env.local` and fill in your Supabase URL & publishable/anon key.
3. **Setup Supabase Database:**
   Open **Supabase Dashboard → SQL Editor** and run:
   - `supabase/01_schema.sql`
   - `supabase/02_seed_base.sql` (starter 4 branches, 2 price tiers, 4 standard schemes, 5 starter accounts — ganti placeholder PIN terlebih dahulu)
   - `supabase/03_security_and_analytics.sql` (`bcrypt` PIN hashing, RPC verifikasi anti brute-force, & tabel `app_events`)
4. **Run locally:**
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000`.

## Privacy & Security Notes
- `.env.local` and private production migration scripts (`supabase/seed_real_private.sql`) are **excluded via `.gitignore`**.
- v1 intentionally uses simple username/PIN login for fast onboarding across 4 outdoor booths. For public multi-tenant rollout, migrate authentication to **Supabase Auth** and tighten RLS policies per `auth.uid()` / branch claims (see `docs/ROADMAP.md`).

## Roadmap
See [`docs/ROADMAP.md`](./docs/ROADMAP.md) for planned v2/v3 modules (Member Announcements & WA Blast, Clearance Promo / Happy Hour, Consignor Self-Check Portal, Customer Loyalty Stamps, Pre-Order Catering, and Inter-Branch Stock Transfers).

---
Built by [Finako](https://linkedin.com/company/finako-ai)
