-- CrowdSolve — Migration 004: Role-Based Access, Communities, Notifications, Reports & Audit Logs
-- Engine: PostgreSQL (Supabase)
-- Extends Migrations 001-003 with complete community, notification, moderation, and admin backend.

-- ---------------------------------------------------------------------------
-- 1. Profile role & suspension columns (protected from self-escalation)
-- ---------------------------------------------------------------------------
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS role text NOT NULL DEFAULT 'member',
  ADD COLUMN IF NOT EXISTS is_suspended boolean NOT NULL DEFAULT false;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'profiles_role_check'
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_role_check CHECK (role IN ('member', 'moderator', 'admin'));
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.protect_profile_privileges()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF current_setting('crowdsolve.trusted_rpc', true) IS DISTINCT FROM 'on' THEN
    IF NEW.role IS DISTINCT FROM OLD.role OR NEW.is_suspended IS DISTINCT FROM OLD.is_suspended THEN
      RAISE EXCEPTION 'Privilege and suspension fields can only be modified by an administrator.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_profile_privileges ON public.profiles;
CREATE TRIGGER trg_protect_profile_privileges
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_privileges();

-- Server-side helper checking current user role safely (SECURITY DEFINER)
CREATE OR REPLACE FUNCTION public.has_role(required_roles text[])
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid()
      AND is_suspended = false
      AND role = ANY(required_roles)
  );
$$;

REVOKE ALL ON FUNCTION public.has_role(text[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.has_role(text[]) TO authenticated;

-- ---------------------------------------------------------------------------
-- 2. Communities & Community Members
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.communities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  rules text NOT NULL DEFAULT '',
  category_id uuid REFERENCES public.categories(id) ON DELETE SET NULL,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  is_verified boolean NOT NULL DEFAULT false,
  members_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT communities_slug_format CHECK (slug ~ '^[a-z0-9-]+$'),
  CONSTRAINT communities_name_len CHECK (char_length(trim(name)) BETWEEN 3 AND 80)
);

DROP TRIGGER IF EXISTS trg_communities_updated_at ON public.communities;
CREATE TRIGGER trg_communities_updated_at
  BEFORE UPDATE ON public.communities
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.community_members (
  community_id uuid NOT NULL REFERENCES public.communities(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'member' CHECK (role IN ('member', 'moderator', 'owner')),
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (community_id, user_id)
);

CREATE OR REPLACE FUNCTION public.sync_community_members_count()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE public.communities SET members_count = members_count + 1 WHERE id = NEW.community_id;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE public.communities SET members_count = GREATEST(0, members_count - 1) WHERE id = OLD.community_id;
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_community_members_count ON public.community_members;
CREATE TRIGGER trg_sync_community_members_count
  AFTER INSERT OR DELETE ON public.community_members
  FOR EACH ROW EXECUTE FUNCTION public.sync_community_members_count();

-- ---------------------------------------------------------------------------
-- 3. Notifications (database-backed, owner-only read/update)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  type text NOT NULL CHECK (type IN (
    'solution_submitted',
    'solution_accepted',
    'comment_added',
    'comment_reply',
    'community_update',
    'report_update',
    'system'
  )),
  entity_type text,
  entity_id uuid,
  title text NOT NULL,
  message text NOT NULL,
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS notifications_recipient_idx
  ON public.notifications (recipient_id, is_read, created_at DESC);

-- Auto-notify problem owner when someone else submits a solution
CREATE OR REPLACE FUNCTION public.notify_on_solution_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_owner uuid;
  v_title text;
BEGIN
  SELECT author_id, title INTO v_owner, v_title
  FROM public.problems
  WHERE id = NEW.problem_id;

  IF v_owner IS NOT NULL AND v_owner <> NEW.author_id THEN
    INSERT INTO public.notifications (recipient_id, actor_id, type, entity_type, entity_id, title, message)
    VALUES (
      v_owner,
      NEW.author_id,
      'solution_submitted',
      'problem',
      NEW.problem_id,
      'New solution submitted',
      left('A new solution "' || NEW.title || '" was submitted for "' || v_title || '".', 280)
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_on_solution_insert ON public.solutions;
CREATE TRIGGER trg_notify_on_solution_insert
  AFTER INSERT ON public.solutions
  FOR EACH ROW EXECUTE FUNCTION public.notify_on_solution_insert();

-- ---------------------------------------------------------------------------
-- 4. Reports & Immutable Moderation Audit Logs
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  target_type text NOT NULL CHECK (target_type IN ('problem', 'solution', 'comment', 'community', 'profile')),
  target_id uuid NOT NULL,
  reason text NOT NULL CHECK (char_length(trim(reason)) BETWEEN 5 AND 160),
  details text DEFAULT '',
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewing', 'resolved', 'dismissed')),
  resolved_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  resolution_note text DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS reports_unique_open_per_reporter_idx
  ON public.reports (reporter_id, target_type, target_id)
  WHERE status IN ('open', 'reviewing') AND reporter_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.moderation_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  action text NOT NULL,
  target_type text NOT NULL,
  target_id uuid,
  reason text NOT NULL DEFAULT '',
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS moderation_logs_created_idx
  ON public.moderation_logs (created_at DESC);

-- ---------------------------------------------------------------------------
-- 5. Enable RLS & Least-Privilege Policies
-- ---------------------------------------------------------------------------
ALTER TABLE public.communities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.moderation_logs ENABLE ROW LEVEL SECURITY;

-- Communities
DROP POLICY IF EXISTS communities_select_public ON public.communities;
CREATE POLICY communities_select_public
  ON public.communities FOR SELECT USING (true);

DROP POLICY IF EXISTS communities_insert_authenticated ON public.communities;
CREATE POLICY communities_insert_authenticated
  ON public.communities FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = created_by);

DROP POLICY IF EXISTS communities_update_owner_or_admin ON public.communities;
CREATE POLICY communities_update_owner_or_admin
  ON public.communities FOR UPDATE TO authenticated
  USING (auth.uid() = created_by OR public.has_role(ARRAY['admin', 'moderator']))
  WITH CHECK (auth.uid() = created_by OR public.has_role(ARRAY['admin', 'moderator']));

-- Community Members
DROP POLICY IF EXISTS community_members_select_public ON public.community_members;
CREATE POLICY community_members_select_public
  ON public.community_members FOR SELECT USING (true);

DROP POLICY IF EXISTS community_members_join_self ON public.community_members;
CREATE POLICY community_members_join_self
  ON public.community_members FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id AND role = 'member');

DROP POLICY IF EXISTS community_members_leave_self ON public.community_members;
CREATE POLICY community_members_leave_self
  ON public.community_members FOR DELETE TO authenticated
  USING (auth.uid() = user_id OR public.has_role(ARRAY['admin', 'moderator']));

-- Notifications (owner-only read/update/delete; writes only via trusted triggers)
DROP POLICY IF EXISTS notifications_owner_select ON public.notifications;
CREATE POLICY notifications_owner_select
  ON public.notifications FOR SELECT TO authenticated
  USING (auth.uid() = recipient_id);

DROP POLICY IF EXISTS notifications_owner_update ON public.notifications;
CREATE POLICY notifications_owner_update
  ON public.notifications FOR UPDATE TO authenticated
  USING (auth.uid() = recipient_id)
  WITH CHECK (auth.uid() = recipient_id);

DROP POLICY IF EXISTS notifications_owner_delete ON public.notifications;
CREATE POLICY notifications_owner_delete
  ON public.notifications FOR DELETE TO authenticated
  USING (auth.uid() = recipient_id);

-- Reports (submit as self; view own or mod/admin; resolve only mod/admin)
DROP POLICY IF EXISTS reports_insert_self ON public.reports;
CREATE POLICY reports_insert_self
  ON public.reports FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = reporter_id);

DROP POLICY IF EXISTS reports_select_own_or_mod ON public.reports;
CREATE POLICY reports_select_own_or_mod
  ON public.reports FOR SELECT TO authenticated
  USING (auth.uid() = reporter_id OR public.has_role(ARRAY['admin', 'moderator']));

DROP POLICY IF EXISTS reports_update_mod ON public.reports;
CREATE POLICY reports_update_mod
  ON public.reports FOR UPDATE TO authenticated
  USING (public.has_role(ARRAY['admin', 'moderator']))
  WITH CHECK (public.has_role(ARRAY['admin', 'moderator']));

-- Moderation logs (mod/admin read only; strictly append-only via RPC)
DROP POLICY IF EXISTS moderation_logs_select_mod ON public.moderation_logs;
CREATE POLICY moderation_logs_select_mod
  ON public.moderation_logs FOR SELECT TO authenticated
  USING (public.has_role(ARRAY['admin', 'moderator']));

-- ---------------------------------------------------------------------------
-- 6. Admin Moderation RPC (atomic status change + immutable audit log entry)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.resolve_report(
  p_report_id uuid,
  p_status text,
  p_note text DEFAULT ''
)
RETURNS public.reports
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_report public.reports%ROWTYPE;
BEGIN
  IF NOT public.has_role(ARRAY['admin', 'moderator']) THEN
    RAISE EXCEPTION 'Moderator or administrator permissions required.' USING ERRCODE = '42501';
  END IF;

  IF p_status NOT IN ('reviewing', 'resolved', 'dismissed') THEN
    RAISE EXCEPTION 'Invalid report status.';
  END IF;

  UPDATE public.reports
  SET status = p_status,
      resolution_note = coalesce(p_note, ''),
      resolved_by = v_uid,
      resolved_at = CASE WHEN p_status IN ('resolved', 'dismissed') THEN now() ELSE resolved_at END
  WHERE id = p_report_id
  RETURNING * INTO v_report;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Report not found.';
  END IF;

  INSERT INTO public.moderation_logs (actor_id, action, target_type, target_id, reason)
  VALUES (v_uid, 'report_' || p_status, v_report.target_type, v_report.target_id, coalesce(p_note, ''));

  RETURN v_report;
END;
$$;

REVOKE ALL ON FUNCTION public.resolve_report(uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.resolve_report(uuid, text, text) TO authenticated;
