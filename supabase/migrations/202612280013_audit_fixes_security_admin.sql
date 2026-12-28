-- CrowdSolve — Migration 013: End-to-End Audit Fixes (Governance Triggers, Owner Safety, Admin RPCs)
-- Idempotent and safe to re-run. Zero AI dependencies. Strict owner-only authorization via
-- public.is_owner_super_admin() (ekanshtwr@gmail.com + super_admin role).

-- 1. Enforce server-side image-only MIME types & 10 MB limits across active buckets (keeping GIF)
UPDATE storage.buckets
SET
  file_size_limit = 10485760,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif']
WHERE id IN ('stories', 'avatars', 'challenge-images', 'message-media', 'post-images', 'image-thumbnails', 'profile-media');

UPDATE storage.buckets
SET
  file_size_limit = 10485760,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif', 'application/pdf']
WHERE id IN ('post-media', 'solution-attachments', 'attachments');

UPDATE public.platform_settings
SET
  max_upload_mb = 10,
  allowed_file_formats = ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif', 'application/pdf'],
  feature_flags = COALESCE(feature_flags, '{}'::jsonb) || '{"video_uploads":false,"reels":false}'::jsonb
WHERE id = 'default';

-- 2. Server-side governance enforcement triggers (respects Admin toggles & user restrictions)
CREATE OR REPLACE FUNCTION public.enforce_problem_insert_governance()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_settings record;
  v_profile record;
BEGIN
  IF public.is_owner_super_admin() THEN
    RETURN NEW;
  END IF;

  SELECT posting_enabled, read_only_mode, emergency_lockdown
  INTO v_settings
  FROM public.platform_settings
  WHERE id = 'default';

  IF FOUND THEN
    IF coalesce(v_settings.emergency_lockdown, false) OR coalesce(v_settings.read_only_mode, false) THEN
      RAISE EXCEPTION 'Platform is temporarily in read-only or lockdown mode.';
    END IF;
    IF NOT coalesce(v_settings.posting_enabled, true) THEN
      RAISE EXCEPTION 'New posts are temporarily paused by administrators.';
    END IF;
  END IF;

  SELECT is_suspended, account_status, can_post, deleted_at
  INTO v_profile
  FROM public.profiles
  WHERE id = NEW.author_id;

  IF NOT FOUND OR v_profile.deleted_at IS NOT NULL THEN
    RAISE EXCEPTION 'Account is inactive.';
  END IF;
  IF coalesce(v_profile.is_suspended, false) OR v_profile.account_status IN ('suspended', 'banned', 'deleted') THEN
    RAISE EXCEPTION 'Your account is restricted from creating posts.';
  END IF;
  IF NOT coalesce(v_profile.can_post, true) THEN
    RAISE EXCEPTION 'Posting permission has been restricted on your account.';
  END IF;

  IF NEW.post_type = 'video' THEN
    RAISE EXCEPTION 'Video posts are not supported on this image-only platform.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_problem_insert_governance ON public.problems;
CREATE TRIGGER trg_enforce_problem_insert_governance
  BEFORE INSERT ON public.problems
  FOR EACH ROW EXECUTE FUNCTION public.enforce_problem_insert_governance();

CREATE OR REPLACE FUNCTION public.enforce_solution_insert_governance()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_settings record;
  v_profile record;
  v_disabled boolean;
BEGIN
  IF public.is_owner_super_admin() THEN
    RETURN NEW;
  END IF;

  SELECT solutions_enabled, read_only_mode, emergency_lockdown
  INTO v_settings
  FROM public.platform_settings
  WHERE id = 'default';

  IF FOUND THEN
    IF coalesce(v_settings.emergency_lockdown, false) OR coalesce(v_settings.read_only_mode, false) THEN
      RAISE EXCEPTION 'Platform is temporarily in read-only or lockdown mode.';
    END IF;
    IF NOT coalesce(v_settings.solutions_enabled, true) THEN
      RAISE EXCEPTION 'Solution submissions are temporarily paused by administrators.';
    END IF;
  END IF;

  SELECT is_suspended, account_status, can_post, deleted_at
  INTO v_profile
  FROM public.profiles
  WHERE id = NEW.author_id;

  IF NOT FOUND OR v_profile.deleted_at IS NOT NULL THEN
    RAISE EXCEPTION 'Account is inactive.';
  END IF;
  IF coalesce(v_profile.is_suspended, false) OR v_profile.account_status IN ('suspended', 'banned', 'deleted') THEN
    RAISE EXCEPTION 'Your account is restricted from submitting solutions.';
  END IF;
  IF NOT coalesce(v_profile.can_post, true) THEN
    RAISE EXCEPTION 'Posting permission has been restricted on your account.';
  END IF;

  SELECT solutions_disabled INTO v_disabled FROM public.problems WHERE id = NEW.problem_id;
  IF coalesce(v_disabled, false) THEN
    RAISE EXCEPTION 'Solutions are disabled by moderators for this post.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_solution_insert_governance ON public.solutions;
CREATE TRIGGER trg_enforce_solution_insert_governance
  BEFORE INSERT ON public.solutions
  FOR EACH ROW EXECUTE FUNCTION public.enforce_solution_insert_governance();

CREATE OR REPLACE FUNCTION public.enforce_comment_insert_governance()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_settings record;
  v_profile record;
  v_locked boolean;
BEGIN
  IF public.is_owner_super_admin() THEN
    RETURN NEW;
  END IF;

  SELECT comments_enabled, read_only_mode, emergency_lockdown
  INTO v_settings
  FROM public.platform_settings
  WHERE id = 'default';

  IF FOUND THEN
    IF coalesce(v_settings.emergency_lockdown, false) OR coalesce(v_settings.read_only_mode, false) THEN
      RAISE EXCEPTION 'Platform is temporarily in read-only or lockdown mode.';
    END IF;
    IF NOT coalesce(v_settings.comments_enabled, true) THEN
      RAISE EXCEPTION 'Comments are temporarily paused by administrators.';
    END IF;
  END IF;

  SELECT is_suspended, account_status, can_comment, deleted_at
  INTO v_profile
  FROM public.profiles
  WHERE id = NEW.author_id;

  IF NOT FOUND OR v_profile.deleted_at IS NOT NULL THEN
    RAISE EXCEPTION 'Account is inactive.';
  END IF;
  IF coalesce(v_profile.is_suspended, false) OR v_profile.account_status IN ('suspended', 'banned', 'deleted') THEN
    RAISE EXCEPTION 'Your account is restricted from commenting.';
  END IF;
  IF NOT coalesce(v_profile.can_comment, true) THEN
    RAISE EXCEPTION 'Commenting permission has been restricted on your account.';
  END IF;

  IF NEW.problem_id IS NOT NULL THEN
    SELECT comments_locked INTO v_locked FROM public.problems WHERE id = NEW.problem_id;
    IF coalesce(v_locked, false) THEN
      RAISE EXCEPTION 'Comments are locked by moderators for this post.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_comment_insert_governance ON public.comments;
CREATE TRIGGER trg_enforce_comment_insert_governance
  BEFORE INSERT ON public.comments
  FOR EACH ROW EXECUTE FUNCTION public.enforce_comment_insert_governance();

-- 3. Reject video uploads at the database row layer across post_media, solution_media, stories, messages
CREATE OR REPLACE FUNCTION public.enforce_image_only_media_row()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_settings record;
BEGIN
  IF coalesce(NEW.media_type, '') = 'video' OR lower(coalesce(NEW.mime_type, '')) LIKE 'video/%' THEN
    RAISE EXCEPTION 'Video uploads are disabled. CrowdSolve is an image-only platform.';
  END IF;

  IF NOT public.is_owner_super_admin() THEN
    SELECT uploads_enabled, read_only_mode, emergency_lockdown
    INTO v_settings
    FROM public.platform_settings
    WHERE id = 'default';
    IF FOUND THEN
      IF coalesce(v_settings.emergency_lockdown, false) OR coalesce(v_settings.read_only_mode, false) OR NOT coalesce(v_settings.uploads_enabled, true) THEN
        RAISE EXCEPTION 'Uploads are temporarily disabled by administrators.';
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_post_media_image_only ON public.post_media;
CREATE TRIGGER trg_post_media_image_only
  BEFORE INSERT ON public.post_media
  FOR EACH ROW EXECUTE FUNCTION public.enforce_image_only_media_row();

DROP TRIGGER IF EXISTS trg_solution_media_image_only ON public.solution_media;
CREATE TRIGGER trg_solution_media_image_only
  BEFORE INSERT ON public.solution_media
  FOR EACH ROW EXECUTE FUNCTION public.enforce_image_only_media_row();

CREATE OR REPLACE FUNCTION public.enforce_image_only_story_row()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF coalesce(NEW.media_type, '') = 'video' THEN
    RAISE EXCEPTION 'Video stories are disabled. CrowdSolve supports image stories only.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_stories_image_only ON public.stories;
CREATE TRIGGER trg_stories_image_only
  BEFORE INSERT ON public.stories
  FOR EACH ROW EXECUTE FUNCTION public.enforce_image_only_story_row();

CREATE OR REPLACE FUNCTION public.enforce_image_only_message_row()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_settings record;
BEGIN
  IF coalesce(NEW.message_type, '') = 'video' THEN
    RAISE EXCEPTION 'Video messages are disabled. Send text or images instead.';
  END IF;
  IF NOT public.is_owner_super_admin() THEN
    SELECT read_only_mode, emergency_lockdown
    INTO v_settings
    FROM public.platform_settings
    WHERE id = 'default';
    IF FOUND AND (coalesce(v_settings.emergency_lockdown, false) OR coalesce(v_settings.read_only_mode, false)) THEN
      RAISE EXCEPTION 'Messaging is temporarily paused during maintenance.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_messages_image_only ON public.messages;
CREATE TRIGGER trg_messages_image_only
  BEFORE INSERT ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.enforce_image_only_message_row();

-- 4. Fix admin_list_users role precedence (deterministic highest-privilege role)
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
    coalesce(
      (
        SELECT ur.role
        FROM public.user_roles ur
        WHERE ur.user_id = p.id
        ORDER BY CASE ur.role
          WHEN 'super_admin' THEN 1
          WHEN 'admin' THEN 2
          WHEN 'moderator' THEN 3
          ELSE 4
        END
        LIMIT 1
      ),
      coalesce(p.role, 'user')
    ),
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

-- 5. Patch admin_update_user_controls to prevent owner self-lockout (suspend/ban/delete)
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

  IF p_target_user_id = auth.uid() AND p_action IN ('suspend', 'ban', 'delete_account') THEN
    RAISE EXCEPTION 'Cannot suspend, ban, or delete your own Super Admin account';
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

-- 6. Update admin_get_system_health (image-only, adds messaging/communities/security tables)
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
      'communities', (SELECT count(*) FROM public.communities),
      'conversations', (SELECT count(*) FROM public.conversations),
      'messages', (SELECT count(*) FROM public.messages),
      'stories', (SELECT count(*) FROM public.stories),
      'polls', (SELECT count(*) FROM public.polls),
      'reports', (SELECT count(*) FROM public.reports),
      'notifications', (SELECT count(*) FROM public.notifications),
      'moderation_logs', (SELECT count(*) FROM public.moderation_logs),
      'audit_log_chain', (SELECT count(*) FROM public.audit_log_chain),
      'user_sessions', (SELECT count(*) FROM public.user_sessions)
    ),
    'storage', jsonb_build_object(
      'post_media_files', (SELECT count(*) FROM public.post_media),
      'post_media_bytes', coalesce((SELECT sum(size_bytes) FROM public.post_media), 0),
      'image_count', (SELECT count(*) FROM public.post_media WHERE media_type = 'image'),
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

-- 7. Owner-only individual user inspection RPC (strictly excludes private DM contents)
CREATE OR REPLACE FUNCTION public.admin_get_user_details(p_target_user_id uuid)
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
    'posts', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id', p.id, 'title', p.title, 'status', p.status, 'is_spam', coalesce(p.is_spam, false),
        'deleted_at', p.deleted_at, 'created_at', p.created_at
      ) ORDER BY p.created_at DESC)
      FROM (SELECT * FROM public.problems WHERE author_id = p_target_user_id ORDER BY created_at DESC LIMIT 25) p
    ), '[]'::jsonb),
    'solutions', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id', s.id, 'problem_id', s.problem_id, 'title', s.title, 'votes_score', s.votes_score,
        'is_spam', coalesce(s.is_spam, false), 'deleted_at', s.deleted_at, 'created_at', s.created_at
      ) ORDER BY s.created_at DESC)
      FROM (SELECT * FROM public.solutions WHERE author_id = p_target_user_id ORDER BY created_at DESC LIMIT 25) s
    ), '[]'::jsonb),
    'comments', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id', c.id, 'problem_id', c.problem_id, 'content', c.content,
        'is_spam', coalesce(c.is_spam, false), 'deleted_at', c.deleted_at, 'created_at', c.created_at
      ) ORDER BY c.created_at DESC)
      FROM (SELECT * FROM public.comments WHERE author_id = p_target_user_id ORDER BY created_at DESC LIMIT 25) c
    ), '[]'::jsonb),
    'warnings', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id', w.id, 'reason', w.reason, 'created_at', w.created_at
      ) ORDER BY w.created_at DESC)
      FROM (SELECT * FROM public.user_warnings WHERE user_id = p_target_user_id ORDER BY created_at DESC LIMIT 25) w
    ), '[]'::jsonb),
    'reputation_history', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id', r.id, 'delta', r.delta, 'previous_points', r.previous_points,
        'new_points', r.new_points, 'reason', r.reason, 'created_at', r.created_at
      ) ORDER BY r.created_at DESC)
      FROM (SELECT * FROM public.reputation_history WHERE user_id = p_target_user_id ORDER BY created_at DESC LIMIT 25) r
    ), '[]'::jsonb),
    'activity_logs', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id', a.id, 'event_type', a.event_type, 'summary', a.summary, 'created_at', a.created_at
      ) ORDER BY a.created_at DESC)
      FROM (SELECT * FROM public.activity_logs WHERE actor_id = p_target_user_id ORDER BY created_at DESC LIMIT 25) a
    ), '[]'::jsonb)
  );
END;
$$;
GRANT EXECUTE ON FUNCTION public.admin_get_user_details(uuid) TO authenticated;

-- 8. Owner-only messaging safety aggregate stats RPC (ZERO message body or attachment exposure)
CREATE OR REPLACE FUNCTION public.admin_get_messaging_safety_stats()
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
    'total_conversations', (SELECT count(*) FROM public.conversations),
    'total_messages', (SELECT count(*) FROM public.messages WHERE deleted_at IS NULL),
    'pending_requests', (SELECT count(*) FROM public.conversation_participants WHERE request_status = 'pending'),
    'dm_restricted_users', (SELECT count(*) FROM public.profiles WHERE coalesce(can_message, true) = false AND deleted_at IS NULL),
    'open_user_reports', (SELECT count(*) FROM public.reports WHERE target_type = 'profile' AND status = 'open'),
    'total_user_blocks', (SELECT count(*) FROM public.user_blocks)
  );
END;
$$;
GRANT EXECUTE ON FUNCTION public.admin_get_messaging_safety_stats() TO authenticated;

-- 9. Clean owner-only delete policies for communities & post_media moderation
DROP POLICY IF EXISTS post_media_owner_admin_delete ON public.post_media;
CREATE POLICY post_media_owner_admin_delete ON public.post_media
  FOR DELETE TO authenticated
  USING (public.is_owner_super_admin());

DROP POLICY IF EXISTS communities_owner_admin_delete ON public.communities;
CREATE POLICY communities_owner_admin_delete ON public.communities
  FOR DELETE TO authenticated
  USING (public.is_owner_super_admin());

-- 10. Harden reports constraint back to non-video targets (only if no legacy video rows exist)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.reports WHERE target_type IN ('video', 'video_comment')
  ) THEN
    ALTER TABLE public.reports DROP CONSTRAINT IF EXISTS reports_target_type_check;
    ALTER TABLE public.reports
      ADD CONSTRAINT reports_target_type_check
      CHECK (target_type IN ('problem', 'solution', 'comment', 'community', 'profile'));
  END IF;
END $$;
