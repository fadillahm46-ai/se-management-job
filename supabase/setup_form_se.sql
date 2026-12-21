-- ============================================================================
-- PANTAU SE — Setup Tabel Form SE (Form Pengambilan Barang ala Google Form)
-- Jalankan script ini di Supabase SQL Editor (Project -> SQL Editor -> Run)
-- ============================================================================

-- 1. Tabel Header Form SE (dibuat, diedit, & dihapus oleh Admin)
CREATE TABLE IF NOT EXISTS public.form_se (
    id TEXT PRIMARY KEY,
    judul TEXT NOT NULL,
    deskripsi TEXT DEFAULT '',
    nama_barang TEXT DEFAULT '',
    kategori TEXT DEFAULT 'Pengambilan Barang',
    form_type TEXT NOT NULL DEFAULT 'pengambilan', -- 'pengambilan' | 'pengisian' | 'soal'
    schema_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    settings_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    status TEXT NOT NULL DEFAULT 'open',        -- 'open' | 'closed'
    show_on_beranda BOOLEAN NOT NULL DEFAULT TRUE,
    photo_media_code TEXT DEFAULT '',           -- Kode media registry GAS (Google Drive)
    photo_url TEXT DEFAULT '',                  -- URL preview foto lampiran Form SE
    photo_drive_file_id TEXT DEFAULT '',        -- File ID Google Drive foto lampiran
    photo_name TEXT DEFAULT '',                 -- Nama file foto lampiran
    created_by TEXT DEFAULT '',
    created_by_nrp TEXT DEFAULT '',
    updated_by TEXT DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Pastikan kolom foto lampiran & jenis form tersedia sebelum membuat index (untuk database yang sudah menjalankan versi SQL sebelumnya)
ALTER TABLE public.form_se ADD COLUMN IF NOT EXISTS photo_media_code TEXT DEFAULT '';
ALTER TABLE public.form_se ADD COLUMN IF NOT EXISTS photo_url TEXT DEFAULT '';
ALTER TABLE public.form_se ADD COLUMN IF NOT EXISTS photo_drive_file_id TEXT DEFAULT '';
ALTER TABLE public.form_se ADD COLUMN IF NOT EXISTS photo_name TEXT DEFAULT '';
ALTER TABLE public.form_se ADD COLUMN IF NOT EXISTS form_type TEXT NOT NULL DEFAULT 'pengambilan';
ALTER TABLE public.form_se ADD COLUMN IF NOT EXISTS schema_json JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.form_se ADD COLUMN IF NOT EXISTS settings_json JSONB NOT NULL DEFAULT '{}'::jsonb;

CREATE INDEX IF NOT EXISTS idx_form_se_updated_at ON public.form_se (updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_form_se_beranda_status ON public.form_se (show_on_beranda, status);
CREATE INDEX IF NOT EXISTS idx_form_se_form_type ON public.form_se (form_type);

-- 2. Tabel Daftar Penerima & Record Pengambilan Barang per Form
CREATE TABLE IF NOT EXISTS public.form_se_items (
    id TEXT PRIMARY KEY,
    form_id TEXT NOT NULL REFERENCES public.form_se(id) ON DELETE CASCADE,
    recipient_nrp TEXT DEFAULT '',
    recipient_nama TEXT NOT NULL,
    recipient_jabatan TEXT DEFAULT '',
    item_note TEXT DEFAULT '',                  -- Keterangan tambahan (mis. ukuran, qty, warna)
    status TEXT NOT NULL DEFAULT 'belum',       -- 'belum' | 'sudah'
    taken_by_nrp TEXT DEFAULT '',
    taken_by_name TEXT DEFAULT '',
    is_taken_by_other BOOLEAN NOT NULL DEFAULT FALSE,
    taken_at TIMESTAMPTZ NULL,
    evidence_url TEXT DEFAULT '',               -- URL preview foto eviden di Google Drive
    evidence_drive_url TEXT DEFAULT '',         -- URL asli file Google Drive
    evidence_file_id TEXT DEFAULT '',           -- File ID Google Drive
    evidence_media_code TEXT DEFAULT '',        -- Kode media registry GAS
    sort_order INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Pastikan kolom eviden tersedia sebelum membuat index (untuk database yang sudah menjalankan versi SQL sebelumnya)
ALTER TABLE public.form_se_items ADD COLUMN IF NOT EXISTS evidence_url TEXT DEFAULT '';
ALTER TABLE public.form_se_items ADD COLUMN IF NOT EXISTS evidence_drive_url TEXT DEFAULT '';
ALTER TABLE public.form_se_items ADD COLUMN IF NOT EXISTS evidence_file_id TEXT DEFAULT '';
ALTER TABLE public.form_se_items ADD COLUMN IF NOT EXISTS evidence_media_code TEXT DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_form_se_items_form_id ON public.form_se_items (form_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_form_se_items_status ON public.form_se_items (form_id, status);
CREATE INDEX IF NOT EXISTS idx_form_se_items_recipient_nrp ON public.form_se_items (recipient_nrp);

-- 2B. Tabel Jawaban Form Pengisian & Nilai Form Soal (untuk jenis 'pengisian' dan 'soal')
CREATE TABLE IF NOT EXISTS public.form_se_responses (
    id TEXT PRIMARY KEY,
    form_id TEXT NOT NULL REFERENCES public.form_se(id) ON DELETE CASCADE,
    respondent_nrp TEXT DEFAULT '',
    respondent_nama TEXT NOT NULL,
    respondent_jabatan TEXT DEFAULT '',
    respondent_perusahaan TEXT DEFAULT '',
    answers_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    score NUMERIC(8,2) NULL,
    max_score NUMERIC(8,2) NULL,
    score_pct NUMERIC(6,2) NULL,
    correct_count INT NOT NULL DEFAULT 0,
    total_questions INT NOT NULL DEFAULT 0,
    passed BOOLEAN NULL,
    submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.form_se_responses ADD COLUMN IF NOT EXISTS respondent_nrp TEXT DEFAULT '';
ALTER TABLE public.form_se_responses ADD COLUMN IF NOT EXISTS respondent_nama TEXT DEFAULT '';
ALTER TABLE public.form_se_responses ADD COLUMN IF NOT EXISTS respondent_jabatan TEXT DEFAULT '';
ALTER TABLE public.form_se_responses ADD COLUMN IF NOT EXISTS respondent_perusahaan TEXT DEFAULT '';
ALTER TABLE public.form_se_responses ADD COLUMN IF NOT EXISTS answers_json JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.form_se_responses ADD COLUMN IF NOT EXISTS score NUMERIC(8,2) NULL;
ALTER TABLE public.form_se_responses ADD COLUMN IF NOT EXISTS max_score NUMERIC(8,2) NULL;
ALTER TABLE public.form_se_responses ADD COLUMN IF NOT EXISTS score_pct NUMERIC(6,2) NULL;
ALTER TABLE public.form_se_responses ADD COLUMN IF NOT EXISTS correct_count INT NOT NULL DEFAULT 0;
ALTER TABLE public.form_se_responses ADD COLUMN IF NOT EXISTS total_questions INT NOT NULL DEFAULT 0;
ALTER TABLE public.form_se_responses ADD COLUMN IF NOT EXISTS passed BOOLEAN NULL;
ALTER TABLE public.form_se_responses ADD COLUMN IF NOT EXISTS submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE public.form_se_responses ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE INDEX IF NOT EXISTS idx_form_se_responses_form_id ON public.form_se_responses (form_id, submitted_at DESC);
CREATE INDEX IF NOT EXISTS idx_form_se_responses_nrp ON public.form_se_responses (form_id, respondent_nrp);
CREATE INDEX IF NOT EXISTS idx_form_se_responses_updated_at ON public.form_se_responses (updated_at DESC);

-- 3. Nonaktifkan RLS agar status tabel UNRESTRICTED (konsisten dengan tabel PANTAU SE lainnya) & bersihkan policy lama jika ada
DROP POLICY IF EXISTS "form_se_select_all" ON public.form_se;
DROP POLICY IF EXISTS "form_se_insert_all" ON public.form_se;
DROP POLICY IF EXISTS "form_se_update_all" ON public.form_se;
DROP POLICY IF EXISTS "form_se_delete_all" ON public.form_se;

DROP POLICY IF EXISTS "form_se_items_select_all" ON public.form_se_items;
DROP POLICY IF EXISTS "form_se_items_insert_all" ON public.form_se_items;
DROP POLICY IF EXISTS "form_se_items_update_all" ON public.form_se_items;
DROP POLICY IF EXISTS "form_se_items_delete_all" ON public.form_se_items;

DROP POLICY IF EXISTS "form_se_responses_select_all" ON public.form_se_responses;
DROP POLICY IF EXISTS "form_se_responses_insert_all" ON public.form_se_responses;
DROP POLICY IF EXISTS "form_se_responses_update_all" ON public.form_se_responses;
DROP POLICY IF EXISTS "form_se_responses_delete_all" ON public.form_se_responses;

ALTER TABLE public.form_se DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.form_se_items DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.form_se_responses DISABLE ROW LEVEL SECURITY;

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL PRIVILEGES ON TABLE public.form_se, public.form_se_items, public.form_se_responses TO anon, authenticated, service_role;

-- 4. Aktifkan Realtime agar perubahan status pengambilan, pengisian, & nilai soal langsung sinkron di layar Admin & Manpower
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime'
          AND schemaname = 'public'
          AND tablename = 'form_se'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.form_se;
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime'
          AND schemaname = 'public'
          AND tablename = 'form_se_items'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.form_se_items;
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime'
          AND schemaname = 'public'
          AND tablename = 'form_se_responses'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.form_se_responses;
    END IF;
END $$;

-- 5. Segarkan schema cache PostgREST agar kolom & tabel baru langsung terbaca oleh REST API
NOTIFY pgrst, 'reload schema';
