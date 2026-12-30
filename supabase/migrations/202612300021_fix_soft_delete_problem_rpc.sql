-- Migration 021: Fix soft-deleting own posts (RLS SELECT policy blocks UPDATE setting deleted_at)
-- Adds a SECURITY DEFINER RPC that strictly checks author ownership or admin/moderator role.

CREATE OR REPLACE FUNCTION public.soft_delete_problem(p_problem_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_author_id uuid;
  v_is_admin boolean := false;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.'
      USING ERRCODE = '42501';
  END IF;

  SELECT author_id
    INTO v_author_id
  FROM public.problems
  WHERE id = p_problem_id
    AND deleted_at IS NULL;

  IF v_author_id IS NULL THEN
    RAISE EXCEPTION 'Post not found or already deleted.'
      USING ERRCODE = 'P0002';
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    WHERE ur.user_id = v_uid
      AND ur.role IN ('super_admin', 'admin', 'moderator')
  ) INTO v_is_admin;

  IF v_author_id <> v_uid AND NOT v_is_admin THEN
    RAISE EXCEPTION 'You do not have permission to delete this post.'
      USING ERRCODE = '42501';
  END IF;

  UPDATE public.problems
  SET deleted_at = now(),
      updated_at = now()
  WHERE id = p_problem_id;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.soft_delete_problem(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.soft_delete_problem(uuid) TO authenticated;
