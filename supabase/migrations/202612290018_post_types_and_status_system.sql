-- ============================================================================
-- Migration 018: Intelligent Post-Type Status System, solved_at,
--   post_type_settings (Admin toggles), & upgraded accept_solution RPC.
-- Safe, idempotent, RLS-enabled. Authenticated/anon grants only.
-- ============================================================================

-- 1. Extend public.problems.post_type constraint safely (preserving all existing rows)
ALTER TABLE public.problems
  ADD COLUMN IF NOT EXISTS solved_at timestamptz NULL;

ALTER TABLE public.problems DROP CONSTRAINT IF EXISTS problems_post_type_check;
ALTER TABLE public.problems ADD CONSTRAINT problems_post_type_check
  CHECK (
    post_type IN (
      'problem',
      'question',
      'solution',
      'news',
      'education',
      'technology',
      'article',
      'poll',
      'post',
      'text',
      'image',
      'multi_image',
      'video'
    )
  );

-- Backfill solved_at on already-solved rows so history is accurate
UPDATE public.problems
SET solved_at = COALESCE(updated_at, created_at)
WHERE status = 'solved' AND solved_at IS NULL;

-- 2. Admin-managed post_type enable/disable configuration
CREATE TABLE IF NOT EXISTS public.post_type_settings (
  post_type text PRIMARY KEY CHECK (
    post_type IN (
      'question',
      'problem',
      'solution',
      'news',
      'education',
      'technology',
      'article',
      'poll'
    )
  ),
  label text NOT NULL,
  description text NOT NULL DEFAULT '',
  is_enabled boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.post_type_settings (post_type, label, description, is_enabled, sort_order)
VALUES
  ('question', 'Ask a Question', 'Get direct answers from the community', true, 1),
  ('problem', 'Post a Problem', 'Describe a real-world problem and accept the best solution', true, 2),
  ('solution', 'Share a Solution', 'Contribute a practical solution or guide', true, 3),
  ('news', 'Share News', 'Share verified news and timely updates', true, 4),
  ('education', 'Education & Learning', 'Share tutorials, notes, and learning resources', true, 5),
  ('technology', 'Technology & Innovation', 'Share tech updates, tools, and discoveries', true, 6),
  ('article', 'Write an Article', 'Publish a long-form insight or opinion piece', true, 7),
  ('poll', 'Create a Poll', 'Collect votes and community opinions', true, 8)
ON CONFLICT (post_type) DO NOTHING;

ALTER TABLE public.post_type_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can read post type settings" ON public.post_type_settings;
CREATE POLICY "Anyone can read post type settings"
  ON public.post_type_settings FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Owner admin updates post type settings" ON public.post_type_settings;
CREATE POLICY "Owner admin updates post type settings"
  ON public.post_type_settings FOR UPDATE
  TO authenticated
  USING (public.is_owner_super_admin())
  WITH CHECK (public.is_owner_super_admin());

GRANT SELECT ON TABLE public.post_type_settings TO anon, authenticated;
GRANT UPDATE ON TABLE public.post_type_settings TO authenticated;

-- 3. Upgraded accept_solution: supports Problem (Solved) and Question (Answered),
--    sets solved_at, blocks duplicate acceptance unless cleared first,
--    and notifies BOTH creator & selected solution/answer author.
CREATE OR REPLACE FUNCTION public.accept_solution(
  p_problem_id uuid,
  p_solution_id uuid
)
RETURNS public.problems
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_problem public.problems%ROWTYPE;
  v_solution public.solutions%ROWTYPE;
  v_is_admin boolean := public.is_owner_super_admin();
  v_is_question boolean;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required to accept a solution.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_problem
  FROM public.problems
  WHERE id = p_problem_id
  FOR UPDATE;

  IF NOT FOUND OR v_problem.deleted_at IS NOT NULL THEN
    RAISE EXCEPTION 'Post not found or unavailable.';
  END IF;

  IF v_problem.author_id <> v_uid AND NOT v_is_admin THEN
    RAISE EXCEPTION 'Only the post creator can select the accepted solution or answer.' USING ERRCODE = '42501';
  END IF;

  IF v_problem.post_type NOT IN ('problem', 'question', 'text', 'image', 'multi_image', 'post') THEN
    RAISE EXCEPTION 'This post type does not support accepted solutions or answers.';
  END IF;

  IF v_problem.status IN ('draft', 'closed') THEN
    RAISE EXCEPTION 'Cannot accept a solution on a draft or closed post.';
  END IF;

  -- Prevent duplicate acceptance unless admin overrides
  IF v_problem.accepted_solution_id IS NOT NULL
     AND v_problem.accepted_solution_id <> p_solution_id
     AND NOT v_is_admin THEN
    RAISE EXCEPTION 'An accepted solution or answer is already selected. Clear it first to choose another.';
  END IF;

  SELECT * INTO v_solution
  FROM public.solutions
  WHERE id = p_solution_id AND problem_id = p_problem_id
  FOR SHARE;

  IF NOT FOUND OR v_solution.deleted_at IS NOT NULL THEN
    RAISE EXCEPTION 'Solution does not belong to this post or has been deleted.';
  END IF;

  v_is_question := (v_problem.post_type = 'question');

  PERFORM set_config('crowdsolve.trusted_rpc', 'on', true);

  UPDATE public.problems
  SET accepted_solution_id = p_solution_id,
      status = 'solved',
      solved_at = now(),
      updated_at = now()
  WHERE id = p_problem_id
  RETURNING * INTO v_problem;

  -- Notify solution/answer author (when different from actor)
  IF v_solution.author_id IS NOT NULL AND v_solution.author_id <> v_uid THEN
    INSERT INTO public.notifications (recipient_id, actor_id, type, entity_type, entity_id, title, message)
    VALUES (
      v_solution.author_id,
      v_uid,
      'solution_accepted',
      'problem',
      p_problem_id,
      CASE WHEN v_is_question THEN 'Your answer was accepted!' ELSE 'Your solution was selected as Best!' END,
      CASE WHEN v_is_question
        THEN 'Your answer on "' || left(v_problem.title, 80) || '" was marked as Accepted Answer.'
        ELSE 'Your solution on "' || left(v_problem.title, 80) || '" solved the problem.'
      END
    );
  END IF;

  -- Notify post creator if an admin accepted on their behalf
  IF v_is_admin AND v_problem.author_id <> v_uid THEN
    INSERT INTO public.notifications (recipient_id, actor_id, type, entity_type, entity_id, title, message)
    VALUES (
      v_problem.author_id,
      v_uid,
      'solution_accepted',
      'problem',
      p_problem_id,
      CASE WHEN v_is_question THEN 'Question marked Answered' ELSE 'Problem marked Solved' END,
      'An administrator updated the accepted response on "' || left(v_problem.title, 80) || '".'
    );
  END IF;

  RETURN v_problem;
END;
$$;

-- 4. Upgrade clear_accepted_solution to clear solved_at & allow owner admin moderation
CREATE OR REPLACE FUNCTION public.clear_accepted_solution(
  p_problem_id uuid
)
RETURNS public.problems
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_problem public.problems%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_problem
  FROM public.problems
  WHERE id = p_problem_id
  FOR UPDATE;

  IF NOT FOUND OR v_problem.deleted_at IS NOT NULL THEN
    RAISE EXCEPTION 'Post not found or unavailable.';
  END IF;

  IF v_problem.author_id <> v_uid AND NOT public.is_owner_super_admin() THEN
    RAISE EXCEPTION 'Only the post creator or administrator can remove an accepted solution.' USING ERRCODE = '42501';
  END IF;

  PERFORM set_config('crowdsolve.trusted_rpc', 'on', true);

  UPDATE public.problems
  SET accepted_solution_id = NULL,
      solved_at = NULL,
      status = CASE WHEN status = 'solved' THEN 'open' ELSE status END,
      updated_at = now()
  WHERE id = p_problem_id
  RETURNING * INTO v_problem;

  RETURN v_problem;
END;
$$;

-- 5. Admin moderation RPC to override post status or post_type with audit log
CREATE OR REPLACE FUNCTION public.admin_override_problem_status(
  p_problem_id uuid,
  p_status text DEFAULT NULL,
  p_post_type text DEFAULT NULL,
  p_reason text DEFAULT ''
)
RETURNS public.problems
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_problem public.problems%ROWTYPE;
  v_reason text := trim(COALESCE(p_reason, ''));
BEGIN
  IF NOT public.is_owner_super_admin() THEN
    RAISE EXCEPTION 'Owner super admin access required.' USING ERRCODE = '42501';
  END IF;

  IF char_length(v_reason) < 3 THEN
    RAISE EXCEPTION 'A moderation reason (at least 3 characters) is required.';
  END IF;

  PERFORM set_config('crowdsolve.trusted_rpc', 'on', true);

  UPDATE public.problems
  SET status = COALESCE(NULLIF(p_status, ''), status),
      post_type = COALESCE(NULLIF(p_post_type, ''), post_type),
      solved_at = CASE
        WHEN p_status = 'solved' THEN COALESCE(solved_at, now())
        WHEN p_status = 'open' THEN NULL
        ELSE solved_at
      END,
      accepted_solution_id = CASE
        WHEN p_status = 'open' THEN NULL
        ELSE accepted_solution_id
      END,
      updated_at = now()
  WHERE id = p_problem_id
  RETURNING * INTO v_problem;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Post not found.';
  END IF;

  INSERT INTO public.activity_logs (user_id, action, entity_type, entity_id, metadata)
  VALUES (
    auth.uid(),
    'admin_override_status',
    'problem',
    p_problem_id,
    jsonb_build_object(
      'status', v_problem.status,
      'post_type', v_problem.post_type,
      'reason', v_reason
    )
  );

  RETURN v_problem;
END;
$$;

GRANT EXECUTE ON FUNCTION public.accept_solution(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.clear_accepted_solution(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_override_problem_status(uuid, text, text, text) TO authenticated;
