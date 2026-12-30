-- Migration 020: 5 Primary Post Categories ('information') + 1-Hour Edit Window Enforcement
-- Safe & idempotent for existing Crowd Solve deployments.

-- 1. Extend problems.post_type check constraint to include 'information' alongside legacy values
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'problems_post_type_check'
      AND conrelid = 'public.problems'::regclass
  ) THEN
    ALTER TABLE public.problems DROP CONSTRAINT problems_post_type_check;
  END IF;
END
$$;

ALTER TABLE public.problems
  ADD CONSTRAINT problems_post_type_check
  CHECK (
    post_type IN (
      'question',
      'problem',
      'article',
      'poll',
      'information',
      'solution',
      'news',
      'education',
      'technology',
      'post',
      'text',
      'image',
      'multi_image'
    )
  );

-- 2. Extend post_type_settings check constraint to allow 'information' and sync the 5 primary categories
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'post_type_settings_post_type_check'
      AND conrelid = 'public.post_type_settings'::regclass
  ) THEN
    ALTER TABLE public.post_type_settings DROP CONSTRAINT post_type_settings_post_type_check;
  END IF;
END
$$;

ALTER TABLE public.post_type_settings
  ADD CONSTRAINT post_type_settings_post_type_check
  CHECK (
    post_type IN (
      'question',
      'problem',
      'article',
      'poll',
      'information',
      'solution',
      'news',
      'education',
      'technology'
    )
  );

INSERT INTO public.post_type_settings (post_type, label, description, is_enabled, sort_order)
VALUES
  ('question', 'Ask a Question', 'Ask the community and mark the Best Answer', true, 1),
  ('problem', 'Post a Problem', 'Explain a real problem and accept the Best Solution', true, 2),
  ('article', 'Upload an Article / Research Paper', 'Publish detailed knowledge, research & references', true, 3),
  ('poll', 'Create a Poll', 'Collect community opinions with live voting results', true, 4),
  ('information', 'Share Information', 'Share news, education, tips, tech & useful updates', true, 5)
ON CONFLICT (post_type) DO UPDATE
SET
  label = EXCLUDED.label,
  description = EXCLUDED.description,
  is_enabled = true,
  sort_order = EXCLUDED.sort_order,
  updated_at = now();

-- Disable older extra menu entries from the Create menu without deleting historical posts
UPDATE public.post_type_settings
SET is_enabled = false, updated_at = now()
WHERE post_type IN ('solution', 'news', 'education', 'technology');

-- 3. Enforce 1-hour edit window & lock post_type for non-admin authors on published posts
CREATE OR REPLACE FUNCTION public.enforce_post_edit_window()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin boolean := false;
  v_content_changed boolean := false;
  v_age interval;
BEGIN
  -- Allow soft deletes anytime by owner or admin
  IF NEW.deleted_at IS DISTINCT FROM OLD.deleted_at THEN
    RETURN NEW;
  END IF;

  -- Check if current caller has admin/super_admin privilege
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    WHERE ur.user_id = auth.uid()
      AND ur.role IN ('super_admin', 'admin', 'moderator')
  ) INTO v_is_admin;

  IF v_is_admin THEN
    RETURN NEW;
  END IF;

  -- Never allow normal users to change post_type after creation
  IF NEW.post_type IS DISTINCT FROM OLD.post_type THEN
    RAISE EXCEPTION 'Post type cannot be changed after creation.'
      USING ERRCODE = '42501';
  END IF;

  -- Drafts remain editable anytime
  IF OLD.status = 'draft' THEN
    RETURN NEW;
  END IF;

  v_content_changed := (
    NEW.title IS DISTINCT FROM OLD.title OR
    NEW.description IS DISTINCT FROM OLD.description OR
    NEW.expected_outcome IS DISTINCT FROM OLD.expected_outcome OR
    NEW.links IS DISTINCT FROM OLD.links
  );

  IF v_content_changed THEN
    v_age := now() - OLD.created_at;
    IF v_age > interval '1 hour' THEN
      RAISE EXCEPTION 'Posts can only be edited within 1 hour of publishing. You can still delete this post.'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_post_edit_window ON public.problems;
CREATE TRIGGER trg_enforce_post_edit_window
  BEFORE UPDATE ON public.problems
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_post_edit_window();
