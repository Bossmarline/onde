-- Crowd Solve — Migration 005: 4-Tier RBAC (`user_roles`), Challenges, Rewards,
-- User Points, Activity Logs, Admin Moderation Policies & Storage Buckets.
-- Engine: PostgreSQL (Supabase)
-- Non-destructive extension to Migrations 001-004.

-- ---------------------------------------------------------------------------
-- 1. Dedicated 4-Tier RBAC Table (`user_roles`)
-- Roles: super_admin | admin | moderator | user
-- Default registration ALWAYS assigns 'user'.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_roles (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'user'
    CHECK (role IN ('super_admin', 'admin', 'moderator', 'user')),
  assigned_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_user_roles_updated_at ON public.user_roles;
CREATE TRIGGER trg_user_roles_updated_at
  BEFORE UPDATE ON public.user_roles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Backfill existing profiles safely as normal 'user' (or preserve existing moderator/admin)
INSERT INTO public.user_roles (user_id, role)
SELECT
  id,
  CASE
    WHEN role IN ('admin', 'moderator') THEN role
    ELSE 'user'
  END
FROM public.profiles
ON CONFLICT (user_id) DO NOTHING;

-- Update handle_new_user() to ALWAYS provision profiles + user_roles = 'user'
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  base_username text;
  final_username text;
BEGIN
  base_username := lower(regexp_replace(split_part(coalesce(NEW.email, 'member'), '@', 1), '[^a-z0-9_]', '_', 'g'));
  IF char_length(base_username) < 3 THEN
    base_username := 'user_' || substr(replace(NEW.id::text, '-', ''), 1, 8);
  END IF;
  final_username := left(base_username, 22) || '_' || substr(replace(NEW.id::text, '-', ''), 1, 6);

  INSERT INTO public.profiles (id, username, display_name, avatar_url)
  VALUES (
    NEW.id,
    final_username,
    left(coalesce(nullif(trim(NEW.raw_user_meta_data ->> 'display_name'), ''), split_part(coalesce(NEW.email, 'Member'), '@', 1)), 80),
    nullif(NEW.raw_user_meta_data ->> 'avatar_url', '')
  )
  ON CONFLICT (id) DO NOTHING;

  -- Default role on public signup is ALWAYS 'user'. Admin roles require trusted RPC/SQL.
  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'user')
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.user_points (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
EXCEPTION
  WHEN undefined_table THEN
    -- Allows safe execution even if ordered ahead of user_points creation in partial runs
    RETURN NEW;
END;
$$;

-- Upgrade authoritative has_role() to check user_roles + non-suspended profile
CREATE OR REPLACE FUNCTION public.has_role(required_roles text[])
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    JOIN public.profiles p ON p.id = ur.user_id
    WHERE ur.user_id = auth.uid()
      AND p.is_suspended = false
      AND (
        ur.role = 'super_admin'
        OR ur.role = ANY(required_roles)
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.get_my_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (
      SELECT CASE WHEN p.is_suspended THEN 'suspended' ELSE ur.role END
      FROM public.user_roles ur
      JOIN public.profiles p ON p.id = ur.user_id
      WHERE ur.user_id = auth.uid()
    ),
    'user'
  );
$$;

REVOKE ALL ON FUNCTION public.has_role(text[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.has_role(text[]) TO authenticated;
REVOKE ALL ON FUNCTION public.get_my_role() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_my_role() TO authenticated;

-- ---------------------------------------------------------------------------
-- 2. Challenge Categories, Challenges & Challenge Submissions
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.challenge_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  slug text NOT NULL UNIQUE,
  description text NOT NULL DEFAULT '',
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT challenge_categories_slug_fmt CHECK (slug ~ '^[a-z0-9-]+$')
);

CREATE TABLE IF NOT EXISTS public.challenges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  title text NOT NULL,
  short_description text NOT NULL DEFAULT '',
  description text NOT NULL,
  category_id uuid REFERENCES public.challenge_categories(id) ON DELETE SET NULL,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  image_url text,
  status text NOT NULL DEFAULT 'open'
    CHECK (status IN ('draft', 'open', 'judging', 'completed', 'archived')),
  participants_count integer NOT NULL DEFAULT 0,
  deadline_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT challenges_title_len CHECK (char_length(trim(title)) BETWEEN 5 AND 160),
  CONSTRAINT challenges_slug_fmt CHECK (slug ~ '^[a-z0-9-]+$')
);

CREATE INDEX IF NOT EXISTS challenges_status_deadline_idx
  ON public.challenges (status, deadline_at ASC NULLS LAST);

CREATE TABLE IF NOT EXISTS public.challenge_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  challenge_id uuid NOT NULL REFERENCES public.challenges(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title text NOT NULL,
  summary text NOT NULL,
  attachment_path text,
  status text NOT NULL DEFAULT 'submitted'
    CHECK (status IN ('submitted', 'under_review', 'accepted', 'declined')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT challenge_submissions_unique UNIQUE (challenge_id, author_id)
);

CREATE OR REPLACE FUNCTION public.sync_challenge_participants()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE public.challenges SET participants_count = participants_count + 1 WHERE id = NEW.challenge_id;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE public.challenges SET participants_count = GREATEST(0, participants_count - 1) WHERE id = OLD.challenge_id;
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_challenge_participants ON public.challenge_submissions;
CREATE TRIGGER trg_sync_challenge_participants
  AFTER INSERT OR DELETE ON public.challenge_submissions
  FOR EACH ROW EXECUTE FUNCTION public.sync_challenge_participants();

DROP TRIGGER IF EXISTS trg_challenge_categories_updated_at ON public.challenge_categories;
CREATE TRIGGER trg_challenge_categories_updated_at
  BEFORE UPDATE ON public.challenge_categories
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_challenges_updated_at ON public.challenges;
CREATE TRIGGER trg_challenges_updated_at
  BEFORE UPDATE ON public.challenges
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_challenge_submissions_updated_at ON public.challenge_submissions;
CREATE TRIGGER trg_challenge_submissions_updated_at
  BEFORE UPDATE ON public.challenge_submissions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 3. Rewards, Server-Managed User Points & Immutable Activity Logs
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.rewards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  points_threshold integer NOT NULL DEFAULT 0 CHECK (points_threshold >= 0),
  badge_icon text NOT NULL DEFAULT 'award',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.user_points (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  total_points integer NOT NULL DEFAULT 0 CHECK (total_points >= 0),
  solutions_submitted integer NOT NULL DEFAULT 0 CHECK (solutions_submitted >= 0),
  solutions_accepted integer NOT NULL DEFAULT 0 CHECK (solutions_accepted >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS user_points_leaderboard_idx
  ON public.user_points (total_points DESC);

-- Server-only points awards on solution submission / acceptance
CREATE OR REPLACE FUNCTION public.award_solution_points()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' AND NEW.deleted_at IS NULL THEN
    INSERT INTO public.user_points (user_id, total_points, solutions_submitted)
    VALUES (NEW.author_id, 10, 1)
    ON CONFLICT (user_id) DO UPDATE SET
      total_points = public.user_points.total_points + 10,
      solutions_submitted = public.user_points.solutions_submitted + 1,
      updated_at = now();
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_award_solution_points ON public.solutions;
CREATE TRIGGER trg_award_solution_points
  AFTER INSERT ON public.solutions
  FOR EACH ROW EXECUTE FUNCTION public.award_solution_points();

CREATE TABLE IF NOT EXISTS public.activity_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  event_type text NOT NULL,
  entity_type text,
  entity_id uuid,
  summary text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS activity_logs_created_idx
  ON public.activity_logs (created_at DESC);

-- ---------------------------------------------------------------------------
-- 4. Enable RLS & Least-Privilege Policies on New Tables
-- ---------------------------------------------------------------------------
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.challenge_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.challenge_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rewards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_points ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;

-- user_roles: user sees ONLY their own role; admin/super_admin see all; ZERO direct client writes!
DROP POLICY IF EXISTS user_roles_select_own_or_admin ON public.user_roles;
CREATE POLICY user_roles_select_own_or_admin
  ON public.user_roles FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.has_role(ARRAY['admin', 'super_admin']));

-- challenge_categories: public read active; admin/super_admin manage
DROP POLICY IF EXISTS challenge_categories_public_read ON public.challenge_categories;
CREATE POLICY challenge_categories_public_read
  ON public.challenge_categories FOR SELECT
  USING (is_active = true OR public.has_role(ARRAY['admin', 'super_admin']));

DROP POLICY IF EXISTS challenge_categories_admin_all ON public.challenge_categories;
CREATE POLICY challenge_categories_admin_all
  ON public.challenge_categories FOR ALL TO authenticated
  USING (public.has_role(ARRAY['admin', 'super_admin']))
  WITH CHECK (public.has_role(ARRAY['admin', 'super_admin']));

-- challenges: public read non-draft; authenticated create; owner or admin update
DROP POLICY IF EXISTS challenges_public_read ON public.challenges;
CREATE POLICY challenges_public_read
  ON public.challenges FOR SELECT
  USING (
    status IN ('open', 'judging', 'completed')
    OR (auth.uid() IS NOT NULL AND created_by = auth.uid())
    OR public.has_role(ARRAY['admin', 'moderator', 'super_admin'])
  );

DROP POLICY IF EXISTS challenges_insert_auth ON public.challenges;
CREATE POLICY challenges_insert_auth
  ON public.challenges FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = created_by);

DROP POLICY IF EXISTS challenges_update_owner_or_admin ON public.challenges;
CREATE POLICY challenges_update_owner_or_admin
  ON public.challenges FOR UPDATE TO authenticated
  USING (auth.uid() = created_by OR public.has_role(ARRAY['admin', 'super_admin']))
  WITH CHECK (auth.uid() = created_by OR public.has_role(ARRAY['admin', 'super_admin']));

-- challenge_submissions: visible to author, challenge owner, or mod/admin
DROP POLICY IF EXISTS challenge_submissions_select ON public.challenge_submissions;
CREATE POLICY challenge_submissions_select
  ON public.challenge_submissions FOR SELECT TO authenticated
  USING (
    auth.uid() = author_id
    OR public.has_role(ARRAY['admin', 'moderator', 'super_admin'])
    OR EXISTS (
      SELECT 1 FROM public.challenges c
      WHERE c.id = challenge_submissions.challenge_id AND c.created_by = auth.uid()
    )
  );

DROP POLICY IF EXISTS challenge_submissions_insert_own ON public.challenge_submissions;
CREATE POLICY challenge_submissions_insert_own
  ON public.challenge_submissions FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = author_id);

DROP POLICY IF EXISTS challenge_submissions_update_own_or_admin ON public.challenge_submissions;
CREATE POLICY challenge_submissions_update_own_or_admin
  ON public.challenge_submissions FOR UPDATE TO authenticated
  USING (auth.uid() = author_id OR public.has_role(ARRAY['admin', 'moderator', 'super_admin']))
  WITH CHECK (auth.uid() = author_id OR public.has_role(ARRAY['admin', 'moderator', 'super_admin']));

-- rewards: public read active; admin/super_admin manage
DROP POLICY IF EXISTS rewards_public_read ON public.rewards;
CREATE POLICY rewards_public_read
  ON public.rewards FOR SELECT
  USING (is_active = true OR public.has_role(ARRAY['admin', 'super_admin']));

DROP POLICY IF EXISTS rewards_admin_all ON public.rewards;
CREATE POLICY rewards_admin_all
  ON public.rewards FOR ALL TO authenticated
  USING (public.has_role(ARRAY['admin', 'super_admin']))
  WITH CHECK (public.has_role(ARRAY['admin', 'super_admin']));

-- user_points: public read for leaderboard; ZERO direct client writes!
DROP POLICY IF EXISTS user_points_public_read ON public.user_points;
CREATE POLICY user_points_public_read
  ON public.user_points FOR SELECT USING (true);

-- activity_logs: admin/moderator read only; strictly append-only via server RPC/triggers
DROP POLICY IF EXISTS activity_logs_admin_read ON public.activity_logs;
CREATE POLICY activity_logs_admin_read
  ON public.activity_logs FOR SELECT TO authenticated
  USING (public.has_role(ARRAY['admin', 'moderator', 'super_admin']));

-- Admin moderation overrides on categories, problems, solutions, comments
DROP POLICY IF EXISTS categories_admin_manage ON public.categories;
CREATE POLICY categories_admin_manage
  ON public.categories FOR ALL TO authenticated
  USING (public.has_role(ARRAY['admin', 'super_admin']))
  WITH CHECK (public.has_role(ARRAY['admin', 'super_admin']));

DROP POLICY IF EXISTS problems_mod_update ON public.problems;
CREATE POLICY problems_mod_update
  ON public.problems FOR UPDATE TO authenticated
  USING (public.has_role(ARRAY['admin', 'moderator', 'super_admin']))
  WITH CHECK (public.has_role(ARRAY['admin', 'moderator', 'super_admin']));

DROP POLICY IF EXISTS solutions_mod_update ON public.solutions;
CREATE POLICY solutions_mod_update
  ON public.solutions FOR UPDATE TO authenticated
  USING (public.has_role(ARRAY['admin', 'moderator', 'super_admin']))
  WITH CHECK (public.has_role(ARRAY['admin', 'moderator', 'super_admin']));

DROP POLICY IF EXISTS comments_mod_update ON public.comments;
CREATE POLICY comments_mod_update
  ON public.comments FOR UPDATE TO authenticated
  USING (public.has_role(ARRAY['admin', 'moderator', 'super_admin']))
  WITH CHECK (public.has_role(ARRAY['admin', 'moderator', 'super_admin']));

-- ---------------------------------------------------------------------------
-- 5. Trusted Admin Role Assignment & Suspension RPCs
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.assign_user_role(
  p_target_user_id uuid,
  p_new_role text,
  p_reason text DEFAULT ''
)
RETURNS public.user_roles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id uuid := auth.uid();
  v_caller_role text;
  v_target_current text;
  v_result public.user_roles%ROWTYPE;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  SELECT ur.role INTO v_caller_role
  FROM public.user_roles ur
  JOIN public.profiles p ON p.id = ur.user_id
  WHERE ur.user_id = v_caller_id AND p.is_suspended = false;

  IF v_caller_role NOT IN ('super_admin', 'admin') THEN
    RAISE EXCEPTION 'Administrator permissions required.' USING ERRCODE = '42501';
  END IF;

  IF p_new_role NOT IN ('super_admin', 'admin', 'moderator', 'user') THEN
    RAISE EXCEPTION 'Invalid role specified.';
  END IF;

  IF v_caller_id = p_target_user_id THEN
    RAISE EXCEPTION 'You cannot modify your own role.' USING ERRCODE = '42501';
  END IF;

  SELECT role INTO v_target_current FROM public.user_roles WHERE user_id = p_target_user_id;

  -- Only super_admin may grant/revoke admin or super_admin roles
  IF (p_new_role IN ('super_admin', 'admin') OR v_target_current IN ('super_admin', 'admin'))
     AND v_caller_role <> 'super_admin' THEN
    RAISE EXCEPTION 'Only a Super Admin can assign or modify Admin roles.' USING ERRCODE = '42501';
  END IF;

  PERFORM set_config('crowdsolve.trusted_rpc', 'on', true);

  INSERT INTO public.user_roles (user_id, role, assigned_by)
  VALUES (p_target_user_id, p_new_role, v_caller_id)
  ON CONFLICT (user_id) DO UPDATE SET
    role = EXCLUDED.role,
    assigned_by = EXCLUDED.assigned_by,
    updated_at = now()
  RETURNING * INTO v_result;

  UPDATE public.profiles
  SET role = CASE WHEN p_new_role = 'user' THEN 'member' WHEN p_new_role = 'super_admin' THEN 'admin' ELSE p_new_role END
  WHERE id = p_target_user_id;

  INSERT INTO public.moderation_logs (actor_id, action, target_type, target_id, reason)
  VALUES (v_caller_id, 'role_changed_to_' || p_new_role, 'profile', p_target_user_id, coalesce(p_reason, ''));

  INSERT INTO public.activity_logs (actor_id, event_type, entity_type, entity_id, summary)
  VALUES (v_caller_id, 'role_assigned', 'profile', p_target_user_id, 'Assigned role ' || p_new_role);

  RETURN v_result;
END;
$$;

CREATE OR REPLACE FUNCTION public.set_user_suspension(
  p_target_user_id uuid,
  p_suspended boolean,
  p_reason text DEFAULT ''
)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id uuid := auth.uid();
  v_profile public.profiles%ROWTYPE;
BEGIN
  IF NOT public.has_role(ARRAY['admin', 'super_admin']) THEN
    RAISE EXCEPTION 'Administrator permissions required.' USING ERRCODE = '42501';
  END IF;

  IF v_caller_id = p_target_user_id THEN
    RAISE EXCEPTION 'You cannot suspend your own account.' USING ERRCODE = '42501';
  END IF;

  PERFORM set_config('crowdsolve.trusted_rpc', 'on', true);

  UPDATE public.profiles
  SET is_suspended = p_suspended
  WHERE id = p_target_user_id
  RETURNING * INTO v_profile;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'User profile not found.';
  END IF;

  INSERT INTO public.moderation_logs (actor_id, action, target_type, target_id, reason)
  VALUES (
    v_caller_id,
    CASE WHEN p_suspended THEN 'user_suspended' ELSE 'user_reinstated' END,
    'profile',
    p_target_user_id,
    coalesce(p_reason, '')
  );

  RETURN v_profile;
END;
$$;

REVOKE ALL ON FUNCTION public.assign_user_role(uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.assign_user_role(uuid, text, text) TO authenticated;
REVOKE ALL ON FUNCTION public.set_user_suspension(uuid, boolean, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_user_suspension(uuid, boolean, text) TO authenticated;

-- ---------------------------------------------------------------------------
-- 6. Additional Supabase Storage Buckets (`avatars`, `challenge-images`, `solution-attachments`)
-- ---------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('avatars', 'avatars', true, 2097152, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('challenge-images', 'challenge-images', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('solution-attachments', 'solution-attachments', false, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
ON CONFLICT (id) DO UPDATE SET
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Avatars: public read, owner upload/update/delete inside `{auth.uid()}/*`
DROP POLICY IF EXISTS avatars_public_read ON storage.objects;
CREATE POLICY avatars_public_read
  ON storage.objects FOR SELECT USING (bucket_id = 'avatars');

DROP POLICY IF EXISTS avatars_owner_write ON storage.objects;
CREATE POLICY avatars_owner_write
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS avatars_owner_update ON storage.objects;
CREATE POLICY avatars_owner_update
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS avatars_owner_delete ON storage.objects;
CREATE POLICY avatars_owner_delete
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);

-- Challenge images: public read, authenticated write own path, admin delete
DROP POLICY IF EXISTS challenge_images_public_read ON storage.objects;
CREATE POLICY challenge_images_public_read
  ON storage.objects FOR SELECT USING (bucket_id = 'challenge-images');

DROP POLICY IF EXISTS challenge_images_owner_write ON storage.objects;
CREATE POLICY challenge_images_owner_write
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'challenge-images' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS challenge_images_owner_or_admin_delete ON storage.objects;
CREATE POLICY challenge_images_owner_or_admin_delete
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'challenge-images'
    AND ((storage.foldername(name))[1] = auth.uid()::text OR public.has_role(ARRAY['admin', 'super_admin']))
  );

-- Solution attachments: private owner or mod/admin read, owner write/delete
DROP POLICY IF EXISTS solution_attachments_owner_or_admin_read ON storage.objects;
CREATE POLICY solution_attachments_owner_or_admin_read
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'solution-attachments'
    AND ((storage.foldername(name))[1] = auth.uid()::text OR public.has_role(ARRAY['admin', 'moderator', 'super_admin']))
  );

DROP POLICY IF EXISTS solution_attachments_owner_write ON storage.objects;
CREATE POLICY solution_attachments_owner_write
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'solution-attachments' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS solution_attachments_owner_delete ON storage.objects;
CREATE POLICY solution_attachments_owner_delete
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'solution-attachments' AND (storage.foldername(name))[1] = auth.uid()::text);

-- ---------------------------------------------------------------------------
-- 7. Seed initial Challenge Categories & Rewards (Idempotent)
-- ---------------------------------------------------------------------------
INSERT INTO public.challenge_categories (name, slug, description, sort_order)
VALUES
  ('Environment & Climate', 'environment-climate', 'Sustainability, clean water, waste reduction, and green urban ideas.', 1),
  ('Smart India & Civic Tech', 'smart-india-civic-tech', 'Public infrastructure, transit, governance clarity, and civic tools.', 2),
  ('Education & Accessibility', 'education-accessibility', 'Inclusive learning, digital literacy, and assistive product design.', 3),
  ('Agriculture & Clean Energy', 'agriculture-clean-energy', 'Cold-chain reduction, solar microgrids, and rural resilience.', 4)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.rewards (slug, name, description, points_threshold, badge_icon)
VALUES
  ('first-solution', 'First Solution', 'Awarded after submitting your first accepted or reviewed solution.', 10, 'lightbulb'),
  ('active-solver', 'Active Solver', 'Earned at 100 community points from verified contributions.', 100, 'zap'),
  ('community-champion', 'Community Champion', 'Earned at 500 community points helping solve challenges.', 500, 'trophy'),
  ('impact-leader', 'Impact Leader', 'Earned at 1,500 community points across high-impact solutions.', 1500, 'crown')
ON CONFLICT (slug) DO NOTHING;

-- ---------------------------------------------------------------------------
-- BOOTSTRAPPING FIRST SUPER ADMIN (RUN MANUALLY IN SUPABASE SQL EDITOR ONLY):
--
--   INSERT INTO public.user_roles (user_id, role)
--   SELECT id, 'super_admin' FROM auth.users WHERE email = 'your-admin@email.com'
--   ON CONFLICT (user_id) DO UPDATE SET role = 'super_admin', updated_at = now();
--
-- NEVER expose admin promotion publicly or in frontend code.
-- ---------------------------------------------------------------------------
