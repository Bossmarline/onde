-- CrowdSolve — Migration 008: Owner-Only Super Admin Command Center (23 Modules)
-- Enforces strict PostgreSQL-level authorization: ONLY ekanshtwr@gmail.com with user_roles = 'super_admin'
-- can invoke super-admin mutations. Zero AI dependencies. Idempotent.

-- 1. Strict owner super admin helper (server-side JWT email + DB role check)
CREATE OR REPLACE FUNCTION public.is_owner_super_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    auth.uid() IS NOT NULL
    AND lower(coalesce(auth.jwt() ->> 'email', '')) = 'ekanshtwr@gmail.com'
    AND EXISTS (
      SELECT 1
      FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.role = 'super_admin'
    )
    AND EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND coalesce(p.is_suspended, false) = false
    );
$$;

GRANT EXECUTE ON FUNCTION public.is_owner_super_admin() TO authenticated;

-- 2. Extend existing core tables with governance & moderation columns
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS account_status text NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS can_post boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS can_comment boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS can_message boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS warn_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS suspended_until timestamptz NULL,
  ADD COLUMN IF NOT EXISTS ban_reason text NULL,
  ADD COLUMN IF NOT EXISTS last_seen_at timestamptz NULL,
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz NULL;

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_account_status_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_account_status_check
  CHECK (account_status IN ('active', 'suspended', 'banned', 'deleted'));

ALTER TABLE public.problems
  ADD COLUMN IF NOT EXISTS is_pinned boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_featured boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS comments_locked boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS solutions_disabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_spam boolean NOT NULL DEFAULT false;

ALTER TABLE public.solutions
  ADD COLUMN IF NOT EXISTS is_pinned boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_featured boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_spam boolean NOT NULL DEFAULT false;

ALTER TABLE public.comments
  ADD COLUMN IF NOT EXISTS is_pinned boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_spam boolean NOT NULL DEFAULT false;

ALTER TABLE public.reports
  ADD COLUMN IF NOT EXISTS category text NOT NULL DEFAULT 'other',
  ADD COLUMN IF NOT EXISTS moderator_notes text NULL,
  ADD COLUMN IF NOT EXISTS reviewed_by uuid NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS reviewed_at timestamptz NULL;

ALTER TABLE public.reports DROP CONSTRAINT IF EXISTS reports_category_check;
ALTER TABLE public.reports ADD CONSTRAINT reports_category_check
  CHECK (category IN ('spam', 'harassment', 'fake_info', 'copyright', 'impersonation', 'other'));

ALTER TABLE public.categories
  ADD COLUMN IF NOT EXISTS image_url text NULL,
  ADD COLUMN IF NOT EXISTS parent_id uuid NULL REFERENCES public.categories(id) ON DELETE SET NULL;

-- 3. New Super Admin tables (all RLS enabled, owner-only write policies)

CREATE TABLE IF NOT EXISTS public.platform_settings (
  id text PRIMARY KEY DEFAULT 'default',
  site_name text NOT NULL DEFAULT 'CrowdSolve',
  site_description text NOT NULL DEFAULT 'A community-powered platform where people publish real-world problems, contribute solutions, and collaborate.',
  logo_url text NULL,
  favicon_url text NULL,
  contact_email text NULL,
  social_links jsonb NOT NULL DEFAULT '{}'::jsonb,
  seo_title text NOT NULL DEFAULT 'CrowdSolve — Solve Together • Grow Together',
  seo_description text NOT NULL DEFAULT 'Discover real-world problems, contribute solutions, and collaborate.',
  terms_content text NULL,
  privacy_content text NULL,
  guidelines_content text NULL,
  registration_enabled boolean NOT NULL DEFAULT true,
  posting_enabled boolean NOT NULL DEFAULT true,
  comments_enabled boolean NOT NULL DEFAULT true,
  solutions_enabled boolean NOT NULL DEFAULT true,
  uploads_enabled boolean NOT NULL DEFAULT true,
  maintenance_mode boolean NOT NULL DEFAULT false,
  read_only_mode boolean NOT NULL DEFAULT false,
  emergency_lockdown boolean NOT NULL DEFAULT false,
  max_upload_mb integer NOT NULL DEFAULT 50 CHECK (max_upload_mb BETWEEN 1 AND 200),
  allowed_file_formats text[] NOT NULL DEFAULT ARRAY['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm','application/pdf'],
  homepage_sections jsonb NOT NULL DEFAULT '{"categories":true,"stories":true,"following_carousel":true,"featured_problems":true,"trending_problems":true,"popular_solutions":true,"contributors":true,"announcements":true}'::jsonb,
  feature_flags jsonb NOT NULL DEFAULT '{"stories":true,"polls":true,"video_uploads":true,"image_compression":true,"bookmarks":true,"follows":true,"notifications":true,"challenges":true}'::jsonb,
  updated_by uuid NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.platform_settings (id) VALUES ('default') ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS platform_settings_select_public ON public.platform_settings;
CREATE POLICY platform_settings_select_public ON public.platform_settings FOR SELECT USING (true);
DROP POLICY IF EXISTS platform_settings_write_owner ON public.platform_settings;
CREATE POLICY platform_settings_write_owner ON public.platform_settings
  FOR ALL USING (public.is_owner_super_admin()) WITH CHECK (public.is_owner_super_admin());

GRANT SELECT ON TABLE public.platform_settings TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.platform_settings TO authenticated;

CREATE TABLE IF NOT EXISTS public.homepage_banners (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 2 AND 160),
  message text NOT NULL CHECK (char_length(trim(message)) BETWEEN 2 AND 500),
  cta_label text NULL,
  cta_url text NULL,
  tone text NOT NULL DEFAULT 'info' CHECK (tone IN ('info', 'success', 'warning', 'error')),
  is_pinned boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  starts_at timestamptz NULL,
  ends_at timestamptz NULL,
  created_by uuid NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.homepage_banners ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS homepage_banners_select_public ON public.homepage_banners;
CREATE POLICY homepage_banners_select_public ON public.homepage_banners
  FOR SELECT USING (is_active = true OR public.is_owner_super_admin());
DROP POLICY IF EXISTS homepage_banners_write_owner ON public.homepage_banners;
CREATE POLICY homepage_banners_write_owner ON public.homepage_banners
  FOR ALL USING (public.is_owner_super_admin()) WITH CHECK (public.is_owner_super_admin());

GRANT SELECT ON TABLE public.homepage_banners TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.homepage_banners TO authenticated;

CREATE TABLE IF NOT EXISTS public.support_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  ticket_type text NOT NULL DEFAULT 'support' CHECK (ticket_type IN ('feedback', 'bug', 'feature', 'support', 'complaint')),
  subject text NOT NULL CHECK (char_length(trim(subject)) BETWEEN 3 AND 160),
  message text NOT NULL CHECK (char_length(trim(message)) BETWEEN 5 AND 2000),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved', 'closed')),
  admin_reply text NULL,
  replied_by uuid NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  replied_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS support_tickets_select_own_or_owner ON public.support_tickets;
CREATE POLICY support_tickets_select_own_or_owner ON public.support_tickets
  FOR SELECT USING (auth.uid() = user_id OR public.is_owner_super_admin());
DROP POLICY IF EXISTS support_tickets_insert_auth ON public.support_tickets;
CREATE POLICY support_tickets_insert_auth ON public.support_tickets
  FOR INSERT WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS support_tickets_update_owner ON public.support_tickets;
CREATE POLICY support_tickets_update_owner ON public.support_tickets
  FOR UPDATE USING (public.is_owner_super_admin()) WITH CHECK (public.is_owner_super_admin());
DROP POLICY IF EXISTS support_tickets_delete_owner ON public.support_tickets;
CREATE POLICY support_tickets_delete_owner ON public.support_tickets
  FOR DELETE USING (public.is_owner_super_admin());

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.support_tickets TO authenticated;

CREATE TABLE IF NOT EXISTS public.user_warnings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  issued_by uuid NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  reason text NOT NULL CHECK (char_length(trim(reason)) BETWEEN 3 AND 500),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.user_warnings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS user_warnings_select ON public.user_warnings;
CREATE POLICY user_warnings_select ON public.user_warnings
  FOR SELECT USING (auth.uid() = user_id OR public.is_owner_super_admin());
DROP POLICY IF EXISTS user_warnings_write_owner ON public.user_warnings;
CREATE POLICY user_warnings_write_owner ON public.user_warnings
  FOR ALL USING (public.is_owner_super_admin()) WITH CHECK (public.is_owner_super_admin());

GRANT SELECT, INSERT, DELETE ON TABLE public.user_warnings TO authenticated;

CREATE TABLE IF NOT EXISTS public.reputation_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  actor_id uuid NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  delta integer NOT NULL,
  previous_points integer NOT NULL,
  new_points integer NOT NULL,
  reason text NOT NULL CHECK (char_length(trim(reason)) BETWEEN 3 AND 400),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.reputation_history ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS reputation_history_select_owner ON public.reputation_history;
CREATE POLICY reputation_history_select_owner ON public.reputation_history
  FOR SELECT USING (auth.uid() = user_id OR public.is_owner_super_admin());
DROP POLICY IF EXISTS reputation_history_insert_owner ON public.reputation_history;
CREATE POLICY reputation_history_insert_owner ON public.reputation_history
  FOR INSERT WITH CHECK (public.is_owner_super_admin());

GRANT SELECT, INSERT ON TABLE public.reputation_history TO authenticated;

CREATE TABLE IF NOT EXISTS public.admin_login_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  email text NULL,
  status text NOT NULL DEFAULT 'success' CHECK (status IN ('success', 'failed', 'blocked')),
  user_agent text NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.admin_login_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS admin_login_logs_owner ON public.admin_login_logs;
CREATE POLICY admin_login_logs_owner ON public.admin_login_logs
  FOR ALL USING (public.is_owner_super_admin()) WITH CHECK (public.is_owner_super_admin());

GRANT SELECT, INSERT ON TABLE public.admin_login_logs TO authenticated;

CREATE TABLE IF NOT EXISTS public.scheduled_announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 2 AND 160),
  message text NOT NULL CHECK (char_length(trim(message)) BETWEEN 2 AND 1000),
  target_mode text NOT NULL DEFAULT 'all' CHECK (target_mode IN ('all', 'selected', 'group')),
  target_group text NULL,
  target_count integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'sent' CHECK (status IN ('scheduled', 'sent', 'cancelled')),
  scheduled_for timestamptz NULL,
  sent_at timestamptz NULL,
  created_by uuid NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.scheduled_announcements ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS scheduled_announcements_owner ON public.scheduled_announcements;
CREATE POLICY scheduled_announcements_owner ON public.scheduled_announcements
  FOR ALL USING (public.is_owner_super_admin()) WITH CHECK (public.is_owner_super_admin());

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.scheduled_announcements TO authenticated;

CREATE TABLE IF NOT EXISTS public.system_error_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source text NOT NULL DEFAULT 'app',
  severity text NOT NULL DEFAULT 'error' CHECK (severity IN ('info', 'warning', 'error', 'critical')),
  message text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.system_error_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS system_error_logs_owner ON public.system_error_logs;
CREATE POLICY system_error_logs_owner ON public.system_error_logs
  FOR SELECT USING (public.is_owner_super_admin());
DROP POLICY IF EXISTS system_error_logs_insert_auth ON public.system_error_logs;
CREATE POLICY system_error_logs_insert_auth ON public.system_error_logs
  FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);

GRANT SELECT, INSERT ON TABLE public.system_error_logs TO authenticated;

-- Allow owner super admin to manage categories directly
DROP POLICY IF EXISTS categories_owner_write ON public.categories;
CREATE POLICY categories_owner_write ON public.categories
  FOR ALL USING (public.is_owner_super_admin()) WITH CHECK (public.is_owner_super_admin());
GRANT INSERT, UPDATE, DELETE ON TABLE public.categories TO authenticated;

-- 4. Online heartbeat RPC
CREATE OR REPLACE FUNCTION public.touch_last_seen()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN;
  END IF;
  UPDATE public.profiles SET last_seen_at = now() WHERE id = auth.uid();
END;
$$;
GRANT EXECUTE ON FUNCTION public.touch_last_seen() TO authenticated;

-- 5. Complete Super Admin Dashboard KPIs + Time Series RPC
CREATE OR REPLACE FUNCTION public.admin_get_dashboard_stats(p_days int DEFAULT 14)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_days int := LEAST(GREATEST(coalesce(p_days, 14), 7), 90);
BEGIN
  IF NOT public.is_owner_super_admin() THEN
    RAISE EXCEPTION 'Forbidden: Super Admin owner access required';
  END IF;

  RETURN jsonb_build_object(
    'total_users', (SELECT count(*) FROM public.profiles WHERE deleted_at IS NULL),
    'active_users', (SELECT count(*) FROM public.profiles WHERE deleted_at IS NULL AND last_seen_at >= now() - interval '30 days'),
    'online_users', (SELECT count(*) FROM public.profiles WHERE deleted_at IS NULL AND last_seen_at >= now() - interval '5 minutes'),
    'new_users_today', (SELECT count(*) FROM public.profiles WHERE created_at >= date_trunc('day', now())),
    'suspended_users', (SELECT count(*) FROM public.profiles WHERE account_status = 'suspended' OR is_suspended = true),
    'banned_users', (SELECT count(*) FROM public.profiles WHERE account_status = 'banned'),
    'total_posts', (SELECT count(*) FROM public.problems WHERE deleted_at IS NULL),
    'total_problems', (SELECT count(*) FROM public.problems WHERE deleted_at IS NULL AND status IN ('open', 'in_progress', 'solved')),
    'unanswered_problems', (SELECT count(*) FROM public.problems WHERE deleted_at IS NULL AND accepted_solution_id IS NULL),
    'total_solutions', (SELECT count(*) FROM public.solutions WHERE deleted_at IS NULL),
    'total_comments', (SELECT count(*) FROM public.comments WHERE deleted_at IS NULL),
    'total_likes', (SELECT count(*) FROM public.post_likes) + (SELECT count(*) FROM public.comment_likes),
    'total_followers', (SELECT count(*) FROM public.user_follows),
    'total_reports', (SELECT count(*) FROM public.reports),
    'pending_reports', (SELECT count(*) FROM public.reports WHERE status = 'open'),
    'total_communities', (SELECT count(*) FROM public.communities),
    'total_media', (SELECT count(*) FROM public.post_media),
    'total_stories', (SELECT count(*) FROM public.stories WHERE expires_at > now()),
    'daily_posts', (SELECT count(*) FROM public.problems WHERE deleted_at IS NULL AND created_at >= now() - interval '24 hours'),
    'weekly_posts', (SELECT count(*) FROM public.problems WHERE deleted_at IS NULL AND created_at >= now() - interval '7 days'),
    'monthly_posts', (SELECT count(*) FROM public.problems WHERE deleted_at IS NULL AND created_at >= now() - interval '30 days'),
    'user_growth_series', coalesce((
      SELECT jsonb_agg(jsonb_build_object('day', d.day::text, 'count', d.cnt) ORDER BY d.day ASC)
      FROM (
        SELECT gs.day::date AS day, count(pr.id)::int AS cnt
        FROM generate_series(current_date - (v_days - 1), current_date, interval '1 day') AS gs(day)
        LEFT JOIN public.profiles pr ON pr.created_at::date = gs.day::date
        GROUP BY gs.day::date
      ) d
    ), '[]'::jsonb),
    'activity_series', coalesce((
      SELECT jsonb_agg(jsonb_build_object('day', d.day::text, 'posts', d.posts, 'comments', d.comments, 'solutions', d.solutions) ORDER BY d.day ASC)
      FROM (
        SELECT
          gs.day::date AS day,
          (SELECT count(*)::int FROM public.problems p WHERE p.created_at::date = gs.day::date) AS posts,
          (SELECT count(*)::int FROM public.comments c WHERE c.created_at::date = gs.day::date) AS comments,
          (SELECT count(*)::int FROM public.solutions s WHERE s.created_at::date = gs.day::date) AS solutions
        FROM generate_series(current_date - (v_days - 1), current_date, interval '1 day') AS gs(day)
      ) d
    ), '[]'::jsonb)
  );
END;
$$;
GRANT EXECUTE ON FUNCTION public.admin_get_dashboard_stats(int) TO authenticated;

-- 6. Super Admin User Management RPC
CREATE OR REPLACE FUNCTION public.admin_list_users(
  p_search text DEFAULT '',
  p_filter text DEFAULT 'all',
  p_limit int DEFAULT 50,
  p_offset int DEFAULT 0
)
RETURNS TABLE (
  id uuid,
  username text,
  display_name text,
  avatar_url text,
  bio text,
  role text,
  is_verified boolean,
  is_suspended boolean,
  account_status text,
  can_post boolean,
  can_comment boolean,
  can_message boolean,
  warn_count integer,
  suspended_until timestamptz,
  ban_reason text,
  last_seen_at timestamptz,
  created_at timestamptz,
  posts_count bigint,
  solutions_count bigint,
  comments_count bigint,
  followers_count bigint,
  following_count bigint,
  reputation integer
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_pat text := '%' || trim(coalesce(p_search, '')) || '%';
BEGIN
  IF NOT public.is_owner_super_admin() THEN
    RAISE EXCEPTION 'Forbidden: Super Admin owner access required';
  END IF;

  RETURN QUERY
  SELECT
    p.id,
    p.username,
    p.display_name,
    p.avatar_url,
    coalesce(p.bio, ''),
    coalesce((SELECT ur.role FROM public.user_roles ur WHERE ur.user_id = p.id LIMIT 1), coalesce(p.role, 'user')),
    coalesce(p.is_verified, false),
    coalesce(p.is_suspended, false),
    coalesce(p.account_status, 'active'),
    coalesce(p.can_post, true),
    coalesce(p.can_comment, true),
    coalesce(p.can_message, true),
    coalesce(p.warn_count, 0),
    p.suspended_until,
    p.ban_reason,
    p.last_seen_at,
    p.created_at,
    (SELECT count(*) FROM public.problems pr WHERE pr.author_id = p.id AND pr.deleted_at IS NULL),
    (SELECT count(*) FROM public.solutions s WHERE s.author_id = p.id AND s.deleted_at IS NULL),
    (SELECT count(*) FROM public.comments c WHERE c.author_id = p.id AND c.deleted_at IS NULL),
    (SELECT count(*) FROM public.user_follows uf WHERE uf.following_id = p.id),
    (SELECT count(*) FROM public.user_follows uf WHERE uf.follower_id = p.id),
    coalesce((SELECT up.total_points FROM public.user_points up WHERE up.user_id = p.id), 0)
  FROM public.profiles p
  WHERE (
    trim(coalesce(p_search, '')) = ''
    OR p.username ILIKE v_pat
    OR p.display_name ILIKE v_pat
    OR p.id::text ILIKE v_pat
  )
  AND (
    p_filter = 'all'
    OR (p_filter = 'active' AND p.account_status = 'active' AND NOT coalesce(p.is_suspended, false))
    OR (p_filter = 'verified' AND coalesce(p.is_verified, false) = true)
    OR (p_filter = 'suspended' AND (p.account_status = 'suspended' OR coalesce(p.is_suspended, false)))
    OR (p_filter = 'banned' AND p.account_status = 'banned')
    OR (p_filter = 'deleted' AND (p.account_status = 'deleted' OR p.deleted_at IS NOT NULL))
  )
  ORDER BY p.created_at DESC
  LIMIT LEAST(GREATEST(p_limit, 1), 100)
  OFFSET GREATEST(p_offset, 0);
END;
$$;
GRANT EXECUTE ON FUNCTION public.admin_list_users(text, text, int, int) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_update_user_controls(
  p_target_user_id uuid,
  p_action text,
  p_reason text DEFAULT '',
  p_display_name text DEFAULT NULL,
  p_username text DEFAULT NULL,
  p_bio text DEFAULT NULL,
  p_suspend_days int DEFAULT 7
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean_reason text := coalesce(nullif(trim(p_reason), ''), 'Admin action: ' || p_action);
BEGIN
  IF NOT public.is_owner_super_admin() THEN
    RAISE EXCEPTION 'Forbidden: Super Admin owner access required';
  END IF;

  PERFORM set_config('crowdsolve.trusted_rpc', 'on', true);

  IF p_action = 'verify' THEN
    UPDATE public.profiles SET is_verified = true WHERE id = p_target_user_id;
  ELSIF p_action = 'unverify' THEN
    UPDATE public.profiles SET is_verified = false WHERE id = p_target_user_id;
  ELSIF p_action = 'warn' THEN
    UPDATE public.profiles SET warn_count = coalesce(warn_count, 0) + 1 WHERE id = p_target_user_id;
    INSERT INTO public.user_warnings (user_id, issued_by, reason)
    VALUES (p_target_user_id, auth.uid(), v_clean_reason);
    INSERT INTO public.notifications (recipient_id, actor_id, type, title, message)
    VALUES (p_target_user_id, auth.uid(), 'system', 'Account warning', v_clean_reason);
  ELSIF p_action = 'suspend' THEN
    UPDATE public.profiles
    SET is_suspended = true,
        account_status = 'suspended',
        suspended_until = now() + make_interval(days => LEAST(GREATEST(coalesce(p_suspend_days, 7), 1), 365)),
        ban_reason = v_clean_reason
    WHERE id = p_target_user_id;
  ELSIF p_action = 'ban' THEN
    UPDATE public.profiles
    SET is_suspended = true,
        account_status = 'banned',
        suspended_until = NULL,
        can_post = false,
        can_comment = false,
        can_message = false,
        ban_reason = v_clean_reason
    WHERE id = p_target_user_id;
  ELSIF p_action = 'unban' THEN
    UPDATE public.profiles
    SET is_suspended = false,
        account_status = 'active',
        suspended_until = NULL,
        can_post = true,
        can_comment = true,
        can_message = true,
        ban_reason = NULL,
        deleted_at = NULL
    WHERE id = p_target_user_id;
  ELSIF p_action = 'toggle_post' THEN
    UPDATE public.profiles SET can_post = NOT coalesce(can_post, true) WHERE id = p_target_user_id;
  ELSIF p_action = 'toggle_comment' THEN
    UPDATE public.profiles SET can_comment = NOT coalesce(can_comment, true) WHERE id = p_target_user_id;
  ELSIF p_action = 'toggle_message' THEN
    UPDATE public.profiles SET can_message = NOT coalesce(can_message, true) WHERE id = p_target_user_id;
  ELSIF p_action = 'edit_profile' THEN
    UPDATE public.profiles
    SET display_name = coalesce(nullif(trim(p_display_name), ''), display_name),
        username = coalesce(nullif(lower(trim(p_username)), ''), username),
        bio = coalesce(p_bio, bio)
    WHERE id = p_target_user_id;
  ELSIF p_action = 'delete_account' THEN
    IF p_target_user_id = auth.uid() THEN
      RAISE EXCEPTION 'Cannot delete your own super admin account';
    END IF;
    UPDATE public.profiles
    SET account_status = 'deleted',
        is_suspended = true,
        can_post = false,
        can_comment = false,
        can_message = false,
        deleted_at = now(),
        ban_reason = v_clean_reason
    WHERE id = p_target_user_id;
    UPDATE public.problems SET deleted_at = now() WHERE author_id = p_target_user_id AND deleted_at IS NULL;
    UPDATE public.solutions SET deleted_at = now() WHERE author_id = p_target_user_id AND deleted_at IS NULL;
    UPDATE public.comments SET deleted_at = now() WHERE author_id = p_target_user_id AND deleted_at IS NULL;
  ELSE
    RAISE EXCEPTION 'Unknown admin user action: %', p_action;
  END IF;

  INSERT INTO public.moderation_logs (actor_id, action, target_type, target_id, reason)
  VALUES (auth.uid(), 'user_' || p_action, 'profile', p_target_user_id, v_clean_reason);

  RETURN jsonb_build_object('ok', true, 'user_id', p_target_user_id, 'action', p_action);
END;
$$;
GRANT EXECUTE ON FUNCTION public.admin_update_user_controls(uuid, text, text, text, text, text, int) TO authenticated;

-- 7. Content Management RPC (problems, solutions, comments)
CREATE OR REPLACE FUNCTION public.admin_manage_content(
  p_entity_type text,
  p_entity_id uuid,
  p_action text,
  p_reason text DEFAULT ''
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_reason text := coalesce(nullif(trim(p_reason), ''), 'Admin action: ' || p_action);
BEGIN
  IF NOT public.is_owner_super_admin() THEN
    RAISE EXCEPTION 'Forbidden: Super Admin owner access required';
  END IF;

  PERFORM set_config('crowdsolve.trusted_rpc', 'on', true);

  IF p_entity_type = 'problem' THEN
    IF p_action = 'delete' THEN UPDATE public.problems SET deleted_at = now() WHERE id = p_entity_id;
    ELSIF p_action = 'restore' THEN UPDATE public.problems SET deleted_at = NULL WHERE id = p_entity_id;
    ELSIF p_action = 'purge' THEN DELETE FROM public.problems WHERE id = p_entity_id;
    ELSIF p_action = 'pin' THEN UPDATE public.problems SET is_pinned = NOT coalesce(is_pinned, false) WHERE id = p_entity_id;
    ELSIF p_action = 'feature' THEN UPDATE public.problems SET is_featured = NOT coalesce(is_featured, false) WHERE id = p_entity_id;
    ELSIF p_action = 'lock_comments' THEN UPDATE public.problems SET comments_locked = NOT coalesce(comments_locked, false) WHERE id = p_entity_id;
    ELSIF p_action = 'disable_solutions' THEN UPDATE public.problems SET solutions_disabled = NOT coalesce(solutions_disabled, false) WHERE id = p_entity_id;
    ELSIF p_action = 'mark_solved' THEN UPDATE public.problems SET status = 'solved' WHERE id = p_entity_id;
    ELSIF p_action = 'mark_open' THEN UPDATE public.problems SET status = 'open', accepted_solution_id = NULL WHERE id = p_entity_id;
    ELSIF p_action = 'mark_spam' THEN UPDATE public.problems SET is_spam = NOT coalesce(is_spam, false) WHERE id = p_entity_id;
    ELSE RAISE EXCEPTION 'Invalid problem action: %', p_action;
    END IF;
  ELSIF p_entity_type = 'solution' THEN
    IF p_action = 'delete' THEN UPDATE public.solutions SET deleted_at = now() WHERE id = p_entity_id;
    ELSIF p_action = 'restore' THEN UPDATE public.solutions SET deleted_at = NULL WHERE id = p_entity_id;
    ELSIF p_action = 'purge' THEN DELETE FROM public.solutions WHERE id = p_entity_id;
    ELSIF p_action = 'pin' THEN UPDATE public.solutions SET is_pinned = NOT coalesce(is_pinned, false) WHERE id = p_entity_id;
    ELSIF p_action = 'feature' THEN UPDATE public.solutions SET is_featured = NOT coalesce(is_featured, false) WHERE id = p_entity_id;
    ELSIF p_action = 'mark_spam' THEN UPDATE public.solutions SET is_spam = NOT coalesce(is_spam, false) WHERE id = p_entity_id;
    ELSE RAISE EXCEPTION 'Invalid solution action: %', p_action;
    END IF;
  ELSIF p_entity_type = 'comment' THEN
    IF p_action = 'delete' THEN UPDATE public.comments SET deleted_at = now() WHERE id = p_entity_id;
    ELSIF p_action = 'restore' THEN UPDATE public.comments SET deleted_at = NULL WHERE id = p_entity_id;
    ELSIF p_action = 'purge' THEN DELETE FROM public.comments WHERE id = p_entity_id;
    ELSIF p_action = 'pin' THEN UPDATE public.comments SET is_pinned = NOT coalesce(is_pinned, false) WHERE id = p_entity_id;
    ELSIF p_action = 'mark_spam' THEN UPDATE public.comments SET is_spam = NOT coalesce(is_spam, false) WHERE id = p_entity_id;
    ELSE RAISE EXCEPTION 'Invalid comment action: %', p_action;
    END IF;
  ELSE
    RAISE EXCEPTION 'Invalid entity type: %', p_entity_type;
  END IF;

  INSERT INTO public.moderation_logs (actor_id, action, target_type, target_id, reason)
  VALUES (auth.uid(), p_entity_type || '_' || p_action, p_entity_type, p_entity_id, v_reason);

  RETURN jsonb_build_object('ok', true);
END;
$$;
GRANT EXECUTE ON FUNCTION public.admin_manage_content(text, uuid, text, text) TO authenticated;

-- 8. Reputation adjustment with mandatory reason
CREATE OR REPLACE FUNCTION public.admin_adjust_reputation(
  p_target_user_id uuid,
  p_delta integer,
  p_reason text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_prev int := 0;
  v_next int;
BEGIN
  IF NOT public.is_owner_super_admin() THEN
    RAISE EXCEPTION 'Forbidden: Super Admin owner access required';
  END IF;
  IF char_length(trim(coalesce(p_reason, ''))) < 3 THEN
    RAISE EXCEPTION 'A reason (3+ chars) is mandatory for reputation adjustments';
  END IF;

  SELECT total_points INTO v_prev FROM public.user_points WHERE user_id = p_target_user_id FOR UPDATE;
  IF NOT FOUND THEN
    v_prev := 0;
    INSERT INTO public.user_points (user_id, total_points) VALUES (p_target_user_id, 0);
  END IF;

  v_next := GREATEST(v_prev + p_delta, 0);
  UPDATE public.user_points SET total_points = v_next, updated_at = now() WHERE user_id = p_target_user_id;

  INSERT INTO public.reputation_history (user_id, actor_id, delta, previous_points, new_points, reason)
  VALUES (p_target_user_id, auth.uid(), p_delta, v_prev, v_next, trim(p_reason));

  INSERT INTO public.moderation_logs (actor_id, action, target_type, target_id, reason)
  VALUES (auth.uid(), 'reputation_adjust', 'profile', p_target_user_id, format('%s pts: %s', p_delta, trim(p_reason)));

  RETURN jsonb_build_object('user_id', p_target_user_id, 'previous_points', v_prev, 'new_points', v_next);
END;
$$;
GRANT EXECUTE ON FUNCTION public.admin_adjust_reputation(uuid, integer, text) TO authenticated;

-- 9. Broadcast Notifications RPC
CREATE OR REPLACE FUNCTION public.admin_broadcast_notification(
  p_title text,
  p_message text,
  p_target_mode text DEFAULT 'all',
  p_target_user_ids uuid[] DEFAULT ARRAY[]::uuid[],
  p_target_group text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count int := 0;
BEGIN
  IF NOT public.is_owner_super_admin() THEN
    RAISE EXCEPTION 'Forbidden: Super Admin owner access required';
  END IF;

  WITH targets AS (
    SELECT p.id
    FROM public.profiles p
    WHERE p.deleted_at IS NULL
      AND (
        p_target_mode = 'all'
        OR (p_target_mode = 'selected' AND p.id = ANY(p_target_user_ids))
        OR (p_target_mode = 'group' AND p_target_group = 'verified' AND coalesce(p.is_verified, false) = true)
        OR (p_target_mode = 'group' AND p_target_group = 'suspended' AND coalesce(p.is_suspended, false) = true)
      )
  )
  INSERT INTO public.notifications (recipient_id, actor_id, type, title, message)
  SELECT t.id, auth.uid(), 'system', left(trim(p_title), 160), left(trim(p_message), 500)
  FROM targets t;

  GET DIAGNOSTICS v_count = ROW_COUNT;

  INSERT INTO public.scheduled_announcements (title, message, target_mode, target_group, target_count, status, sent_at, created_by)
  VALUES (trim(p_title), trim(p_message), p_target_mode, p_target_group, v_count, 'sent', now(), auth.uid());

  INSERT INTO public.moderation_logs (actor_id, action, target_type, reason)
  VALUES (auth.uid(), 'broadcast_notification', 'notifications', format('Sent "%s" to %s users', left(trim(p_title), 60), v_count));

  RETURN jsonb_build_object('sent_count', v_count);
END;
$$;
GRANT EXECUTE ON FUNCTION public.admin_broadcast_notification(text, text, text, uuid[], text) TO authenticated;

-- 10. System Health & Storage Diagnostics RPC
CREATE OR REPLACE FUNCTION public.admin_get_system_health()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_owner_super_admin() THEN
    RAISE EXCEPTION 'Forbidden: Super Admin owner access required';
  END IF;

  RETURN jsonb_build_object(
    'db_status', 'healthy',
    'checked_at', now(),
    'tables', jsonb_build_object(
      'profiles', (SELECT count(*) FROM public.profiles),
      'problems', (SELECT count(*) FROM public.problems),
      'solutions', (SELECT count(*) FROM public.solutions),
      'comments', (SELECT count(*) FROM public.comments),
      'post_likes', (SELECT count(*) FROM public.post_likes),
      'comment_likes', (SELECT count(*) FROM public.comment_likes),
      'user_follows', (SELECT count(*) FROM public.user_follows),
      'stories', (SELECT count(*) FROM public.stories),
      'polls', (SELECT count(*) FROM public.polls),
      'reports', (SELECT count(*) FROM public.reports),
      'notifications', (SELECT count(*) FROM public.notifications),
      'moderation_logs', (SELECT count(*) FROM public.moderation_logs)
    ),
    'storage', jsonb_build_object(
      'post_media_files', (SELECT count(*) FROM public.post_media),
      'post_media_bytes', coalesce((SELECT sum(size_bytes) FROM public.post_media), 0),
      'image_count', (SELECT count(*) FROM public.post_media WHERE media_type = 'image'),
      'video_count', (SELECT count(*) FROM public.post_media WHERE media_type = 'video'),
      'active_stories', (SELECT count(*) FROM public.stories WHERE expires_at > now())
    ),
    'trash', jsonb_build_object(
      'deleted_problems', (SELECT count(*) FROM public.problems WHERE deleted_at IS NOT NULL),
      'deleted_solutions', (SELECT count(*) FROM public.solutions WHERE deleted_at IS NOT NULL),
      'deleted_comments', (SELECT count(*) FROM public.comments WHERE deleted_at IS NOT NULL),
      'deleted_accounts', (SELECT count(*) FROM public.profiles WHERE deleted_at IS NOT NULL OR account_status = 'deleted')
    ),
    'errors_last_24h', (SELECT count(*) FROM public.system_error_logs WHERE created_at >= now() - interval '24 hours')
  );
END;
$$;
GRANT EXECUTE ON FUNCTION public.admin_get_system_health() TO authenticated;
