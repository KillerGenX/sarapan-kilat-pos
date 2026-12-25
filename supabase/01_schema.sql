-- ============================================================================
-- Sarapan Kilat Pekanbaru — POS Konsinyasi & Dashboard BI
-- Supabase PostgreSQL Schema (v1 Production + v2 Expansion Hooks)
-- ============================================================================
-- Jalankan file ini SEKALI di Supabase Dashboard -> SQL Editor.
-- Setelah itu jalankan:
--   • supabase/02_seed_base.sql       (untuk starter bersih tanpa data transaksi)
--   • ATAU supabase/seed_real_private.sql (migrasi 120 penitip & data asli)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Helper trigger untuk updated_at otomatis
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 2. Cabang / Lapak
CREATE TABLE IF NOT EXISTS branches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  pic_name TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  monthly_target BIGINT NOT NULL DEFAULT 150000000,
  sort_order INT NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Tier Harga Jual (dinamis: default Box 10K & Box 5K, bisa tambah tier baru seperti 15K)
CREATE TABLE IF NOT EXISTS price_tiers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  selling_price BIGINT NOT NULL CHECK (selling_price >= 0),
  sort_order INT NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Skema Harga / Margin (standar POS: nominal tetap atau bagi hasil persentase)
CREATE TABLE IF NOT EXISTS pricing_schemes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  commission_type TEXT NOT NULL CHECK (commission_type IN ('fixed', 'percent')),
  description TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Nilai Margin / Selisih per Skema x Tier Harga
--    fixed   -> margin_value dalam Rupiah (contoh: 1500)
--    percent -> margin_value dalam Persentase (contoh: 15 untuk 15%)
CREATE TABLE IF NOT EXISTS pricing_scheme_rates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  scheme_id UUID NOT NULL REFERENCES pricing_schemes(id) ON DELETE CASCADE,
  tier_id UUID NOT NULL REFERENCES price_tiers(id) ON DELETE CASCADE,
  margin_value NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (margin_value >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (scheme_id, tier_id)
);

-- 6. Penitip (Member)
--    Termasuk hook v2: phone, bank_account, broadcast_opt_in (untuk Pengumuman & Blast WA)
CREATE TABLE IF NOT EXISTS consignors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  scheme_id UUID NOT NULL REFERENCES pricing_schemes(id),
  custom_margin_10k NUMERIC(12, 2) NULL CHECK (custom_margin_10k IS NULL OR custom_margin_10k >= 0),
  custom_margin_5k NUMERIC(12, 2) NULL CHECK (custom_margin_5k IS NULL OR custom_margin_5k >= 0),
  phone TEXT NOT NULL DEFAULT '',
  bank_account TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  broadcast_opt_in BOOLEAN NOT NULL DEFAULT TRUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Akun Pengguna (v1: login simpel Username + PIN; v2 siap migrasi ke Supabase Auth)
CREATE TABLE IF NOT EXISTS app_users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  pin_code TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('owner', 'staff')),
  branch_id UUID NULL REFERENCES branches(id),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Shift Harian per Cabang (Buka & Tutup Shift + Audit Kas)
CREATE TABLE IF NOT EXISTS shifts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shift_date DATE NOT NULL,
  branch_id UUID NOT NULL REFERENCES branches(id),
  staff_name TEXT NOT NULL,
  opened_by UUID NULL REFERENCES app_users(id),
  opened_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  closed_at TIMESTAMPTZ NULL,
  opening_cash BIGINT NOT NULL DEFAULT 0,
  qris_amount BIGINT NOT NULL DEFAULT 0,
  transfer_amount BIGINT NOT NULL DEFAULT 0,
  owner_transfer_amount BIGINT NOT NULL DEFAULT 0,
  actual_cash BIGINT NULL,
  expected_cash BIGINT NOT NULL DEFAULT 0,
  cash_variance BIGINT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  is_locked BOOLEAN NOT NULL DEFAULT FALSE,
  proof_photo_url TEXT NULL,
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (shift_date, branch_id)
);

-- 9. Transaksi Titipan Harian per Penitip x Tier Harga
--    Menyimpan snapshot Harga Jual, Harga Modal (Hak Penitip), dan Margin agar
--    perubahan harga di masa depan tidak merusak laporan bulan sebelumnya.
--    Termasuk hook v2: discount_amount (untuk fitur Promo / Happy Hour).
CREATE TABLE IF NOT EXISTS consignment_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shift_id UUID NOT NULL REFERENCES shifts(id) ON DELETE CASCADE,
  shift_date DATE NOT NULL,
  branch_id UUID NOT NULL REFERENCES branches(id),
  consignor_id UUID NOT NULL REFERENCES consignors(id),
  tier_id UUID NOT NULL REFERENCES price_tiers(id),
  qty_in INT NOT NULL DEFAULT 0 CHECK (qty_in >= 0),
  qty_returned INT NOT NULL DEFAULT 0 CHECK (qty_returned >= 0),
  qty_sold INT GENERATED ALWAYS AS (GREATEST(0, qty_in - qty_returned)) STORED,
  selling_price_snapshot BIGINT NOT NULL CHECK (selling_price_snapshot >= 0),
  cost_price_snapshot BIGINT NOT NULL CHECK (cost_price_snapshot >= 0),
  margin_snapshot BIGINT NOT NULL CHECK (margin_snapshot >= 0),
  discount_amount BIGINT NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  payment_method TEXT NOT NULL DEFAULT 'transfer' CHECK (payment_method IN ('transfer', 'cash_pos', 'pending')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (shift_id, consignor_id, tier_id)
);

-- 10. Kas Keluar dari Laci Cabang (Uang Makan, Gaji Harian, dll.)
CREATE TABLE IF NOT EXISTS cash_outs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shift_id UUID NOT NULL REFERENCES shifts(id) ON DELETE CASCADE,
  shift_date DATE NOT NULL,
  branch_id UUID NOT NULL REFERENCES branches(id),
  category TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  amount BIGINT NOT NULL CHECK (amount > 0),
  proof_photo_url TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. Pengeluaran Lain (Kas Owner / di luar uang laci cabang)
CREATE TABLE IF NOT EXISTS owner_expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  expense_date DATE NOT NULL,
  branch_id UUID NULL REFERENCES branches(id),
  category TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  amount BIGINT NOT NULL CHECK (amount > 0),
  proof_photo_url TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. Hook v2: Pengumuman & Blast Member
CREATE TABLE IF NOT EXISTS announcements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  target_audience TEXT NOT NULL DEFAULT 'all_active' CHECK (target_audience IN ('all_active', 'branch', 'opt_in')),
  branch_id UUID NULL REFERENCES branches(id),
  created_by UUID NULL REFERENCES app_users(id),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes untuk performa dashboard & filter harian
CREATE INDEX IF NOT EXISTS idx_shifts_date_branch ON shifts (shift_date DESC, branch_id);
CREATE INDEX IF NOT EXISTS idx_entries_date_branch ON consignment_entries (shift_date DESC, branch_id);
CREATE INDEX IF NOT EXISTS idx_entries_consignor_date ON consignment_entries (consignor_id, shift_date DESC);
CREATE INDEX IF NOT EXISTS idx_entries_shift ON consignment_entries (shift_id);
CREATE INDEX IF NOT EXISTS idx_cash_outs_shift ON cash_outs (shift_id);
CREATE INDEX IF NOT EXISTS idx_owner_expenses_date ON owner_expenses (expense_date DESC);
CREATE INDEX IF NOT EXISTS idx_consignors_active_name ON consignors (is_active, name);

-- Triggers updated_at
DROP TRIGGER IF EXISTS trg_branches_updated_at ON branches;
CREATE TRIGGER trg_branches_updated_at BEFORE UPDATE ON branches FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_price_tiers_updated_at ON price_tiers;
CREATE TRIGGER trg_price_tiers_updated_at BEFORE UPDATE ON price_tiers FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_pricing_schemes_updated_at ON pricing_schemes;
CREATE TRIGGER trg_pricing_schemes_updated_at BEFORE UPDATE ON pricing_schemes FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_pricing_rates_updated_at ON pricing_scheme_rates;
CREATE TRIGGER trg_pricing_rates_updated_at BEFORE UPDATE ON pricing_scheme_rates FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_consignors_updated_at ON consignors;
CREATE TRIGGER trg_consignors_updated_at BEFORE UPDATE ON consignors FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_app_users_updated_at ON app_users;
CREATE TRIGGER trg_app_users_updated_at BEFORE UPDATE ON app_users FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_shifts_updated_at ON shifts;
CREATE TRIGGER trg_shifts_updated_at BEFORE UPDATE ON shifts FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_entries_updated_at ON consignment_entries;
CREATE TRIGGER trg_entries_updated_at BEFORE UPDATE ON consignment_entries FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ============================================================================
-- Storage Bucket (opsional upload foto bukti Kas Keluar / Tutup Shift)
-- ============================================================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('proof-photos', 'proof-photos', TRUE)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "proof_photos_public_read" ON storage.objects;
CREATE POLICY "proof_photos_public_read"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'proof-photos');

DROP POLICY IF EXISTS "proof_photos_public_insert" ON storage.objects;
CREATE POLICY "proof_photos_public_insert"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'proof-photos');

DROP POLICY IF EXISTS "proof_photos_public_update" ON storage.objects;
CREATE POLICY "proof_photos_public_update"
  ON storage.objects FOR UPDATE
  USING (bucket_id = 'proof-photos');

-- ============================================================================
-- RLS Policies (v1: Simple Login menggunakan publishable/anon key)
-- CATATAN v2: Saat upgrade ke Supabase Auth + JWT custom claims, perketat
-- policy berikut agar staff hanya bisa mengakses branch_id miliknya sendiri
-- dan pin_code dipindahkan sepenuhnya ke Supabase Auth (bcrypt/argon2).
-- ============================================================================
ALTER TABLE branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE price_tiers ENABLE ROW LEVEL SECURITY;
ALTER TABLE pricing_schemes ENABLE ROW LEVEL SECURITY;
ALTER TABLE pricing_scheme_rates ENABLE ROW LEVEL SECURITY;
ALTER TABLE consignors ENABLE ROW LEVEL SECURITY;
ALTER TABLE app_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE shifts ENABLE ROW LEVEL SECURITY;
ALTER TABLE consignment_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE cash_outs ENABLE ROW LEVEL SECURITY;
ALTER TABLE owner_expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE announcements ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'branches','price_tiers','pricing_schemes','pricing_scheme_rates',
    'consignors','app_users','shifts','consignment_entries',
    'cash_outs','owner_expenses','announcements'
  ]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS "v1_allow_all_%s" ON %I;', tbl, tbl);
    EXECUTE format('CREATE POLICY "v1_allow_all_%s" ON %I FOR ALL USING (TRUE) WITH CHECK (TRUE);', tbl, tbl);
  END LOOP;
END $$;
