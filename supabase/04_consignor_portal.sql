-- ============================================================================
-- Sarapan Kilat Pekanbaru — Portal Cek Penitip (/cek)
-- Migration 04 (Idempotent — Aman dijalankan ulang kapan saja)
-- ============================================================================
-- Jalankan file ini SEKALI di Supabase Dashboard -> SQL Editor.
-- Yang dilakukan script ini:
--   1. Menambahkan kolom access_code (format otomatis SK-XXXX) pada consignors.
--   2. Mengisi otomatis kode unik 4 digit untuk seluruh 120+ penitip aktif.
--   3. Memasang trigger otomatis agar penitip baru / update selalu berformat SK-XXXX.
--   4. Membuat RPC SECURITY DEFINER lookup_consignor_portal() yang HANYA
--      mengembalikan data milik penitip yang cocok (tanpa harga jual/margin toko!).
-- ============================================================================

-- 1. Tambah kolom access_code pada tabel consignors
ALTER TABLE consignors ADD COLUMN IF NOT EXISTS access_code TEXT;

-- 2. Helper normalisasi No. HP Indonesia -> format 628...
CREATE OR REPLACE FUNCTION normalize_id_phone(p_phone TEXT)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_digits TEXT := regexp_replace(COALESCE(p_phone, ''), '[^0-9]', '', 'g');
BEGIN
  IF v_digits = '' THEN
    RETURN '';
  END IF;
  IF left(v_digits, 1) = '0' THEN
    RETURN '62' || substr(v_digits, 2);
  END IF;
  IF left(v_digits, 1) = '8' THEN
    RETURN '62' || v_digits;
  END IF;
  RETURN v_digits;
END;
$$;

-- 3. Helper generator kode unik SK-XXXX (4 digit acak unik)
CREATE OR REPLACE FUNCTION generate_consignor_access_code()
RETURNS TEXT
LANGUAGE plpgsql
AS $$
DECLARE
  v_candidate TEXT;
  v_exists BOOLEAN;
  v_tries INT := 0;
BEGIN
  LOOP
    v_tries := v_tries + 1;
    v_candidate := 'SK-' || lpad((1000 + floor(random() * 9000))::INT::TEXT, 4, '0');
    SELECT EXISTS (
      SELECT 1 FROM consignors WHERE upper(access_code) = v_candidate
    ) INTO v_exists;
    EXIT WHEN NOT v_exists OR v_tries > 200;
  END LOOP;
  RETURN v_candidate;
END;
$$;

-- 4. Index unik (mengizinkan NULL saat belum diisi)
CREATE UNIQUE INDEX IF NOT EXISTS idx_consignors_access_code_unique
  ON consignors (upper(access_code))
  WHERE access_code IS NOT NULL AND btrim(access_code) <> '';

-- 5. Backfill seluruh penitip yang belum memiliki kode unik
DO $$
DECLARE
  r RECORD;
  v_code TEXT;
BEGIN
  FOR r IN
    SELECT id FROM consignors
    WHERE access_code IS NULL OR btrim(access_code) = ''
    ORDER BY name ASC
  LOOP
    v_code := generate_consignor_access_code();
    UPDATE consignors SET access_code = v_code WHERE id = r.id;
  END LOOP;
END $$;

-- 6. Trigger otomatis format SK-XXXX untuk INSERT/UPDATE penitip
CREATE OR REPLACE FUNCTION ensure_consignor_access_code_trigger()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_digits TEXT;
BEGIN
  IF NEW.access_code IS NULL OR btrim(NEW.access_code) = '' THEN
    NEW.access_code := generate_consignor_access_code();
    RETURN NEW;
  END IF;

  v_digits := regexp_replace(upper(btrim(NEW.access_code)), '[^0-9]', '', 'g');
  IF length(v_digits) <> 4 THEN
    RAISE EXCEPTION 'Kode unik penitip harus terdiri dari tepat 4 angka (contoh: 4821 atau SK-4821).';
  END IF;

  NEW.access_code := 'SK-' || v_digits;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_ensure_consignor_access_code ON consignors;
CREATE TRIGGER trg_ensure_consignor_access_code
  BEFORE INSERT OR UPDATE OF access_code ON consignors
  FOR EACH ROW
  EXECUTE FUNCTION ensure_consignor_access_code_trigger();

-- 7. RPC lookup_consignor_portal (AMAN: tanpa selling_price & tanpa margin toko!)
CREATE OR REPLACE FUNCTION lookup_consignor_portal(
  p_phone TEXT,
  p_code TEXT,
  p_start_date DATE DEFAULT NULL,
  p_end_date DATE DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_phone TEXT := normalize_id_phone(p_phone);
  v_digits TEXT := regexp_replace(COALESCE(p_code, ''), '[^0-9]', '', 'g');
  v_code TEXT;
  v_consignor RECORD;
  v_entries JSONB;
  v_announcements JSONB;
BEGIN
  IF length(v_phone) < 8 THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'code', 'invalid_input',
      'message', 'Masukkan nomor WhatsApp yang valid (minimal 8 digit).'
    );
  END IF;

  IF length(v_digits) <> 4 THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'code', 'invalid_input',
      'message', 'Masukkan tepat 4 angka kode unik Anda (setelah SK-).'
    );
  END IF;

  v_code := 'SK-' || v_digits;

  SELECT c.id, c.name, c.phone, c.bank_account, c.access_code
  INTO v_consignor
  FROM consignors c
  WHERE c.is_active = TRUE
    AND btrim(COALESCE(c.phone, '')) <> ''
    AND normalize_id_phone(c.phone) = v_phone
    AND upper(COALESCE(c.access_code, '')) = v_code
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'code', 'not_found',
      'message', 'Nomor HP atau Kode Unik tidak cocok. Pastikan nomor WA sudah terdaftar di pengelola Sarapan Kilat.'
    );
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', e.id,
        'shift_date', e.shift_date,
        'branch_id', e.branch_id,
        'branch_name', COALESCE(b.name, 'Cabang'),
        'tier_name', COALESCE(t.name, 'Box'),
        'qty_in', e.qty_in,
        'qty_returned', e.qty_returned,
        'qty_sold', GREATEST(0, e.qty_in - e.qty_returned),
        'cost_price', e.cost_price_snapshot,
        'payment_method', e.payment_method,
        'shift_status', COALESCE(s.status, 'open'),
        'shift_locked', COALESCE(s.is_locked, FALSE),
        'is_final', (COALESCE(s.status, 'open') = 'closed' OR COALESCE(s.is_locked, FALSE) = TRUE)
      )
      ORDER BY e.shift_date DESC, b.name ASC, t.sort_order ASC, t.name ASC
    ),
    '[]'::jsonb
  )
  INTO v_entries
  FROM consignment_entries e
  JOIN shifts s ON s.id = e.shift_id
  LEFT JOIN branches b ON b.id = e.branch_id
  LEFT JOIN price_tiers t ON t.id = e.tier_id
  WHERE e.consignor_id = v_consignor.id
    AND (p_start_date IS NULL OR e.shift_date >= p_start_date)
    AND (p_end_date IS NULL OR e.shift_date <= p_end_date);

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', a.id,
        'title', a.title,
        'message', a.message,
        'created_at', a.created_at
      )
      ORDER BY a.created_at DESC
    ),
    '[]'::jsonb
  )
  INTO v_announcements
  FROM (
    SELECT id, title, message, created_at
    FROM announcements
    WHERE is_active = TRUE
    ORDER BY created_at DESC
    LIMIT 3
  ) a;

  RETURN jsonb_build_object(
    'ok', TRUE,
    'consignor', jsonb_build_object(
      'id', v_consignor.id,
      'name', v_consignor.name,
      'phone', v_consignor.phone,
      'bank_account', v_consignor.bank_account,
      'access_code', v_consignor.access_code
    ),
    'entries', v_entries,
    'announcements', v_announcements
  );
END;
$$;

GRANT EXECUTE ON FUNCTION lookup_consignor_portal(TEXT, TEXT, DATE, DATE) TO anon, authenticated;
