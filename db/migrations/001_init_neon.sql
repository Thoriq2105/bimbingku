-- ============================================================================
-- BIMBINGKU — Sistem Manajemen Bimbingan dan Konseling Sekolah
-- Neon PostgreSQL Migration 001: Schema, Triggers & Initial Reference Data
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. TABLES
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name text NOT NULL,
  email text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  role text NOT NULL CHECK (role IN ('admin', 'guru_bk', 'wali_kelas', 'kepala_sekolah', 'siswa')),
  nip_nis text,
  phone text,
  avatar_url text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.school_settings (
  id uuid PRIMARY KEY DEFAULT '00000000-0000-0000-0000-000000000001'::uuid,
  school_name text NOT NULL DEFAULT 'SMA Negeri 1 Harapan',
  npsn text DEFAULT '',
  address text DEFAULT '',
  phone text DEFAULT '',
  email text DEFAULT '',
  principal_name text DEFAULT '',
  principal_nip text DEFAULT '',
  logo_url text DEFAULT '',
  login_banner_url text DEFAULT '',
  violation_period_type text NOT NULL DEFAULT 'semester' CHECK (violation_period_type IN ('weekly', 'monthly', 'semester', 'academic_year', 'custom')),
  violation_period_start date,
  violation_period_end date,
  violation_threshold integer NOT NULL DEFAULT 3 CHECK (violation_threshold >= 1),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.academic_years (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  semester text NOT NULL CHECK (semester IN ('Ganjil', 'Genap')),
  start_date date NOT NULL,
  end_date date NOT NULL,
  is_active boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (name, semester)
);

CREATE TABLE IF NOT EXISTS public.classes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  academic_year_id uuid NOT NULL REFERENCES public.academic_years(id) ON DELETE RESTRICT,
  name text NOT NULL,
  grade_level text NOT NULL,
  homeroom_teacher_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (academic_year_id, name)
);

CREATE TABLE IF NOT EXISTS public.students (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid UNIQUE REFERENCES public.profiles(id) ON DELETE SET NULL,
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE RESTRICT,
  nis text NOT NULL UNIQUE,
  nisn text DEFAULT '',
  full_name text NOT NULL,
  gender text NOT NULL CHECK (gender IN ('L', 'P')),
  birth_place text DEFAULT '',
  birth_date date,
  address text DEFAULT '',
  phone text DEFAULT '',
  guardian_name text DEFAULT '',
  guardian_phone text DEFAULT '',
  status text NOT NULL DEFAULT 'aktif' CHECK (status IN ('aktif', 'lulus', 'pindah', 'nonaktif')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- CONFIDENTIAL: Accessed strictly via /api/counseling only by role 'guru_bk'
CREATE TABLE IF NOT EXISTS public.counseling_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  counselor_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  session_date date NOT NULL DEFAULT CURRENT_DATE,
  service_type text NOT NULL CHECK (service_type IN (
    'Konseling Individu',
    'Konseling Kelompok',
    'Bimbingan Klasikal',
    'Konsultasi Akademik',
    'Bimbingan Karir',
    'Sosial-Pribadi'
  )),
  topic text NOT NULL,
  confidential_notes text NOT NULL,
  counseling_result text NOT NULL,
  accompaniment_plan text DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Portal Siswa safe records explicitly approved by Guru BK
CREATE TABLE IF NOT EXISTS public.student_shared_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  counselor_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  source_type text NOT NULL CHECK (source_type IN ('layanan', 'perkembangan')),
  record_date date NOT NULL DEFAULT CURRENT_DATE,
  title text NOT NULL,
  shared_summary text NOT NULL,
  is_approved boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.consultation_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  counselor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  category text NOT NULL CHECK (category IN ('Akademik', 'Pribadi', 'Sosial', 'Karir', 'Lainnya')),
  reason text NOT NULL,
  preferred_date date NOT NULL,
  preferred_time text DEFAULT '09:00',
  scheduled_at timestamptz,
  location text DEFAULT 'Ruang BK',
  status text NOT NULL DEFAULT 'diajukan' CHECK (status IN ('diajukan', 'disetujui', 'dijadwalkan_ulang', 'ditolak', 'selesai', 'dibatalkan')),
  counselor_response text DEFAULT '',
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.coaching_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  counselor_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  coaching_date date NOT NULL DEFAULT CURRENT_DATE,
  title text NOT NULL,
  action_taken text NOT NULL,
  follow_up_plan text NOT NULL,
  evaluation_date date,
  status text NOT NULL DEFAULT 'direncanakan' CHECK (status IN ('direncanakan', 'berjalan', 'evaluasi', 'selesai')),
  evaluation_notes text DEFAULT '',
  is_shared_with_student boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.violation_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  severity text NOT NULL DEFAULT 'ringan' CHECK (severity IN ('ringan', 'sedang', 'berat')),
  description text DEFAULT '',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.violations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  category_id uuid NOT NULL REFERENCES public.violation_categories(id) ON DELETE RESTRICT,
  recorded_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  incident_date date NOT NULL DEFAULT CURRENT_DATE,
  description text NOT NULL,
  verification_status text NOT NULL DEFAULT 'menunggu' CHECK (verification_status IN ('menunggu', 'terverifikasi', 'ditolak')),
  verified_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  verified_at timestamptz,
  verification_notes text DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.violation_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  period_key text NOT NULL,
  period_start date NOT NULL,
  period_end date NOT NULL,
  threshold_reached integer NOT NULL DEFAULT 3,
  violation_count integer NOT NULL,
  status text NOT NULL DEFAULT 'baru' CHECK (status IN ('baru', 'diverifikasi', 'selesai')),
  verified_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  verified_at timestamptz,
  follow_up_notes text DEFAULT '',
  coaching_record_id uuid REFERENCES public.coaching_records(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (student_id, period_key, threshold_reached)
);

CREATE TABLE IF NOT EXISTS public.school_announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  content text NOT NULL,
  target_role text NOT NULL DEFAULT 'all' CHECK (target_role IN ('all', 'siswa', 'guru')),
  is_published boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  published_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_students_class_id ON public.students(class_id);
CREATE INDEX IF NOT EXISTS idx_students_full_name ON public.students(full_name);
CREATE INDEX IF NOT EXISTS idx_counseling_student_date ON public.counseling_sessions(student_id, session_date DESC);
CREATE INDEX IF NOT EXISTS idx_consultation_student_status ON public.consultation_requests(student_id, status);
CREATE INDEX IF NOT EXISTS idx_coaching_student_status ON public.coaching_records(student_id, status);
CREATE INDEX IF NOT EXISTS idx_violations_student_date ON public.violations(student_id, incident_date DESC);
CREATE INDEX IF NOT EXISTS idx_violation_notif_status ON public.violation_notifications(status, created_at DESC);

-- ----------------------------------------------------------------------------
-- 2. TRIGGERS & BUSINESS FUNCTIONS
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_students_updated_at ON public.students;
CREATE TRIGGER trg_students_updated_at BEFORE UPDATE ON public.students FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_counseling_updated_at ON public.counseling_sessions;
CREATE TRIGGER trg_counseling_updated_at BEFORE UPDATE ON public.counseling_sessions FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_shared_updated_at ON public.student_shared_records;
CREATE TRIGGER trg_shared_updated_at BEFORE UPDATE ON public.student_shared_records FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_consultation_updated_at ON public.consultation_requests;
CREATE TRIGGER trg_consultation_updated_at BEFORE UPDATE ON public.consultation_requests FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_coaching_updated_at ON public.coaching_records;
CREATE TRIGGER trg_coaching_updated_at BEFORE UPDATE ON public.coaching_records FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_violations_updated_at ON public.violations;
CREATE TRIGGER trg_violations_updated_at BEFORE UPDATE ON public.violations FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_violation_notif_updated_at ON public.violation_notifications;
CREATE TRIGGER trg_violation_notif_updated_at BEFORE UPDATE ON public.violation_notifications FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.ensure_single_active_academic_year()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.is_active = true THEN
    UPDATE public.academic_years
    SET is_active = false
    WHERE id <> NEW.id AND is_active = true;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_single_active_academic_year ON public.academic_years;
CREATE TRIGGER trg_single_active_academic_year
BEFORE INSERT OR UPDATE OF is_active ON public.academic_years
FOR EACH ROW EXECUTE FUNCTION public.ensure_single_active_academic_year();

-- Sequential Document Code Generator (Lock + MAX+1)
CREATE OR REPLACE FUNCTION public.generate_doc_code(p_prefix text, p_table text)
RETURNS text
LANGUAGE plpgsql
AS $$
DECLARE
  v_ym text := to_char(CURRENT_DATE, 'YYYYMM');
  v_pattern text := '^' || p_prefix || '-' || v_ym || '-[0-9]{3,}$';
  v_like text := p_prefix || '-' || v_ym || '-%';
  v_max_num integer := 0;
  v_sql text;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext(p_prefix || '-' || v_ym));

  v_sql := format(
    'SELECT COALESCE(MAX(split_part(code, ''-'', 3)::integer), 0) FROM public.%I WHERE code ~ $1 AND code LIKE $2',
    p_table
  );
  EXECUTE v_sql INTO v_max_num USING v_pattern, v_like;

  RETURN p_prefix || '-' || v_ym || '-' || lpad((v_max_num + 1)::text, 3, '0');
END;
$$;

CREATE OR REPLACE FUNCTION public.preview_next_code(p_prefix text)
RETURNS text
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  v_table text;
  v_ym text := to_char(CURRENT_DATE, 'YYYYMM');
  v_pattern text := '^' || p_prefix || '-' || v_ym || '-[0-9]{3,}$';
  v_like text := p_prefix || '-' || v_ym || '-%';
  v_max_num integer := 0;
  v_sql text;
BEGIN
  IF p_prefix = 'KSL' THEN v_table := 'counseling_sessions';
  ELSIF p_prefix = 'KNS' THEN v_table := 'consultation_requests';
  ELSIF p_prefix = 'PMB' THEN v_table := 'coaching_records';
  ELSIF p_prefix = 'PLG' THEN v_table := 'violations';
  ELSE RAISE EXCEPTION 'Invalid prefix: %', p_prefix;
  END IF;

  v_sql := format(
    'SELECT COALESCE(MAX(split_part(code, ''-'', 3)::integer), 0) FROM public.%I WHERE code ~ $1 AND code LIKE $2',
    v_table
  );
  EXECUTE v_sql INTO v_max_num USING v_pattern, v_like;

  RETURN p_prefix || '-' || v_ym || '-' || lpad((v_max_num + 1)::text, 3, '0');
END;
$$;

CREATE OR REPLACE FUNCTION public.assign_doc_code()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.code IS NULL OR btrim(NEW.code) = '' THEN
    NEW.code := public.generate_doc_code(TG_ARGV[0], TG_TABLE_NAME);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_counseling_code ON public.counseling_sessions;
CREATE TRIGGER trg_counseling_code BEFORE INSERT ON public.counseling_sessions FOR EACH ROW EXECUTE FUNCTION public.assign_doc_code('KSL');

DROP TRIGGER IF EXISTS trg_consultation_code ON public.consultation_requests;
CREATE TRIGGER trg_consultation_code BEFORE INSERT ON public.consultation_requests FOR EACH ROW EXECUTE FUNCTION public.assign_doc_code('KNS');

DROP TRIGGER IF EXISTS trg_coaching_code ON public.coaching_records;
CREATE TRIGGER trg_coaching_code BEFORE INSERT ON public.coaching_records FOR EACH ROW EXECUTE FUNCTION public.assign_doc_code('PMB');

DROP TRIGGER IF EXISTS trg_violations_code ON public.violations;
CREATE TRIGGER trg_violations_code BEFORE INSERT ON public.violations FOR EACH ROW EXECUTE FUNCTION public.assign_doc_code('PLG');

-- Automatic Violation Threshold Notification Trigger (>= 3 per period)
CREATE OR REPLACE FUNCTION public.check_and_create_violation_notification()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_settings public.school_settings%ROWTYPE;
  v_start date;
  v_end date;
  v_period_key text;
  v_count integer;
  v_threshold integer;
  v_ay public.academic_years%ROWTYPE;
BEGIN
  IF NEW.verification_status = 'ditolak' THEN
    RETURN NEW;
  END IF;

  SELECT * INTO v_settings FROM public.school_settings LIMIT 1;
  v_threshold := COALESCE(v_settings.violation_threshold, 3);

  IF COALESCE(v_settings.violation_period_type, 'semester') = 'weekly' THEN
    v_start := date_trunc('week', NEW.incident_date)::date;
    v_end := (v_start + interval '6 days')::date;
    v_period_key := 'W-' || to_char(v_start, 'IYYY-IW');
  ELSIF v_settings.violation_period_type = 'monthly' THEN
    v_start := date_trunc('month', NEW.incident_date)::date;
    v_end := (date_trunc('month', NEW.incident_date) + interval '1 month - 1 day')::date;
    v_period_key := 'M-' || to_char(NEW.incident_date, 'YYYY-MM');
  ELSIF v_settings.violation_period_type = 'custom' AND v_settings.violation_period_start IS NOT NULL AND v_settings.violation_period_end IS NOT NULL THEN
    v_start := v_settings.violation_period_start;
    v_end := v_settings.violation_period_end;
    v_period_key := 'C-' || to_char(v_start, 'YYYYMMDD') || '_' || to_char(v_end, 'YYYYMMDD');
    IF NEW.incident_date < v_start OR NEW.incident_date > v_end THEN
      RETURN NEW;
    END IF;
  ELSIF v_settings.violation_period_type = 'academic_year' THEN
    SELECT * INTO v_ay FROM public.academic_years WHERE is_active = true LIMIT 1;
    IF FOUND THEN
      SELECT MIN(start_date), MAX(end_date) INTO v_start, v_end FROM public.academic_years WHERE name = v_ay.name;
      v_period_key := 'AY-' || replace(v_ay.name, '/', '-');
    ELSE
      IF EXTRACT(MONTH FROM NEW.incident_date) >= 7 THEN
        v_start := make_date(EXTRACT(YEAR FROM NEW.incident_date)::int, 7, 1);
        v_end := make_date(EXTRACT(YEAR FROM NEW.incident_date)::int + 1, 6, 30);
      ELSE
        v_start := make_date(EXTRACT(YEAR FROM NEW.incident_date)::int - 1, 7, 1);
        v_end := make_date(EXTRACT(YEAR FROM NEW.incident_date)::int, 6, 30);
      END IF;
      v_period_key := 'AY-' || to_char(v_start, 'YYYY') || '-' || to_char(v_end, 'YYYY');
    END IF;
  ELSE
    SELECT * INTO v_ay FROM public.academic_years
    WHERE NEW.incident_date BETWEEN start_date AND end_date
    ORDER BY is_active DESC LIMIT 1;
    IF NOT FOUND THEN
      SELECT * INTO v_ay FROM public.academic_years WHERE is_active = true LIMIT 1;
    END IF;
    IF FOUND THEN
      v_start := v_ay.start_date;
      v_end := v_ay.end_date;
      v_period_key := 'S-' || replace(v_ay.name, '/', '-') || '-' || v_ay.semester;
    ELSE
      IF EXTRACT(MONTH FROM NEW.incident_date) >= 7 THEN
        v_start := make_date(EXTRACT(YEAR FROM NEW.incident_date)::int, 7, 1);
        v_end := make_date(EXTRACT(YEAR FROM NEW.incident_date)::int, 12, 31);
        v_period_key := 'S-' || EXTRACT(YEAR FROM NEW.incident_date)::int || '-Ganjil';
      ELSE
        v_start := make_date(EXTRACT(YEAR FROM NEW.incident_date)::int, 1, 1);
        v_end := make_date(EXTRACT(YEAR FROM NEW.incident_date)::int, 6, 30);
        v_period_key := 'S-' || EXTRACT(YEAR FROM NEW.incident_date)::int || '-Genap';
      END IF;
    END IF;
  END IF;

  SELECT COUNT(*) INTO v_count
  FROM public.violations
  WHERE student_id = NEW.student_id
    AND incident_date BETWEEN v_start AND v_end
    AND verification_status <> 'ditolak';

  IF v_count >= v_threshold THEN
    INSERT INTO public.violation_notifications (
      student_id, period_key, period_start, period_end,
      threshold_reached, violation_count, status
    ) VALUES (
      NEW.student_id, v_period_key, v_start, v_end,
      v_threshold, v_count, 'baru'
    )
    ON CONFLICT (student_id, period_key, threshold_reached)
    DO UPDATE SET
      violation_count = EXCLUDED.violation_count,
      period_start = EXCLUDED.period_start,
      period_end = EXCLUDED.period_end,
      updated_at = now();
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_violation_threshold_check ON public.violations;
CREATE TRIGGER trg_violation_threshold_check
AFTER INSERT OR UPDATE OF verification_status, incident_date ON public.violations
FOR EACH ROW EXECUTE FUNCTION public.check_and_create_violation_notification();

CREATE OR REPLACE FUNCTION public.enforce_violation_notification_verification()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.status = 'selesai' THEN
    IF NEW.verified_by IS NULL OR (OLD.status = 'baru' AND NEW.status = 'selesai') THEN
      RAISE EXCEPTION 'Notifikasi pelanggaran wajib diverifikasi terlebih dahulu oleh Guru BK sebelum ditandai selesai.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_notif_verify ON public.violation_notifications;
CREATE TRIGGER trg_enforce_notif_verify
BEFORE UPDATE ON public.violation_notifications
FOR EACH ROW EXECUTE FUNCTION public.enforce_violation_notification_verification();

-- ----------------------------------------------------------------------------
-- 3. DEFAULT INITIAL DATA (IDEMPOTENT)
-- ----------------------------------------------------------------------------

INSERT INTO public.school_settings (
  id, school_name, npsn, address, phone, email, principal_name, principal_nip, violation_period_type, violation_threshold
) VALUES (
  '00000000-0000-0000-0000-000000000001'::uuid,
  'SMA Negeri 1 Harapan',
  '20100001',
  'Jl. Pendidikan No. 1, Jakarta',
  '(021) 555-0123',
  'bk@sman1harapan.sch.id',
  'Drs. Hendra Wijaya, M.Pd.',
  '197001011995121001',
  'semester',
  3
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.academic_years (name, semester, start_date, end_date, is_active)
VALUES ('2026/2027', 'Ganjil', '2026-07-13', '2026-12-20', true)
ON CONFLICT (name, semester) DO NOTHING;

INSERT INTO public.violation_categories (name, severity, description) VALUES
  ('Terlambat Masuk Sekolah', 'ringan', 'Datang melewati batas bel masuk sekolah tanpa keterangan sah.'),
  ('Seragam Tidak Sesuai Tata Tertib', 'ringan', 'Atribut atau pakaian seragam tidak lengkap sesuai ketentuan sekolah.'),
  ('Tidak Mengikuti Pelajaran Tanpa Izin', 'sedang', 'Meninggalkan kelas atau tidak hadir pada jam pelajaran tanpa izin guru.'),
  ('Penggunaan Ponsel Saat Pembelajaran', 'ringan', 'Menggunakan perangkat seluler tanpa izin guru saat KBM berlangsung.'),
  ('Perundungan / Intimidasi', 'berat', 'Tindakan verbal, fisik, atau digital yang merugikan dan mengintimidasi siswa lain.'),
  ('Merusak Fasilitas Sekolah', 'sedang', 'Merusak sarana prasarana sekolah baik disengaja maupun karena kelalaian.')
ON CONFLICT (name) DO NOTHING;
