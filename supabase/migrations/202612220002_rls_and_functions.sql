-- CrowdSolve Stage 04 — Migration 002: Row Level Security (RLS) & Atomic RPC Functions

-- Enable RLS on every exposed table
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.problem_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.problems ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.solutions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.problem_votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.solution_votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saved_problems ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saved_solutions ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------------
-- Profiles Policies
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS profiles_select_public ON public.profiles;
CREATE POLICY profiles_select_public
  ON public.profiles FOR SELECT
  USING (true);

DROP POLICY IF EXISTS profiles_update_own ON public.profiles;
CREATE POLICY profiles_update_own
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- ---------------------------------------------------------------------------
-- Categories & Tags Policies (public read; authenticated tag creation)
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS categories_select_active ON public.categories;
CREATE POLICY categories_select_active
  ON public.categories FOR SELECT
  USING (is_active = true);

DROP POLICY IF EXISTS tags_select_public ON public.tags;
CREATE POLICY tags_select_public
  ON public.tags FOR SELECT
  USING (true);

DROP POLICY IF EXISTS tags_insert_authenticated ON public.tags;
CREATE POLICY tags_insert_authenticated
  ON public.tags FOR INSERT
  TO authenticated
  WITH CHECK (char_length(trim(name)) BETWEEN 1 AND 40);

DROP POLICY IF EXISTS problem_tags_select_visible ON public.problem_tags;
CREATE POLICY problem_tags_select_visible
  ON public.problem_tags FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.problems p
      WHERE p.id = problem_tags.problem_id
        AND p.deleted_at IS NULL
        AND (
          (p.status <> 'draft' AND p.visibility = 'public')
          OR p.author_id = auth.uid()
        )
    )
  );

DROP POLICY IF EXISTS problem_tags_manage_owner ON public.problem_tags;
CREATE POLICY problem_tags_manage_owner
  ON public.problem_tags FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.problems p
      WHERE p.id = problem_tags.problem_id AND p.author_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.problems p
      WHERE p.id = problem_tags.problem_id AND p.author_id = auth.uid()
    )
  );

-- ---------------------------------------------------------------------------
-- Problems Policies
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS problems_select_visible ON public.problems;
CREATE POLICY problems_select_visible
  ON public.problems FOR SELECT
  USING (
    deleted_at IS NULL
    AND (
      (status <> 'draft' AND visibility = 'public')
      OR (auth.uid() IS NOT NULL AND author_id = auth.uid())
    )
  );

DROP POLICY IF EXISTS problems_insert_own ON public.problems;
CREATE POLICY problems_insert_own
  ON public.problems FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = author_id);

DROP POLICY IF EXISTS problems_update_own ON public.problems;
CREATE POLICY problems_update_own
  ON public.problems FOR UPDATE
  TO authenticated
  USING (auth.uid() = author_id AND deleted_at IS NULL)
  WITH CHECK (auth.uid() = author_id);

-- Soft-delete happens via UPDATE setting deleted_at; direct hard DELETE is disallowed.

-- ---------------------------------------------------------------------------
-- Solutions Policies
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS solutions_select_visible ON public.solutions;
CREATE POLICY solutions_select_visible
  ON public.solutions FOR SELECT
  USING (
    deleted_at IS NULL
    AND EXISTS (
      SELECT 1 FROM public.problems p
      WHERE p.id = solutions.problem_id
        AND p.deleted_at IS NULL
        AND (
          (p.status <> 'draft' AND p.visibility = 'public')
          OR p.author_id = auth.uid()
        )
    )
  );

DROP POLICY IF EXISTS solutions_insert_authenticated ON public.solutions;
CREATE POLICY solutions_insert_authenticated
  ON public.solutions FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = author_id
    AND EXISTS (
      SELECT 1 FROM public.problems p
      WHERE p.id = solutions.problem_id
        AND p.deleted_at IS NULL
        AND p.visibility = 'public'
        AND p.status IN ('open', 'in_progress')
    )
  );

DROP POLICY IF EXISTS solutions_update_own ON public.solutions;
CREATE POLICY solutions_update_own
  ON public.solutions FOR UPDATE
  TO authenticated
  USING (auth.uid() = author_id AND deleted_at IS NULL)
  WITH CHECK (auth.uid() = author_id);

-- ---------------------------------------------------------------------------
-- Votes Policies (strict owner-only; no self-voting enforced by trigger)
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS problem_votes_select_own ON public.problem_votes;
CREATE POLICY problem_votes_select_own
  ON public.problem_votes FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS problem_votes_insert_own ON public.problem_votes;
CREATE POLICY problem_votes_insert_own
  ON public.problem_votes FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS problem_votes_update_own ON public.problem_votes;
CREATE POLICY problem_votes_update_own
  ON public.problem_votes FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS problem_votes_delete_own ON public.problem_votes;
CREATE POLICY problem_votes_delete_own
  ON public.problem_votes FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS solution_votes_select_own ON public.solution_votes;
CREATE POLICY solution_votes_select_own
  ON public.solution_votes FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS solution_votes_insert_own ON public.solution_votes;
CREATE POLICY solution_votes_insert_own
  ON public.solution_votes FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS solution_votes_update_own ON public.solution_votes;
CREATE POLICY solution_votes_update_own
  ON public.solution_votes FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS solution_votes_delete_own ON public.solution_votes;
CREATE POLICY solution_votes_delete_own
  ON public.solution_votes FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- Comments Policies (preserve soft-deleted nodes for reply tree integrity)
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS comments_select_visible ON public.comments;
CREATE POLICY comments_select_visible
  ON public.comments FOR SELECT
  USING (
    (
      problem_id IS NOT NULL
      AND EXISTS (
        SELECT 1 FROM public.problems p
        WHERE p.id = comments.problem_id
          AND p.deleted_at IS NULL
          AND ((p.status <> 'draft' AND p.visibility = 'public') OR p.author_id = auth.uid())
      )
    )
    OR (
      solution_id IS NOT NULL
      AND EXISTS (
        SELECT 1 FROM public.solutions s
        JOIN public.problems p ON p.id = s.problem_id
        WHERE s.id = comments.solution_id
          AND s.deleted_at IS NULL
          AND p.deleted_at IS NULL
          AND ((p.status <> 'draft' AND p.visibility = 'public') OR p.author_id = auth.uid())
      )
    )
  );

DROP POLICY IF EXISTS comments_insert_authenticated ON public.comments;
CREATE POLICY comments_insert_authenticated
  ON public.comments FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = author_id);

DROP POLICY IF EXISTS comments_update_own ON public.comments;
CREATE POLICY comments_update_own
  ON public.comments FOR UPDATE
  TO authenticated
  USING (auth.uid() = author_id AND deleted_at IS NULL)
  WITH CHECK (auth.uid() = author_id);

-- ---------------------------------------------------------------------------
-- Saved Problems & Solutions Policies (strictly private to owner)
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS saved_problems_owner_all ON public.saved_problems;
CREATE POLICY saved_problems_owner_all
  ON public.saved_problems FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS saved_solutions_owner_all ON public.saved_solutions;
CREATE POLICY saved_solutions_owner_all
  ON public.saved_solutions FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- Atomic Accepted-Solution RPC Functions
-- ---------------------------------------------------------------------------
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
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required to accept a solution.' USING ERRCODE = '42501';
  END IF;

  -- Row-level lock prevents concurrent acceptance races
  SELECT * INTO v_problem
  FROM public.problems
  WHERE id = p_problem_id
  FOR UPDATE;

  IF NOT FOUND OR v_problem.deleted_at IS NOT NULL THEN
    RAISE EXCEPTION 'Problem not found or unavailable.';
  END IF;

  IF v_problem.author_id <> v_uid THEN
    RAISE EXCEPTION 'Only the problem owner can accept a solution.' USING ERRCODE = '42501';
  END IF;

  IF v_problem.status IN ('draft', 'closed') THEN
    RAISE EXCEPTION 'Cannot accept a solution on a draft or closed problem.';
  END IF;

  SELECT * INTO v_solution
  FROM public.solutions
  WHERE id = p_solution_id AND problem_id = p_problem_id
  FOR SHARE;

  IF NOT FOUND OR v_solution.deleted_at IS NOT NULL THEN
    RAISE EXCEPTION 'Solution does not belong to this problem or has been deleted.';
  END IF;

  PERFORM set_config('crowdsolve.trusted_rpc', 'on', true);

  UPDATE public.problems
  SET accepted_solution_id = p_solution_id,
      status = 'solved',
      updated_at = now()
  WHERE id = p_problem_id
  RETURNING * INTO v_problem;

  RETURN v_problem;
END;
$$;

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
    RAISE EXCEPTION 'Problem not found or unavailable.';
  END IF;

  IF v_problem.author_id <> v_uid THEN
    RAISE EXCEPTION 'Only the problem owner can remove an accepted solution.' USING ERRCODE = '42501';
  END IF;

  PERFORM set_config('crowdsolve.trusted_rpc', 'on', true);

  UPDATE public.problems
  SET accepted_solution_id = NULL,
      status = CASE WHEN status = 'solved' THEN 'open' ELSE status END,
      updated_at = now()
  WHERE id = p_problem_id
  RETURNING * INTO v_problem;

  RETURN v_problem;
END;
$$;

REVOKE ALL ON FUNCTION public.accept_solution(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.accept_solution(uuid, uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.clear_accepted_solution(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.clear_accepted_solution(uuid) TO authenticated;

-- ---------------------------------------------------------------------------
-- Server-side PostgreSQL Full-Text Search & Pagination RPC
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.search_problems(
  p_query text DEFAULT NULL,
  p_category_slug text DEFAULT NULL,
  p_status text DEFAULT NULL,
  p_sort text DEFAULT 'latest',
  p_limit integer DEFAULT 20,
  p_offset integer DEFAULT 0
)
RETURNS TABLE (
  id uuid,
  author_id uuid,
  category_id uuid,
  title text,
  description text,
  status text,
  visibility text,
  accepted_solution_id uuid,
  votes_score integer,
  solutions_count integer,
  comments_count integer,
  created_at timestamptz,
  published_at timestamptz,
  total_count bigint
)
LANGUAGE sql
STABLE
SECURITY INVOKER
AS $$
  WITH base AS (
    SELECT p.*
    FROM public.problems p
    JOIN public.categories c ON c.id = p.category_id
    WHERE p.deleted_at IS NULL
      AND p.status <> 'draft'
      AND p.visibility = 'public'
      AND (p_category_slug IS NULL OR p_category_slug = '' OR c.slug = p_category_slug)
      AND (p_status IS NULL OR p_status = '' OR p.status = p_status)
      AND (
        p_query IS NULL OR trim(p_query) = ''
        OR p.search_vector @@ websearch_to_tsquery('english', p_query)
        OR EXISTS (
          SELECT 1 FROM public.problem_tags pt
          JOIN public.tags t ON t.id = pt.tag_id
          WHERE pt.problem_id = p.id
            AND (t.slug = lower(trim(p_query)) OR t.name ILIKE '%' || trim(p_query) || '%')
        )
        OR EXISTS (
          SELECT 1 FROM public.solutions s
          WHERE s.problem_id = p.id
            AND s.deleted_at IS NULL
            AND s.search_vector @@ websearch_to_tsquery('english', p_query)
        )
      )
  )
  SELECT
    b.id,
    b.author_id,
    b.category_id,
    b.title,
    b.description,
    b.status,
    b.visibility,
    b.accepted_solution_id,
    b.votes_score,
    b.solutions_count,
    b.comments_count,
    b.created_at,
    b.published_at,
    count(*) OVER () AS total_count
  FROM base b
  ORDER BY
    CASE WHEN p_sort = 'oldest' THEN b.created_at END ASC NULLS LAST,
    CASE WHEN p_sort = 'most_voted' THEN b.votes_score END DESC NULLS LAST,
    CASE WHEN p_sort = 'most_discussed' THEN b.comments_count END DESC NULLS LAST,
    CASE WHEN p_sort = 'most_solutions' THEN b.solutions_count END DESC NULLS LAST,
    b.published_at DESC NULLS LAST,
    b.created_at DESC
  LIMIT LEAST(GREATEST(coalesce(p_limit, 20), 1), 50)
  OFFSET GREATEST(coalesce(p_offset, 0), 0);
$$;

GRANT EXECUTE ON FUNCTION public.search_problems(text, text, text, text, integer, integer) TO anon, authenticated;
