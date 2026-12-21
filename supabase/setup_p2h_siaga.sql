-- ============================================================================
-- PANTAU SE - Setup Tabel P2H Siaga (Pemeriksaan Perawatan Harian)
-- Jalankan script ini di Supabase SQL Editor (Project -> SQL Editor -> Run)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.p2h_siaga (
    id TEXT PRIMARY KEY,
    tanggal DATE NOT NULL,
    jam TEXT DEFAULT '',
    shift SMALLINT NOT NULL DEFAULT 1,
    operator_nrp TEXT NOT NULL,
    operator_nama TEXT NOT NULL,
    operator_jabatan TEXT DEFAULT '',
    unit_code TEXT NOT NULL,
    template_key TEXT NOT NULL,
    template_title TEXT NOT NULL,
    doc_no TEXT DEFAULT '',
    gl_nrp TEXT DEFAULT '',
    gl_nama TEXT DEFAULT '',
    hazard_code TEXT DEFAULT 'L. OK',
    readiness_status TEXT NOT NULL DEFAULT 'SIAP OPERASI',
    items JSONB NOT NULL DEFAULT '[]'::jsonb,
    note TEXT DEFAULT '',
    approval_status TEXT NOT NULL DEFAULT 'PENDING',
    approved_by TEXT DEFAULT '',
    approved_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Migrasi idempoten untuk instalasi yang sudah ada sebelum membuat indeks
ALTER TABLE public.p2h_siaga ADD COLUMN IF NOT EXISTS jam TEXT DEFAULT '';
ALTER TABLE public.p2h_siaga ADD COLUMN IF NOT EXISTS operator_jabatan TEXT DEFAULT '';
ALTER TABLE public.p2h_siaga ADD COLUMN IF NOT EXISTS doc_no TEXT DEFAULT '';
ALTER TABLE public.p2h_siaga ADD COLUMN IF NOT EXISTS gl_nrp TEXT DEFAULT '';
ALTER TABLE public.p2h_siaga ADD COLUMN IF NOT EXISTS gl_nama TEXT DEFAULT '';
ALTER TABLE public.p2h_siaga ADD COLUMN IF NOT EXISTS hazard_code TEXT DEFAULT 'L. OK';
ALTER TABLE public.p2h_siaga ADD COLUMN IF NOT EXISTS readiness_status TEXT NOT NULL DEFAULT 'SIAP OPERASI';
ALTER TABLE public.p2h_siaga ADD COLUMN IF NOT EXISTS items JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.p2h_siaga ADD COLUMN IF NOT EXISTS note TEXT DEFAULT '';
ALTER TABLE public.p2h_siaga ADD COLUMN IF NOT EXISTS approval_status TEXT NOT NULL DEFAULT 'PENDING';
ALTER TABLE public.p2h_siaga ADD COLUMN IF NOT EXISTS approved_by TEXT DEFAULT '';
ALTER TABLE public.p2h_siaga ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ NULL;
ALTER TABLE public.p2h_siaga ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE INDEX IF NOT EXISTS idx_p2h_siaga_tanggal ON public.p2h_siaga (tanggal DESC);
CREATE INDEX IF NOT EXISTS idx_p2h_siaga_operator_nrp ON public.p2h_siaga (operator_nrp);
CREATE INDEX IF NOT EXISTS idx_p2h_siaga_approval_status ON public.p2h_siaga (approval_status);

-- Nonaktifkan RLS agar status tabel UNRESTRICTED (konsisten dengan AGENTS.md & tabel PANTAU SE lainnya)
DROP POLICY IF EXISTS "p2h_siaga_select_all" ON public.p2h_siaga;
DROP POLICY IF EXISTS "p2h_siaga_insert_all" ON public.p2h_siaga;
DROP POLICY IF EXISTS "p2h_siaga_update_all" ON public.p2h_siaga;
DROP POLICY IF EXISTS "p2h_siaga_delete_all" ON public.p2h_siaga;

ALTER TABLE public.p2h_siaga DISABLE ROW LEVEL SECURITY;
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL PRIVILEGES ON TABLE public.p2h_siaga TO anon, authenticated, service_role;

-- Tambahkan ke publikasi Realtime agar approval GL langsung tampil di HP Operator
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime'
          AND schemaname = 'public'
          AND tablename = 'p2h_siaga'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.p2h_siaga;
    END IF;
END $$;

NOTIFY pgrst, 'reload schema';
