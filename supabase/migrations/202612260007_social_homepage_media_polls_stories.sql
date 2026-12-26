-- CrowdSolve — Migration 007: Social Homepage, Media, Polls, Stories, Unified Search, Implicit Interests & Security Fixes
-- Idempotent migration extending Migrations 001–006. Zero AI dependencies.

-- 1. Explicit GRANTs for user_points (missed in M006)
GRANT SELECT ON TABLE public.user_points TO anon, authenticated;

-- 2. Security Patch: feed_ranking_config_update_admin uses public.has_role (checks is_suspended = false)
DROP POLICY IF EXISTS feed_ranking_config_update_admin ON public.feed_ranking_config;
CREATE POLICY feed_ranking_config_update_admin ON public.feed_ranking_config
  FOR UPDATE
  USING (public.has_role(ARRAY['super_admin', 'admin']))
  WITH CHECK (public.has_role(ARRAY['super_admin', 'admin']));

-- 3. Security Patch: tighten comments_insert_authenticated & comment_likes_insert_own
DROP POLICY IF EXISTS comments_insert_authenticated ON public.comments;
CREATE POLICY comments_insert_authenticated ON public.comments
  FOR INSERT
  WITH CHECK (
    auth.uid() = author_id
    AND (
      problem_id IS NULL OR EXISTS (
        SELECT 1 FROM public.problems p
        WHERE p.id = problem_id
          AND p.deleted_at IS NULL
          AND p.status IN ('open', 'in_progress', 'solved')
          AND (p.visibility = 'public' OR p.author_id = auth.uid())
      )
    )
    AND (
      solution_id IS NULL OR EXISTS (
        SELECT 1 FROM public.solutions s
        JOIN public.problems p ON p.id = s.problem_id
        WHERE s.id = solution_id
          AND s.deleted_at IS NULL
          AND p.deleted_at IS NULL
          AND (p.visibility = 'public' OR p.author_id = auth.uid())
      )
    )
  );

DROP POLICY IF EXISTS comment_likes_insert_own ON public.comment_likes;
CREATE POLICY comment_likes_insert_own ON public.comment_likes
  FOR INSERT
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.comments c
      WHERE c.id = comment_id AND c.deleted_at IS NULL
    )
  );

-- 4. Security Patch: guard solution counters from direct owner tampering
CREATE OR REPLACE FUNCTION public.validate_solution_mutation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF current_setting('crowdsolve.trusted_rpc', true) IS DISTINCT FROM 'on' THEN
    IF NEW.votes_score IS DISTINCT FROM OLD.votes_score
       OR NEW.comments_count IS DISTINCT FROM OLD.comments_count THEN
      NEW.votes_score := OLD.votes_score;
      NEW.comments_count := OLD.comments_count;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_solution_mutation ON public.solutions;
CREATE TRIGGER trg_validate_solution_mutation
  BEFORE UPDATE ON public.solutions
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_solution_mutation();

-- 5. Profile & Problem social columns
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_verified boolean NOT NULL DEFAULT false;

-- Protect is_verified from self-update
CREATE OR REPLACE FUNCTION public.protect_profile_verified()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF current_setting('crowdsolve.trusted_rpc', true) IS DISTINCT FROM 'on'
     AND NOT public.has_role(ARRAY['super_admin', 'admin']) THEN
    NEW.is_verified := OLD.is_verified;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_profile_verified ON public.profiles;
CREATE TRIGGER trg_protect_profile_verified
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_profile_verified();

-- Update handle_new_user to handle Google OAuth full_name / name / picture metadata
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_raw_name text;
  v_avatar text;
  v_base_username text;
  v_username text;
  v_suffix integer := 0;
BEGIN
  v_raw_name := coalesce(
    nullif(trim(NEW.raw_user_meta_data ->> 'display_name'), ''),
    nullif(trim(NEW.raw_user_meta_data ->> 'full_name'), ''),
    nullif(trim(NEW.raw_user_meta_data ->> 'name'), ''),
    split_part(coalesce(NEW.email, 'member'), '@', 1)
  );
  v_raw_name := left(v_raw_name, 80);
  IF char_length(v_raw_name) < 2 THEN
    v_raw_name := 'Member';
  END IF;

  v_avatar := coalesce(
    nullif(trim(NEW.raw_user_meta_data ->> 'avatar_url'), ''),
    nullif(trim(NEW.raw_user_meta_data ->> 'picture'), '')
  );

  v_base_username := regexp_replace(lower(split_part(coalesce(NEW.email, 'member'), '@', 1)), '[^a-z0-9_]', '_', 'g');
  v_base_username := regexp_replace(v_base_username, '_+', '_', 'g');
  v_base_username := trim(both '_' from v_base_username);
  IF char_length(v_base_username) < 3 THEN
    v_base_username := 'member_' || substr(replace(NEW.id::text, '-', ''), 1, 6);
  END IF;
  v_base_username := left(v_base_username, 24);
  v_username := v_base_username;

  WHILE EXISTS (SELECT 1 FROM public.profiles WHERE lower(username) = lower(v_username)) LOOP
    v_suffix := v_suffix + 1;
    v_username := left(v_base_username, 24) || '_' || v_suffix::text;
  END LOOP;

  INSERT INTO public.profiles (id, username, display_name, avatar_url)
  VALUES (NEW.id, v_username, v_raw_name, v_avatar)
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'user')
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.user_points (user_id, total_points, solutions_submitted, solutions_accepted)
  VALUES (NEW.id, 0, 0, 0)
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$$;

ALTER TABLE public.problems
  ADD COLUMN IF NOT EXISTS post_type text NOT NULL DEFAULT 'problem',
  ADD COLUMN IF NOT EXISTS community_id uuid NULL REFERENCES public.communities(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS expected_outcome text NULL,
  ADD COLUMN IF NOT EXISTS deadline_at timestamptz NULL;

ALTER TABLE public.problems DROP CONSTRAINT IF EXISTS problems_post_type_check;
ALTER TABLE public.problems ADD CONSTRAINT problems_post_type_check
  CHECK (post_type IN ('problem', 'text', 'image', 'video', 'multi_image', 'question', 'solution', 'poll'));

-- 6. Expand notifications_type_check with 'mention' & deduplicate comment notifications
ALTER TABLE public.notifications DROP CONSTRAINT IF EXISTS notifications_type_check;
ALTER TABLE public.notifications ADD CONSTRAINT notifications_type_check CHECK (type IN (
  'solution_submitted',
  'solution_accepted',
  'comment_added',
  'comment_reply',
  'community_update',
  'report_update',
  'system',
  'post_liked',
  'comment_liked',
  'user_followed',
  'mention'
));

CREATE OR REPLACE FUNCTION public.notify_on_comment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_recipient uuid;
  v_type text;
  v_title text;
  v_actor_name text;
  v_entity_type text;
  v_entity_id uuid;
  v_mention_username text;
  v_mention_user uuid;
BEGIN
  SELECT display_name INTO v_actor_name FROM public.profiles WHERE id = NEW.author_id;
  v_actor_name := coalesce(v_actor_name, 'Someone');

  IF NEW.parent_id IS NOT NULL THEN
    SELECT author_id INTO v_recipient FROM public.comments WHERE id = NEW.parent_id;
    v_type := 'comment_reply';
    v_title := v_actor_name || ' replied to your comment';
  ELSIF NEW.problem_id IS NOT NULL THEN
    SELECT author_id INTO v_recipient FROM public.problems WHERE id = NEW.problem_id;
    v_type := 'comment_added';
    v_title := v_actor_name || ' commented on your problem';
  ELSIF NEW.solution_id IS NOT NULL THEN
    SELECT author_id INTO v_recipient FROM public.solutions WHERE id = NEW.solution_id;
    v_type := 'comment_added';
    v_title := v_actor_name || ' commented on your solution';
  END IF;

  v_entity_type := CASE WHEN NEW.problem_id IS NOT NULL THEN 'problem' ELSE 'solution' END;
  v_entity_id := coalesce(NEW.problem_id, NEW.solution_id);

  IF v_recipient IS NOT NULL AND v_recipient <> NEW.author_id THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.notifications n
      WHERE n.recipient_id = v_recipient
        AND n.actor_id = NEW.author_id
        AND n.type = v_type
        AND n.entity_id = v_entity_id
        AND n.created_at >= now() - interval '30 seconds'
    ) THEN
      INSERT INTO public.notifications (recipient_id, actor_id, type, entity_type, entity_id, title, message)
      VALUES (v_recipient, NEW.author_id, v_type, v_entity_type, v_entity_id, v_title, left(NEW.content, 120));
    END IF;
  END IF;

  -- Parse @username mentions inside comment content
  FOR v_mention_username IN
    SELECT DISTINCT lower(m[1])
    FROM regexp_matches(NEW.content, '@([a-zA-Z0-9_]{3,32})', 'g') AS m
    LIMIT 5
  LOOP
    SELECT id INTO v_mention_user FROM public.profiles WHERE lower(username) = v_mention_username LIMIT 1;
    IF v_mention_user IS NOT NULL AND v_mention_user <> NEW.author_id AND v_mention_user IS DISTINCT FROM v_recipient THEN
      INSERT INTO public.notifications (recipient_id, actor_id, type, entity_type, entity_id, title, message)
      VALUES (v_mention_user, NEW.author_id, 'mention', v_entity_type, v_entity_id, v_actor_name || ' mentioned you', left(NEW.content, 120));
    END IF;
  END LOOP;

  RETURN NEW;
END;
$$;

-- 7. Expand engagement_events with 'hide_post' + DELETE policy for undo
ALTER TABLE public.engagement_events DROP CONSTRAINT IF EXISTS engagement_events_event_type_check;
ALTER TABLE public.engagement_events ADD CONSTRAINT engagement_events_event_type_check
  CHECK (event_type IN ('view', 'share', 'not_interested', 'hide_post'));

DROP POLICY IF EXISTS engagement_events_delete_own ON public.engagement_events;
CREATE POLICY engagement_events_delete_own ON public.engagement_events
  FOR DELETE
  USING (auth.uid() = user_id);

CREATE UNIQUE INDEX IF NOT EXISTS engagement_events_unique_feedback_idx
  ON public.engagement_events (user_id, problem_id, event_type)
  WHERE user_id IS NOT NULL AND event_type IN ('not_interested', 'hide_post');

-- 8. Post Media Table & Public post-media Bucket
CREATE TABLE IF NOT EXISTS public.post_media (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  problem_id uuid NOT NULL REFERENCES public.problems(id) ON DELETE CASCADE,
  uploader_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  storage_bucket text NOT NULL DEFAULT 'post-media',
  storage_path text NOT NULL,
  media_type text NOT NULL CHECK (media_type IN ('image', 'video', 'document')),
  mime_type text NOT NULL,
  size_bytes bigint NOT NULL CHECK (size_bytes > 0),
  width integer NULL,
  height integer NULL,
  duration_sec numeric NULL,
  thumbnail_path text NULL,
  alt_text text NULL,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS post_media_problem_idx ON public.post_media (problem_id, sort_order ASC);
ALTER TABLE public.post_media ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS post_media_select_public ON public.post_media;
CREATE POLICY post_media_select_public ON public.post_media
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.problems p
      WHERE p.id = problem_id
        AND p.deleted_at IS NULL
        AND (p.visibility = 'public' OR p.author_id = auth.uid())
    )
  );

DROP POLICY IF EXISTS post_media_insert_own ON public.post_media;
CREATE POLICY post_media_insert_own ON public.post_media
  FOR INSERT
  WITH CHECK (
    auth.uid() = uploader_id
    AND EXISTS (
      SELECT 1 FROM public.problems p
      WHERE p.id = problem_id AND p.author_id = auth.uid() AND p.deleted_at IS NULL
    )
  );

DROP POLICY IF EXISTS post_media_delete_own ON public.post_media;
CREATE POLICY post_media_delete_own ON public.post_media
  FOR DELETE
  USING (auth.uid() = uploader_id OR public.has_role(ARRAY['super_admin', 'admin', 'moderator']));

GRANT SELECT ON TABLE public.post_media TO anon, authenticated;
GRANT INSERT, DELETE ON TABLE public.post_media TO authenticated;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'post-media',
  'post-media',
  true,
  52428800,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'video/webm', 'application/pdf']
)
ON CONFLICT (id) DO UPDATE SET
  public = true,
  file_size_limit = 52428800,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'video/webm', 'application/pdf'];

DROP POLICY IF EXISTS "post_media_bucket_select" ON storage.objects;
CREATE POLICY "post_media_bucket_select" ON storage.objects
  FOR SELECT USING (bucket_id = 'post-media');

DROP POLICY IF EXISTS "post_media_bucket_insert" ON storage.objects;
CREATE POLICY "post_media_bucket_insert" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'post-media'
    AND auth.role() = 'authenticated'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "post_media_bucket_delete" ON storage.objects;
CREATE POLICY "post_media_bucket_delete" ON storage.objects
  FOR DELETE USING (
    bucket_id = 'post-media'
    AND auth.role() = 'authenticated'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- 9. Polls, Poll Options & Poll Votes
CREATE TABLE IF NOT EXISTS public.polls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  problem_id uuid NOT NULL UNIQUE REFERENCES public.problems(id) ON DELETE CASCADE,
  question text NOT NULL CHECK (char_length(trim(question)) BETWEEN 3 AND 240),
  expires_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.poll_options (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  poll_id uuid NOT NULL REFERENCES public.polls(id) ON DELETE CASCADE,
  label text NOT NULL CHECK (char_length(trim(label)) BETWEEN 1 AND 120),
  sort_order integer NOT NULL DEFAULT 0,
  votes_count integer NOT NULL DEFAULT 0 CHECK (votes_count >= 0)
);

CREATE TABLE IF NOT EXISTS public.poll_votes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  poll_id uuid NOT NULL REFERENCES public.polls(id) ON DELETE CASCADE,
  option_id uuid NOT NULL REFERENCES public.poll_options(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (poll_id, user_id)
);

CREATE INDEX IF NOT EXISTS poll_options_poll_idx ON public.poll_options (poll_id, sort_order ASC);
CREATE INDEX IF NOT EXISTS poll_votes_poll_idx ON public.poll_votes (poll_id);

ALTER TABLE public.polls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.poll_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.poll_votes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS polls_select_public ON public.polls;
CREATE POLICY polls_select_public ON public.polls FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.problems p WHERE p.id = problem_id AND p.deleted_at IS NULL AND (p.visibility = 'public' OR p.author_id = auth.uid()))
);
DROP POLICY IF EXISTS polls_insert_owner ON public.polls;
CREATE POLICY polls_insert_owner ON public.polls FOR INSERT WITH CHECK (
  EXISTS (SELECT 1 FROM public.problems p WHERE p.id = problem_id AND p.author_id = auth.uid() AND p.deleted_at IS NULL)
);

DROP POLICY IF EXISTS poll_options_select_public ON public.poll_options;
CREATE POLICY poll_options_select_public ON public.poll_options FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.polls pl JOIN public.problems p ON p.id = pl.problem_id WHERE pl.id = poll_id AND p.deleted_at IS NULL AND (p.visibility = 'public' OR p.author_id = auth.uid()))
);
DROP POLICY IF EXISTS poll_options_insert_owner ON public.poll_options;
CREATE POLICY poll_options_insert_owner ON public.poll_options FOR INSERT WITH CHECK (
  EXISTS (SELECT 1 FROM public.polls pl JOIN public.problems p ON p.id = pl.problem_id WHERE pl.id = poll_id AND p.author_id = auth.uid() AND p.deleted_at IS NULL)
);

DROP POLICY IF EXISTS poll_votes_select_own ON public.poll_votes;
CREATE POLICY poll_votes_select_own ON public.poll_votes FOR SELECT USING (auth.uid() = user_id);

GRANT SELECT ON TABLE public.polls, public.poll_options TO anon, authenticated;
GRANT INSERT ON TABLE public.polls, public.poll_options TO authenticated;
GRANT SELECT ON TABLE public.poll_votes TO authenticated;

CREATE OR REPLACE FUNCTION public.vote_poll(p_poll_id uuid, p_option_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_existing_option uuid;
  v_expires_at timestamptz;
  v_total bigint;
  v_options jsonb;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT expires_at INTO v_expires_at FROM public.polls WHERE id = p_poll_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Poll not found';
  END IF;
  IF v_expires_at IS NOT NULL AND v_expires_at < now() THEN
    RAISE EXCEPTION 'Poll has closed';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.poll_options WHERE id = p_option_id AND poll_id = p_poll_id) THEN
    RAISE EXCEPTION 'Invalid poll option';
  END IF;

  SELECT option_id INTO v_existing_option
  FROM public.poll_votes
  WHERE poll_id = p_poll_id AND user_id = v_user_id
  FOR UPDATE;

  IF v_existing_option = p_option_id THEN
    -- Unvote toggle
    DELETE FROM public.poll_votes WHERE poll_id = p_poll_id AND user_id = v_user_id;
    UPDATE public.poll_options SET votes_count = GREATEST(votes_count - 1, 0) WHERE id = p_option_id;
    v_existing_option := NULL;
  ELSIF v_existing_option IS NOT NULL THEN
    UPDATE public.poll_options SET votes_count = GREATEST(votes_count - 1, 0) WHERE id = v_existing_option;
    UPDATE public.poll_votes SET option_id = p_option_id, created_at = now() WHERE poll_id = p_poll_id AND user_id = v_user_id;
    UPDATE public.poll_options SET votes_count = votes_count + 1 WHERE id = p_option_id;
    v_existing_option := p_option_id;
  ELSE
    INSERT INTO public.poll_votes (poll_id, option_id, user_id) VALUES (p_poll_id, p_option_id, v_user_id);
    UPDATE public.poll_options SET votes_count = votes_count + 1 WHERE id = p_option_id;
    v_existing_option := p_option_id;
  END IF;

  SELECT coalesce(sum(votes_count), 0) INTO v_total FROM public.poll_options WHERE poll_id = p_poll_id;
  SELECT jsonb_agg(
    jsonb_build_object(
      'id', id,
      'label', label,
      'votes_count', votes_count,
      'sort_order', sort_order
    ) ORDER BY sort_order ASC
  ) INTO v_options
  FROM public.poll_options WHERE poll_id = p_poll_id;

  RETURN jsonb_build_object(
    'poll_id', p_poll_id,
    'total_votes', v_total,
    'my_vote_option_id', v_existing_option,
    'options', coalesce(v_options, '[]'::jsonb)
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.vote_poll(uuid, uuid) TO authenticated;

-- 10. Stories, Story Views & Story Reactions (24h TTL)
CREATE TABLE IF NOT EXISTS public.stories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  storage_bucket text NOT NULL DEFAULT 'stories',
  storage_path text NOT NULL,
  thumbnail_path text NULL,
  media_type text NOT NULL CHECK (media_type IN ('image', 'video')),
  caption text NULL CHECK (char_length(coalesce(caption, '')) <= 280),
  duration_sec integer NOT NULL DEFAULT 6 CHECK (duration_sec BETWEEN 1 AND 60),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '24 hours')
);

CREATE TABLE IF NOT EXISTS public.story_views (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  story_id uuid NOT NULL REFERENCES public.stories(id) ON DELETE CASCADE,
  viewer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  viewed_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (story_id, viewer_id)
);

CREATE TABLE IF NOT EXISTS public.story_reactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  story_id uuid NOT NULL REFERENCES public.stories(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reaction text NOT NULL CHECK (char_length(trim(reaction)) BETWEEN 1 AND 16),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (story_id, user_id)
);

CREATE INDEX IF NOT EXISTS stories_author_expires_idx ON public.stories (author_id, expires_at DESC);
CREATE INDEX IF NOT EXISTS stories_expires_idx ON public.stories (expires_at DESC);

ALTER TABLE public.stories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.story_views ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.story_reactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS stories_select_followed ON public.stories;
CREATE POLICY stories_select_followed ON public.stories
  FOR SELECT
  USING (
    expires_at > now()
    AND (
      author_id = auth.uid()
      OR EXISTS (
        SELECT 1 FROM public.user_follows uf
        WHERE uf.following_id = author_id AND uf.follower_id = auth.uid()
      )
    )
  );

DROP POLICY IF EXISTS stories_insert_own ON public.stories;
CREATE POLICY stories_insert_own ON public.stories
  FOR INSERT
  WITH CHECK (auth.uid() = author_id);

DROP POLICY IF EXISTS stories_delete_own ON public.stories;
CREATE POLICY stories_delete_own ON public.stories
  FOR DELETE
  USING (auth.uid() = author_id OR public.has_role(ARRAY['super_admin', 'admin', 'moderator']));

DROP POLICY IF EXISTS story_views_select_own_or_author ON public.story_views;
CREATE POLICY story_views_select_own_or_author ON public.story_views
  FOR SELECT
  USING (
    viewer_id = auth.uid()
    OR EXISTS (SELECT 1 FROM public.stories s WHERE s.id = story_id AND s.author_id = auth.uid())
  );

DROP POLICY IF EXISTS story_views_insert_own ON public.story_views;
CREATE POLICY story_views_insert_own ON public.story_views
  FOR INSERT
  WITH CHECK (viewer_id = auth.uid());

DROP POLICY IF EXISTS story_reactions_select_own_or_author ON public.story_reactions;
CREATE POLICY story_reactions_select_own_or_author ON public.story_reactions
  FOR SELECT
  USING (
    user_id = auth.uid()
    OR EXISTS (SELECT 1 FROM public.stories s WHERE s.id = story_id AND s.author_id = auth.uid())
  );

DROP POLICY IF EXISTS story_reactions_upsert_own ON public.story_reactions;
CREATE POLICY story_reactions_upsert_own ON public.story_reactions
  FOR INSERT
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS story_reactions_update_own ON public.story_reactions;
CREATE POLICY story_reactions_update_own ON public.story_reactions
  FOR UPDATE
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS story_reactions_delete_own ON public.story_reactions;
CREATE POLICY story_reactions_delete_own ON public.story_reactions
  FOR DELETE
  USING (user_id = auth.uid());

GRANT SELECT, INSERT, DELETE ON TABLE public.stories TO authenticated;
GRANT SELECT, INSERT ON TABLE public.story_views TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.story_reactions TO authenticated;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'stories',
  'stories',
  true,
  26214400,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm']
)
ON CONFLICT (id) DO UPDATE SET
  public = true,
  file_size_limit = 26214400,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm'];

DROP POLICY IF EXISTS "stories_bucket_select" ON storage.objects;
CREATE POLICY "stories_bucket_select" ON storage.objects
  FOR SELECT USING (bucket_id = 'stories');

DROP POLICY IF EXISTS "stories_bucket_insert" ON storage.objects;
CREATE POLICY "stories_bucket_insert" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'stories'
    AND auth.role() = 'authenticated'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "stories_bucket_delete" ON storage.objects;
CREATE POLICY "stories_bucket_delete" ON storage.objects
  FOR DELETE USING (
    bucket_id = 'stories'
    AND auth.role() = 'authenticated'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- 11. Implicit Interest Signals & Search History
CREATE TABLE IF NOT EXISTS public.user_topic_signals (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  category_id uuid NOT NULL REFERENCES public.categories(id) ON DELETE CASCADE,
  score numeric NOT NULL DEFAULT 0 CHECK (score >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, category_id)
);

ALTER TABLE public.user_topic_signals ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS user_topic_signals_select_own ON public.user_topic_signals;
CREATE POLICY user_topic_signals_select_own ON public.user_topic_signals
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS user_topic_signals_insert_own ON public.user_topic_signals;
CREATE POLICY user_topic_signals_insert_own ON public.user_topic_signals
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS user_topic_signals_update_own ON public.user_topic_signals;
CREATE POLICY user_topic_signals_update_own ON public.user_topic_signals
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

GRANT SELECT, INSERT, UPDATE ON TABLE public.user_topic_signals TO authenticated;

CREATE TABLE IF NOT EXISTS public.search_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  query text NOT NULL CHECK (char_length(trim(query)) BETWEEN 1 AND 160),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS search_history_user_idx ON public.search_history (user_id, created_at DESC);
ALTER TABLE public.search_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS search_history_select_own ON public.search_history;
CREATE POLICY search_history_select_own ON public.search_history FOR SELECT USING (auth.uid() = user_id);
DROP POLICY IF EXISTS search_history_insert_own ON public.search_history;
CREATE POLICY search_history_insert_own ON public.search_history FOR INSERT WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS search_history_delete_own ON public.search_history;
CREATE POLICY search_history_delete_own ON public.search_history FOR DELETE USING (auth.uid() = user_id);

GRANT SELECT, INSERT, DELETE ON TABLE public.search_history TO authenticated;

-- Bump topic signal atomically (capped to avoid runaway values)
CREATE OR REPLACE FUNCTION public.record_topic_signal(p_category_id uuid, p_delta numeric DEFAULT 1.0)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL OR p_category_id IS NULL THEN
    RETURN;
  END IF;
  INSERT INTO public.user_topic_signals (user_id, category_id, score, updated_at)
  VALUES (v_uid, p_category_id, LEAST(GREATEST(p_delta, 0.1), 5.0), now())
  ON CONFLICT (user_id, category_id) DO UPDATE SET
    score = LEAST(public.user_topic_signals.score + LEAST(GREATEST(p_delta, 0.1), 5.0), 100.0),
    updated_at = now();
END;
$$;

GRANT EXECUTE ON FUNCTION public.record_topic_signal(uuid, numeric) TO authenticated;

-- Personalized category ordering RPC
CREATE OR REPLACE FUNCTION public.get_personalized_categories()
RETURNS TABLE (
  id uuid,
  name text,
  slug text,
  description text,
  icon text,
  sort_order integer,
  is_followed boolean,
  signal_score numeric,
  problems_count bigint
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    c.id,
    c.name,
    c.slug,
    c.description,
    c.icon,
    c.sort_order,
    EXISTS (
      SELECT 1 FROM public.user_interests ui
      WHERE ui.category_id = c.id AND ui.user_id = auth.uid()
    ) AS is_followed,
    coalesce((
      SELECT uts.score FROM public.user_topic_signals uts
      WHERE uts.category_id = c.id AND uts.user_id = auth.uid()
    ), 0) AS signal_score,
    (
      SELECT count(*) FROM public.problems p
      WHERE p.category_id = c.id
        AND p.visibility = 'public'
        AND p.deleted_at IS NULL
        AND p.status IN ('open', 'in_progress', 'solved')
    ) AS problems_count
  FROM public.categories c
  WHERE c.is_active = true
  ORDER BY
    CASE WHEN auth.uid() IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.user_interests ui WHERE ui.category_id = c.id AND ui.user_id = auth.uid()
    ) THEN 1 ELSE 0 END DESC,
    coalesce((
      SELECT uts.score FROM public.user_topic_signals uts
      WHERE uts.category_id = c.id AND uts.user_id = auth.uid()
    ), 0) DESC,
    c.sort_order ASC;
$$;

GRANT EXECUTE ON FUNCTION public.get_personalized_categories() TO anon, authenticated;

-- 12. Real Profile Stats RPC
CREATE OR REPLACE FUNCTION public.get_profile_stats(p_username text)
RETURNS TABLE (
  id uuid,
  username text,
  display_name text,
  avatar_url text,
  bio text,
  is_verified boolean,
  created_at timestamptz,
  followers_count bigint,
  following_count bigint,
  problems_count bigint,
  solutions_count bigint,
  accepted_count bigint,
  reputation integer,
  is_following boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    pr.id,
    pr.username,
    pr.display_name,
    pr.avatar_url,
    coalesce(pr.bio, '') AS bio,
    pr.is_verified,
    pr.created_at,
    (SELECT count(*) FROM public.user_follows uf WHERE uf.following_id = pr.id) AS followers_count,
    (SELECT count(*) FROM public.user_follows uf WHERE uf.follower_id = pr.id) AS following_count,
    (SELECT count(*) FROM public.problems p WHERE p.author_id = pr.id AND p.deleted_at IS NULL AND (p.visibility = 'public' OR p.author_id = auth.uid())) AS problems_count,
    (SELECT count(*) FROM public.solutions s WHERE s.author_id = pr.id AND s.deleted_at IS NULL) AS solutions_count,
    (SELECT count(*) FROM public.solutions s JOIN public.problems p ON p.accepted_solution_id = s.id WHERE s.author_id = pr.id AND s.deleted_at IS NULL) AS accepted_count,
    coalesce((SELECT up.total_points FROM public.user_points up WHERE up.user_id = pr.id), 0) AS reputation,
    EXISTS (SELECT 1 FROM public.user_follows uf WHERE uf.follower_id = auth.uid() AND uf.following_id = pr.id) AS is_following
  FROM public.profiles pr
  WHERE lower(pr.username) = lower(p_username)
  LIMIT 1;
$$;

GRANT EXECUTE ON FUNCTION public.get_profile_stats(text) TO anon, authenticated;

-- 13. Hydrated Comments RPC (real author profile, verified flag, liked_by_me, likes_count, reply_count)
CREATE OR REPLACE FUNCTION public.get_comments_with_meta(
  p_problem_id uuid,
  p_limit int DEFAULT 50,
  p_offset int DEFAULT 0
)
RETURNS TABLE (
  id uuid,
  problem_id uuid,
  solution_id uuid,
  parent_id uuid,
  author_id uuid,
  author_username text,
  author_display_name text,
  author_avatar_url text,
  author_is_verified boolean,
  content text,
  created_at timestamptz,
  updated_at timestamptz,
  likes_count bigint,
  liked_by_me boolean,
  reply_count bigint
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    c.id,
    c.problem_id,
    c.solution_id,
    c.parent_id,
    c.author_id,
    pr.username AS author_username,
    pr.display_name AS author_display_name,
    pr.avatar_url AS author_avatar_url,
    pr.is_verified AS author_is_verified,
    c.content,
    c.created_at,
    c.updated_at,
    (SELECT count(*) FROM public.comment_likes cl WHERE cl.comment_id = c.id) AS likes_count,
    EXISTS (SELECT 1 FROM public.comment_likes cl WHERE cl.comment_id = c.id AND cl.user_id = auth.uid()) AS liked_by_me,
    (SELECT count(*) FROM public.comments r WHERE r.parent_id = c.id AND r.deleted_at IS NULL) AS reply_count
  FROM public.comments c
  JOIN public.profiles pr ON pr.id = c.author_id
  WHERE c.problem_id = p_problem_id
    AND c.deleted_at IS NULL
  ORDER BY c.created_at ASC
  LIMIT LEAST(GREATEST(p_limit, 1), 100)
  OFFSET GREATEST(p_offset, 0);
$$;

GRANT EXECUTE ON FUNCTION public.get_comments_with_meta(uuid, int, int) TO anon, authenticated;

-- 14. Unified Search RPC (problems, users, solutions, topics)
CREATE OR REPLACE FUNCTION public.search_all(
  p_query text,
  p_limit int DEFAULT 15
)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH q AS (
    SELECT trim(coalesce(p_query, '')) AS term,
           '%' || trim(coalesce(p_query, '')) || '%' AS pat
  )
  SELECT jsonb_build_object(
    'problems', coalesce((
      SELECT jsonb_agg(row_to_json(pr_row))
      FROM (
        SELECT
          p.id, p.title, left(p.description, 180) AS description, p.status, p.post_type, p.created_at,
          cat.name AS category_name, cat.slug AS category_slug,
          u.username AS author_username, u.display_name AS author_display_name,
          u.avatar_url AS author_avatar_url, u.is_verified AS author_is_verified,
          (SELECT count(*) FROM public.post_likes pl WHERE pl.problem_id = p.id) AS likes_count,
          (SELECT count(*) FROM public.comments c WHERE c.problem_id = p.id AND c.deleted_at IS NULL) AS comments_count
        FROM public.problems p
        JOIN public.profiles u ON u.id = p.author_id
        JOIN public.categories cat ON cat.id = p.category_id
        CROSS JOIN q
        WHERE q.term <> ''
          AND p.visibility = 'public'
          AND p.deleted_at IS NULL
          AND p.status IN ('open', 'in_progress', 'solved')
          AND (
            p.search_vector @@ websearch_to_tsquery('english', q.term)
            OR p.title ILIKE q.pat
            OR p.description ILIKE q.pat
            OR cat.name ILIKE q.pat
          )
        ORDER BY p.created_at DESC
        LIMIT LEAST(GREATEST(p_limit, 1), 30)
      ) pr_row
    ), '[]'::jsonb),
    'users', coalesce((
      SELECT jsonb_agg(row_to_json(u_row))
      FROM (
        SELECT
          u.id, u.username, u.display_name, u.avatar_url, u.bio, u.is_verified,
          (SELECT count(*) FROM public.user_follows uf WHERE uf.following_id = u.id) AS followers_count,
          EXISTS (SELECT 1 FROM public.user_follows uf WHERE uf.follower_id = auth.uid() AND uf.following_id = u.id) AS is_following
        FROM public.profiles u
        CROSS JOIN q
        WHERE q.term <> ''
          AND (u.username ILIKE q.pat OR u.display_name ILIKE q.pat OR coalesce(u.bio, '') ILIKE q.pat)
        ORDER BY followers_count DESC, u.created_at DESC
        LIMIT LEAST(GREATEST(p_limit, 1), 20)
      ) u_row
    ), '[]'::jsonb),
    'solutions', coalesce((
      SELECT jsonb_agg(row_to_json(s_row))
      FROM (
        SELECT
          s.id, s.problem_id, s.title, left(s.content, 180) AS content, s.votes_score, s.created_at,
          p.title AS problem_title,
          u.username AS author_username, u.display_name AS author_display_name, u.is_verified AS author_is_verified
        FROM public.solutions s
        JOIN public.problems p ON p.id = s.problem_id
        JOIN public.profiles u ON u.id = s.author_id
        CROSS JOIN q
        WHERE q.term <> ''
          AND s.deleted_at IS NULL
          AND p.deleted_at IS NULL
          AND p.visibility = 'public'
          AND (s.title ILIKE q.pat OR s.content ILIKE q.pat)
        ORDER BY s.votes_score DESC, s.created_at DESC
        LIMIT LEAST(GREATEST(p_limit, 1), 20)
      ) s_row
    ), '[]'::jsonb),
    'topics', coalesce((
      SELECT jsonb_agg(row_to_json(t_row))
      FROM (
        SELECT c.id, c.name, c.slug, c.description, c.icon,
          (SELECT count(*) FROM public.problems p WHERE p.category_id = c.id AND p.visibility = 'public' AND p.deleted_at IS NULL) AS problems_count
        FROM public.categories c
        CROSS JOIN q
        WHERE q.term <> ''
          AND c.is_active = true
          AND (c.name ILIKE q.pat OR c.slug ILIKE q.pat OR coalesce(c.description, '') ILIKE q.pat)
        ORDER BY c.sort_order ASC
        LIMIT 12
      ) t_row
    ), '[]'::jsonb)
  );
$$;

GRANT EXECUTE ON FUNCTION public.search_all(text, int) TO anon, authenticated;

-- 15. Enhanced Social Feed RPC (get_feed_v2) with media, polls, verified badge, is_following_author, diversity & exclude_ids
CREATE OR REPLACE FUNCTION public.get_feed_v2(
  p_mode text DEFAULT 'for_you',
  p_limit int DEFAULT 20,
  p_offset int DEFAULT 0,
  p_category_slug text DEFAULT NULL,
  p_exclude_ids uuid[] DEFAULT ARRAY[]::uuid[]
)
RETURNS TABLE (
  id uuid,
  author_id uuid,
  author_username text,
  author_display_name text,
  author_avatar_url text,
  author_is_verified boolean,
  category_id uuid,
  category_name text,
  category_slug text,
  title text,
  description text,
  status text,
  post_type text,
  accepted_solution_id uuid,
  created_at timestamptz,
  likes_count bigint,
  comments_count bigint,
  solutions_count bigint,
  shares_count bigint,
  views_count bigint,
  liked_by_me boolean,
  saved_by_me boolean,
  is_following_author boolean,
  media jsonb,
  poll jsonb,
  tags jsonb,
  score numeric
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH cfg AS (
    SELECT * FROM public.feed_ranking_config WHERE id = 'default' LIMIT 1
  ),
  base AS (
    SELECT
      p.id,
      p.author_id,
      pr.username AS author_username,
      pr.display_name AS author_display_name,
      pr.avatar_url AS author_avatar_url,
      pr.is_verified AS author_is_verified,
      p.category_id,
      cat.name AS category_name,
      cat.slug AS category_slug,
      p.title,
      p.description,
      p.status,
      p.post_type,
      p.accepted_solution_id,
      p.created_at,
      (SELECT count(*) FROM public.post_likes pl WHERE pl.problem_id = p.id) AS likes_count,
      (SELECT count(*) FROM public.comments c WHERE c.problem_id = p.id AND c.deleted_at IS NULL) AS comments_count,
      (SELECT count(*) FROM public.solutions s WHERE s.problem_id = p.id AND s.deleted_at IS NULL) AS solutions_count,
      (SELECT count(*) FROM public.engagement_events ev WHERE ev.problem_id = p.id AND ev.event_type = 'share') AS shares_count,
      (SELECT count(*) FROM public.engagement_events ev WHERE ev.problem_id = p.id AND ev.event_type = 'view') AS views_count,
      (SELECT count(*) FROM public.post_likes pl WHERE pl.problem_id = p.id AND pl.created_at >= now() - interval '48 hours') AS recent_likes,
      (SELECT count(*) FROM public.comments c WHERE c.problem_id = p.id AND c.deleted_at IS NULL AND c.created_at >= now() - interval '48 hours') AS recent_comments,
      (SELECT count(*) FROM public.reports r WHERE r.target_type = 'problem' AND r.target_id = p.id AND r.status = 'open') AS open_reports,
      EXISTS (SELECT 1 FROM public.post_likes pl WHERE pl.problem_id = p.id AND pl.user_id = auth.uid()) AS liked_by_me,
      EXISTS (SELECT 1 FROM public.saved_problems sp WHERE sp.problem_id = p.id AND sp.user_id = auth.uid()) AS saved_by_me,
      EXISTS (SELECT 1 FROM public.user_interests ui WHERE ui.category_id = p.category_id AND ui.user_id = auth.uid()) AS matches_interest,
      coalesce((SELECT uts.score FROM public.user_topic_signals uts WHERE uts.category_id = p.category_id AND uts.user_id = auth.uid()), 0) AS topic_signal,
      EXISTS (SELECT 1 FROM public.user_follows uf WHERE uf.following_id = p.author_id AND uf.follower_id = auth.uid()) AS is_following_author,
      coalesce((
        SELECT jsonb_agg(
          jsonb_build_object(
            'id', pm.id,
            'storage_bucket', pm.storage_bucket,
            'storage_path', pm.storage_path,
            'media_type', pm.media_type,
            'mime_type', pm.mime_type,
            'width', pm.width,
            'height', pm.height,
            'duration_sec', pm.duration_sec,
            'thumbnail_path', pm.thumbnail_path,
            'alt_text', pm.alt_text,
            'sort_order', pm.sort_order
          ) ORDER BY pm.sort_order ASC
        ) FROM public.post_media pm WHERE pm.problem_id = p.id
      ), '[]'::jsonb) AS media,
      (
        SELECT jsonb_build_object(
          'id', pll.id,
          'question', pll.question,
          'expires_at', pll.expires_at,
          'total_votes', coalesce((SELECT sum(po.votes_count) FROM public.poll_options po WHERE po.poll_id = pll.id), 0),
          'my_vote_option_id', (SELECT pv.option_id FROM public.poll_votes pv WHERE pv.poll_id = pll.id AND pv.user_id = auth.uid() LIMIT 1),
          'options', coalesce((
            SELECT jsonb_agg(
              jsonb_build_object('id', po.id, 'label', po.label, 'votes_count', po.votes_count, 'sort_order', po.sort_order)
              ORDER BY po.sort_order ASC
            ) FROM public.poll_options po WHERE po.poll_id = pll.id
          ), '[]'::jsonb)
        ) FROM public.polls pll WHERE pll.problem_id = p.id LIMIT 1
      ) AS poll,
      coalesce((
        SELECT jsonb_agg(t.name ORDER BY t.name ASC)
        FROM public.problem_tags pt
        JOIN public.tags t ON t.id = pt.tag_id
        WHERE pt.problem_id = p.id
      ), '[]'::jsonb) AS tags,
      GREATEST(extract(epoch FROM (now() - p.created_at)) / 3600.0, 0.0) AS age_hours
    FROM public.problems p
    JOIN public.profiles pr ON pr.id = p.author_id
    JOIN public.categories cat ON cat.id = p.category_id
    WHERE p.visibility = 'public'
      AND p.deleted_at IS NULL
      AND p.status IN ('open', 'in_progress', 'solved')
      AND (p_category_slug IS NULL OR cat.slug = p_category_slug)
      AND (coalesce(array_length(p_exclude_ids, 1), 0) = 0 OR NOT (p.id = ANY(p_exclude_ids)))
      AND (
        auth.uid() IS NULL
        OR NOT EXISTS (
          SELECT 1 FROM public.engagement_events ev
          WHERE ev.problem_id = p.id
            AND ev.user_id = auth.uid()
            AND ev.event_type IN ('not_interested', 'hide_post')
        )
      )
      AND (
        p_mode <> 'following'
        OR EXISTS (
          SELECT 1 FROM public.user_follows uf
          WHERE uf.following_id = p.author_id AND uf.follower_id = auth.uid()
        )
      )
      AND (p_mode <> 'unanswered' OR p.accepted_solution_id IS NULL)
  ),
  raw_scored AS (
    SELECT
      b.*,
      row_number() OVER (PARTITION BY b.author_id ORDER BY b.created_at DESC) AS author_rank,
      (
        CASE p_mode
          WHEN 'latest' THEN 0
          WHEN 'trending' THEN
            (b.recent_likes * 2.0 + b.recent_comments * 3.0 + b.shares_count * 1.5)
            / POWER(b.age_hours + 2.0, 1.35)
            - (b.open_reports * cfg.spam_penalty_weight)
          WHEN 'most_helpful' THEN
            (CASE WHEN b.accepted_solution_id IS NOT NULL THEN cfg.accepted_solution_weight ELSE 0 END)
            + (b.solutions_count * cfg.solution_weight)
            + (ln(1.0 + b.likes_count) * cfg.like_weight)
            - (b.open_reports * cfg.spam_penalty_weight)
          ELSE
            (CASE WHEN b.matches_interest THEN cfg.interest_match_weight ELSE 0 END)
            + (LEAST(b.topic_signal, 10.0) * 0.25 * cfg.topic_relevance_weight)
            + (CASE WHEN b.is_following_author THEN cfg.following_author_weight ELSE 0 END)
            + (cfg.freshness_weight / (1.0 + (b.age_hours / GREATEST(cfg.freshness_half_life_hours, 1.0))))
            + (ln(1.0 + b.likes_count) * cfg.like_weight)
            + (ln(1.0 + b.comments_count) * cfg.comment_weight)
            + (ln(1.0 + b.solutions_count) * cfg.solution_weight)
            + (ln(1.0 + b.shares_count) * cfg.share_weight)
            + (CASE WHEN b.accepted_solution_id IS NOT NULL THEN cfg.accepted_solution_weight ELSE 0 END)
            - (b.open_reports * cfg.spam_penalty_weight)
        END
      ) AS base_score,
      cfg.diversity_penalty
    FROM base b
    CROSS JOIN cfg
  )
  SELECT
    s.id, s.author_id, s.author_username, s.author_display_name, s.author_avatar_url, s.author_is_verified,
    s.category_id, s.category_name, s.category_slug, s.title, s.description,
    s.status, s.post_type, s.accepted_solution_id, s.created_at,
    s.likes_count, s.comments_count, s.solutions_count, s.shares_count, s.views_count,
    s.liked_by_me, s.saved_by_me, s.is_following_author, s.media, s.poll, s.tags,
    ROUND((s.base_score - CASE WHEN p_mode IN ('latest', 'following') THEN 0 ELSE GREATEST(s.author_rank - 1, 0) * s.diversity_penalty END)::numeric, 4) AS score
  FROM raw_scored s
  ORDER BY
    CASE WHEN p_mode = 'latest' THEN s.created_at END DESC,
    CASE WHEN p_mode <> 'latest' THEN (s.base_score - CASE WHEN p_mode = 'following' THEN 0 ELSE GREATEST(s.author_rank - 1, 0) * s.diversity_penalty END) END DESC,
    s.created_at DESC
  LIMIT LEAST(GREATEST(p_limit, 1), 50)
  OFFSET GREATEST(p_offset, 0);
$$;

GRANT EXECUTE ON FUNCTION public.get_feed_v2(text, int, int, text, uuid[]) TO anon, authenticated;

-- 16. Helper RPC: toggle engagement_event view with 1-hour dedup per user
CREATE OR REPLACE FUNCTION public.record_problem_view(p_problem_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_cat uuid;
BEGIN
  IF v_uid IS NULL THEN
    RETURN;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.engagement_events
    WHERE user_id = v_uid
      AND problem_id = p_problem_id
      AND event_type = 'view'
      AND created_at >= now() - interval '1 hour'
  ) THEN
    INSERT INTO public.engagement_events (user_id, problem_id, event_type)
    VALUES (v_uid, p_problem_id, 'view');

    SELECT category_id INTO v_cat FROM public.problems WHERE id = p_problem_id;
    IF v_cat IS NOT NULL THEN
      PERFORM public.record_topic_signal(v_cat, 0.35);
    END IF;
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.record_problem_view(uuid) TO authenticated;
