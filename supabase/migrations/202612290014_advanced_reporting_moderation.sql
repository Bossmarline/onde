-- ============================================================================
-- Migration 014: Advanced User Reporting & Moderation System
-- ============================================================================
-- Idempotent, least-privilege, zero elevated client keys.
-- Preserves all existing reports, profiles, and moderation logs.
-- Requires manual admin approval for every moderation action (zero auto-bans).
-- ============================================================================

-- 1. Extend public.reports with immutable Report ID, richer metadata & lifecycle
ALTER TABLE public.reports
  ADD COLUMN IF NOT EXISTS report_code text,
  ADD COLUMN IF NOT EXISTS reported_user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS reason_category text NOT NULL DEFAULT 'other',
  ADD COLUMN IF NOT EXISTS assigned_to uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS resolution_reason text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS public_explanation text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS moderation_action text NULL,
  ADD COLUMN IF NOT EXISTS action_duration_days integer NULL,
  ADD COLUMN IF NOT EXISTS policy_violated text NULL,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS closed_at timestamptz NULL,
  ADD COLUMN IF NOT EXISTS closed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL;

-- Backfill report_code for any pre-existing rows before setting NOT NULL / UNIQUE
UPDATE public.reports
SET report_code = 'CS-RPT-' || to_char(created_at, 'YYYYMMDD') || '-' || upper(substring(replace(id::text, '-', '') from 1 for 6))
WHERE report_code IS NULL OR btrim(report_code) = '';

-- Backfill reason_category from legacy category column if present
UPDATE public.reports
SET reason_category = CASE
  WHEN category IN ('spam', 'harassment', 'copyright', 'impersonation', 'other') THEN category
  WHEN category = 'fake_info' THEN 'misinformation'
  ELSE 'other'
END
WHERE reason_category = 'other' AND category IS NOT NULL AND category <> 'other';

-- Ensure report_code is NOT NULL and UNIQUE
ALTER TABLE public.reports
  ALTER COLUMN report_code SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS reports_report_code_unique_idx
  ON public.reports (report_code);

CREATE INDEX IF NOT EXISTS reports_reported_user_idx
  ON public.reports (reported_user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS reports_reporter_created_idx
  ON public.reports (reporter_id, created_at DESC);

CREATE INDEX IF NOT EXISTS reports_status_created_idx
  ON public.reports (status, created_at DESC);

CREATE INDEX IF NOT EXISTS reports_assigned_to_idx
  ON public.reports (assigned_to)
  WHERE assigned_to IS NOT NULL;

-- Update default status to 'submitted' while keeping legacy statuses compatible
ALTER TABLE public.reports
  ALTER COLUMN status SET DEFAULT 'submitted';

ALTER TABLE public.reports DROP CONSTRAINT IF EXISTS reports_status_check;
ALTER TABLE public.reports
  ADD CONSTRAINT reports_status_check
  CHECK (status IN (
    'submitted',
    'open',
    'reviewing',
    'under_review',
    'action_taken',
    'no_violation',
    'resolved',
    'dismissed',
    'closed'
  ));

-- Expand categories to all 12 predefined reporting reasons
ALTER TABLE public.reports DROP CONSTRAINT IF EXISTS reports_category_check;
ALTER TABLE public.reports
  ADD CONSTRAINT reports_category_check
  CHECK (category IN (
    'spam',
    'harassment',
    'hate_speech',
    'abusive_language',
    'impersonation',
    'scam_fraud',
    'misinformation',
    'fake_info',
    'copyright',
    'threats',
    'inappropriate_profile',
    'unwanted_messages',
    'other'
  ));

ALTER TABLE public.reports DROP CONSTRAINT IF EXISTS reports_reason_category_check;
ALTER TABLE public.reports
  ADD CONSTRAINT reports_reason_category_check
  CHECK (reason_category IN (
    'spam',
    'harassment',
    'hate_speech',
    'abusive_language',
    'impersonation',
    'scam_fraud',
    'misinformation',
    'copyright',
    'threats',
    'inappropriate_profile',
    'unwanted_messages',
    'other'
  ));

ALTER TABLE public.reports DROP CONSTRAINT IF EXISTS reports_moderation_action_check;
ALTER TABLE public.reports
  ADD CONSTRAINT reports_moderation_action_check
  CHECK (
    moderation_action IS NULL OR moderation_action IN (
      'warning',
      'remove_content',
      'temp_restrict',
      'temp_suspend',
      'perm_suspend',
      'block_messaging',
      'restrict_posting',
      'no_action',
      'dismiss'
    )
  );

-- Refresh duplicate open report unique index to cover new active statuses
DROP INDEX IF EXISTS public.reports_unique_open_per_reporter_idx;
CREATE UNIQUE INDEX IF NOT EXISTS reports_unique_active_per_reporter_idx
  ON public.reports (reporter_id, target_type, target_id)
  WHERE status IN ('submitted', 'open', 'reviewing', 'under_review') AND reporter_id IS NOT NULL;

-- 2. Private Internal Admin Notes (NEVER readable by reporters or reported users)
CREATE TABLE IF NOT EXISTS public.report_internal_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id uuid NOT NULL REFERENCES public.reports(id) ON DELETE CASCADE,
  author_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  note text NOT NULL CHECK (char_length(trim(note)) BETWEEN 1 AND 2000),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS report_internal_notes_report_idx
  ON public.report_internal_notes (report_id, created_at DESC);

ALTER TABLE public.report_internal_notes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS report_internal_notes_owner_all ON public.report_internal_notes;
CREATE POLICY report_internal_notes_owner_all
  ON public.report_internal_notes FOR ALL TO authenticated
  USING (public.is_owner_super_admin())
  WITH CHECK (public.is_owner_super_admin());

-- 3. Report Moderation History (append-only timeline)
CREATE TABLE IF NOT EXISTS public.report_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id uuid NOT NULL REFERENCES public.reports(id) ON DELETE CASCADE,
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  action text NOT NULL,
  previous_status text NULL,
  new_status text NULL,
  reason text NOT NULL DEFAULT '',
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS report_history_report_idx
  ON public.report_history (report_id, created_at DESC);

ALTER TABLE public.report_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS report_history_owner_select ON public.report_history;
CREATE POLICY report_history_owner_select
  ON public.report_history FOR SELECT TO authenticated
  USING (public.is_owner_super_admin());

DROP POLICY IF EXISTS report_history_owner_insert ON public.report_history;
CREATE POLICY report_history_owner_insert
  ON public.report_history FOR INSERT TO authenticated
  WITH CHECK (public.is_owner_super_admin());

-- 4. Email Delivery Logs (dedupe_key prevents duplicate notifications)
CREATE TABLE IF NOT EXISTS public.report_email_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id uuid NOT NULL REFERENCES public.reports(id) ON DELETE CASCADE,
  recipient_user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  recipient_email_masked text NOT NULL DEFAULT '',
  event_type text NOT NULL CHECK (event_type IN (
    'reporter_confirmation',
    'reporter_status_update',
    'reported_user_decision'
  )),
  dedupe_key text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'sent', 'failed', 'skipped')),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  last_error text NULL,
  provider_message_id text NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  sent_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS report_email_logs_report_idx
  ON public.report_email_logs (report_id, created_at DESC);

CREATE INDEX IF NOT EXISTS report_email_logs_status_idx
  ON public.report_email_logs (status, created_at DESC);

ALTER TABLE public.report_email_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS report_email_logs_owner_all ON public.report_email_logs;
CREATE POLICY report_email_logs_owner_all
  ON public.report_email_logs FOR ALL TO authenticated
  USING (public.is_owner_super_admin())
  WITH CHECK (public.is_owner_super_admin());

-- 5. Strict Helper: Resolve Target Owner User ID (never leaks private DMs)
CREATE OR REPLACE FUNCTION public.resolve_report_target_owner(
  p_target_type text,
  p_target_id uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_owner uuid;
BEGIN
  IF p_target_type = 'profile' THEN
    SELECT id INTO v_owner FROM public.profiles WHERE id = p_target_id;
  ELSIF p_target_type = 'problem' THEN
    SELECT author_id INTO v_owner FROM public.problems WHERE id = p_target_id;
  ELSIF p_target_type = 'solution' THEN
    SELECT author_id INTO v_owner FROM public.solutions WHERE id = p_target_id;
  ELSIF p_target_type = 'comment' THEN
    SELECT author_id INTO v_owner FROM public.comments WHERE id = p_target_id;
  ELSIF p_target_type = 'community' THEN
    SELECT created_by INTO v_owner FROM public.communities WHERE id = p_target_id;
  END IF;
  RETURN v_owner;
END;
$$;

REVOKE ALL ON FUNCTION public.resolve_report_target_owner(text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.resolve_report_target_owner(text, uuid) TO authenticated;

-- Helper: Mask email for admin logs without leaking full address unnecessarily
CREATE OR REPLACE FUNCTION public.mask_email_address(p_email text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_parts text[];
  v_local text;
  v_domain text;
BEGIN
  IF p_email IS NULL OR position('@' IN p_email) = 0 THEN
    RETURN '';
  END IF;
  v_parts := string_to_array(p_email, '@');
  v_local := v_parts[1];
  v_domain := v_parts[2];
  IF char_length(v_local) <= 2 THEN
    RETURN substring(v_local from 1 for 1) || '***@' || v_domain;
  END IF;
  RETURN substring(v_local from 1 for 2) || repeat('*', least(char_length(v_local) - 2, 5)) || '@' || v_domain;
END;
$$;

-- Helper: Generate unique Report ID (CS-RPT-YYYYMMDD-XXXXXX)
CREATE OR REPLACE FUNCTION public.generate_unique_report_code()
RETURNS text
LANGUAGE plpgsql
AS $$
DECLARE
  v_code text;
  v_try integer := 0;
BEGIN
  LOOP
    v_try := v_try + 1;
    v_code := 'CS-RPT-' || to_char(now() AT TIME ZONE 'UTC', 'YYYYMMDD') || '-' ||
              upper(substring(md5(gen_random_uuid()::text || clock_timestamp()::text || v_try::text) from 1 for 6));
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.reports WHERE report_code = v_code);
  END LOOP;
  RETURN v_code;
END;
$$;

-- 6. Triggers: Abuse Prevention, Rate Limit, Self-Report Block & Immutability
CREATE OR REPLACE FUNCTION public.enforce_report_insert_rules()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_hour_count integer;
  v_day_count integer;
  v_owner uuid;
BEGIN
  -- Always generate immutable report_code server-side
  IF NEW.report_code IS NULL OR btrim(NEW.report_code) = '' THEN
    NEW.report_code := public.generate_unique_report_code();
  END IF;

  -- Force initial status and clear privileged fields on user insert
  IF NOT public.is_owner_super_admin() THEN
    NEW.status := 'submitted';
    NEW.assigned_to := NULL;
    NEW.moderator_notes := NULL;
    NEW.reviewed_by := NULL;
    NEW.reviewed_at := NULL;
    NEW.resolved_by := NULL;
    NEW.resolved_at := NULL;
    NEW.resolution_note := '';
    NEW.resolution_reason := '';
    NEW.public_explanation := '';
    NEW.moderation_action := NULL;
    NEW.action_duration_days := NULL;
    NEW.policy_violated := NULL;
    NEW.closed_at := NULL;
    NEW.closed_by := NULL;
  END IF;

  -- Resolve target owner if not already populated
  v_owner := public.resolve_report_target_owner(NEW.target_type, NEW.target_id);
  IF NEW.reported_user_id IS NULL THEN
    NEW.reported_user_id := v_owner;
  END IF;

  -- Prevent users from reporting themselves
  IF v_uid IS NOT NULL AND (
    (NEW.target_type = 'profile' AND NEW.target_id = v_uid) OR
    (NEW.reported_user_id IS NOT NULL AND NEW.reported_user_id = v_uid)
  ) THEN
    RAISE EXCEPTION 'You cannot report yourself or your own content.' USING ERRCODE = '22023';
  END IF;

  -- Abuse prevention: rate limit per reporter (exempt owner testing)
  IF v_uid IS NOT NULL AND NOT public.is_owner_super_admin() THEN
    SELECT count(*) INTO v_hour_count
    FROM public.reports
    WHERE reporter_id = v_uid AND created_at > now() - interval '1 hour';

    IF v_hour_count >= 10 THEN
      RAISE EXCEPTION 'Report limit reached (10 per hour). Please wait before submitting another report.' USING ERRCODE = '54000';
    END IF;

    SELECT count(*) INTO v_day_count
    FROM public.reports
    WHERE reporter_id = v_uid AND created_at > now() - interval '24 hours';

    IF v_day_count >= 25 THEN
      RAISE EXCEPTION 'Daily report limit reached (25 per 24 hours). Please try again later.' USING ERRCODE = '54000';
    END IF;
  END IF;

  -- Keep legacy category synced with reason_category
  IF NEW.reason_category IS NOT NULL THEN
    NEW.category := NEW.reason_category;
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_report_insert_rules ON public.reports;
CREATE TRIGGER trg_enforce_report_insert_rules
  BEFORE INSERT ON public.reports
  FOR EACH ROW EXECUTE FUNCTION public.enforce_report_insert_rules();

CREATE OR REPLACE FUNCTION public.protect_report_immutability()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id THEN
    RAISE EXCEPTION 'Report ID is immutable.' USING ERRCODE = '42501';
  END IF;
  IF NEW.report_code IS DISTINCT FROM OLD.report_code THEN
    RAISE EXCEPTION 'Report code is immutable.' USING ERRCODE = '42501';
  END IF;
  IF NEW.reporter_id IS DISTINCT FROM OLD.reporter_id THEN
    RAISE EXCEPTION 'Reporter ID is immutable.' USING ERRCODE = '42501';
  END IF;
  IF NEW.target_type IS DISTINCT FROM OLD.target_type OR NEW.target_id IS DISTINCT FROM OLD.target_id THEN
    RAISE EXCEPTION 'Report target is immutable.' USING ERRCODE = '42501';
  END IF;
  IF NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Report creation timestamp is immutable.' USING ERRCODE = '42501';
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_report_immutability ON public.reports;
CREATE TRIGGER trg_protect_report_immutability
  BEFORE UPDATE ON public.reports
  FOR EACH ROW EXECUTE FUNCTION public.protect_report_immutability();

-- 7. Tighten RLS on public.reports (reporters see ONLY their own; owner sees all)
DROP POLICY IF EXISTS reports_select_own_or_admin ON public.reports;
DROP POLICY IF EXISTS reports_select_own_or_mod ON public.reports;
CREATE POLICY reports_select_own_or_owner
  ON public.reports FOR SELECT TO authenticated
  USING (reporter_id = auth.uid() OR public.is_owner_super_admin());

DROP POLICY IF EXISTS reports_insert_authenticated ON public.reports;
CREATE POLICY reports_insert_authenticated
  ON public.reports FOR INSERT TO authenticated
  WITH CHECK (reporter_id = auth.uid());

DROP POLICY IF EXISTS reports_update_mod ON public.reports;
DROP POLICY IF EXISTS reports_update_owner ON public.reports;
CREATE POLICY reports_update_owner
  ON public.reports FOR UPDATE TO authenticated
  USING (public.is_owner_super_admin())
  WITH CHECK (public.is_owner_super_admin());

-- 8. RPC: Submit Report (atomic insert + history + reporter notification + queued email)
CREATE OR REPLACE FUNCTION public.submit_user_report(
  p_target_type text,
  p_target_id uuid,
  p_reason_category text,
  p_reason_label text,
  p_details text DEFAULT ''
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_report public.reports%ROWTYPE;
  v_reported_username text := '';
  v_reporter_email text := '';
  v_clean_details text := left(btrim(coalesce(p_details, '')), 1500);
  v_clean_reason text := left(btrim(coalesce(p_reason_label, '')), 160);
  v_email_log_id uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required to submit a report.' USING ERRCODE = '42501';
  END IF;

  IF p_target_type NOT IN ('problem', 'solution', 'comment', 'community', 'profile') THEN
    RAISE EXCEPTION 'Invalid report target type.' USING ERRCODE = '22023';
  END IF;

  IF p_reason_category NOT IN (
    'spam', 'harassment', 'hate_speech', 'abusive_language', 'impersonation',
    'scam_fraud', 'misinformation', 'copyright', 'threats',
    'inappropriate_profile', 'unwanted_messages', 'other'
  ) THEN
    RAISE EXCEPTION 'Invalid reporting reason.' USING ERRCODE = '22023';
  END IF;

  IF char_length(v_clean_reason) < 3 THEN
    v_clean_reason := replace(initcap(p_reason_category), '_', ' ');
  END IF;

  INSERT INTO public.reports (
    reporter_id,
    target_type,
    target_id,
    reason_category,
    category,
    reason,
    details,
    status
  )
  VALUES (
    v_uid,
    p_target_type,
    p_target_id,
    p_reason_category,
    p_reason_category,
    v_clean_reason,
    v_clean_details,
    'submitted'
  )
  RETURNING * INTO v_report;

  IF v_report.reported_user_id IS NOT NULL THEN
    SELECT username INTO v_reported_username
    FROM public.profiles
    WHERE id = v_report.reported_user_id;
  END IF;

  SELECT email INTO v_reporter_email
  FROM auth.users
  WHERE id = v_uid;

  INSERT INTO public.report_history (
    report_id, actor_id, action, previous_status, new_status, reason, metadata
  )
  VALUES (
    v_report.id,
    v_uid,
    'report_submitted',
    NULL,
    'submitted',
    v_clean_reason,
    jsonb_build_object('target_type', p_target_type, 'reason_category', p_reason_category)
  );

  -- In-app confirmation notification to reporter
  INSERT INTO public.notifications (recipient_id, actor_id, type, entity_type, entity_id, title, message)
  VALUES (
    v_uid,
    NULL,
    'report_update',
    'report',
    v_report.id,
    'Report Received (' || v_report.report_code || ')',
    'Thank you for helping keep CrowdSolve safe. Our moderation team will review your report.'
  );

  -- Queue deduped reporter confirmation email (sent by Edge Function)
  INSERT INTO public.report_email_logs (
    report_id,
    recipient_user_id,
    recipient_email_masked,
    event_type,
    dedupe_key,
    status,
    payload
  )
  VALUES (
    v_report.id,
    v_uid,
    public.mask_email_address(v_reporter_email),
    'reporter_confirmation',
    'reporter_confirmation:' || v_report.id::text,
    'queued',
    jsonb_build_object(
      'report_code', v_report.report_code,
      'reported_username', coalesce(v_reported_username, ''),
      'reason', v_report.reason,
      'details', v_clean_details,
      'submitted_at', v_report.created_at
    )
  )
  ON CONFLICT (dedupe_key) DO NOTHING
  RETURNING id INTO v_email_log_id;

  RETURN jsonb_build_object(
    'id', v_report.id,
    'report_code', v_report.report_code,
    'status', v_report.status,
    'reason', v_report.reason,
    'reason_category', v_report.reason_category,
    'reported_username', coalesce(v_reported_username, ''),
    'created_at', v_report.created_at,
    'email_log_id', v_email_log_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.submit_user_report(text, uuid, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_user_report(text, uuid, text, text, text) TO authenticated;

-- 9. RPC: Reporter Tracking List (strictly caller-owned; NEVER leaks internal notes)
CREATE OR REPLACE FUNCTION public.get_my_reports(
  p_search text DEFAULT NULL
)
RETURNS TABLE (
  id uuid,
  report_code text,
  target_type text,
  target_id uuid,
  reported_username text,
  reason_category text,
  reason text,
  details text,
  status text,
  public_explanation text,
  action_taken boolean,
  created_at timestamptz,
  updated_at timestamptz,
  resolved_at timestamptz,
  closed_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_q text := nullif(btrim(coalesce(p_search, '')), '');
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    r.id,
    r.report_code,
    r.target_type,
    r.target_id,
    coalesce(p.username, '') AS reported_username,
    r.reason_category,
    r.reason,
    coalesce(r.details, '') AS details,
    r.status,
    coalesce(r.public_explanation, '') AS public_explanation,
    (r.moderation_action IS NOT NULL AND r.moderation_action NOT IN ('no_action', 'dismiss')) AS action_taken,
    r.created_at,
    r.updated_at,
    r.resolved_at,
    r.closed_at
  FROM public.reports r
  LEFT JOIN public.profiles p ON p.id = r.reported_user_id
  WHERE r.reporter_id = v_uid
    AND (
      v_q IS NULL
      OR r.report_code ILIKE '%' || v_q || '%'
      OR r.reason ILIKE '%' || v_q || '%'
      OR coalesce(p.username, '') ILIKE '%' || v_q || '%'
    )
  ORDER BY r.created_at DESC
  LIMIT 100;
END;
$$;

REVOKE ALL ON FUNCTION public.get_my_reports(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_my_reports(text) TO authenticated;

-- 10. Admin RPC: Filtered & Searchable Reports Queue
CREATE OR REPLACE FUNCTION public.admin_list_reports_v2(
  p_status text DEFAULT NULL,
  p_reason_category text DEFAULT NULL,
  p_search text DEFAULT NULL,
  p_date_from timestamptz DEFAULT NULL,
  p_date_to timestamptz DEFAULT NULL,
  p_limit integer DEFAULT 100,
  p_offset integer DEFAULT 0
)
RETURNS TABLE (
  id uuid,
  report_code text,
  target_type text,
  target_id uuid,
  reason_category text,
  reason text,
  details text,
  status text,
  moderation_action text,
  action_duration_days integer,
  policy_violated text,
  resolution_reason text,
  public_explanation text,
  moderator_notes text,
  reporter_id uuid,
  reporter_username text,
  reporter_email text,
  reported_user_id uuid,
  reported_username text,
  reported_display_name text,
  reported_email text,
  reported_account_status text,
  assigned_to uuid,
  assigned_username text,
  prior_reports_count bigint,
  created_at timestamptz,
  updated_at timestamptz,
  resolved_at timestamptz,
  closed_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_q text := nullif(btrim(coalesce(p_search, '')), '');
  v_status text := nullif(btrim(coalesce(p_status, '')), '');
  v_cat text := nullif(btrim(coalesce(p_reason_category, '')), '');
BEGIN
  IF NOT public.is_owner_super_admin() THEN
    RAISE EXCEPTION 'Owner super administrator access required.' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    r.id,
    r.report_code,
    r.target_type,
    r.target_id,
    r.reason_category,
    r.reason,
    coalesce(r.details, '') AS details,
    r.status,
    r.moderation_action,
    r.action_duration_days,
    r.policy_violated,
    coalesce(r.resolution_reason, '') AS resolution_reason,
    coalesce(r.public_explanation, '') AS public_explanation,
    r.moderator_notes,
    r.reporter_id,
    coalesce(rp.username, 'deleted_user') AS reporter_username,
    coalesce(ru.email, '')::text AS reporter_email,
    r.reported_user_id,
    coalesce(tp.username, '') AS reported_username,
    coalesce(tp.display_name, '') AS reported_display_name,
    coalesce(tu.email, '')::text AS reported_email,
    coalesce(tp.account_status, '') AS reported_account_status,
    r.assigned_to,
    coalesce(ap.username, '') AS assigned_username,
    (
      SELECT count(*)
      FROM public.reports r2
      WHERE r2.reported_user_id = r.reported_user_id
        AND r.reported_user_id IS NOT NULL
        AND r2.id <> r.id
    ) AS prior_reports_count,
    r.created_at,
    r.updated_at,
    r.resolved_at,
    r.closed_at
  FROM public.reports r
  LEFT JOIN public.profiles rp ON rp.id = r.reporter_id
  LEFT JOIN auth.users ru ON ru.id = r.reporter_id
  LEFT JOIN public.profiles tp ON tp.id = r.reported_user_id
  LEFT JOIN auth.users tu ON tu.id = r.reported_user_id
  LEFT JOIN public.profiles ap ON ap.id = r.assigned_to
  WHERE (
    v_status IS NULL OR v_status = 'all'
    OR r.status = v_status
    OR (v_status = 'submitted' AND r.status IN ('submitted', 'open'))
    OR (v_status = 'under_review' AND r.status IN ('under_review', 'reviewing'))
    OR (v_status = 'action_taken' AND r.status IN ('action_taken', 'resolved'))
  )
    AND (v_cat IS NULL OR v_cat = 'all' OR r.reason_category = v_cat)
    AND (p_date_from IS NULL OR r.created_at >= p_date_from)
    AND (p_date_to IS NULL OR r.created_at <= p_date_to)
    AND (
      v_q IS NULL
      OR r.report_code ILIKE '%' || v_q || '%'
      OR coalesce(rp.username, '') ILIKE '%' || v_q || '%'
      OR coalesce(tp.username, '') ILIKE '%' || v_q || '%'
      OR coalesce(ru.email, '') ILIKE '%' || v_q || '%'
      OR coalesce(tu.email, '') ILIKE '%' || v_q || '%'
      OR r.reason ILIKE '%' || v_q || '%'
    )
  ORDER BY r.created_at DESC
  LIMIT least(greatest(coalesce(p_limit, 100), 1), 200)
  OFFSET greatest(coalesce(p_offset, 0), 0);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_list_reports_v2(text, text, text, timestamptz, timestamptz, integer, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_list_reports_v2(text, text, text, timestamptz, timestamptz, integer, integer) TO authenticated;

-- 11. Admin RPC: Full Report Detail Dossier (excludes private DM plaintext)
CREATE OR REPLACE FUNCTION public.admin_get_report_detail(
  p_report_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_report public.reports%ROWTYPE;
  v_target_preview jsonb := '{}'::jsonb;
  v_reporter jsonb := '{}'::jsonb;
  v_reported jsonb := '{}'::jsonb;
  v_prior_reports jsonb := '[]'::jsonb;
  v_notes jsonb := '[]'::jsonb;
  v_history jsonb := '[]'::jsonb;
  v_email_logs jsonb := '[]'::jsonb;
BEGIN
  IF NOT public.is_owner_super_admin() THEN
    RAISE EXCEPTION 'Owner super administrator access required.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_report FROM public.reports WHERE id = p_report_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Report not found.' USING ERRCODE = 'P0002';
  END IF;

  -- Target content preview (never queries public.messages!)
  IF v_report.target_type = 'problem' THEN
    SELECT jsonb_build_object(
      'title', p.title,
      'snippet', left(coalesce(p.content, ''), 500),
      'status', p.status,
      'deleted_at', p.deleted_at,
      'href', '/problem/' || p.id::text
    ) INTO v_target_preview
    FROM public.problems p WHERE p.id = v_report.target_id;
  ELSIF v_report.target_type = 'solution' THEN
    SELECT jsonb_build_object(
      'title', s.title,
      'snippet', left(coalesce(s.content, ''), 500),
      'deleted_at', s.deleted_at,
      'href', '/problem/' || s.problem_id::text
    ) INTO v_target_preview
    FROM public.solutions s WHERE s.id = v_report.target_id;
  ELSIF v_report.target_type = 'comment' THEN
    SELECT jsonb_build_object(
      'title', 'Comment',
      'snippet', left(coalesce(c.content, ''), 500),
      'deleted_at', c.deleted_at,
      'href', '/problem/' || c.problem_id::text
    ) INTO v_target_preview
    FROM public.comments c WHERE c.id = v_report.target_id;
  ELSIF v_report.target_type = 'profile' THEN
    SELECT jsonb_build_object(
      'title', pr.display_name || ' (@' || pr.username || ')',
      'snippet', left(coalesce(pr.bio, ''), 500),
      'account_status', pr.account_status,
      'href', '/profile/' || pr.username
    ) INTO v_target_preview
    FROM public.profiles pr WHERE pr.id = v_report.target_id;
  END IF;

  -- Reporter summary
  IF v_report.reporter_id IS NOT NULL THEN
    SELECT jsonb_build_object(
      'id', p.id,
      'username', p.username,
      'display_name', p.display_name,
      'email', coalesce(u.email, ''),
      'total_reports_filed', (SELECT count(*) FROM public.reports r0 WHERE r0.reporter_id = p.id)
    ) INTO v_reporter
    FROM public.profiles p
    LEFT JOIN auth.users u ON u.id = p.id
    WHERE p.id = v_report.reporter_id;
  END IF;

  -- Reported user summary
  IF v_report.reported_user_id IS NOT NULL THEN
    SELECT jsonb_build_object(
      'id', p.id,
      'username', p.username,
      'display_name', p.display_name,
      'avatar_url', p.avatar_url,
      'email', coalesce(u.email, ''),
      'account_status', p.account_status,
      'is_suspended', p.is_suspended,
      'can_post', p.can_post,
      'can_comment', p.can_comment,
      'can_message', p.can_message,
      'is_verified', p.is_verified,
      'reputation', p.reputation,
      'warnings_count', (SELECT count(*) FROM public.user_warnings w WHERE w.user_id = p.id),
      'total_reports_received', (SELECT count(*) FROM public.reports r0 WHERE r0.reported_user_id = p.id)
    ) INTO v_reported
    FROM public.profiles p
    LEFT JOIN auth.users u ON u.id = p.id
    WHERE p.id = v_report.reported_user_id;

    SELECT coalesce(jsonb_agg(row_to_json(pr_row)), '[]'::jsonb) INTO v_prior_reports
    FROM (
      SELECT id, report_code, target_type, reason_category, reason, status, moderation_action, created_at
      FROM public.reports
      WHERE reported_user_id = v_report.reported_user_id AND id <> v_report.id
      ORDER BY created_at DESC
      LIMIT 15
    ) pr_row;
  END IF;

  SELECT coalesce(jsonb_agg(row_to_json(n_row)), '[]'::jsonb) INTO v_notes
  FROM (
    SELECT n.id, n.note, n.created_at, coalesce(p.username, 'admin') AS author_username
    FROM public.report_internal_notes n
    LEFT JOIN public.profiles p ON p.id = n.author_id
    WHERE n.report_id = v_report.id
    ORDER BY n.created_at DESC
  ) n_row;

  SELECT coalesce(jsonb_agg(row_to_json(h_row)), '[]'::jsonb) INTO v_history
  FROM (
    SELECT h.id, h.action, h.previous_status, h.new_status, h.reason, h.metadata, h.created_at,
           coalesce(p.username, 'system') AS actor_username
    FROM public.report_history h
    LEFT JOIN public.profiles p ON p.id = h.actor_id
    WHERE h.report_id = v_report.id
    ORDER BY h.created_at DESC
  ) h_row;

  SELECT coalesce(jsonb_agg(row_to_json(e_row)), '[]'::jsonb) INTO v_email_logs
  FROM (
    SELECT id, event_type, recipient_email_masked, status, attempts, last_error, provider_message_id, sent_at, created_at
    FROM public.report_email_logs
    WHERE report_id = v_report.id
    ORDER BY created_at DESC
  ) e_row;

  RETURN jsonb_build_object(
    'report', to_jsonb(v_report),
    'target_preview', coalesce(v_target_preview, '{}'::jsonb),
    'reporter', coalesce(v_reporter, '{}'::jsonb),
    'reported_user', coalesce(v_reported, '{}'::jsonb),
    'prior_reports', v_prior_reports,
    'internal_notes', v_notes,
    'history', v_history,
    'email_logs', v_email_logs
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_get_report_detail(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_get_report_detail(uuid) TO authenticated;

-- 12. Admin RPCs: Internal Notes & Moderator Assignment
CREATE OR REPLACE FUNCTION public.admin_add_report_note(
  p_report_id uuid,
  p_note text
)
RETURNS public.report_internal_notes
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_clean text := left(btrim(coalesce(p_note, '')), 2000);
  v_row public.report_internal_notes%ROWTYPE;
BEGIN
  IF NOT public.is_owner_super_admin() THEN
    RAISE EXCEPTION 'Owner super administrator access required.' USING ERRCODE = '42501';
  END IF;
  IF char_length(v_clean) < 1 THEN
    RAISE EXCEPTION 'Note cannot be empty.' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.report_internal_notes (report_id, author_id, note)
  VALUES (p_report_id, v_uid, v_clean)
  RETURNING * INTO v_row;

  INSERT INTO public.report_history (report_id, actor_id, action, reason)
  VALUES (p_report_id, v_uid, 'internal_note_added', 'Private internal note added');

  RETURN v_row;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_add_report_note(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_add_report_note(uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_assign_report(
  p_report_id uuid,
  p_moderator_id uuid DEFAULT NULL
)
RETURNS public.reports
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_report public.reports%ROWTYPE;
  v_prev_status text;
BEGIN
  IF NOT public.is_owner_super_admin() THEN
    RAISE EXCEPTION 'Owner super administrator access required.' USING ERRCODE = '42501';
  END IF;

  SELECT status INTO v_prev_status FROM public.reports WHERE id = p_report_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Report not found.' USING ERRCODE = 'P0002';
  END IF;

  UPDATE public.reports
  SET assigned_to = p_moderator_id,
      status = CASE WHEN p_moderator_id IS NOT NULL AND status IN ('submitted', 'open') THEN 'under_review' ELSE status END,
      reviewed_by = v_uid,
      reviewed_at = now()
  WHERE id = p_report_id
  RETURNING * INTO v_report;

  INSERT INTO public.report_history (report_id, actor_id, action, previous_status, new_status, reason, metadata)
  VALUES (
    p_report_id,
    v_uid,
    CASE WHEN p_moderator_id IS NULL THEN 'report_unassigned' ELSE 'report_assigned' END,
    v_prev_status,
    v_report.status,
    CASE WHEN p_moderator_id IS NULL THEN 'Unassigned from moderator' ELSE 'Assigned for review' END,
    jsonb_build_object('assigned_to', p_moderator_id)
  );

  RETURN v_report;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_assign_report(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_assign_report(uuid, uuid) TO authenticated;

-- 13. Admin RPC: Manual Moderation Decision + Auto-Queue Emails (Zero Auto-Ban)
CREATE OR REPLACE FUNCTION public.admin_take_report_action(
  p_report_id uuid,
  p_action text,
  p_status text,
  p_reason text,
  p_duration_days integer DEFAULT NULL,
  p_policy_violated text DEFAULT NULL,
  p_public_explanation text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_report public.reports%ROWTYPE;
  v_prev_status text;
  v_clean_reason text := left(btrim(coalesce(p_reason, '')), 1000);
  v_clean_public text := left(btrim(coalesce(p_public_explanation, '')), 600);
  v_clean_policy text := nullif(left(btrim(coalesce(p_policy_violated, '')), 160), '');
  v_reporter_email text := '';
  v_reported_email text := '';
  v_reported_username text := '';
  v_reporter_log_id uuid := NULL;
  v_reported_log_id uuid := NULL;
  v_is_enforcement boolean := false;
BEGIN
  IF NOT public.is_owner_super_admin() THEN
    RAISE EXCEPTION 'Owner super administrator access required.' USING ERRCODE = '42501';
  END IF;

  IF char_length(v_clean_reason) < 3 THEN
    RAISE EXCEPTION 'A reason (at least 3 characters) is required for every moderation action.' USING ERRCODE = '22023';
  END IF;

  IF p_status NOT IN ('under_review', 'action_taken', 'no_violation', 'dismissed', 'closed') THEN
    RAISE EXCEPTION 'Invalid target status.' USING ERRCODE = '22023';
  END IF;

  IF p_action IS NOT NULL AND p_action NOT IN (
    'warning', 'remove_content', 'temp_restrict', 'temp_suspend', 'perm_suspend',
    'block_messaging', 'restrict_posting', 'no_action', 'dismiss'
  ) THEN
    RAISE EXCEPTION 'Invalid moderation action.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_report FROM public.reports WHERE id = p_report_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Report not found.' USING ERRCODE = 'P0002';
  END IF;
  v_prev_status := v_report.status;

  v_is_enforcement := p_action IN (
    'warning', 'remove_content', 'temp_restrict', 'temp_suspend',
    'perm_suspend', 'block_messaging', 'restrict_posting'
  );

  -- Prevent owner from locking themselves out via report action
  IF v_is_enforcement AND v_report.reported_user_id = v_uid AND p_action IN ('temp_suspend', 'perm_suspend', 'temp_restrict') THEN
    RAISE EXCEPTION 'Owner super administrator cannot restrict or suspend their own account.' USING ERRCODE = '42501';
  END IF;

  -- Execute manual moderation action
  IF p_action = 'warning' AND v_report.reported_user_id IS NOT NULL THEN
    INSERT INTO public.user_warnings (user_id, issued_by, reason)
    VALUES (v_report.reported_user_id, v_uid, v_clean_reason);
  ELSIF p_action = 'remove_content' THEN
    IF v_report.target_type = 'problem' THEN
      UPDATE public.problems SET deleted_at = now() WHERE id = v_report.target_id;
    ELSIF v_report.target_type = 'solution' THEN
      UPDATE public.solutions SET deleted_at = now() WHERE id = v_report.target_id;
    ELSIF v_report.target_type = 'comment' THEN
      UPDATE public.comments SET deleted_at = now() WHERE id = v_report.target_id;
    END IF;
  ELSIF p_action = 'temp_restrict' AND v_report.reported_user_id IS NOT NULL THEN
    UPDATE public.profiles
    SET can_post = false,
        can_comment = false,
        suspension_reason = v_clean_reason,
        suspended_until = now() + (greatest(coalesce(p_duration_days, 7), 1) || ' days')::interval
    WHERE id = v_report.reported_user_id;
  ELSIF p_action = 'temp_suspend' AND v_report.reported_user_id IS NOT NULL THEN
    UPDATE public.profiles
    SET is_suspended = true,
        account_status = 'suspended',
        suspension_reason = v_clean_reason,
        suspended_until = now() + (greatest(coalesce(p_duration_days, 7), 1) || ' days')::interval,
        can_post = false,
        can_comment = false,
        can_message = false
    WHERE id = v_report.reported_user_id;
  ELSIF p_action = 'perm_suspend' AND v_report.reported_user_id IS NOT NULL THEN
    UPDATE public.profiles
    SET is_suspended = true,
        account_status = 'banned',
        suspension_reason = v_clean_reason,
        suspended_until = NULL,
        can_post = false,
        can_comment = false,
        can_message = false
    WHERE id = v_report.reported_user_id;
  ELSIF p_action = 'block_messaging' AND v_report.reported_user_id IS NOT NULL THEN
    UPDATE public.profiles
    SET can_message = false
    WHERE id = v_report.reported_user_id;
  ELSIF p_action = 'restrict_posting' AND v_report.reported_user_id IS NOT NULL THEN
    UPDATE public.profiles
    SET can_post = false
    WHERE id = v_report.reported_user_id;
  END IF;

  -- Default safe reporter-facing explanation (NEVER uses confidential internal notes)
  IF v_clean_public = '' THEN
    v_clean_public := CASE p_status
      WHEN 'under_review' THEN 'Our moderation team is actively reviewing this report.'
      WHEN 'action_taken' THEN 'After review, appropriate moderation action has been taken in line with CrowdSolve community guidelines.'
      WHEN 'no_violation' THEN 'After careful review, we did not find a violation of CrowdSolve community guidelines at this time.'
      WHEN 'dismissed' THEN 'This report was reviewed and dismissed as it did not meet actionable criteria.'
      WHEN 'closed' THEN 'This report has been finalized and closed.'
      ELSE 'Your report status has been updated.'
    END;
  END IF;

  -- Update report record
  UPDATE public.reports
  SET status = p_status,
      moderation_action = coalesce(p_action, moderation_action),
      action_duration_days = CASE WHEN p_action IN ('temp_restrict', 'temp_suspend') THEN greatest(coalesce(p_duration_days, 7), 1) ELSE action_duration_days END,
      policy_violated = coalesce(v_clean_policy, policy_violated),
      resolution_reason = v_clean_reason,
      public_explanation = v_clean_public,
      reviewed_by = v_uid,
      reviewed_at = now(),
      resolved_by = CASE WHEN p_status IN ('action_taken', 'no_violation', 'dismissed', 'closed') THEN v_uid ELSE resolved_by END,
      resolved_at = CASE WHEN p_status IN ('action_taken', 'no_violation', 'dismissed', 'closed') THEN coalesce(resolved_at, now()) ELSE resolved_at END,
      closed_by = CASE WHEN p_status = 'closed' THEN v_uid ELSE closed_by END,
      closed_at = CASE WHEN p_status = 'closed' THEN now() ELSE closed_at END
  WHERE id = p_report_id
  RETURNING * INTO v_report;

  -- Record immutable history & global moderation log
  INSERT INTO public.report_history (
    report_id, actor_id, action, previous_status, new_status, reason, metadata
  )
  VALUES (
    v_report.id,
    v_uid,
    coalesce(p_action, 'status_' || p_status),
    v_prev_status,
    p_status,
    v_clean_reason,
    jsonb_build_object(
      'duration_days', p_duration_days,
      'policy_violated', v_clean_policy,
      'public_explanation', v_clean_public
    )
  );

  INSERT INTO public.moderation_logs (actor_id, action, target_type, target_id, reason, metadata)
  VALUES (
    v_uid,
    'report_' || coalesce(p_action, p_status),
    v_report.target_type,
    v_report.target_id,
    v_clean_reason,
    jsonb_build_object('report_id', v_report.id, 'report_code', v_report.report_code, 'new_status', p_status)
  );

  -- In-app & email notification to REPORTER (never includes internal notes)
  IF v_report.reporter_id IS NOT NULL AND p_status IN ('under_review', 'action_taken', 'no_violation', 'dismissed', 'closed') THEN
    SELECT email INTO v_reporter_email FROM auth.users WHERE id = v_report.reporter_id;

    INSERT INTO public.notifications (recipient_id, actor_id, type, entity_type, entity_id, title, message)
    VALUES (
      v_report.reporter_id,
      NULL,
      'report_update',
      'report',
      v_report.id,
      'Report Update (' || v_report.report_code || ')',
      v_clean_public
    );

    INSERT INTO public.report_email_logs (
      report_id, recipient_user_id, recipient_email_masked, event_type, dedupe_key, status, payload
    )
    VALUES (
      v_report.id,
      v_report.reporter_id,
      public.mask_email_address(v_reporter_email),
      'reporter_status_update',
      'reporter_status:' || v_report.id::text || ':' || p_status || ':' || coalesce(p_action, 'none'),
      'queued',
      jsonb_build_object(
        'report_code', v_report.report_code,
        'status', p_status,
        'action_taken', v_is_enforcement,
        'explanation', v_clean_public
      )
    )
    ON CONFLICT (dedupe_key) DO NOTHING
    RETURNING id INTO v_reporter_log_id;
  END IF;

  -- In-app & email notification to REPORTED USER (ONLY when enforcement action is taken!)
  IF v_is_enforcement AND v_report.reported_user_id IS NOT NULL THEN
    SELECT email INTO v_reported_email FROM auth.users WHERE id = v_report.reported_user_id;
    SELECT username INTO v_reported_username FROM public.profiles WHERE id = v_report.reported_user_id;

    INSERT INTO public.notifications (recipient_id, actor_id, type, entity_type, entity_id, title, message)
    VALUES (
      v_report.reported_user_id,
      NULL,
      'report_update',
      'report',
      v_report.id,
      'Moderation Notice (' || v_report.report_code || ')',
      'Action taken: ' || replace(initcap(p_action), '_', ' ') || '. Reason: ' || v_clean_reason
    );

    INSERT INTO public.report_email_logs (
      report_id, recipient_user_id, recipient_email_masked, event_type, dedupe_key, status, payload
    )
    VALUES (
      v_report.id,
      v_report.reported_user_id,
      public.mask_email_address(v_reported_email),
      'reported_user_decision',
      'reported_decision:' || v_report.id::text || ':' || p_action,
      'queued',
      jsonb_build_object(
        'report_code', v_report.report_code,
        'reported_username', coalesce(v_reported_username, ''),
        'policy_violated', coalesce(v_clean_policy, v_report.reason),
        'action', p_action,
        'reason', v_clean_reason,
        'duration_days', p_duration_days,
        'target_type', v_report.target_type
      )
    )
    ON CONFLICT (dedupe_key) DO NOTHING
    RETURNING id INTO v_reported_log_id;
  END IF;

  RETURN jsonb_build_object(
    'report', to_jsonb(v_report),
    'reporter_email_log_id', v_reporter_log_id,
    'reported_email_log_id', v_reported_log_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_take_report_action(uuid, text, text, text, integer, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_take_report_action(uuid, text, text, text, integer, text, text) TO authenticated;

-- 14. Admin RPC: Email Delivery Log Listing
CREATE OR REPLACE FUNCTION public.admin_list_report_email_logs(
  p_report_id uuid DEFAULT NULL,
  p_limit integer DEFAULT 50
)
RETURNS TABLE (
  id uuid,
  report_id uuid,
  report_code text,
  event_type text,
  recipient_email_masked text,
  status text,
  attempts integer,
  last_error text,
  provider_message_id text,
  sent_at timestamptz,
  created_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_owner_super_admin() THEN
    RAISE EXCEPTION 'Owner super administrator access required.' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    l.id,
    l.report_id,
    coalesce(r.report_code, '') AS report_code,
    l.event_type,
    l.recipient_email_masked,
    l.status,
    l.attempts,
    l.last_error,
    l.provider_message_id,
    l.sent_at,
    l.created_at
  FROM public.report_email_logs l
  LEFT JOIN public.reports r ON r.id = l.report_id
  WHERE (p_report_id IS NULL OR l.report_id = p_report_id)
  ORDER BY l.created_at DESC
  LIMIT least(greatest(coalesce(p_limit, 50), 1), 200);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_list_report_email_logs(uuid, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_list_report_email_logs(uuid, integer) TO authenticated;
