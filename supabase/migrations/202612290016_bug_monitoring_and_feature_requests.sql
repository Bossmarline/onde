-- ============================================================================
-- Migration 016: Auto Bug/Error Monitoring & Community Feature Requests
-- ============================================================================
-- Idempotent, RLS-enforced, zero elevated client keys.
-- Preserves all existing system_error_logs rows.
-- ============================================================================

-- 1. Upgrade public.system_error_logs for deduplicated bug tracking
ALTER TABLE public.system_error_logs
  ADD COLUMN IF NOT EXISTS user_id uuid NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS route text NULL,
  ADD COLUMN IF NOT EXISTS fingerprint text NULL,
  ADD COLUMN IF NOT EXISTS occurrence_count integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS last_seen_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS is_resolved boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS resolved_at timestamptz NULL,
  ADD COLUMN IF NOT EXISTS resolved_by uuid NULL REFERENCES public.profiles(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS system_error_logs_fingerprint_idx
  ON public.system_error_logs (fingerprint, last_seen_at DESC)
  WHERE fingerprint IS NOT NULL;

CREATE INDEX IF NOT EXISTS system_error_logs_resolved_idx
  ON public.system_error_logs (is_resolved, last_seen_at DESC);

ALTER TABLE public.system_error_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS system_error_logs_owner ON public.system_error_logs;
CREATE POLICY system_error_logs_owner ON public.system_error_logs
  FOR SELECT TO authenticated
  USING (public.is_owner_super_admin());

DROP POLICY IF EXISTS system_error_logs_update_owner ON public.system_error_logs;
CREATE POLICY system_error_logs_update_owner ON public.system_error_logs
  FOR UPDATE TO authenticated
  USING (public.is_owner_super_admin())
  WITH CHECK (public.is_owner_super_admin());

DROP POLICY IF EXISTS system_error_logs_delete_owner ON public.system_error_logs;
CREATE POLICY system_error_logs_delete_owner ON public.system_error_logs
  FOR DELETE TO authenticated
  USING (public.is_owner_super_admin());

DROP POLICY IF EXISTS system_error_logs_insert_auth ON public.system_error_logs;
CREATE POLICY system_error_logs_insert_auth ON public.system_error_logs
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() IS NOT NULL);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.system_error_logs TO authenticated;

-- Deduplicated client error logger (groups identical errors within 1 hour)
CREATE OR REPLACE FUNCTION public.log_client_error(
  p_source text,
  p_severity text,
  p_message text,
  p_route text DEFAULT NULL,
  p_fingerprint text DEFAULT NULL,
  p_metadata jsonb DEFAULT '{}'::jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_sev text := CASE WHEN p_severity IN ('info', 'warning', 'error', 'critical') THEN p_severity ELSE 'error' END;
  v_src text := left(coalesce(nullif(btrim(p_source), ''), 'app'), 64);
  v_msg text := left(coalesce(nullif(btrim(p_message), ''), 'Unknown error'), 2000);
  v_route text := left(btrim(coalesce(p_route, '')), 300);
  v_fp text := nullif(left(btrim(coalesce(p_fingerprint, '')), 128), '');
  v_existing_id uuid;
  v_new_id uuid;
BEGIN
  IF v_fp IS NOT NULL THEN
    SELECT id INTO v_existing_id
    FROM public.system_error_logs
    WHERE fingerprint = v_fp
      AND is_resolved = false
      AND last_seen_at > now() - interval '1 hour'
    ORDER BY last_seen_at DESC
    LIMIT 1;

    IF v_existing_id IS NOT NULL THEN
      UPDATE public.system_error_logs
      SET occurrence_count = occurrence_count + 1,
          last_seen_at = now(),
          metadata = coalesce(p_metadata, metadata)
      WHERE id = v_existing_id;
      RETURN v_existing_id;
    END IF;
  END IF;

  INSERT INTO public.system_error_logs (
    source, severity, message, user_id, route, fingerprint, metadata, occurrence_count, last_seen_at
  )
  VALUES (
    v_src, v_sev, v_msg, v_uid, nullif(v_route, ''), v_fp, coalesce(p_metadata, '{}'::jsonb), 1, now()
  )
  RETURNING id INTO v_new_id;

  RETURN v_new_id;
END;
$$;

REVOKE ALL ON FUNCTION public.log_client_error(text, text, text, text, text, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.log_client_error(text, text, text, text, text, jsonb) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.admin_list_error_logs(
  p_resolved boolean DEFAULT NULL,
  p_limit integer DEFAULT 100
)
RETURNS TABLE (
  id uuid,
  source text,
  severity text,
  message text,
  route text,
  fingerprint text,
  occurrence_count integer,
  is_resolved boolean,
  metadata jsonb,
  user_id uuid,
  username text,
  created_at timestamptz,
  last_seen_at timestamptz,
  resolved_at timestamptz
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
    e.id,
    e.source,
    e.severity,
    e.message,
    e.route,
    e.fingerprint,
    e.occurrence_count,
    e.is_resolved,
    e.metadata,
    e.user_id,
    coalesce(p.username, 'anonymous') AS username,
    e.created_at,
    e.last_seen_at,
    e.resolved_at
  FROM public.system_error_logs e
  LEFT JOIN public.profiles p ON p.id = e.user_id
  WHERE (p_resolved IS NULL OR e.is_resolved = p_resolved)
  ORDER BY e.is_resolved ASC, e.last_seen_at DESC
  LIMIT least(greatest(coalesce(p_limit, 100), 1), 200);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_list_error_logs(boolean, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_list_error_logs(boolean, integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_resolve_error_log(
  p_id uuid,
  p_resolved boolean DEFAULT true
)
RETURNS public.system_error_logs
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.system_error_logs%ROWTYPE;
BEGIN
  IF NOT public.is_owner_super_admin() THEN
    RAISE EXCEPTION 'Owner super administrator access required.' USING ERRCODE = '42501';
  END IF;

  UPDATE public.system_error_logs
  SET is_resolved = coalesce(p_resolved, true),
      resolved_at = CASE WHEN coalesce(p_resolved, true) THEN now() ELSE NULL END,
      resolved_by = CASE WHEN coalesce(p_resolved, true) THEN auth.uid() ELSE NULL END
  WHERE id = p_id
  RETURNING * INTO v_row;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Error log not found.' USING ERRCODE = 'P0002';
  END IF;
  RETURN v_row;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_resolve_error_log(uuid, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_resolve_error_log(uuid, boolean) TO authenticated;

-- 2. Community Feature Requests & Upvoting System
CREATE TABLE IF NOT EXISTS public.feature_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 4 AND 140),
  description text NOT NULL CHECK (char_length(trim(description)) BETWEEN 10 AND 2000),
  category text NOT NULL DEFAULT 'other' CHECK (category IN (
    'ui_ux', 'social', 'messaging', 'performance', 'security', 'mobile_pwa', 'moderation', 'other'
  )),
  status text NOT NULL DEFAULT 'new' CHECK (status IN (
    'new', 'under_review', 'planned', 'in_progress', 'shipped', 'declined'
  )),
  votes_count integer NOT NULL DEFAULT 0 CHECK (votes_count >= 0),
  admin_response text NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS feature_requests_votes_idx
  ON public.feature_requests (votes_count DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS feature_requests_status_idx
  ON public.feature_requests (status, created_at DESC);

CREATE TABLE IF NOT EXISTS public.feature_request_votes (
  feature_request_id uuid NOT NULL REFERENCES public.feature_requests(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (feature_request_id, user_id)
);

ALTER TABLE public.feature_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feature_request_votes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS feature_requests_select_public ON public.feature_requests;
CREATE POLICY feature_requests_select_public
  ON public.feature_requests FOR SELECT
  USING (true);

DROP POLICY IF EXISTS feature_requests_insert_auth ON public.feature_requests;
CREATE POLICY feature_requests_insert_auth
  ON public.feature_requests FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = author_id AND status = 'new');

DROP POLICY IF EXISTS feature_requests_update_owner ON public.feature_requests;
CREATE POLICY feature_requests_update_owner
  ON public.feature_requests FOR UPDATE TO authenticated
  USING (public.is_owner_super_admin())
  WITH CHECK (public.is_owner_super_admin());

DROP POLICY IF EXISTS feature_requests_delete_owner ON public.feature_requests;
CREATE POLICY feature_requests_delete_owner
  ON public.feature_requests FOR DELETE TO authenticated
  USING (public.is_owner_super_admin() OR auth.uid() = author_id);

DROP POLICY IF EXISTS feature_request_votes_select_public ON public.feature_request_votes;
CREATE POLICY feature_request_votes_select_public
  ON public.feature_request_votes FOR SELECT
  USING (true);

DROP POLICY IF EXISTS feature_request_votes_insert_own ON public.feature_request_votes;
CREATE POLICY feature_request_votes_insert_own
  ON public.feature_request_votes FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS feature_request_votes_delete_own ON public.feature_request_votes;
CREATE POLICY feature_request_votes_delete_own
  ON public.feature_request_votes FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

GRANT SELECT ON TABLE public.feature_requests TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.feature_requests TO authenticated;
GRANT SELECT ON TABLE public.feature_request_votes TO anon, authenticated;
GRANT INSERT, DELETE ON TABLE public.feature_request_votes TO authenticated;

-- Real vote counter sync trigger
CREATE OR REPLACE FUNCTION public.sync_feature_request_votes_count()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id uuid := coalesce(NEW.feature_request_id, OLD.feature_request_id);
BEGIN
  UPDATE public.feature_requests
  SET votes_count = (
    SELECT count(*) FROM public.feature_request_votes WHERE feature_request_id = v_id
  ),
  updated_at = now()
  WHERE id = v_id;
  RETURN coalesce(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_feature_request_votes ON public.feature_request_votes;
CREATE TRIGGER trg_sync_feature_request_votes
  AFTER INSERT OR DELETE ON public.feature_request_votes
  FOR EACH ROW EXECUTE FUNCTION public.sync_feature_request_votes_count();

-- Atomic upvote toggle
CREATE OR REPLACE FUNCTION public.toggle_feature_request_vote(p_request_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_voted boolean;
  v_count integer;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required to vote.' USING ERRCODE = '42501';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.feature_request_votes
    WHERE feature_request_id = p_request_id AND user_id = v_uid
  ) THEN
    DELETE FROM public.feature_request_votes
    WHERE feature_request_id = p_request_id AND user_id = v_uid;
    v_voted := false;
  ELSE
    INSERT INTO public.feature_request_votes (feature_request_id, user_id)
    VALUES (p_request_id, v_uid);
    v_voted := true;
  END IF;

  SELECT votes_count INTO v_count
  FROM public.feature_requests
  WHERE id = p_request_id;

  RETURN jsonb_build_object('voted', v_voted, 'votes_count', coalesce(v_count, 0));
END;
$$;

REVOKE ALL ON FUNCTION public.toggle_feature_request_vote(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.toggle_feature_request_vote(uuid) TO authenticated;

-- Owner-only status/response update
CREATE OR REPLACE FUNCTION public.admin_update_feature_request(
  p_id uuid,
  p_status text,
  p_admin_response text DEFAULT NULL
)
RETURNS public.feature_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.feature_requests%ROWTYPE;
BEGIN
  IF NOT public.is_owner_super_admin() THEN
    RAISE EXCEPTION 'Owner super administrator access required.' USING ERRCODE = '42501';
  END IF;

  IF p_status NOT IN ('new', 'under_review', 'planned', 'in_progress', 'shipped', 'declined') THEN
    RAISE EXCEPTION 'Invalid feature request status.' USING ERRCODE = '22023';
  END IF;

  UPDATE public.feature_requests
  SET status = p_status,
      admin_response = nullif(left(btrim(coalesce(p_admin_response, '')), 1000), ''),
      updated_at = now()
  WHERE id = p_id
  RETURNING * INTO v_row;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Feature request not found.' USING ERRCODE = 'P0002';
  END IF;

  RETURN v_row;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_update_feature_request(uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_update_feature_request(uuid, text, text) TO authenticated;
