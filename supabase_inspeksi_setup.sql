-- ==============================================================================
-- SETUP MODUL INSPEKSI UNIT COAL + ROLE GL, PLANNER, CMC (SUPABASE SQL)
-- Versi       : v1.0.0
-- Deskripsi   : Skrip DDL idempoten (aman dijalankan ulang) di Supabase SQL Editor.
--               1. Memperbarui CHECK constraint public.users.role (tambah 'gl' & 'cmc')
--               2. Membuat 3 tabel baru:
--                  - public.inspeksi_schedules (Jadwal mingguan inspeksi coal + plot GL)
--                  - public.inspeksi_history   (Riwayat selesai ACH / NON-ACH + item periksa)
--                  - public.inspeksi_pica      (Log PICA temuan KOTOR & close oleh Tim Track)
--               3. Menambahkan index performa & unique constraint 1 unit/minggu
--               4. Mengaktifkan REPLICA IDENTITY FULL, RLS policy, Realtime, & trigger updated_at
--               5. Menambahkan akun contoh planner & gl jika belum ada (ON CONFLICT DO NOTHING)
-- Cara Pakai  : Supabase Dashboard > SQL Editor > New Query > Paste > Run
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. UPDATE CHECK CONSTRAINT ROLE PADA TABEL USERS
-- ------------------------------------------------------------------------------
ALTER TABLE public.users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE public.users ADD CONSTRAINT users_role_check
    CHECK (role IN (
        'admin', 'planner', 'user', 'mp_lt', 'mp_wt',
        'basecontrol', 'oilman', 'washingman', 'track', 'gl', 'cmc'
    ));

-- ------------------------------------------------------------------------------
-- 2. TABEL JADWAL INSPEKSI MINGGUAN UNIT COAL (inspeksi_schedules)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.inspeksi_schedules (
    id VARCHAR(120) PRIMARY KEY,
    week_start DATE NOT NULL,
    week_end DATE NOT NULL,
    tanggal DATE NOT NULL,
    no_lambung VARCHAR(60) NOT NULL,
    type_unit VARCHAR(120) DEFAULT '',
    cluster VARCHAR(100) DEFAULT '',
    lokasi VARCHAR(150) DEFAULT '',
    gl_name VARCHAR(150) DEFAULT '',
    gl_nrp VARCHAR(50) DEFAULT '',
    status VARCHAR(30) NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'ach', 'non_ach')),
    has_temuan BOOLEAN NOT NULL DEFAULT FALSE,
    temuan_count INTEGER NOT NULL DEFAULT 0,
    pica_status VARCHAR(20) NOT NULL DEFAULT '-' CHECK (pica_status IN ('-', 'open', 'close')),
    history_id VARCHAR(120),
    pica_id VARCHAR(120),
    created_by VARCHAR(100) DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_inspeksi_sched_week_tgl
    ON public.inspeksi_schedules (week_start, tanggal);
CREATE INDEX IF NOT EXISTS idx_inspeksi_sched_tgl_cluster
    ON public.inspeksi_schedules (tanggal, cluster);
CREATE INDEX IF NOT EXISTS idx_inspeksi_sched_unit_week
    ON public.inspeksi_schedules (no_lambung, week_start);
CREATE INDEX IF NOT EXISTS idx_inspeksi_sched_gl
    ON public.inspeksi_schedules (gl_name);
CREATE INDEX IF NOT EXISTS idx_inspeksi_sched_updated_at
    ON public.inspeksi_schedules (updated_at DESC);

-- Jaminan 1 unit hanya dijadwalkan 1 kali per Mining Week (week_start)
CREATE UNIQUE INDEX IF NOT EXISTS uq_inspeksi_sched_unit_week
    ON public.inspeksi_schedules (week_start, no_lambung);

-- ------------------------------------------------------------------------------
-- 3. TABEL RIWAYAT SELESAI INSPEKSI (inspeksi_history)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.inspeksi_history (
    id VARCHAR(120) PRIMARY KEY,
    schedule_id VARCHAR(120),
    week_start DATE,
    week_end DATE,
    tanggal_rencana DATE,
    tanggal_eksekusi DATE NOT NULL,
    waktu_eksekusi VARCHAR(20) DEFAULT '',
    no_lambung VARCHAR(60) NOT NULL,
    type_unit VARCHAR(120) DEFAULT '',
    cluster VARCHAR(100) DEFAULT '',
    lokasi VARCHAR(150) DEFAULT '',
    gl_name VARCHAR(150) DEFAULT '',
    gl_nrp VARCHAR(50) DEFAULT '',
    executed_by VARCHAR(150) DEFAULT '',
    executed_by_nrp VARCHAR(50) DEFAULT '',
    status_final VARCHAR(30) NOT NULL CHECK (status_final IN ('ACHIEVED', 'NON_ACH')),
    non_ach_category VARCHAR(100) DEFAULT '',
    non_ach_reason TEXT DEFAULT '',
    items JSONB NOT NULL DEFAULT '[]'::jsonb,
    total_bersih INTEGER NOT NULL DEFAULT 0,
    total_kotor INTEGER NOT NULL DEFAULT 0,
    has_temuan BOOLEAN NOT NULL DEFAULT FALSE,
    pica_id VARCHAR(120),
    pica_status VARCHAR(20) NOT NULL DEFAULT '-' CHECK (pica_status IN ('-', 'open', 'close')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_inspeksi_hist_tgl
    ON public.inspeksi_history (tanggal_eksekusi DESC);
CREATE INDEX IF NOT EXISTS idx_inspeksi_hist_cluster
    ON public.inspeksi_history (cluster);
CREATE INDEX IF NOT EXISTS idx_inspeksi_hist_status
    ON public.inspeksi_history (status_final);
CREATE INDEX IF NOT EXISTS idx_inspeksi_hist_unit
    ON public.inspeksi_history (no_lambung);
CREATE INDEX IF NOT EXISTS idx_inspeksi_hist_updated_at
    ON public.inspeksi_history (updated_at DESC);

-- ------------------------------------------------------------------------------
-- 4. TABEL LOG PICA TEMUAN INSPEKSI (inspeksi_pica)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.inspeksi_pica (
    id VARCHAR(120) PRIMARY KEY,
    history_id VARCHAR(120),
    schedule_id VARCHAR(120),
    tanggal DATE NOT NULL,
    waktu VARCHAR(20) DEFAULT '',
    no_lambung VARCHAR(60) NOT NULL,
    type_unit VARCHAR(120) DEFAULT '',
    cluster VARCHAR(100) DEFAULT '',
    lokasi VARCHAR(150) DEFAULT '',
    gl_name VARCHAR(150) DEFAULT '',
    gl_nrp VARCHAR(50) DEFAULT '',
    temuan_items JSONB NOT NULL DEFAULT '[]'::jsonb,
    temuan_summary TEXT DEFAULT '',
    temuan_count INTEGER NOT NULL DEFAULT 0,
    status VARCHAR(20) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'close')),
    close_notes TEXT DEFAULT '',
    close_photos JSONB NOT NULL DEFAULT '[]'::jsonb,
    closed_by VARCHAR(150) DEFAULT '',
    closed_by_nrp VARCHAR(50) DEFAULT '',
    closed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_inspeksi_pica_status_tgl
    ON public.inspeksi_pica (status, tanggal DESC);
CREATE INDEX IF NOT EXISTS idx_inspeksi_pica_cluster
    ON public.inspeksi_pica (cluster);
CREATE INDEX IF NOT EXISTS idx_inspeksi_pica_unit
    ON public.inspeksi_pica (no_lambung);
CREATE INDEX IF NOT EXISTS idx_inspeksi_pica_updated_at
    ON public.inspeksi_pica (updated_at DESC);

-- ------------------------------------------------------------------------------
-- 5. REPLICA IDENTITY FULL, RLS POLICY & SUPABASE REALTIME PUBLICATION
-- ------------------------------------------------------------------------------
ALTER TABLE public.inspeksi_schedules REPLICA IDENTITY FULL;
ALTER TABLE public.inspeksi_history REPLICA IDENTITY FULL;
ALTER TABLE public.inspeksi_pica REPLICA IDENTITY FULL;

DO $$
DECLARE
    tbl TEXT;
    tables TEXT[] := ARRAY['inspeksi_schedules', 'inspeksi_history', 'inspeksi_pica'];
BEGIN
    FOREACH tbl IN ARRAY tables LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
        EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', 'allow_all_anon_' || tbl, tbl);
        EXECUTE format(
            'CREATE POLICY %I ON public.%I FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);',
            'allow_all_anon_' || tbl, tbl
        );
    END LOOP;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
        CREATE PUBLICATION supabase_realtime;
    END IF;
END $$;

DO $$
DECLARE
    tbl TEXT;
    tables TEXT[] := ARRAY['inspeksi_schedules', 'inspeksi_history', 'inspeksi_pica'];
BEGIN
    FOREACH tbl IN ARRAY tables LOOP
        BEGIN
            EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I;', tbl);
        EXCEPTION
            WHEN duplicate_object THEN NULL;
            WHEN OTHERS THEN NULL;
        END;
    END LOOP;
END $$;

-- ------------------------------------------------------------------------------
-- 6. TRIGGER OTOMATIS UPDATED_AT
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.update_timestamp_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DO $$
DECLARE
    tbl TEXT;
    tables TEXT[] := ARRAY['inspeksi_schedules', 'inspeksi_history', 'inspeksi_pica'];
BEGIN
    FOREACH tbl IN ARRAY tables LOOP
        EXECUTE format('DROP TRIGGER IF EXISTS %I ON public.%I;', 'trg_' || tbl || '_updated_at', tbl);
        EXECUTE format(
            'CREATE TRIGGER %I BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.update_timestamp_column();',
            'trg_' || tbl || '_updated_at', tbl
        );
    END LOOP;
END $$;

-- ------------------------------------------------------------------------------
-- 7. OPTIONAL SEED AKUN CONTOH PLANNER & GL (AMAN, TIDAK MENIMPA DATA YANG ADA)
-- ------------------------------------------------------------------------------
INSERT INTO public.users (nrp, nama, password, role, jabatan, status_aktif)
VALUES
    ('planner', 'Planner Operasional', 'planner123', 'planner', 'Planner', TRUE),
    ('gl', 'Group Leader Coal', 'gl123', 'gl', 'Group Leader', TRUE)
ON CONFLICT (nrp) DO NOTHING;

-- ------------------------------------------------------------------------------
-- 8. PENDAFTARAN 10 AKUN GROUP LEADER (GL) — NRP & PASSWORD SAMA
--    (Membuat akun baru & memperbarui 4 akun lama agar berstatus role 'gl')
-- ------------------------------------------------------------------------------
INSERT INTO public.users (nrp, nama, password, role, jabatan, status_aktif)
VALUES
    ('22005038', 'M. IQBAL H.', '22005038', 'gl', 'Group Leader (GL)', TRUE),
    ('18105481', 'BRYAN', '18105481', 'gl', 'Group Leader (GL)', TRUE),
    ('25002413', 'RENO SEPTIADI P.', '25002413', 'gl', 'Group Leader (GL)', TRUE),
    ('20000527', 'SUWARDI', '20000527', 'gl', 'Group Leader (GL)', TRUE),
    ('14100680', 'EKO PERMANA S.', '14100680', 'gl', 'Group Leader (GL)', TRUE),
    ('22004963', 'DENNY SUHENDAR', '22004963', 'gl', 'Group Leader (GL)', TRUE),
    ('26003515', 'INDRAWAN NUR H.', '26003515', 'gl', 'Group Leader (GL)', TRUE),
    ('16111652', 'IRWAN', '16111652', 'gl', 'Group Leader (GL)', TRUE),
    ('18074351', 'ACHMAD HARIYANTO', '18074351', 'gl', 'Group Leader (GL)', TRUE),
    ('25003415', 'LUKMANNUL HAKIM', '25003415', 'gl', 'Group Leader (GL)', TRUE)
ON CONFLICT (nrp) DO UPDATE SET
    nama = EXCLUDED.nama,
    password = EXCLUDED.password,
    role = 'gl',
    jabatan = 'Group Leader (GL)',
    status_aktif = TRUE;
