-- ==============================================================================
-- OPTIMASI WAL REALTIME & KEAMANAN AUTENTIKASI RPC (HASIL AUDIT MENDALAM)
-- Versi       : v1.0.0
-- Deskripsi   : Skrip idempoten (aman dijalankan ulang) di Supabase SQL Editor.
--               1. Mengeluarkan 5 tabel non-kritis dari publikasi WAL supabase_realtime
--                  (karena aplikasi v248+ sudah memakai Broadcast murni untuk 5 tabel ini).
--                  Tabel inti Schedule (jobs_lt/wt, job_history_lt/wt) & Air Cleaner
--                  (air_cleaner_monitoring, air_cleaner_replacements) TETAP realtime penuh!
--               2. Menambahkan 3 fungsi RPC SECURITY DEFINER agar frontend tidak lagi
--                  menarik kolom password ke browser / localStorage:
--                  - public.verify_user_login(p_nrp, p_password)
--                  - public.change_user_password(p_nrp, p_old_password, p_new_password)
--                  - public.reset_user_password_by_nrp(p_nrp, p_new_password)
-- Cara Pakai  : Supabase Dashboard > SQL Editor > New Query > Paste > Run
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. HAPUS 5 TABEL BROADCAST-ONLY DARI PUBLIKASI WAL SUPABASE REALTIME
--    (Mengurangi Log Ingestion & beban Postgres WAL tanpa memutus realtime UI)
-- ------------------------------------------------------------------------------
DO $$
DECLARE
    tbl TEXT;
    drop_tables TEXT[] := ARRAY[
        'inspeksi_schedules',
        'inspeksi_history',
        'inspeksi_pica',
        'washing_checklists',
        'schedule_info_notes'
    ];
BEGIN
    FOREACH tbl IN ARRAY drop_tables LOOP
        IF EXISTS (
            SELECT 1
            FROM pg_tables
            WHERE schemaname = 'public' AND tablename = tbl
        ) THEN
            BEGIN
                EXECUTE format('ALTER PUBLICATION supabase_realtime DROP TABLE public.%I;', tbl);
            EXCEPTION
                WHEN undefined_object THEN NULL;
                WHEN OTHERS THEN NULL;
            END;

            BEGIN
                EXECUTE format('ALTER TABLE public.%I REPLICA IDENTITY DEFAULT;', tbl);
            EXCEPTION
                WHEN OTHERS THEN NULL;
            END;
        END IF;
    END LOOP;
END $$;

-- ------------------------------------------------------------------------------
-- 2. RPC LOGIN AMAN (TIDAK MENGEMBALIKAN KOLOM PASSWORD KE CLIENT)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.verify_user_login(
    p_nrp TEXT,
    p_password TEXT
)
RETURNS TABLE (
    id TEXT,
    nrp TEXT,
    nama TEXT,
    role TEXT,
    jabatan TEXT,
    status_aktif BOOLEAN
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT
        u.id::TEXT,
        u.nrp::TEXT,
        u.nama::TEXT,
        u.role::TEXT,
        COALESCE(u.jabatan, 'Staff Operasional')::TEXT,
        COALESCE(u.status_aktif, TRUE)
    FROM public.users u
    WHERE LOWER(TRIM(u.nrp)) = LOWER(TRIM(COALESCE(p_nrp, '')))
      AND COALESCE(u.status_aktif, TRUE) = TRUE
      AND (
          u.password = COALESCE(p_password, '')
          OR LOWER(u.password) = LOWER(COALESCE(p_password, ''))
      )
    LIMIT 1;
$$;

-- ------------------------------------------------------------------------------
-- 3. RPC UBAH KATA SANDI (VERIFIKASI PASSWORD LAMA DI SERVER)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.change_user_password(
    p_nrp TEXT,
    p_old_password TEXT,
    p_new_password TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_updated INTEGER;
BEGIN
    IF LENGTH(TRIM(COALESCE(p_new_password, ''))) < 4 THEN
        RETURN jsonb_build_object('ok', FALSE, 'message', 'Kata sandi baru minimal 4 karakter!');
    END IF;

    UPDATE public.users u
    SET password = p_new_password
    WHERE LOWER(TRIM(u.nrp)) = LOWER(TRIM(COALESCE(p_nrp, '')))
      AND (
          u.password = COALESCE(p_old_password, '')
          OR LOWER(u.password) = LOWER(COALESCE(p_old_password, ''))
      );

    GET DIAGNOSTICS v_updated = ROW_COUNT;
    IF v_updated > 0 THEN
        RETURN jsonb_build_object('ok', TRUE, 'message', 'Kata sandi berhasil diperbarui.');
    END IF;

    RETURN jsonb_build_object('ok', FALSE, 'message', 'Kata sandi saat ini salah atau akun tidak ditemukan.');
END;
$$;

-- ------------------------------------------------------------------------------
-- 4. RPC RESET KATA SANDI BERDASARKAN NRP (UNTUK FORM LUPA PASSWORD)
--    DIPERKETAT: Akun Admin & Planner diblokir dari reset publik!
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.reset_user_password_by_nrp(
    p_nrp TEXT,
    p_new_password TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_role TEXT;
    v_updated INTEGER;
BEGIN
    IF LENGTH(TRIM(COALESCE(p_new_password, ''))) < 4 THEN
        RETURN jsonb_build_object('ok', FALSE, 'message', 'Password baru minimal 4 karakter!');
    END IF;

    SELECT LOWER(TRIM(COALESCE(u.role, '')))
    INTO v_role
    FROM public.users u
    WHERE LOWER(TRIM(u.nrp)) = LOWER(TRIM(COALESCE(p_nrp, '')))
      AND COALESCE(u.status_aktif, TRUE) = TRUE
    LIMIT 1;

    IF v_role IS NULL THEN
        RETURN jsonb_build_object('ok', FALSE, 'message', 'NRP tidak ditemukan atau akun tidak aktif.');
    END IF;

    IF v_role IN ('admin', 'planner') THEN
        RETURN jsonb_build_object('ok', FALSE, 'message', 'Reset password akun Admin/Planner hanya dapat dilakukan oleh Administrator.');
    END IF;

    UPDATE public.users u
    SET password = p_new_password
    WHERE LOWER(TRIM(u.nrp)) = LOWER(TRIM(COALESCE(p_nrp, '')))
      AND COALESCE(u.status_aktif, TRUE) = TRUE;

    GET DIAGNOSTICS v_updated = ROW_COUNT;
    IF v_updated > 0 THEN
        RETURN jsonb_build_object('ok', TRUE, 'message', 'Password berhasil direset.');
    END IF;

    RETURN jsonb_build_object('ok', FALSE, 'message', 'NRP tidak ditemukan atau akun tidak aktif.');
END;
$$;

-- ------------------------------------------------------------------------------
-- 5. TUTUP AKSES BACA KOLOM public.users.password DARI anon & authenticated
--    (Frontend sudah memakai SUPABASE_USER_COLS tanpa kolom password & RPC login!)
-- ------------------------------------------------------------------------------
REVOKE SELECT ON public.users FROM anon, authenticated;
GRANT SELECT (id, nrp, nama, role, jabatan, no_wa, status_aktif, created_at, updated_at)
    ON public.users TO anon, authenticated;

-- ------------------------------------------------------------------------------
-- 6. RPC DELTA SYNC TUNGGAL (4 HTTP GET -> 1 HTTP REQUEST, HEMAT 75% LOG)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_delta_sync(
    p_since_job TIMESTAMPTZ,
    p_since_hist TIMESTAMPTZ,
    p_scope TEXT DEFAULT 'all'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_scope TEXT := LOWER(TRIM(COALESCE(p_scope, 'all')));
    v_jobs_lt JSONB := '[]'::JSONB;
    v_jobs_wt JSONB := '[]'::JSONB;
    v_hist_lt JSONB := '[]'::JSONB;
    v_hist_wt JSONB := '[]'::JSONB;
BEGIN
    IF v_scope <> 'wt' THEN
        SELECT COALESCE(jsonb_agg(t), '[]'::JSONB) INTO v_jobs_lt
        FROM (
            SELECT id, job_type, cat, tanggal, shift, washing_round, cluster, waktu_rencana,
                   type_unit, no_lambung, lokasi, armada_unit, opt_name, mp1, mp2,
                   jam_start, jam_end, durasi, hm_start, hm_end, hm_stop, hm_ready,
                   status, is_pending, keterangan, service_notes, bd_notes,
                   non_ach_category, non_ach_reason, ada_operator, unit_turun, unit_swing,
                   kondisi, carry_count, original_date, pemesan, created_by, created_at, updated_at
            FROM public.jobs_lt
            WHERE updated_at >= p_since_job
            ORDER BY updated_at ASC
            LIMIT 300
        ) t;

        SELECT COALESCE(jsonb_agg(t), '[]'::JSONB) INTO v_hist_lt
        FROM (
            SELECT id, no_lambung, type_unit, cat, job_type, tanggal_rencana, shift_rencana,
                   waktu_rencana, cluster, lokasi, armada_unit, opt_name, mp1, mp2,
                   tanggal_eksekusi, jam_start, jam_end, durasi, hm_start, hm_end, hm_stop, hm_ready,
                   status_final, keterangan, non_ach_category, non_ach_reason, created_at
            FROM public.job_history_lt
            WHERE created_at >= p_since_hist
            ORDER BY created_at DESC
            LIMIT 300
        ) t;
    END IF;

    IF v_scope <> 'lt' THEN
        SELECT COALESCE(jsonb_agg(t), '[]'::JSONB) INTO v_jobs_wt
        FROM (
            SELECT id, job_type, cat, tanggal, shift, washing_round, cluster, waktu_rencana,
                   type_unit, no_lambung, lokasi, armada_unit, opt_name, mp1, mp2,
                   jam_start, jam_end, durasi, hm_start, hm_end, hm_stop, hm_ready,
                   status, is_pending, keterangan, service_notes, bd_notes,
                   non_ach_category, non_ach_reason, ada_operator, unit_turun, unit_swing,
                   kondisi, carry_count, original_date, pemesan, created_by, created_at, updated_at
            FROM public.jobs_wt
            WHERE updated_at >= p_since_job
            ORDER BY updated_at ASC
            LIMIT 300
        ) t;

        SELECT COALESCE(jsonb_agg(t), '[]'::JSONB) INTO v_hist_wt
        FROM (
            SELECT id, no_lambung, type_unit, cat, job_type, washing_round, tanggal_rencana, shift_rencana,
                   waktu_rencana, cluster, lokasi, armada_unit, opt_name, mp1, mp2,
                   ada_operator, unit_turun, unit_swing, tanggal_eksekusi, jam_start, jam_end,
                   durasi, hm_start, hm_end, hm_stop, hm_ready,
                   status_final, keterangan, non_ach_category, non_ach_reason, created_at
            FROM public.job_history_wt
            WHERE created_at >= p_since_hist
            ORDER BY created_at DESC
            LIMIT 300
        ) t;
    END IF;

    RETURN jsonb_build_object(
        'jobs_lt', v_jobs_lt,
        'jobs_wt', v_jobs_wt,
        'job_history_lt', v_hist_lt,
        'job_history_wt', v_hist_wt
    );
END;
$$;

-- Berikan izin eksekusi ke role anon & authenticated
GRANT EXECUTE ON FUNCTION public.verify_user_login(TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.change_user_password(TEXT, TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reset_user_password_by_nrp(TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_delta_sync(TIMESTAMPTZ, TIMESTAMPTZ, TEXT) TO anon, authenticated;
