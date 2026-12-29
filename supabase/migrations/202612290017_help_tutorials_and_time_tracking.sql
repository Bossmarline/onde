-- ============================================================================
-- Migration 017: Interactive Help & Guide Tutorials + User Activity Time Calendar
-- Safe, idempotent, RLS-enabled on every table. Authenticated/anon grants only.
-- ============================================================================

-- 1. Admin-managed bilingual Help & Guide tutorials
CREATE TABLE IF NOT EXISTS public.help_tutorials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category text NOT NULL CHECK (
    category IN (
      'getting_started',
      'posts_content',
      'solutions_community',
      'social',
      'safety_security',
      'additional'
    )
  ),
  title_en text NOT NULL CHECK (char_length(trim(title_en)) >= 2),
  title_hi text NOT NULL CHECK (char_length(trim(title_hi)) >= 2),
  summary_en text NOT NULL DEFAULT '',
  summary_hi text NOT NULL DEFAULT '',
  icon_name text NOT NULL DEFAULT 'book',
  try_route text,
  try_label_en text,
  try_label_hi text,
  steps jsonb NOT NULL DEFAULT '[]'::jsonb,
  sort_order integer NOT NULL DEFAULT 0,
  is_published boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_help_tutorials_cat_order
  ON public.help_tutorials (category, sort_order, created_at);

ALTER TABLE public.help_tutorials ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can read published help tutorials" ON public.help_tutorials;
CREATE POLICY "Public can read published help tutorials"
  ON public.help_tutorials FOR SELECT
  TO anon, authenticated
  USING (is_published = true OR public.is_owner_super_admin());

DROP POLICY IF EXISTS "Owner admin manages help tutorials" ON public.help_tutorials;
CREATE POLICY "Owner admin manages help tutorials"
  ON public.help_tutorials FOR ALL
  TO authenticated
  USING (public.is_owner_super_admin())
  WITH CHECK (public.is_owner_super_admin());

GRANT SELECT ON TABLE public.help_tutorials TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.help_tutorials TO authenticated;

-- 2. Daily user screen-time tracking for Activity Calendar (hours/minutes/seconds)
CREATE TABLE IF NOT EXISTS public.user_daily_activity (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  activity_date date NOT NULL DEFAULT CURRENT_DATE,
  duration_seconds integer NOT NULL DEFAULT 0 CHECK (duration_seconds >= 0),
  sessions_count integer NOT NULL DEFAULT 1 CHECK (sessions_count >= 1),
  first_opened_at timestamptz NOT NULL DEFAULT now(),
  last_heartbeat_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, activity_date)
);

CREATE INDEX IF NOT EXISTS idx_user_daily_activity_user_date
  ON public.user_daily_activity (user_id, activity_date DESC);

CREATE INDEX IF NOT EXISTS idx_user_daily_activity_date
  ON public.user_daily_activity (activity_date DESC);

ALTER TABLE public.user_daily_activity ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read own daily activity or owner admin reads all" ON public.user_daily_activity;
CREATE POLICY "Users read own daily activity or owner admin reads all"
  ON public.user_daily_activity FOR SELECT
  TO authenticated
  USING (user_id = auth.uid() OR public.is_owner_super_admin());

GRANT SELECT ON TABLE public.user_daily_activity TO authenticated;

-- 3. Heartbeat RPC (server-clamped to 0..180 seconds per ping to prevent spoofing)
CREATE OR REPLACE FUNCTION public.record_activity_heartbeat(
  p_seconds integer,
  p_new_session boolean DEFAULT false
)
RETURNS TABLE (
  activity_date date,
  duration_seconds integer,
  sessions_count integer
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_add integer := GREATEST(0, LEAST(COALESCE(p_seconds, 0), 180));
  v_today date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  INSERT INTO public.user_daily_activity (
    user_id,
    activity_date,
    duration_seconds,
    sessions_count,
    first_opened_at,
    last_heartbeat_at
  )
  VALUES (
    v_uid,
    v_today,
    v_add,
    1,
    now(),
    now()
  )
  ON CONFLICT (user_id, activity_date) DO UPDATE SET
    duration_seconds = public.user_daily_activity.duration_seconds + v_add,
    sessions_count = public.user_daily_activity.sessions_count + CASE WHEN p_new_session THEN 1 ELSE 0 END,
    last_heartbeat_at = now();

  RETURN QUERY
  SELECT uda.activity_date, uda.duration_seconds, uda.sessions_count
  FROM public.user_daily_activity uda
  WHERE uda.user_id = v_uid AND uda.activity_date = v_today;
END;
$$;

GRANT EXECUTE ON FUNCTION public.record_activity_heartbeat(integer, boolean) TO authenticated;

-- 4. Activity calendar fetcher (self or owner super admin)
CREATE OR REPLACE FUNCTION public.get_user_activity_calendar(
  p_user_id uuid DEFAULT NULL,
  p_days integer DEFAULT 120
)
RETURNS TABLE (
  activity_date date,
  duration_seconds integer,
  sessions_count integer,
  first_opened_at timestamptz,
  last_heartbeat_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_target uuid := COALESCE(p_user_id, auth.uid());
  v_days integer := GREATEST(7, LEAST(COALESCE(p_days, 120), 365));
  v_since date := ((now() AT TIME ZONE 'Asia/Kolkata')::date - (v_days - 1));
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  IF v_target <> v_uid AND NOT public.is_owner_super_admin() THEN
    RAISE EXCEPTION 'Not authorized to view this activity calendar';
  END IF;

  RETURN QUERY
  SELECT
    uda.activity_date,
    uda.duration_seconds,
    uda.sessions_count,
    uda.first_opened_at,
    uda.last_heartbeat_at
  FROM public.user_daily_activity uda
  WHERE uda.user_id = v_target
    AND uda.activity_date >= v_since
  ORDER BY uda.activity_date DESC;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_user_activity_calendar(uuid, integer) TO authenticated;

-- 5. Admin Panel aggregate time tracking summary
CREATE OR REPLACE FUNCTION public.admin_list_user_time_totals(
  p_days integer DEFAULT 30
)
RETURNS TABLE (
  user_id uuid,
  username text,
  display_name text,
  avatar_url text,
  total_seconds bigint,
  today_seconds integer,
  active_days bigint,
  last_active_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_days integer := GREATEST(1, LEAST(COALESCE(p_days, 30), 365));
  v_today date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
  v_since date := (v_today - (v_days - 1));
BEGIN
  IF NOT public.is_owner_super_admin() THEN
    RAISE EXCEPTION 'Owner super admin access required';
  END IF;

  RETURN QUERY
  SELECT
    p.id AS user_id,
    p.username,
    p.display_name,
    p.avatar_url,
    COALESCE(SUM(uda.duration_seconds), 0)::bigint AS total_seconds,
    COALESCE(MAX(CASE WHEN uda.activity_date = v_today THEN uda.duration_seconds ELSE 0 END), 0)::integer AS today_seconds,
    COUNT(uda.id)::bigint AS active_days,
    MAX(uda.last_heartbeat_at) AS last_active_at
  FROM public.profiles p
  LEFT JOIN public.user_daily_activity uda
    ON uda.user_id = p.id AND uda.activity_date >= v_since
  GROUP BY p.id, p.username, p.display_name, p.avatar_url
  ORDER BY total_seconds DESC, last_active_at DESC NULLS LAST;
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_list_user_time_totals(integer) TO authenticated;
