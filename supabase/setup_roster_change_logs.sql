-- ============================================================================
-- PANTAU SE · Setup Tabel Riwayat Perubahan Roster (roster_change_logs)
-- Jalankan script ini di Supabase SQL Editor (Project -> SQL Editor -> Run)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.roster_change_logs (
    id TEXT PRIMARY KEY,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    scope_key TEXT NOT NULL DEFAULT 'all',
    ym_key TEXT DEFAULT '',
    action_type TEXT NOT NULL DEFAULT 'cells',
    target_nrp TEXT DEFAULT '',
    target_nama TEXT DEFAULT '',
    summary TEXT NOT NULL DEFAULT '',
    details JSONB NOT NULL DEFAULT '{}'::jsonb,
    changed_by_nrp TEXT DEFAULT '',
    changed_by_nama TEXT NOT NULL DEFAULT 'Admin',
    changed_by_role TEXT DEFAULT ''
);

ALTER TABLE public.roster_change_logs ADD COLUMN IF NOT EXISTS scope_key TEXT NOT NULL DEFAULT 'all';
ALTER TABLE public.roster_change_logs ADD COLUMN IF NOT EXISTS ym_key TEXT DEFAULT '';
ALTER TABLE public.roster_change_logs ADD COLUMN IF NOT EXISTS action_type TEXT NOT NULL DEFAULT 'cells';
ALTER TABLE public.roster_change_logs ADD COLUMN IF NOT EXISTS target_nrp TEXT DEFAULT '';
ALTER TABLE public.roster_change_logs ADD COLUMN IF NOT EXISTS target_nama TEXT DEFAULT '';
ALTER TABLE public.roster_change_logs ADD COLUMN IF NOT EXISTS summary TEXT NOT NULL DEFAULT '';
ALTER TABLE public.roster_change_logs ADD COLUMN IF NOT EXISTS details JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.roster_change_logs ADD COLUMN IF NOT EXISTS changed_by_nrp TEXT DEFAULT '';
ALTER TABLE public.roster_change_logs ADD COLUMN IF NOT EXISTS changed_by_nama TEXT NOT NULL DEFAULT 'Admin';
ALTER TABLE public.roster_change_logs ADD COLUMN IF NOT EXISTS changed_by_role TEXT DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_roster_change_logs_created_at
    ON public.roster_change_logs (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_roster_change_logs_action_type
    ON public.roster_change_logs (action_type);

CREATE INDEX IF NOT EXISTS idx_roster_change_logs_target_nrp
    ON public.roster_change_logs (target_nrp);

ALTER TABLE public.roster_change_logs DISABLE ROW LEVEL SECURITY;
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL PRIVILEGES ON TABLE public.roster_change_logs TO anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';
