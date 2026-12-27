-- =============================================================================
-- Migration 010: Security & Reliability Platform
-- Idempotent, RLS-enabled on every new table, least-privilege client-safe RPCs.
-- Preserves public.is_owner_super_admin() locked to ekanshtwr@gmail.com.
-- =============================================================================

-- 0. Fix anon 401 on public.has_role(text[]) & enable pgcrypto
GRANT EXECUTE ON FUNCTION public.has_role(text[]) TO anon, authenticated;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------------------
-- 1. User Sessions (device/session tracking & revocation)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  device_label text NOT NULL DEFAULT 'Unknown device',
  user_agent text NOT NULL DEFAULT '',
  ip_hint text NULL,
  is_revoked boolean NOT NULL DEFAULT false,
  last_active_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS user_sessions_user_active_idx
  ON public.user_sessions (user_id, is_revoked, last_active_at DESC);

ALTER TABLE public.user_sessions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS user_sessions_select_own ON public.user_sessions;
CREATE POLICY user_sessions_select_own ON public.user_sessions
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_owner_super_admin());

DROP POLICY IF EXISTS user_sessions_insert_own ON public.user_sessions;
CREATE POLICY user_sessions_insert_own ON public.user_sessions
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS user_sessions_update_own ON public.user_sessions;
CREATE POLICY user_sessions_update_own ON public.user_sessions
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS user_sessions_delete_own ON public.user_sessions;
CREATE POLICY user_sessions_delete_own ON public.user_sessions
  FOR DELETE TO authenticated
  USING (user_id = auth.uid() OR public.is_owner_super_admin());

GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_sessions TO authenticated;

CREATE OR REPLACE FUNCTION public.record_my_session(
  p_device_label text DEFAULT 'Unknown device',
  p_user_agent text DEFAULT ''
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_id uuid;
  v_label text := left(coalesce(nullif(trim(p_device_label), ''), 'Unknown device'), 120);
  v_ua text := left(coalesce(p_user_agent, ''), 500);
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.user_sessions (user_id, device_label, user_agent, last_active_at)
  VALUES (v_uid, v_label, v_ua, now())
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.list_my_sessions()
RETURNS TABLE (
  id uuid,
  device_label text,
  user_agent text,
  ip_hint text,
  is_revoked boolean,
  last_active_at timestamptz,
  created_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    s.id,
    s.device_label,
    s.user_agent,
    s.ip_hint,
    s.is_revoked,
    s.last_active_at,
    s.created_at
  FROM public.user_sessions s
  WHERE s.user_id = v_uid
  ORDER BY s.is_revoked ASC, s.last_active_at DESC
  LIMIT 50;
END;
$$;

CREATE OR REPLACE FUNCTION public.revoke_my_session(p_session_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_updated integer;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  UPDATE public.user_sessions
  SET is_revoked = true, last_active_at = now()
  WHERE id = p_session_id AND user_id = v_uid AND is_revoked = false;

  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN v_updated > 0;
END;
$$;

CREATE OR REPLACE FUNCTION public.revoke_other_sessions()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_latest_id uuid;
  v_updated integer;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  SELECT s.id INTO v_latest_id
  FROM public.user_sessions s
  WHERE s.user_id = v_uid AND s.is_revoked = false
  ORDER BY s.last_active_at DESC, s.created_at DESC
  LIMIT 1;

  UPDATE public.user_sessions
  SET is_revoked = true, last_active_at = now()
  WHERE user_id = v_uid
    AND is_revoked = false
    AND (v_latest_id IS NULL OR id <> v_latest_id);

  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN v_updated;
END;
$$;

GRANT EXECUTE ON FUNCTION public.record_my_session(text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_my_sessions() TO authenticated;
GRANT EXECUTE ON FUNCTION public.revoke_my_session(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.revoke_other_sessions() TO authenticated;

-- ---------------------------------------------------------------------------
-- 2. Tamper-Proof Hash-Chained Audit Log
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.audit_log_chain (
  id bigserial PRIMARY KEY,
  actor_id uuid NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  action text NOT NULL,
  entity_type text NOT NULL DEFAULT 'system',
  entity_id text NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  prev_hash text NOT NULL,
  entry_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS audit_log_chain_created_idx
  ON public.audit_log_chain (created_at DESC);
CREATE INDEX IF NOT EXISTS audit_log_chain_actor_idx
  ON public.audit_log_chain (actor_id, created_at DESC);

ALTER TABLE public.audit_log_chain ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS audit_log_chain_select_owner ON public.audit_log_chain;
CREATE POLICY audit_log_chain_select_owner ON public.audit_log_chain
  FOR SELECT TO authenticated
  USING (public.is_owner_super_admin());

GRANT SELECT ON public.audit_log_chain TO authenticated;

CREATE OR REPLACE FUNCTION public.prevent_audit_log_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Audit log entries are immutable';
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_log_chain_immutable ON public.audit_log_chain;
CREATE TRIGGER trg_audit_log_chain_immutable
  BEFORE UPDATE OR DELETE ON public.audit_log_chain
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_audit_log_mutation();

CREATE OR REPLACE FUNCTION public.append_audit_event(
  p_action text,
  p_entity_type text DEFAULT 'system',
  p_entity_id text DEFAULT NULL,
  p_metadata jsonb DEFAULT '{}'::jsonb
)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_prev_hash text;
  v_created_at timestamptz := now();
  v_payload text;
  v_entry_hash text;
  v_id bigint;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF p_entity_type = 'admin_gateway' AND NOT public.is_owner_super_admin() THEN
    RAISE EXCEPTION 'Owner super admin required' USING ERRCODE = '42501';
  END IF;

  -- Serialize hash chain appends inside the transaction
  PERFORM pg_advisory_xact_lock(hashtext('public.audit_log_chain'));

  SELECT entry_hash INTO v_prev_hash
  FROM public.audit_log_chain
  ORDER BY id DESC
  LIMIT 1;

  v_prev_hash := coalesce(v_prev_hash, repeat('0', 64));

  v_payload := concat_ws(
    '|',
    v_prev_hash,
    coalesce(v_uid::text, 'anon'),
    left(coalesce(p_action, ''), 120),
    left(coalesce(p_entity_type, 'system'), 80),
    coalesce(left(p_entity_id, 120), ''),
    coalesce(p_metadata::text, '{}'),
    to_char(v_created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
  );

  v_entry_hash := encode(digest(v_payload, 'sha256'), 'hex');

  INSERT INTO public.audit_log_chain (
    actor_id,
    action,
    entity_type,
    entity_id,
    metadata,
    prev_hash,
    entry_hash,
    created_at
  )
  VALUES (
    v_uid,
    left(coalesce(p_action, ''), 120),
    left(coalesce(p_entity_type, 'system'), 80),
    left(p_entity_id, 120),
    coalesce(p_metadata, '{}'::jsonb),
    v_prev_hash,
    v_entry_hash,
    v_created_at
  )
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.verify_audit_chain()
RETURNS TABLE (
  valid boolean,
  total_entries integer,
  broken_at_id bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rec record;
  v_expected_prev text := repeat('0', 64);
  v_payload text;
  v_computed text;
  v_count integer := 0;
BEGIN
  IF NOT public.is_owner_super_admin() THEN
    RAISE EXCEPTION 'Owner super admin required' USING ERRCODE = '42501';
  END IF;

  FOR v_rec IN
    SELECT *
    FROM public.audit_log_chain
    ORDER BY id ASC
  LOOP
    v_count := v_count + 1;

    IF v_rec.prev_hash <> v_expected_prev THEN
      RETURN QUERY SELECT false, v_count, v_rec.id;
      RETURN;
    END IF;

    v_payload := concat_ws(
      '|',
      v_rec.prev_hash,
      coalesce(v_rec.actor_id::text, 'anon'),
      v_rec.action,
      v_rec.entity_type,
      coalesce(v_rec.entity_id, ''),
      coalesce(v_rec.metadata::text, '{}'),
      to_char(v_rec.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
    );

    v_computed := encode(digest(v_payload, 'sha256'), 'hex');
    IF v_rec.entry_hash <> v_computed THEN
      RETURN QUERY SELECT false, v_count, v_rec.id;
      RETURN;
    END IF;

    v_expected_prev := v_rec.entry_hash;
  END LOOP;

  RETURN QUERY SELECT true, v_count, NULL::bigint;
END;
$$;

GRANT EXECUTE ON FUNCTION public.append_audit_event(text, text, text, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.verify_audit_chain() TO authenticated;

-- ---------------------------------------------------------------------------
-- 3. Per-Customer Server-Side Rate Limits
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.customer_rate_limits (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  action text NOT NULL,
  window_start timestamptz NOT NULL DEFAULT now(),
  request_count integer NOT NULL DEFAULT 1,
  PRIMARY KEY (user_id, action)
);

ALTER TABLE public.customer_rate_limits ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS customer_rate_limits_select_own ON public.customer_rate_limits;
CREATE POLICY customer_rate_limits_select_own ON public.customer_rate_limits
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_owner_super_admin());

GRANT SELECT ON public.customer_rate_limits TO authenticated;

CREATE OR REPLACE FUNCTION public.check_rate_limit(
  p_action text,
  p_max_count integer DEFAULT 30,
  p_window_seconds integer DEFAULT 60
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_action text := left(coalesce(nullif(trim(p_action), ''), 'default'), 80);
  v_max integer := greatest(1, coalesce(p_max_count, 30));
  v_window integer := greatest(1, coalesce(p_window_seconds, 60));
  v_now timestamptz := now();
  v_row public.customer_rate_limits%ROWTYPE;
  v_allowed boolean := true;
  v_remaining integer;
  v_reset_at timestamptz;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.customer_rate_limits (user_id, action, window_start, request_count)
  VALUES (v_uid, v_action, v_now, 0)
  ON CONFLICT (user_id, action) DO NOTHING;

  SELECT * INTO v_row
  FROM public.customer_rate_limits
  WHERE user_id = v_uid AND action = v_action
  FOR UPDATE;

  IF v_row.window_start + make_interval(secs => v_window) <= v_now THEN
    UPDATE public.customer_rate_limits
    SET window_start = v_now, request_count = 1
    WHERE user_id = v_uid AND action = v_action
    RETURNING * INTO v_row;
    v_allowed := true;
  ELSIF v_row.request_count >= v_max THEN
    v_allowed := false;
  ELSE
    UPDATE public.customer_rate_limits
    SET request_count = request_count + 1
    WHERE user_id = v_uid AND action = v_action
    RETURNING * INTO v_row;
    v_allowed := true;
  END IF;

  v_remaining := greatest(0, v_max - v_row.request_count);
  v_reset_at := v_row.window_start + make_interval(secs => v_window);

  RETURN jsonb_build_object(
    'allowed', v_allowed,
    'remaining', v_remaining,
    'reset_at', v_reset_at
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.check_rate_limit(text, integer, integer) TO authenticated;

-- ---------------------------------------------------------------------------
-- 4. Priority Job Queue (background worker pools)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.job_queue (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pool_name text NOT NULL CHECK (pool_name IN ('notifications', 'media', 'analytics', 'archival', 'moderation')),
  priority text NOT NULL DEFAULT 'normal' CHECK (priority IN ('critical', 'high', 'normal', 'low')),
  job_type text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'running', 'completed', 'failed', 'dead')),
  attempts integer NOT NULL DEFAULT 0,
  max_attempts integer NOT NULL DEFAULT 3,
  last_error text NULL,
  next_run_at timestamptz NOT NULL DEFAULT now(),
  locked_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS job_queue_poll_idx
  ON public.job_queue (pool_name, status, next_run_at ASC);

ALTER TABLE public.job_queue ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS job_queue_select_owner ON public.job_queue;
CREATE POLICY job_queue_select_owner ON public.job_queue
  FOR SELECT TO authenticated
  USING (public.is_owner_super_admin());

DROP POLICY IF EXISTS job_queue_manage_owner ON public.job_queue;
CREATE POLICY job_queue_manage_owner ON public.job_queue
  FOR ALL TO authenticated
  USING (public.is_owner_super_admin())
  WITH CHECK (public.is_owner_super_admin());

GRANT SELECT, INSERT, UPDATE, DELETE ON public.job_queue TO authenticated;

CREATE OR REPLACE FUNCTION public.enqueue_job(
  p_pool_name text,
  p_job_type text,
  p_payload jsonb DEFAULT '{}'::jsonb,
  p_priority text DEFAULT 'normal',
  p_next_run_at timestamptz DEFAULT now(),
  p_max_attempts integer DEFAULT 3
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id uuid;
BEGIN
  IF NOT public.is_owner_super_admin() THEN
    RAISE EXCEPTION 'Owner super admin required' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.job_queue (pool_name, priority, job_type, payload, next_run_at, max_attempts)
  VALUES (
    p_pool_name,
    coalesce(p_priority, 'normal'),
    left(coalesce(p_job_type, 'generic'), 120),
    coalesce(p_payload, '{}'::jsonb),
    coalesce(p_next_run_at, now()),
    greatest(1, coalesce(p_max_attempts, 3))
  )
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.claim_next_job(p_pool_name text)
RETURNS public.job_queue
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_job public.job_queue%ROWTYPE;
BEGIN
  IF NOT public.is_owner_super_admin() THEN
    RAISE EXCEPTION 'Owner super admin required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_job
  FROM public.job_queue
  WHERE pool_name = p_pool_name
    AND status = 'queued'
    AND next_run_at <= now()
  ORDER BY
    CASE priority
      WHEN 'critical' THEN 1
      WHEN 'high' THEN 2
      WHEN 'normal' THEN 3
      ELSE 4
    END ASC,
    next_run_at ASC
  LIMIT 1
  FOR UPDATE SKIP LOCKED;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  UPDATE public.job_queue
  SET
    status = 'running',
    attempts = attempts + 1,
    locked_at = now(),
    updated_at = now()
  WHERE id = v_job.id
  RETURNING * INTO v_job;

  RETURN v_job;
END;
$$;

GRANT EXECUTE ON FUNCTION public.enqueue_job(text, text, jsonb, text, timestamptz, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.claim_next_job(text) TO authenticated;

-- ---------------------------------------------------------------------------
-- 5. Platform Events Stream (Realtime Publication)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.platform_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type text NOT NULL,
  topic text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS platform_events_topic_created_idx
  ON public.platform_events (topic, created_at DESC);

ALTER TABLE public.platform_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS platform_events_select_auth ON public.platform_events;
CREATE POLICY platform_events_select_auth ON public.platform_events
  FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS platform_events_insert_owner ON public.platform_events;
CREATE POLICY platform_events_insert_owner ON public.platform_events
  FOR INSERT TO authenticated
  WITH CHECK (public.is_owner_super_admin());

GRANT SELECT ON public.platform_events TO authenticated;
GRANT INSERT ON public.platform_events TO authenticated;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = 'platform_events'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.platform_events;
    END IF;
  END IF;
END;
$$;

-- ---------------------------------------------------------------------------
-- 6. Archival Tables & Retention RPC
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.archived_notifications (
  id uuid PRIMARY KEY,
  recipient_id uuid NULL,
  actor_id uuid NULL,
  type text NOT NULL,
  entity_type text NULL,
  entity_id uuid NULL,
  title text NOT NULL,
  message text NOT NULL,
  is_read boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL,
  archived_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS archived_notifications_recipient_idx
  ON public.archived_notifications (recipient_id, created_at DESC);

ALTER TABLE public.archived_notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS archived_notifications_select_own_or_owner ON public.archived_notifications;
CREATE POLICY archived_notifications_select_own_or_owner ON public.archived_notifications
  FOR SELECT TO authenticated
  USING (recipient_id = auth.uid() OR public.is_owner_super_admin());

GRANT SELECT ON public.archived_notifications TO authenticated;

CREATE TABLE IF NOT EXISTS public.archived_engagement_events (
  id uuid PRIMARY KEY,
  problem_id uuid NULL,
  user_id uuid NULL,
  event_type text NOT NULL,
  created_at timestamptz NOT NULL,
  archived_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS archived_engagement_events_created_idx
  ON public.archived_engagement_events (created_at DESC);

ALTER TABLE public.archived_engagement_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS archived_engagement_events_select_owner ON public.archived_engagement_events;
CREATE POLICY archived_engagement_events_select_owner ON public.archived_engagement_events
  FOR SELECT TO authenticated
  USING (public.is_owner_super_admin());

GRANT SELECT ON public.archived_engagement_events TO authenticated;

CREATE OR REPLACE FUNCTION public.archive_old_data(p_days integer DEFAULT 90)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_days integer := greatest(30, coalesce(p_days, 90));
  v_cutoff timestamptz := now() - make_interval(days => v_days);
  v_notif_count integer := 0;
  v_event_count integer := 0;
BEGIN
  IF NOT public.is_owner_super_admin() THEN
    RAISE EXCEPTION 'Owner super admin required' USING ERRCODE = '42501';
  END IF;

  WITH moved_notifs AS (
    DELETE FROM public.notifications
    WHERE is_read = true AND created_at < v_cutoff
    RETURNING id, recipient_id, actor_id, type, entity_type, entity_id, title, message, is_read, created_at
  )
  INSERT INTO public.archived_notifications (
    id, recipient_id, actor_id, type, entity_type, entity_id, title, message, is_read, created_at
  )
  SELECT id, recipient_id, actor_id, type, entity_type, entity_id, title, message, is_read, created_at
  FROM moved_notifs
  ON CONFLICT (id) DO NOTHING;
  GET DIAGNOSTICS v_notif_count = ROW_COUNT;

  WITH moved_events AS (
    DELETE FROM public.engagement_events
    WHERE created_at < v_cutoff
    RETURNING id, problem_id, user_id, event_type, created_at
  )
  INSERT INTO public.archived_engagement_events (
    id, problem_id, user_id, event_type, created_at
  )
  SELECT id, problem_id, user_id, event_type, created_at
  FROM moved_events
  ON CONFLICT (id) DO NOTHING;
  GET DIAGNOSTICS v_event_count = ROW_COUNT;

  RETURN jsonb_build_object(
    'cutoff', v_cutoff,
    'archived_notifications', v_notif_count,
    'archived_engagement_events', v_event_count
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.archive_old_data(integer) TO authenticated;

-- Optional scheduled archival (enable pg_cron extension on Supabase Pro/Enterprise first):
-- SELECT cron.schedule(
--   'onde-nightly-archive-old-data',
--   '0 3 * * *',
--   $$SELECT public.archive_old_data(90);$$
-- );

-- ---------------------------------------------------------------------------
-- 7. Materialized Views & Safe Concurrent Refresh RPC
-- ---------------------------------------------------------------------------
CREATE MATERIALIZED VIEW IF NOT EXISTS public.mv_category_stats AS
SELECT
  c.id AS category_id,
  c.name AS category_name,
  c.slug AS category_slug,
  count(p.id) FILTER (WHERE p.deleted_at IS NULL AND p.visibility = 'public')::integer AS total_problems,
  count(p.id) FILTER (WHERE p.deleted_at IS NULL AND p.visibility = 'public' AND p.status = 'solved')::integer AS solved_problems,
  coalesce(sum(p.solutions_count) FILTER (WHERE p.deleted_at IS NULL AND p.visibility = 'public'), 0)::integer AS total_solutions,
  now() AS refreshed_at
FROM public.categories c
LEFT JOIN public.problems p ON p.category_id = c.id
GROUP BY c.id, c.name, c.slug;

CREATE UNIQUE INDEX IF NOT EXISTS mv_category_stats_category_id_uidx
  ON public.mv_category_stats (category_id);

CREATE MATERIALIZED VIEW IF NOT EXISTS public.mv_daily_activity_stats AS
SELECT
  date_trunc('day', p.created_at)::date AS activity_date,
  count(*)::integer AS problems_created,
  coalesce(sum(p.solutions_count), 0)::integer AS solutions_total,
  coalesce(sum(p.comments_count), 0)::integer AS comments_total
FROM public.problems p
WHERE p.deleted_at IS NULL
  AND p.created_at >= now() - interval '90 days'
GROUP BY 1
ORDER BY 1 DESC;

CREATE UNIQUE INDEX IF NOT EXISTS mv_daily_activity_stats_date_uidx
  ON public.mv_daily_activity_stats (activity_date);

GRANT SELECT ON public.mv_category_stats TO anon, authenticated;
GRANT SELECT ON public.mv_daily_activity_stats TO authenticated;

CREATE OR REPLACE FUNCTION public.refresh_materialized_views()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_owner_super_admin() THEN
    RAISE EXCEPTION 'Owner super admin required' USING ERRCODE = '42501';
  END IF;

  REFRESH MATERIALIZED VIEW CONCURRENTLY public.mv_category_stats;
  REFRESH MATERIALIZED VIEW CONCURRENTLY public.mv_daily_activity_stats;

  RETURN jsonb_build_object(
    'refreshed', true,
    'refreshed_at', now()
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.refresh_materialized_views() TO authenticated;
