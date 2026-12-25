-- ============================================================================
-- Sarapan Kilat Pekanbaru — Base Production Starter Seed (TANPA DATA DUMMY)
-- Berisi: 4 Cabang, 2 Tier Harga, 4 Skema Harga standar POS, & 5 Akun Awal.
-- Aman disimpan di GitHub Public.
-- ============================================================================

-- 1. 4 Cabang Operasional
INSERT INTO branches (code, name, pic_name, address, monthly_target, sort_order, is_active) VALUES
  ('SMP21',   'SMP 21',   '', 'Pekanbaru', 150000000, 1, TRUE),
  ('LATANSA', 'LATANSA',  '', 'Pekanbaru', 150000000, 2, TRUE),
  ('CABANG3', 'Cabang 3', '', 'Pekanbaru', 150000000, 3, TRUE),
  ('CABANG4', 'Cabang 4', '', 'Pekanbaru', 150000000, 4, TRUE)
ON CONFLICT (code) DO NOTHING;

-- 2. Tier Harga Jual Default
INSERT INTO price_tiers (code, name, selling_price, sort_order, is_active) VALUES
  ('BOX_10K', 'Box 10K', 10000, 1, TRUE),
  ('BOX_5K',  'Box 5K',   5000, 2, TRUE)
ON CONFLICT (code) DO NOTHING;

-- 3. Skema Harga / Margin Standar POS
INSERT INTO pricing_schemes (code, name, commission_type, description, is_active) VALUES
  ('TANPA_MARGIN',   'Tanpa Margin (Rp 0)',    'fixed',   '100% hasil jual menjadi hak penitip (keluarga/khusus)', TRUE),
  ('MARGIN_1000',    'Margin Tetap Rp 1.000',  'fixed',   'Toko mengambil margin Rp 1.000/pcs untuk semua tier harga', TRUE),
  ('MARGIN_REGULER', 'Margin Reguler',         'fixed',   'Rp 1.500/pcs untuk Box 10K dan Rp 1.000/pcs untuk Box 5K', TRUE),
  ('BAGI_HASIL_15',  'Bagi Hasil 15%',         'percent', 'Komisi toko 15% dari harga jual', TRUE)
ON CONFLICT (code) DO NOTHING;

-- 4. Nilai Margin per Skema x Tier Harga
INSERT INTO pricing_scheme_rates (scheme_id, tier_id, margin_value)
SELECT ps.id, pt.id, v.margin_value
FROM (VALUES
  ('TANPA_MARGIN',   'BOX_10K',    0),
  ('TANPA_MARGIN',   'BOX_5K',     0),
  ('MARGIN_1000',    'BOX_10K', 1000),
  ('MARGIN_1000',    'BOX_5K',  1000),
  ('MARGIN_REGULER', 'BOX_10K', 1500),
  ('MARGIN_REGULER', 'BOX_5K',  1000),
  ('BAGI_HASIL_15',  'BOX_10K',   15),
  ('BAGI_HASIL_15',  'BOX_5K',    15)
) AS v(scheme_code, tier_code, margin_value)
JOIN pricing_schemes ps ON ps.code = v.scheme_code
JOIN price_tiers pt ON pt.code = v.tier_code
ON CONFLICT (scheme_id, tier_id) DO NOTHING;

-- 5. Akun Login Awal
-- Ganti placeholder 'CHANGE_ME_6DIGITS' dengan PIN 6 digit unik sebelum
-- dijalankan! Setelah itu jalankan supabase/03_security_and_analytics.sql
-- agar semua PIN langsung di-hash dengan bcrypt (pgcrypto).
INSERT INTO app_users (username, full_name, pin_code, role, branch_id, is_active) VALUES
  ('owner',   'Owner Sarapan Kilat', 'CHANGE_ME_6DIGITS', 'owner', NULL, TRUE)
ON CONFLICT (username) DO NOTHING;

INSERT INTO app_users (username, full_name, pin_code, role, branch_id, is_active)
SELECT v.username, v.full_name, v.pin_code, 'staff', b.id, TRUE
FROM (VALUES
  ('smp21',   'Penjaga SMP 21',   'CHANGE_ME_6DIGITS', 'SMP21'),
  ('latansa', 'Penjaga LATANSA',  'CHANGE_ME_6DIGITS', 'LATANSA'),
  ('cabang3', 'Penjaga Cabang 3', 'CHANGE_ME_6DIGITS', 'CABANG3'),
  ('cabang4', 'Penjaga Cabang 4', 'CHANGE_ME_6DIGITS', 'CABANG4')
) AS v(username, full_name, pin_code, branch_code)
JOIN branches b ON b.code = v.branch_code
ON CONFLICT (username) DO NOTHING;
