-- ============================================================================
-- PANTAU SE - Tambah Kolom status_note pada public.hm_ua_daily (Breakdown/Service)
-- Jalankan script ini di Supabase Dashboard -> SQL Editor -> Run
-- ============================================================================

ALTER TABLE public.hm_ua_daily ADD COLUMN IF NOT EXISTS status_note TEXT DEFAULT '';

ALTER TABLE public.hm_ua_daily DISABLE ROW LEVEL SECURITY;
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL PRIVILEGES ON TABLE public.hm_ua_daily TO anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';
