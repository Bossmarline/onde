-- CrowdSolve Stage 04 — Migration 001: Core Schema, Constraints, Indexes & Integrity Triggers
-- Engine: PostgreSQL (Supabase)
-- Apply via Supabase CLI (`supabase db push`) or Supabase SQL Editor in order.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------------------
-- Shared trigger helper: keep updated_at synchronized on row updates
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------------
-- A. Profiles (public profile data separated from private auth.users)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username text NOT NULL,
  display_name text NOT NULL,
  avatar_url text,
  bio text DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT profiles_username_format CHECK (username ~ '^[a-z0-9_]{3,32}$'),
  CONSTRAINT profiles_display_name_len CHECK (char_length(trim(display_name)) BETWEEN 2 AND 80),
  CONSTRAINT profiles_bio_len CHECK (char_length(coalesce(bio, '')) <= 500)
);

CREATE UNIQUE INDEX IF NOT EXISTS profiles_username_lower_uidx
  ON public.profiles (lower(username));

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Automatically provision a profile row on new Supabase Auth user signup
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

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ---------------------------------------------------------------------------
-- B. Categories
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  slug text NOT NULL UNIQUE,
  description text NOT NULL DEFAULT '',
  icon text NOT NULL DEFAULT 'compass',
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT categories_slug_format CHECK (slug ~ '^[a-z0-9-]+$')
);

CREATE INDEX IF NOT EXISTS categories_active_sort_idx
  ON public.categories (is_active, sort_order ASC, name ASC);

-- ---------------------------------------------------------------------------
-- C. Tags & Problem Tags
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.tags (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT tags_name_len CHECK (char_length(trim(name)) BETWEEN 1 AND 40),
  CONSTRAINT tags_slug_format CHECK (slug ~ '^[a-z0-9-]+$')
);

-- ---------------------------------------------------------------------------
-- D. Problems
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.problems (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  category_id uuid NOT NULL REFERENCES public.categories(id) ON DELETE RESTRICT,
  title text NOT NULL,
  description text NOT NULL,
  status text NOT NULL DEFAULT 'draft',
  visibility text NOT NULL DEFAULT 'public',
  accepted_solution_id uuid NULL,
  votes_score integer NOT NULL DEFAULT 0,
  solutions_count integer NOT NULL DEFAULT 0,
  comments_count integer NOT NULL DEFAULT 0,
  search_vector tsvector GENERATED ALWAYS AS (
    setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(description, '')), 'B')
  ) STORED,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz NULL,
  deleted_at timestamptz NULL,
  CONSTRAINT problems_title_len CHECK (char_length(trim(title)) BETWEEN 10 AND 180),
  CONSTRAINT problems_description_len CHECK (char_length(trim(description)) BETWEEN 30 AND 15000),
  CONSTRAINT problems_status_check CHECK (status IN ('draft', 'open', 'in_progress', 'solved', 'closed')),
  CONSTRAINT problems_visibility_check CHECK (visibility IN ('public', 'unlisted'))
);

CREATE INDEX IF NOT EXISTS problems_discovery_idx
  ON public.problems (visibility, status, published_at DESC NULLS LAST, created_at DESC)
  WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS problems_category_idx
  ON public.problems (category_id, created_at DESC)
  WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS problems_author_idx
  ON public.problems (author_id, created_at DESC);
CREATE INDEX IF NOT EXISTS problems_search_gin_idx
  ON public.problems USING gin (search_vector);

DROP TRIGGER IF EXISTS trg_problems_updated_at ON public.problems;
CREATE TRIGGER trg_problems_updated_at
  BEFORE UPDATE ON public.problems
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.problem_tags (
  problem_id uuid NOT NULL REFERENCES public.problems(id) ON DELETE CASCADE,
  tag_id uuid NOT NULL REFERENCES public.tags(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (problem_id, tag_id)
);

CREATE INDEX IF NOT EXISTS problem_tags_tag_idx ON public.problem_tags (tag_id);

-- ---------------------------------------------------------------------------
-- E. Solutions
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.solutions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  problem_id uuid NOT NULL REFERENCES public.problems(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title text NOT NULL,
  content text NOT NULL,
  votes_score integer NOT NULL DEFAULT 0,
  comments_count integer NOT NULL DEFAULT 0,
  search_vector tsvector GENERATED ALWAYS AS (
    setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(content, '')), 'B')
  ) STORED,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz NULL,
  CONSTRAINT solutions_title_len CHECK (char_length(trim(title)) BETWEEN 5 AND 180),
  CONSTRAINT solutions_content_len CHECK (char_length(trim(content)) BETWEEN 20 AND 20000)
);

CREATE INDEX IF NOT EXISTS solutions_problem_idx
  ON public.solutions (problem_id, votes_score DESC, created_at DESC)
  WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS solutions_author_idx
  ON public.solutions (author_id, created_at DESC);
CREATE INDEX IF NOT EXISTS solutions_search_gin_idx
  ON public.solutions USING gin (search_vector);

DROP TRIGGER IF EXISTS trg_solutions_updated_at ON public.solutions;
CREATE TRIGGER trg_solutions_updated_at
  BEFORE UPDATE ON public.solutions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Deferred FK linking accepted_solution_id to solutions(id)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'problems_accepted_solution_fk'
  ) THEN
    ALTER TABLE public.problems
      ADD CONSTRAINT problems_accepted_solution_fk
      FOREIGN KEY (accepted_solution_id) REFERENCES public.solutions(id) ON DELETE SET NULL;
  END IF;
END;
$$;

-- Guard problem status transitions & protect system-managed columns from direct tampering
CREATE OR REPLACE FUNCTION public.validate_problem_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status = 'solved' OR NEW.accepted_solution_id IS NOT NULL THEN
      RAISE EXCEPTION 'A new problem cannot start as solved or have an accepted solution.';
    END IF;
    IF NEW.status <> 'draft' AND NEW.published_at IS NULL THEN
      NEW.published_at := now();
    END IF;
    NEW.votes_score := 0;
    NEW.solutions_count := 0;
    NEW.comments_count := 0;
    RETURN NEW;
  END IF;

  -- Prevent clients from directly spoofing ownership or aggregate counters
  IF current_setting('crowdsolve.trusted_rpc', true) IS DISTINCT FROM 'on' THEN
    IF NEW.author_id IS DISTINCT FROM OLD.author_id THEN
      RAISE EXCEPTION 'Problem ownership cannot be transferred directly.';
    END IF;
    IF NEW.accepted_solution_id IS DISTINCT FROM OLD.accepted_solution_id THEN
      RAISE EXCEPTION 'Use accept_solution() or clear_accepted_solution() to change accepted solutions.';
    END IF;
    IF NEW.status = 'solved' AND OLD.status <> 'solved' THEN
      RAISE EXCEPTION 'Problems become solved only through accept_solution().';
    END IF;
    NEW.votes_score := OLD.votes_score;
    NEW.solutions_count := OLD.solutions_count;
    NEW.comments_count := OLD.comments_count;
  END IF;

  IF OLD.status = 'draft' AND NEW.status IN ('open', 'in_progress') AND NEW.published_at IS NULL THEN
    NEW.published_at := now();
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_problem_mutation ON public.problems;
CREATE TRIGGER trg_validate_problem_mutation
  BEFORE INSERT OR UPDATE ON public.problems
  FOR EACH ROW EXECUTE FUNCTION public.validate_problem_mutation();

-- Keep problem.solutions_count synced & clear accepted solution if soft-deleted
CREATE OR REPLACE FUNCTION public.sync_solution_lifecycle()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM set_config('crowdsolve.trusted_rpc', 'on', true);

  IF TG_OP = 'INSERT' AND NEW.deleted_at IS NULL THEN
    UPDATE public.problems SET solutions_count = solutions_count + 1 WHERE id = NEW.problem_id;
  ELSIF TG_OP = 'UPDATE' THEN
    IF OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL THEN
      UPDATE public.problems
        SET solutions_count = GREATEST(0, solutions_count - 1),
            accepted_solution_id = CASE WHEN accepted_solution_id = NEW.id THEN NULL ELSE accepted_solution_id END,
            status = CASE WHEN accepted_solution_id = NEW.id THEN 'open' ELSE status END
      WHERE id = NEW.problem_id;
    ELSIF OLD.deleted_at IS NOT NULL AND NEW.deleted_at IS NULL THEN
      UPDATE public.problems SET solutions_count = solutions_count + 1 WHERE id = NEW.problem_id;
    END IF;
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_solution_lifecycle ON public.solutions;
CREATE TRIGGER trg_sync_solution_lifecycle
  AFTER INSERT OR UPDATE OF deleted_at ON public.solutions
  FOR EACH ROW EXECUTE FUNCTION public.sync_solution_lifecycle();

-- ---------------------------------------------------------------------------
-- F. Problem Votes & G. Solution Votes
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.problem_votes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  problem_id uuid NOT NULL REFERENCES public.problems(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  value smallint NOT NULL CHECK (value IN (-1, 1)),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT problem_votes_unique UNIQUE (problem_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.solution_votes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  solution_id uuid NOT NULL REFERENCES public.solutions(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  value smallint NOT NULL CHECK (value IN (-1, 1)),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT solution_votes_unique UNIQUE (solution_id, user_id)
);

DROP TRIGGER IF EXISTS trg_problem_votes_updated_at ON public.problem_votes;
CREATE TRIGGER trg_problem_votes_updated_at
  BEFORE UPDATE ON public.problem_votes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_solution_votes_updated_at ON public.solution_votes;
CREATE TRIGGER trg_solution_votes_updated_at
  BEFORE UPDATE ON public.solution_votes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Block self-voting and votes on deleted records
CREATE OR REPLACE FUNCTION public.validate_problem_vote()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  p_author uuid;
  p_deleted timestamptz;
BEGIN
  SELECT author_id, deleted_at INTO p_author, p_deleted FROM public.problems WHERE id = NEW.problem_id;
  IF NOT FOUND OR p_deleted IS NOT NULL THEN
    RAISE EXCEPTION 'Cannot vote on an unavailable problem.';
  END IF;
  IF p_author = NEW.user_id THEN
    RAISE EXCEPTION 'Self-voting on your own problem is not allowed.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_problem_vote ON public.problem_votes;
CREATE TRIGGER trg_validate_problem_vote
  BEFORE INSERT OR UPDATE ON public.problem_votes
  FOR EACH ROW EXECUTE FUNCTION public.validate_problem_vote();

CREATE OR REPLACE FUNCTION public.validate_solution_vote()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  s_author uuid;
  s_deleted timestamptz;
BEGIN
  SELECT author_id, deleted_at INTO s_author, s_deleted FROM public.solutions WHERE id = NEW.solution_id;
  IF NOT FOUND OR s_deleted IS NOT NULL THEN
    RAISE EXCEPTION 'Cannot vote on an unavailable solution.';
  END IF;
  IF s_author = NEW.user_id THEN
    RAISE EXCEPTION 'Self-voting on your own solution is not allowed.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_solution_vote ON public.solution_votes;
CREATE TRIGGER trg_validate_solution_vote
  BEFORE INSERT OR UPDATE ON public.solution_votes
  FOR EACH ROW EXECUTE FUNCTION public.validate_solution_vote();

-- Maintain aggregate vote scores atomically
CREATE OR REPLACE FUNCTION public.sync_problem_vote_score()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM set_config('crowdsolve.trusted_rpc', 'on', true);
  IF TG_OP = 'INSERT' THEN
    UPDATE public.problems SET votes_score = votes_score + NEW.value WHERE id = NEW.problem_id;
  ELSIF TG_OP = 'UPDATE' THEN
    UPDATE public.problems SET votes_score = votes_score + (NEW.value - OLD.value) WHERE id = NEW.problem_id;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE public.problems SET votes_score = votes_score - OLD.value WHERE id = OLD.problem_id;
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_problem_vote_score ON public.problem_votes;
CREATE TRIGGER trg_sync_problem_vote_score
  AFTER INSERT OR UPDATE OR DELETE ON public.problem_votes
  FOR EACH ROW EXECUTE FUNCTION public.sync_problem_vote_score();

CREATE OR REPLACE FUNCTION public.sync_solution_vote_score()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE public.solutions SET votes_score = votes_score + NEW.value WHERE id = NEW.solution_id;
  ELSIF TG_OP = 'UPDATE' THEN
    UPDATE public.solutions SET votes_score = votes_score + (NEW.value - OLD.value) WHERE id = NEW.solution_id;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE public.solutions SET votes_score = votes_score - OLD.value WHERE id = OLD.solution_id;
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_solution_vote_score ON public.solution_votes;
CREATE TRIGGER trg_sync_solution_vote_score
  AFTER INSERT OR UPDATE OR DELETE ON public.solution_votes
  FOR EACH ROW EXECUTE FUNCTION public.sync_solution_vote_score();

-- ---------------------------------------------------------------------------
-- H. Comments & Nested Replies
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  problem_id uuid NULL REFERENCES public.problems(id) ON DELETE CASCADE,
  solution_id uuid NULL REFERENCES public.solutions(id) ON DELETE CASCADE,
  parent_id uuid NULL REFERENCES public.comments(id) ON DELETE CASCADE,
  content text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz NULL,
  CONSTRAINT comments_exactly_one_target CHECK (num_nonnulls(problem_id, solution_id) = 1),
  CONSTRAINT comments_content_len CHECK (char_length(trim(content)) BETWEEN 2 AND 4000)
);

CREATE INDEX IF NOT EXISTS comments_problem_idx
  ON public.comments (problem_id, created_at ASC)
  WHERE problem_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS comments_solution_idx
  ON public.comments (solution_id, created_at ASC)
  WHERE solution_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS comments_parent_idx
  ON public.comments (parent_id)
  WHERE parent_id IS NOT NULL;

DROP TRIGGER IF EXISTS trg_comments_updated_at ON public.comments;
CREATE TRIGGER trg_comments_updated_at
  BEFORE UPDATE ON public.comments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.validate_comment_integrity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  parent_row public.comments%ROWTYPE;
BEGIN
  IF NEW.parent_id IS NOT NULL THEN
    SELECT * INTO parent_row FROM public.comments WHERE id = NEW.parent_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Parent comment does not exist.';
    END IF;
    IF parent_row.problem_id IS DISTINCT FROM NEW.problem_id
       OR parent_row.solution_id IS DISTINCT FROM NEW.solution_id THEN
      RAISE EXCEPTION 'Reply must belong to the same problem or solution as its parent comment.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_comment_integrity ON public.comments;
CREATE TRIGGER trg_validate_comment_integrity
  BEFORE INSERT OR UPDATE OF parent_id, problem_id, solution_id ON public.comments
  FOR EACH ROW EXECUTE FUNCTION public.validate_comment_integrity();

CREATE OR REPLACE FUNCTION public.sync_comment_counts()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM set_config('crowdsolve.trusted_rpc', 'on', true);
  IF TG_OP = 'INSERT' AND NEW.deleted_at IS NULL THEN
    IF NEW.problem_id IS NOT NULL THEN
      UPDATE public.problems SET comments_count = comments_count + 1 WHERE id = NEW.problem_id;
    ELSIF NEW.solution_id IS NOT NULL THEN
      UPDATE public.solutions SET comments_count = comments_count + 1 WHERE id = NEW.solution_id;
    END IF;
  ELSIF TG_OP = 'UPDATE' AND OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL THEN
    IF NEW.problem_id IS NOT NULL THEN
      UPDATE public.problems SET comments_count = GREATEST(0, comments_count - 1) WHERE id = NEW.problem_id;
    ELSIF NEW.solution_id IS NOT NULL THEN
      UPDATE public.solutions SET comments_count = GREATEST(0, comments_count - 1) WHERE id = NEW.solution_id;
    END IF;
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_comment_counts ON public.comments;
CREATE TRIGGER trg_sync_comment_counts
  AFTER INSERT OR UPDATE OF deleted_at ON public.comments
  FOR EACH ROW EXECUTE FUNCTION public.sync_comment_counts();

-- ---------------------------------------------------------------------------
-- I. Saved Problems & J. Saved Solutions
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.saved_problems (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  problem_id uuid NOT NULL REFERENCES public.problems(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT saved_problems_unique UNIQUE (user_id, problem_id)
);

CREATE INDEX IF NOT EXISTS saved_problems_user_idx
  ON public.saved_problems (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.saved_solutions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  solution_id uuid NOT NULL REFERENCES public.solutions(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT saved_solutions_unique UNIQUE (user_id, solution_id)
);

CREATE INDEX IF NOT EXISTS saved_solutions_user_idx
  ON public.saved_solutions (user_id, created_at DESC);
