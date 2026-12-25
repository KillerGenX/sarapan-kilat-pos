-- ============================================================================
-- Sarapan Kilat Pekanbaru — Security Hardening & Portfolio Activity Tracker
-- Migration 03 (Idempotent — Aman dijalankan ulang kapan saja)
-- ============================================================================
-- Jalankan file ini SEKALI di Supabase Dashboard -> SQL Editor.
-- Yang dilakukan script ini:
--   1. Menambahkan kolom pin_hash (bcrypt via pgcrypto), failed_attempts,
--      locked_until, dan last_login_at pada tabel app_users.
--   2. Mengenkripsi otomatis semua PIN teks biasa yang sudah ada menjadi
--      hash bcrypt, lalu mengosongkan kolom pin_code.
--   3. Memasang trigger otomatis agar INSERT/UPDATE pin_code selalu di-hash.
--   4. Membuat 4 RPC SECURITY DEFINER (verify_user_pin, list_safe_users,
--      admin_save_user, admin_unlock_user) + anti brute-force 5x salah =
--      kunci 15 menit.
--   5. Mengunci akses langsung REST API ke tabel app_users (zero plaintext
--      & zero hash exposure di browser).
--   6. Membuat tabel app_events untuk Activity & Security Analytics.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Tambah kolom keamanan di app_users
ALTER TABLE app_users ADD COLUMN IF NOT EXISTS pin_hash TEXT;
ALTER TABLE app_users ADD COLUMN IF NOT EXISTS failed_attempts INT NOT NULL DEFAULT 0;
ALTER TABLE app_users ADD COLUMN IF NOT EXISTS locked_until TIMESTAMPTZ NULL;
ALTER TABLE app_users ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ NULL;
ALTER TABLE app_users ALTER COLUMN pin_code SET DEFAULT '';

-- 2. Migrasi PIN teks biasa yang sudah ada -> bcrypt hash (cost 10)
UPDATE app_users
SET
  pin_hash = extensions.crypt(btrim(pin_code), extensions.gen_salt('bf', 10)),
  pin_code = ''
WHERE pin_code IS NOT NULL
  AND btrim(pin_code) <> ''
  AND (pin_hash IS NULL OR btrim(pin_hash) = '');

-- Kosongkan sisa pin_code jika pin_hash sudah terisi
UPDATE app_users
SET pin_code = ''
WHERE pin_code IS NOT NULL
  AND btrim(pin_code) <> ''
  AND pin_hash IS NOT NULL
  AND btrim(pin_hash) <> '';

-- 3. Trigger otomatis: setiap kali pin_code diisi lewat SQL manual / seed,
--    langsung di-hash ke pin_hash dan pin_code dikosongkan.
CREATE OR REPLACE FUNCTION hash_app_user_pin_trigger()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  IF NEW.pin_code IS NOT NULL AND btrim(NEW.pin_code) <> '' THEN
    NEW.pin_hash := crypt(btrim(NEW.pin_code), gen_salt('bf', 10));
    NEW.pin_code := '';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_hash_app_user_pin ON app_users;
CREATE TRIGGER trg_hash_app_user_pin
  BEFORE INSERT OR UPDATE ON app_users
  FOR EACH ROW
  EXECUTE FUNCTION hash_app_user_pin_trigger();

-- 4. Tabel app_events (Activity & Security Tracker untuk Portofolio)
CREATE TABLE IF NOT EXISTS app_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'usage' CHECK (category IN ('usage', 'security', 'export', 'navigation')),
  user_id UUID NULL REFERENCES app_users(id) ON DELETE SET NULL,
  username TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT '',
  branch_id UUID NULL REFERENCES branches(id) ON DELETE SET NULL,
  branch_name TEXT NOT NULL DEFAULT '',
  device_type TEXT NOT NULL DEFAULT 'desktop' CHECK (device_type IN ('mobile', 'tablet', 'desktop')),
  path TEXT NOT NULL DEFAULT '',
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_app_events_created_at ON app_events (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_app_events_name_created ON app_events (event_name, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_app_events_category_created ON app_events (category, created_at DESC);

ALTER TABLE app_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "v1_allow_select_app_events" ON app_events;
CREATE POLICY "v1_allow_select_app_events"
  ON app_events FOR SELECT
  USING (TRUE);

DROP POLICY IF EXISTS "v1_allow_insert_app_events" ON app_events;
CREATE POLICY "v1_allow_insert_app_events"
  ON app_events FOR INSERT
  WITH CHECK (TRUE);

-- 5. RPC 1: verify_user_pin (verifikasi bcrypt + anti brute-force 5x / 15 menit)
CREATE OR REPLACE FUNCTION verify_user_pin(p_username TEXT, p_pin TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_user RECORD;
  v_branch_name TEXT;
  v_attempts INT;
  v_remaining_min INT;
  v_clean_user TEXT := lower(btrim(COALESCE(p_username, '')));
  v_clean_pin TEXT := btrim(COALESCE(p_pin, ''));
BEGIN
  IF v_clean_user = '' OR v_clean_pin = '' THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'code', 'invalid_credentials',
      'message', 'Masukkan username dan PIN terlebih dahulu.'
    );
  END IF;

  SELECT u.*, b.name AS joined_branch_name
  INTO v_user
  FROM app_users u
  LEFT JOIN branches b ON b.id = u.branch_id
  WHERE lower(u.username) = v_clean_user
    AND u.is_active = TRUE
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'code', 'invalid_credentials',
      'message', 'Username atau PIN tidak sesuai, atau akun sedang nonaktif.'
    );
  END IF;

  IF v_user.locked_until IS NOT NULL AND v_user.locked_until > NOW() THEN
    v_remaining_min := GREATEST(1, CEIL(EXTRACT(EPOCH FROM (v_user.locked_until - NOW())) / 60.0)::INT);
    RETURN jsonb_build_object(
      'ok', FALSE,
      'code', 'account_locked',
      'remaining_minutes', v_remaining_min,
      'message', format('Akun terkunci sementara karena terlalu banyak percobaan salah. Coba lagi dalam %s menit atau minta owner membuka kunci.', v_remaining_min)
    );
  END IF;

  IF v_user.pin_hash IS NULL OR btrim(v_user.pin_hash) = '' THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'code', 'invalid_credentials',
      'message', 'PIN akun belum diatur. Hubungi owner untuk mengatur ulang PIN.'
    );
  END IF;

  IF crypt(v_clean_pin, v_user.pin_hash) = v_user.pin_hash THEN
    UPDATE app_users
    SET
      failed_attempts = 0,
      locked_until = NULL,
      last_login_at = NOW()
    WHERE id = v_user.id;

    v_branch_name := v_user.joined_branch_name;

    RETURN jsonb_build_object(
      'ok', TRUE,
      'user', jsonb_build_object(
        'id', v_user.id,
        'username', v_user.username,
        'full_name', v_user.full_name,
        'role', v_user.role,
        'branch_id', v_user.branch_id,
        'branch_name', v_branch_name
      )
    );
  END IF;

  -- PIN salah -> naikkan counter percobaan gagal
  v_attempts := COALESCE(v_user.failed_attempts, 0) + 1;

  IF v_attempts >= 5 THEN
    UPDATE app_users
    SET
      failed_attempts = v_attempts,
      locked_until = NOW() + INTERVAL '15 minutes'
    WHERE id = v_user.id;

    RETURN jsonb_build_object(
      'ok', FALSE,
      'code', 'account_locked',
      'remaining_minutes', 15,
      'message', 'PIN salah 5 kali berturut-turut. Akun dikunci selama 15 menit demi keamanan.'
    );
  ELSE
    UPDATE app_users
    SET failed_attempts = v_attempts
    WHERE id = v_user.id;

    RETURN jsonb_build_object(
      'ok', FALSE,
      'code', 'invalid_credentials',
      'remaining_attempts', 5 - v_attempts,
      'message', format('Username atau PIN tidak sesuai. Sisa percobaan: %s kali.', 5 - v_attempts)
    );
  END IF;
END;
$$;

-- 6. RPC 2: list_safe_users (tanpa pin_code & tanpa pin_hash)
CREATE OR REPLACE FUNCTION list_safe_users()
RETURNS JSONB
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', u.id,
        'username', u.username,
        'full_name', u.full_name,
        'role', u.role,
        'branch_id', u.branch_id,
        'is_active', u.is_active,
        'failed_attempts', u.failed_attempts,
        'locked_until', u.locked_until,
        'last_login_at', u.last_login_at,
        'created_at', u.created_at,
        'updated_at', u.updated_at,
        'branch', CASE
          WHEN b.id IS NULL THEN NULL
          ELSE jsonb_build_object('id', b.id, 'code', b.code, 'name', b.name)
        END
      )
      ORDER BY u.role ASC, u.username ASC
    ),
    '[]'::jsonb
  )
  FROM app_users u
  LEFT JOIN branches b ON b.id = u.branch_id;
$$;

-- 7. RPC 3: admin_save_user (create / update akun + hash PIN bcrypt)
CREATE OR REPLACE FUNCTION admin_save_user(
  p_id UUID DEFAULT NULL,
  p_username TEXT DEFAULT NULL,
  p_full_name TEXT DEFAULT NULL,
  p_pin TEXT DEFAULT NULL,
  p_role TEXT DEFAULT 'staff',
  p_branch_id UUID DEFAULT NULL,
  p_is_active BOOLEAN DEFAULT TRUE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_clean_user TEXT := lower(btrim(COALESCE(p_username, '')));
  v_clean_name TEXT := btrim(COALESCE(p_full_name, ''));
  v_clean_pin TEXT := btrim(COALESCE(p_pin, ''));
  v_role TEXT := CASE WHEN p_role = 'owner' THEN 'owner' ELSE 'staff' END;
  v_branch UUID := CASE WHEN p_role = 'owner' THEN NULL ELSE p_branch_id END;
  v_saved app_users;
  v_branch_json JSONB;
BEGIN
  IF v_clean_name = '' THEN
    RAISE EXCEPTION 'Nama lengkap wajib diisi.';
  END IF;

  IF p_id IS NULL THEN
    IF v_clean_user = '' THEN
      RAISE EXCEPTION 'Username wajib diisi.';
    END IF;
    IF length(v_clean_pin) < 6 THEN
      RAISE EXCEPTION 'PIN minimal harus 6 karakter/digit.';
    END IF;

    INSERT INTO app_users (username, full_name, pin_code, pin_hash, role, branch_id, is_active, failed_attempts, locked_until)
    VALUES (
      v_clean_user,
      v_clean_name,
      '',
      crypt(v_clean_pin, gen_salt('bf', 10)),
      v_role,
      v_branch,
      TRUE,
      0,
      NULL
    )
    RETURNING * INTO v_saved;
  ELSE
    IF v_clean_pin <> '' AND length(v_clean_pin) < 6 THEN
      RAISE EXCEPTION 'PIN baru minimal harus 6 karakter/digit.';
    END IF;

    UPDATE app_users
    SET
      full_name = v_clean_name,
      role = v_role,
      branch_id = v_branch,
      is_active = COALESCE(p_is_active, is_active),
      pin_code = '',
      pin_hash = CASE WHEN v_clean_pin <> '' THEN crypt(v_clean_pin, gen_salt('bf', 10)) ELSE pin_hash END,
      failed_attempts = CASE WHEN v_clean_pin <> '' THEN 0 ELSE failed_attempts END,
      locked_until = CASE WHEN v_clean_pin <> '' THEN NULL ELSE locked_until END
    WHERE id = p_id
    RETURNING * INTO v_saved;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Akun pengguna tidak ditemukan.';
    END IF;
  END IF;

  SELECT CASE WHEN b.id IS NULL THEN NULL ELSE jsonb_build_object('id', b.id, 'code', b.code, 'name', b.name) END
  INTO v_branch_json
  FROM branches b
  WHERE b.id = v_saved.branch_id;

  RETURN jsonb_build_object(
    'id', v_saved.id,
    'username', v_saved.username,
    'full_name', v_saved.full_name,
    'role', v_saved.role,
    'branch_id', v_saved.branch_id,
    'is_active', v_saved.is_active,
    'failed_attempts', v_saved.failed_attempts,
    'locked_until', v_saved.locked_until,
    'last_login_at', v_saved.last_login_at,
    'created_at', v_saved.created_at,
    'updated_at', v_saved.updated_at,
    'branch', v_branch_json
  );
END;
$$;

-- 8. RPC 4: admin_unlock_user (buka kunci akun yang terkunci brute-force)
CREATE OR REPLACE FUNCTION admin_unlock_user(p_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  UPDATE app_users
  SET failed_attempts = 0, locked_until = NULL
  WHERE id = p_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Akun pengguna tidak ditemukan.';
  END IF;

  RETURN jsonb_build_object('ok', TRUE);
END;
$$;

-- 9. Perketat RLS tabel app_users: blokir akses langsung REST API ke baris/PIN/hash
DROP POLICY IF EXISTS "v1_allow_all_app_users" ON app_users;
DROP POLICY IF EXISTS "deny_direct_app_users" ON app_users;
CREATE POLICY "deny_direct_app_users"
  ON app_users FOR ALL
  USING (FALSE)
  WITH CHECK (FALSE);

-- 10. Berikan izin eksekusi RPC ke anon & authenticated
GRANT EXECUTE ON FUNCTION verify_user_pin(TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION list_safe_users() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION admin_save_user(UUID, TEXT, TEXT, TEXT, TEXT, UUID, BOOLEAN) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION admin_unlock_user(UUID) TO anon, authenticated;
