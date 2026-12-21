-- ============================================================================
-- PANTAU SE - Setup Tabel Tong Sampah / Recycle Bin (Retensi Maks. 15 Hari)
-- Jalankan script ini di Supabase SQL Editor (Project -> SQL Editor -> Run)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.recycle_bin (
    id TEXT PRIMARY KEY,
    source_type TEXT NOT NULL,
    source_label TEXT NOT NULL DEFAULT '',
    item_key TEXT DEFAULT '',
    title TEXT NOT NULL DEFAULT '',
    subtitle TEXT DEFAULT '',
    search_text TEXT DEFAULT '',
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    deleted_by TEXT DEFAULT '',
    deleted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL
);

-- Migrasi idempoten sebelum membuat indeks
ALTER TABLE public.recycle_bin ADD COLUMN IF NOT EXISTS source_label TEXT NOT NULL DEFAULT '';
ALTER TABLE public.recycle_bin ADD COLUMN IF NOT EXISTS item_key TEXT DEFAULT '';
ALTER TABLE public.recycle_bin ADD COLUMN IF NOT EXISTS title TEXT NOT NULL DEFAULT '';
ALTER TABLE public.recycle_bin ADD COLUMN IF NOT EXISTS subtitle TEXT DEFAULT '';
ALTER TABLE public.recycle_bin ADD COLUMN IF NOT EXISTS search_text TEXT DEFAULT '';
ALTER TABLE public.recycle_bin ADD COLUMN IF NOT EXISTS payload JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.recycle_bin ADD COLUMN IF NOT EXISTS deleted_by TEXT DEFAULT '';
ALTER TABLE public.recycle_bin ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE public.recycle_bin ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ NOT NULL;

CREATE INDEX IF NOT EXISTS idx_recycle_bin_deleted_at ON public.recycle_bin (deleted_at DESC);
CREATE INDEX IF NOT EXISTS idx_recycle_bin_expires_at ON public.recycle_bin (expires_at ASC);
CREATE INDEX IF NOT EXISTS idx_recycle_bin_source_type ON public.recycle_bin (source_type);

-- Nonaktifkan RLS agar status tabel UNRESTRICTED (konsisten dengan AGENTS.md & tabel PANTAU SE lainnya)
ALTER TABLE public.recycle_bin DISABLE ROW LEVEL SECURITY;
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL PRIVILEGES ON TABLE public.recycle_bin TO anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';
