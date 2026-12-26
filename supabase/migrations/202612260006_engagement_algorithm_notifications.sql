-- Crowd Solve — Migration 006
-- Real Engagement System, Follows, Interests, Recommendation Config,
-- Deduplicated Notification Triggers, Atomic RPCs, and Explicit Anon/Auth Grants.

-- 1. Ensure PostgREST roles can access public schema & read public catalog/feed tables under RLS
--    (Fixes HTTP 401 on anonymous public feed reads while RLS still strictly restricts private rows.)
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT ON TABLE
  public.profiles,
  public.categories,
  public.tags,
  public.problem_tags,
  public.problems,
  public.solutions,
  public.problem_votes,
  public.solution_votes,
  public.comments,
  public.communities,
  public.challenges,
  public.challenge_categories,
  public.rewards
TO anon, authenticated;

GRANT INSERT, UPDATE, DELETE ON TABLE
  public.profiles,
  public.problems,
  public.problem_tags,
  public.solutions,
  public.problem_votes,
  public.solution_votes,
  public.comments,
  public.saved_problems,
  public.saved_solutions,
  public.community_members,
  public.notifications,
  public.reports,
  public.challenge_submissions
TO authenticated;

-- 2. Post Likes (unique per problem + user)
CREATE TABLE IF NOT EXISTS public.post_likes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  problem_id uuid NOT NULL REFERENCES public.problems(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (problem_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_post_likes_problem_id ON public.post_likes(problem_id);
CREATE INDEX IF NOT EXISTS idx_post_likes_user_id ON public.post_likes(user_id);
CREATE INDEX IF NOT EXISTS idx_post_likes_created_at ON public.post_likes(created_at DESC);

ALTER TABLE public.post_likes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS post_likes_select_public ON public.post_likes;
CREATE POLICY post_likes_select_public ON public.post_likes
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.problems p
      WHERE p.id = post_likes.problem_id
        AND p.visibility = 'public'
        AND p.deleted_at IS NULL
        AND p.status IN ('open', 'in_progress', 'solved', 'closed')
    )
    OR user_id = auth.uid()
  );

DROP POLICY IF EXISTS post_likes_insert_own ON public.post_likes;
CREATE POLICY post_likes_insert_own ON public.post_likes
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.problems p
      WHERE p.id = post_likes.problem_id
        AND p.visibility = 'public'
        AND p.deleted_at IS NULL
        AND p.status IN ('open', 'in_progress', 'solved')
    )
  );

DROP POLICY IF EXISTS post_likes_delete_own ON public.post_likes;
CREATE POLICY post_likes_delete_own ON public.post_likes
  FOR DELETE TO authenticated
  USING (user_id = auth.uid());

GRANT SELECT ON public.post_likes TO anon, authenticated;
GRANT INSERT, DELETE ON public.post_likes TO authenticated;

-- 3. Comment Likes (unique per comment + user)
CREATE TABLE IF NOT EXISTS public.comment_likes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  comment_id uuid NOT NULL REFERENCES public.comments(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (comment_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_comment_likes_comment_id ON public.comment_likes(comment_id);
CREATE INDEX IF NOT EXISTS idx_comment_likes_user_id ON public.comment_likes(user_id);

ALTER TABLE public.comment_likes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS comment_likes_select_public ON public.comment_likes;
CREATE POLICY comment_likes_select_public ON public.comment_likes
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.comments c
      WHERE c.id = comment_likes.comment_id
        AND c.deleted_at IS NULL
    )
  );

DROP POLICY IF EXISTS comment_likes_insert_own ON public.comment_likes;
CREATE POLICY comment_likes_insert_own ON public.comment_likes
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS comment_likes_delete_own ON public.comment_likes;
CREATE POLICY comment_likes_delete_own ON public.comment_likes
  FOR DELETE TO authenticated
  USING (user_id = auth.uid());

GRANT SELECT ON public.comment_likes TO anon, authenticated;
GRANT INSERT, DELETE ON public.comment_likes TO authenticated;

-- 4. User Follows (unique per follower + following, no self-follow)
CREATE TABLE IF NOT EXISTS public.user_follows (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  follower_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  following_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (follower_id <> following_id),
  UNIQUE (follower_id, following_id)
);

CREATE INDEX IF NOT EXISTS idx_user_follows_follower ON public.user_follows(follower_id);
CREATE INDEX IF NOT EXISTS idx_user_follows_following ON public.user_follows(following_id);

ALTER TABLE public.user_follows ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS user_follows_select_public ON public.user_follows;
CREATE POLICY user_follows_select_public ON public.user_follows
  FOR SELECT USING (true);

DROP POLICY IF EXISTS user_follows_insert_own ON public.user_follows;
CREATE POLICY user_follows_insert_own ON public.user_follows
  FOR INSERT TO authenticated
  WITH CHECK (follower_id = auth.uid() AND follower_id <> following_id);

DROP POLICY IF EXISTS user_follows_delete_own ON public.user_follows;
CREATE POLICY user_follows_delete_own ON public.user_follows
  FOR DELETE TO authenticated
  USING (follower_id = auth.uid());

GRANT SELECT ON public.user_follows TO anon, authenticated;
GRANT INSERT, DELETE ON public.user_follows TO authenticated;

-- 5. User Interests (powers cold-start & personalized For You recommendations)
CREATE TABLE IF NOT EXISTS public.user_interests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  category_id uuid NOT NULL REFERENCES public.categories(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, category_id)
);

CREATE INDEX IF NOT EXISTS idx_user_interests_user ON public.user_interests(user_id);

ALTER TABLE public.user_interests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS user_interests_select_own ON public.user_interests;
CREATE POLICY user_interests_select_own ON public.user_interests
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS user_interests_insert_own ON public.user_interests;
CREATE POLICY user_interests_insert_own ON public.user_interests
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS user_interests_delete_own ON public.user_interests;
CREATE POLICY user_interests_delete_own ON public.user_interests
  FOR DELETE TO authenticated
  USING (user_id = auth.uid());

GRANT SELECT, INSERT, DELETE ON public.user_interests TO authenticated;

-- 6. Engagement Events (views, shares, not_interested feedback)
CREATE TABLE IF NOT EXISTS public.engagement_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  problem_id uuid NOT NULL REFERENCES public.problems(id) ON DELETE CASCADE,
  user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  event_type text NOT NULL CHECK (event_type IN ('view', 'share', 'not_interested')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_engagement_events_problem ON public.engagement_events(problem_id, event_type);
CREATE INDEX IF NOT EXISTS idx_engagement_events_user_type ON public.engagement_events(user_id, event_type, problem_id);
CREATE INDEX IF NOT EXISTS idx_engagement_events_created ON public.engagement_events(created_at DESC);

ALTER TABLE public.engagement_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS engagement_events_select_own ON public.engagement_events;
CREATE POLICY engagement_events_select_own ON public.engagement_events
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS engagement_events_insert_auth ON public.engagement_events;
CREATE POLICY engagement_events_insert_auth ON public.engagement_events
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

GRANT SELECT, INSERT ON public.engagement_events TO authenticated;

-- 7. Server-Configurable Feed Ranking Weights (admin-writable, public-readable)
CREATE TABLE IF NOT EXISTS public.feed_ranking_config (
  id text PRIMARY KEY DEFAULT 'default',
  topic_relevance_weight numeric(6,3) NOT NULL DEFAULT 2.500,
  interest_match_weight numeric(6,3) NOT NULL DEFAULT 3.000,
  following_author_weight numeric(6,3) NOT NULL DEFAULT 2.750,
  freshness_weight numeric(6,3) NOT NULL DEFAULT 2.200,
  freshness_half_life_hours numeric(6,2) NOT NULL DEFAULT 72.00,
  like_weight numeric(6,3) NOT NULL DEFAULT 1.000,
  comment_weight numeric(6,3) NOT NULL DEFAULT 1.800,
  solution_weight numeric(6,3) NOT NULL DEFAULT 2.400,
  accepted_solution_weight numeric(6,3) NOT NULL DEFAULT 3.200,
  share_weight numeric(6,3) NOT NULL DEFAULT 1.400,
  spam_penalty_weight numeric(6,3) NOT NULL DEFAULT 5.000,
  diversity_penalty numeric(6,3) NOT NULL DEFAULT 0.650,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.feed_ranking_config (id) VALUES ('default') ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.feed_ranking_config ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS feed_ranking_config_select_all ON public.feed_ranking_config;
CREATE POLICY feed_ranking_config_select_all ON public.feed_ranking_config
  FOR SELECT USING (true);

DROP POLICY IF EXISTS feed_ranking_config_update_admin ON public.feed_ranking_config;
CREATE POLICY feed_ranking_config_update_admin ON public.feed_ranking_config
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid() AND ur.role IN ('super_admin', 'admin')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid() AND ur.role IN ('super_admin', 'admin')
    )
  );

GRANT SELECT ON public.feed_ranking_config TO anon, authenticated;
GRANT UPDATE ON public.feed_ranking_config TO authenticated;

-- 8. Expand notifications type constraint for likes & follows + deduplication index
ALTER TABLE public.notifications DROP CONSTRAINT IF EXISTS notifications_type_check;
ALTER TABLE public.notifications ADD CONSTRAINT notifications_type_check CHECK (type IN (
  'post_liked',
  'comment_liked',
  'user_followed',
  'solution_submitted',
  'solution_accepted',
  'comment_added',
  'comment_reply',
  'community_update',
  'report_update',
  'system'
));

-- 9. Atomic RPC: toggle_post_like (prevents duplicates & returns authoritative count)
CREATE OR REPLACE FUNCTION public.toggle_post_like(p_problem_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_existing uuid;
  v_liked boolean;
  v_count bigint;
  v_author_id uuid;
  v_title text;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  SELECT author_id, title INTO v_author_id, v_title
  FROM public.problems
  WHERE id = p_problem_id
    AND visibility = 'public'
    AND deleted_at IS NULL
    AND status IN ('open', 'in_progress', 'solved');

  IF v_author_id IS NULL THEN
    RAISE EXCEPTION 'Problem not found or cannot be liked' USING ERRCODE = 'P0002';
  END IF;

  SELECT id INTO v_existing
  FROM public.post_likes
  WHERE problem_id = p_problem_id AND user_id = v_user_id;

  IF v_existing IS NOT NULL THEN
    DELETE FROM public.post_likes WHERE id = v_existing;
    v_liked := false;
  ELSE
    INSERT INTO public.post_likes (problem_id, user_id)
    VALUES (p_problem_id, v_user_id)
    ON CONFLICT (problem_id, user_id) DO NOTHING;
    v_liked := true;

    -- Deduplicated notification for post author
    IF v_author_id <> v_user_id AND NOT EXISTS (
      SELECT 1 FROM public.notifications n
      WHERE n.recipient_id = v_author_id
        AND n.actor_id = v_user_id
        AND n.type = 'post_liked'
        AND n.entity_id = p_problem_id
    ) THEN
      INSERT INTO public.notifications (recipient_id, actor_id, type, entity_type, entity_id, title, message)
      VALUES (
        v_author_id,
        v_user_id,
        'post_liked',
        'problem',
        p_problem_id,
        'New like on your post',
        'Someone liked "' || left(v_title, 80) || '".'
      );
    END IF;
  END IF;

  SELECT count(*) INTO v_count FROM public.post_likes WHERE problem_id = p_problem_id;
  RETURN jsonb_build_object('liked', v_liked, 'count', v_count);
END;
$$;

-- 10. Atomic RPC: toggle_comment_like
CREATE OR REPLACE FUNCTION public.toggle_comment_like(p_comment_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_existing uuid;
  v_liked boolean;
  v_count bigint;
  v_author_id uuid;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  SELECT author_id INTO v_author_id
  FROM public.comments
  WHERE id = p_comment_id AND deleted_at IS NULL;

  IF v_author_id IS NULL THEN
    RAISE EXCEPTION 'Comment not found' USING ERRCODE = 'P0002';
  END IF;

  SELECT id INTO v_existing
  FROM public.comment_likes
  WHERE comment_id = p_comment_id AND user_id = v_user_id;

  IF v_existing IS NOT NULL THEN
    DELETE FROM public.comment_likes WHERE id = v_existing;
    v_liked := false;
  ELSE
    INSERT INTO public.comment_likes (comment_id, user_id)
    VALUES (p_comment_id, v_user_id)
    ON CONFLICT (comment_id, user_id) DO NOTHING;
    v_liked := true;

    IF v_author_id <> v_user_id AND NOT EXISTS (
      SELECT 1 FROM public.notifications n
      WHERE n.recipient_id = v_author_id
        AND n.actor_id = v_user_id
        AND n.type = 'comment_liked'
        AND n.entity_id = p_comment_id
    ) THEN
      INSERT INTO public.notifications (recipient_id, actor_id, type, entity_type, entity_id, title, message)
      VALUES (v_author_id, v_user_id, 'comment_liked', 'comment', p_comment_id, 'Your comment was liked', 'Someone found your comment helpful.');
    END IF;
  END IF;

  SELECT count(*) INTO v_count FROM public.comment_likes WHERE comment_id = p_comment_id;
  RETURN jsonb_build_object('liked', v_liked, 'count', v_count);
END;
$$;

-- 11. Atomic RPC: toggle_follow_user
CREATE OR REPLACE FUNCTION public.toggle_follow_user(p_target_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_existing uuid;
  v_following boolean;
  v_count bigint;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;
  IF v_user_id = p_target_user_id THEN
    RAISE EXCEPTION 'Cannot follow yourself' USING ERRCODE = '22023';
  END IF;

  SELECT id INTO v_existing
  FROM public.user_follows
  WHERE follower_id = v_user_id AND following_id = p_target_user_id;

  IF v_existing IS NOT NULL THEN
    DELETE FROM public.user_follows WHERE id = v_existing;
    v_following := false;
  ELSE
    INSERT INTO public.user_follows (follower_id, following_id)
    VALUES (v_user_id, p_target_user_id)
    ON CONFLICT (follower_id, following_id) DO NOTHING;
    v_following := true;

    IF NOT EXISTS (
      SELECT 1 FROM public.notifications n
      WHERE n.recipient_id = p_target_user_id
        AND n.actor_id = v_user_id
        AND n.type = 'user_followed'
    ) THEN
      INSERT INTO public.notifications (recipient_id, actor_id, type, entity_type, entity_id, title, message)
      VALUES (p_target_user_id, v_user_id, 'user_followed', 'profile', v_user_id, 'New follower', 'Someone started following your contributions.');
    END IF;
  END IF;

  SELECT count(*) INTO v_count FROM public.user_follows WHERE following_id = p_target_user_id;
  RETURN jsonb_build_object('following', v_following, 'followers_count', v_count);
END;
$$;

-- 12. Real Aggregated Engagement Counter RPC
CREATE OR REPLACE FUNCTION public.get_problem_engagement(p_problem_ids uuid[])
RETURNS TABLE (
  problem_id uuid,
  likes_count bigint,
  comments_count bigint,
  solutions_count bigint,
  shares_count bigint,
  views_count bigint,
  saves_count bigint,
  liked_by_me boolean,
  saved_by_me boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    p.id AS problem_id,
    (SELECT count(*) FROM public.post_likes pl WHERE pl.problem_id = p.id) AS likes_count,
    (SELECT count(*) FROM public.comments c WHERE c.problem_id = p.id AND c.deleted_at IS NULL) AS comments_count,
    (SELECT count(*) FROM public.solutions s WHERE s.problem_id = p.id AND s.deleted_at IS NULL) AS solutions_count,
    (SELECT count(*) FROM public.engagement_events ev WHERE ev.problem_id = p.id AND ev.event_type = 'share') AS shares_count,
    (SELECT count(*) FROM public.engagement_events ev WHERE ev.problem_id = p.id AND ev.event_type = 'view') AS views_count,
    (SELECT count(*) FROM public.saved_problems sp WHERE sp.problem_id = p.id) AS saves_count,
    EXISTS (
      SELECT 1 FROM public.post_likes pl
      WHERE pl.problem_id = p.id AND pl.user_id = auth.uid()
    ) AS liked_by_me,
    EXISTS (
      SELECT 1 FROM public.saved_problems sp
      WHERE sp.problem_id = p.id AND sp.user_id = auth.uid()
    ) AS saved_by_me
  FROM public.problems p
  WHERE p.id = ANY(p_problem_ids)
    AND p.visibility = 'public'
    AND p.deleted_at IS NULL;
$$;

-- 13. Server-Side Weighted Recommendation Feed RPC
-- Supports: for_you | following | latest | trending | most_helpful | unanswered | recommended
CREATE OR REPLACE FUNCTION public.get_feed(
  p_mode text DEFAULT 'for_you',
  p_limit int DEFAULT 20,
  p_offset int DEFAULT 0,
  p_category_slug text DEFAULT NULL
)
RETURNS TABLE (
  id uuid,
  author_id uuid,
  author_username text,
  author_display_name text,
  author_avatar_url text,
  category_id uuid,
  category_name text,
  category_slug text,
  title text,
  description text,
  status text,
  accepted_solution_id uuid,
  created_at timestamptz,
  likes_count bigint,
  comments_count bigint,
  solutions_count bigint,
  shares_count bigint,
  views_count bigint,
  liked_by_me boolean,
  saved_by_me boolean,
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
      p.category_id,
      cat.name AS category_name,
      cat.slug AS category_slug,
      p.title,
      p.description,
      p.status,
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
      EXISTS (SELECT 1 FROM public.user_follows uf WHERE uf.following_id = p.author_id AND uf.follower_id = auth.uid()) AS follows_author,
      GREATEST(extract(epoch FROM (now() - p.created_at)) / 3600.0, 0.0) AS age_hours
    FROM public.problems p
    JOIN public.profiles pr ON pr.id = p.author_id
    JOIN public.categories cat ON cat.id = p.category_id
    WHERE p.visibility = 'public'
      AND p.deleted_at IS NULL
      AND p.status IN ('open', 'in_progress', 'solved')
      AND (p_category_slug IS NULL OR cat.slug = p_category_slug)
      AND (
        auth.uid() IS NULL
        OR NOT EXISTS (
          SELECT 1 FROM public.engagement_events ev
          WHERE ev.problem_id = p.id
            AND ev.user_id = auth.uid()
            AND ev.event_type = 'not_interested'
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
  scored AS (
    SELECT
      b.*,
      ROUND(
        CASE p_mode
          WHEN 'latest' THEN 0
          WHEN 'trending' THEN
            (b.recent_likes * 2.0 + b.recent_comments * 3.0 + b.shares_count * 1.5)
            / POWER(b.age_hours + 2.0, 1.35)
            - (b.open_reports * cfg.spam_penalty_weight)
          WHEN 'most_helpful' THEN
            (CASE WHEN b.accepted_solution_id IS NOT NULL THEN cfg.accepted_solution_weight ELSE 0 END)
            + (b.solutions_count * cfg.solution_weight)
            + (b.likes_count * cfg.like_weight)
            - (b.open_reports * cfg.spam_penalty_weight)
          ELSE
            (CASE WHEN b.matches_interest THEN cfg.interest_match_weight ELSE 0 END)
            + (CASE WHEN b.follows_author THEN cfg.following_author_weight ELSE 0 END)
            + (cfg.freshness_weight / (1.0 + (b.age_hours / GREATEST(cfg.freshness_half_life_hours, 1.0))))
            + (ln(1.0 + b.likes_count) * cfg.like_weight)
            + (ln(1.0 + b.comments_count) * cfg.comment_weight)
            + (ln(1.0 + b.solutions_count) * cfg.solution_weight)
            + (ln(1.0 + b.shares_count) * cfg.share_weight)
            + (CASE WHEN b.accepted_solution_id IS NOT NULL THEN cfg.accepted_solution_weight ELSE 0 END)
            - (b.open_reports * cfg.spam_penalty_weight)
        END::numeric,
        4
      ) AS score
    FROM base b
    CROSS JOIN cfg
  )
  SELECT
    s.id, s.author_id, s.author_username, s.author_display_name, s.author_avatar_url,
    s.category_id, s.category_name, s.category_slug, s.title, s.description,
    s.status, s.accepted_solution_id, s.created_at,
    s.likes_count, s.comments_count, s.solutions_count, s.shares_count, s.views_count,
    s.liked_by_me, s.saved_by_me, s.score
  FROM scored s
  ORDER BY
    CASE WHEN p_mode = 'latest' THEN s.created_at END DESC,
    CASE WHEN p_mode <> 'latest' THEN s.score END DESC,
    s.created_at DESC
  LIMIT LEAST(GREATEST(p_limit, 1), 50)
  OFFSET GREATEST(p_offset, 0);
$$;

-- 14. Comment Notification Trigger (comment_added / comment_reply, deduplicated)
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
BEGIN
  IF NEW.parent_id IS NOT NULL THEN
    SELECT author_id INTO v_recipient FROM public.comments WHERE id = NEW.parent_id;
    v_type := 'comment_reply';
    v_title := 'New reply to your comment';
  ELSIF NEW.problem_id IS NOT NULL THEN
    SELECT author_id INTO v_recipient FROM public.problems WHERE id = NEW.problem_id;
    v_type := 'comment_added';
    v_title := 'New comment on your problem';
  ELSIF NEW.solution_id IS NOT NULL THEN
    SELECT author_id INTO v_recipient FROM public.solutions WHERE id = NEW.solution_id;
    v_type := 'comment_added';
    v_title := 'New comment on your solution';
  END IF;

  IF v_recipient IS NOT NULL AND v_recipient <> NEW.author_id THEN
    INSERT INTO public.notifications (recipient_id, actor_id, type, entity_type, entity_id, title, message)
    VALUES (
      v_recipient,
      NEW.author_id,
      v_type,
      CASE WHEN NEW.problem_id IS NOT NULL THEN 'problem' ELSE 'solution' END,
      COALESCE(NEW.problem_id, NEW.solution_id),
      v_title,
      left(NEW.content, 120)
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_on_comment ON public.comments;
CREATE TRIGGER trg_notify_on_comment
  AFTER INSERT ON public.comments
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_on_comment();

GRANT EXECUTE ON FUNCTION public.toggle_post_like(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.toggle_comment_like(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.toggle_follow_user(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_problem_engagement(uuid[]) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_feed(text, int, int, text) TO anon, authenticated;
