-- CrowdSolve — Migration 009: Complete User Features, Real-Time Messaging,
-- Privacy & Preferences, Rich Solutions, Collections, Gamification & Social Graph.
-- Idempotent extension to Migrations 001–008. Zero AI dependencies.

-- ---------------------------------------------------------------------------
-- 1. Extend Core Tables (profiles, problems, communities, comments, notifications)
-- ---------------------------------------------------------------------------

-- 1a. Profiles (social identity + privacy)
-- NOTE: public.profiles.role CHECK remains strictly ('member', 'moderator', 'admin').
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS cover_url text,
  ADD COLUMN IF NOT EXISTS location text,
  ADD COLUMN IF NOT EXISTS website_url text,
  ADD COLUMN IF NOT EXISTS social_links jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS is_private boolean NOT NULL DEFAULT false;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'profiles_location_len') THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_location_len CHECK (char_length(coalesce(location, '')) <= 120);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'profiles_website_url_len') THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_website_url_len CHECK (char_length(coalesce(website_url, '')) <= 250);
  END IF;
END;
$$;

-- 1b. Problems (links, anonymity, bounty points, expanded visibility)
ALTER TABLE public.problems
  ADD COLUMN IF NOT EXISTS links jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS is_anonymous boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS bounty_points integer NOT NULL DEFAULT 0;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'problems_bounty_points_check') THEN
    ALTER TABLE public.problems
      ADD CONSTRAINT problems_bounty_points_check CHECK (bounty_points >= 0);
  END IF;
END;
$$;

ALTER TABLE public.problems DROP CONSTRAINT IF EXISTS problems_visibility_check;
ALTER TABLE public.problems ADD CONSTRAINT problems_visibility_check
  CHECK (visibility IN ('public', 'unlisted', 'followers', 'private'));

-- 1c. Communities (visuals + privacy + auto-owner trigger)
ALTER TABLE public.communities
  ADD COLUMN IF NOT EXISTS cover_url text,
  ADD COLUMN IF NOT EXISTS avatar_url text,
  ADD COLUMN IF NOT EXISTS is_private boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.is_community_member(p_community_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.community_members cm
    WHERE cm.community_id = p_community_id
      AND cm.user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.is_community_admin(p_community_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.community_members cm
    WHERE cm.community_id = p_community_id
      AND cm.user_id = auth.uid()
      AND cm.role IN ('owner', 'moderator')
  )
  OR EXISTS (
    SELECT 1
    FROM public.communities c
    WHERE c.id = p_community_id
      AND c.created_by = auth.uid()
  )
  OR public.has_role(ARRAY['admin', 'moderator', 'super_admin']);
$$;

GRANT EXECUTE ON FUNCTION public.is_community_member(uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_community_admin(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.auto_add_community_owner()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.created_by IS NOT NULL THEN
    INSERT INTO public.community_members (community_id, user_id, role)
    VALUES (NEW.id, NEW.created_by, 'owner')
    ON CONFLICT (community_id, user_id) DO UPDATE SET role = 'owner';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_auto_add_community_owner ON public.communities;
CREATE TRIGGER trg_auto_add_community_owner
  AFTER INSERT ON public.communities
  FOR EACH ROW EXECUTE FUNCTION public.auto_add_community_owner();

DROP POLICY IF EXISTS communities_select_public ON public.communities;
CREATE POLICY communities_select_public
  ON public.communities FOR SELECT
  USING (
    is_private = false
    OR created_by = auth.uid()
    OR public.is_community_member(id)
    OR public.has_role(ARRAY['admin', 'moderator', 'super_admin'])
  );

DROP POLICY IF EXISTS communities_insert_authenticated ON public.communities;
CREATE POLICY communities_insert_authenticated
  ON public.communities FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = created_by);

DROP POLICY IF EXISTS communities_update_owner_or_admin ON public.communities;
CREATE POLICY communities_update_owner_or_admin
  ON public.communities FOR UPDATE TO authenticated
  USING (public.is_community_admin(id))
  WITH CHECK (public.is_community_admin(id));

DROP POLICY IF EXISTS communities_delete_owner_or_admin ON public.communities;
CREATE POLICY communities_delete_owner_or_admin
  ON public.communities FOR DELETE TO authenticated
  USING (auth.uid() = created_by OR public.has_role(ARRAY['admin', 'super_admin']));

DROP POLICY IF EXISTS community_members_join_self ON public.community_members;
CREATE POLICY community_members_join_self
  ON public.community_members FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND role = 'member'
    AND EXISTS (
      SELECT 1 FROM public.communities c
      WHERE c.id = community_id AND c.is_private = false
    )
  );

DROP POLICY IF EXISTS community_members_leave_self ON public.community_members;
CREATE POLICY community_members_leave_self
  ON public.community_members FOR DELETE TO authenticated
  USING (auth.uid() = user_id OR public.is_community_admin(community_id));

GRANT SELECT ON TABLE public.communities, public.community_members TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.communities, public.community_members TO authenticated;

-- 1d. Comments hide support
ALTER TABLE public.comments
  ADD COLUMN IF NOT EXISTS is_hidden boolean NOT NULL DEFAULT false;

-- 1e. Expand notifications_type_check preserving all 11 existing M007 values + 7 new values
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
  'mention',
  'new_message',
  'repost',
  'solution_liked',
  'solution_reply',
  'followed_user_post',
  'achievement_unlocked',
  'reputation_update'
));

-- ---------------------------------------------------------------------------
-- 2. Safety & Personalization Tables (blocks, mutes, preferences)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.user_blocks (
  blocker_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  blocked_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_id, blocked_id),
  CONSTRAINT user_blocks_no_self CHECK (blocker_id <> blocked_id)
);

CREATE INDEX IF NOT EXISTS user_blocks_blocked_idx ON public.user_blocks (blocked_id);
ALTER TABLE public.user_blocks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS user_blocks_owner_select ON public.user_blocks;
CREATE POLICY user_blocks_owner_select ON public.user_blocks
  FOR SELECT TO authenticated USING (auth.uid() = blocker_id);
DROP POLICY IF EXISTS user_blocks_owner_insert ON public.user_blocks;
CREATE POLICY user_blocks_owner_insert ON public.user_blocks
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = blocker_id AND blocker_id <> blocked_id);
DROP POLICY IF EXISTS user_blocks_owner_delete ON public.user_blocks;
CREATE POLICY user_blocks_owner_delete ON public.user_blocks
  FOR DELETE TO authenticated USING (auth.uid() = blocker_id);

GRANT SELECT, INSERT, DELETE ON TABLE public.user_blocks TO authenticated;

CREATE TABLE IF NOT EXISTS public.user_mutes (
  muter_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  muted_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (muter_id, muted_id),
  CONSTRAINT user_mutes_no_self CHECK (muter_id <> muted_id)
);

CREATE INDEX IF NOT EXISTS user_mutes_muted_idx ON public.user_mutes (muted_id);
ALTER TABLE public.user_mutes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS user_mutes_owner_select ON public.user_mutes;
CREATE POLICY user_mutes_owner_select ON public.user_mutes
  FOR SELECT TO authenticated USING (auth.uid() = muter_id);
DROP POLICY IF EXISTS user_mutes_owner_insert ON public.user_mutes;
CREATE POLICY user_mutes_owner_insert ON public.user_mutes
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = muter_id AND muter_id <> muted_id);
DROP POLICY IF EXISTS user_mutes_owner_delete ON public.user_mutes;
CREATE POLICY user_mutes_owner_delete ON public.user_mutes
  FOR DELETE TO authenticated USING (auth.uid() = muter_id);

GRANT SELECT, INSERT, DELETE ON TABLE public.user_mutes TO authenticated;

CREATE OR REPLACE FUNCTION public.is_blocked_between(p_user_a uuid, p_user_b uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN p_user_a IS NULL OR p_user_b IS NULL THEN false
    ELSE EXISTS (
      SELECT 1 FROM public.user_blocks ub
      WHERE (ub.blocker_id = p_user_a AND ub.blocked_id = p_user_b)
         OR (ub.blocker_id = p_user_b AND ub.blocked_id = p_user_a)
    )
  END;
$$;

GRANT EXECUTE ON FUNCTION public.is_blocked_between(uuid, uuid) TO authenticated;

CREATE TABLE IF NOT EXISTS public.user_preferences (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  theme text NOT NULL DEFAULT 'light' CHECK (theme IN ('light', 'dark', 'system')),
  language text NOT NULL DEFAULT 'en' CHECK (char_length(language) BETWEEN 2 AND 10),
  font_size text NOT NULL DEFAULT 'md' CHECK (font_size IN ('sm', 'md', 'lg')),
  reduced_motion boolean NOT NULL DEFAULT false,
  high_contrast boolean NOT NULL DEFAULT false,
  show_online_status boolean NOT NULL DEFAULT true,
  show_read_receipts boolean NOT NULL DEFAULT true,
  allow_message_requests boolean NOT NULL DEFAULT true,
  feed_defaults jsonb NOT NULL DEFAULT '{"default_mode":"for_you","autoplay_videos":false,"compact_mode":false}'::jsonb,
  content_prefs jsonb NOT NULL DEFAULT '{"hide_sensitive":false,"muted_keywords":[]}'::jsonb,
  notification_prefs jsonb NOT NULL DEFAULT '{"likes":true,"comments":true,"replies":true,"follows":true,"solutions":true,"messages":true,"reposts":true,"achievements":true,"reputation":true,"followed_posts":true}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_user_preferences_updated_at ON public.user_preferences;
CREATE TRIGGER trg_user_preferences_updated_at
  BEFORE UPDATE ON public.user_preferences
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.user_preferences ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS user_preferences_owner_all ON public.user_preferences;
CREATE POLICY user_preferences_owner_all ON public.user_preferences
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.user_preferences TO authenticated;

-- Update problems_select_visible to honor 'followers' and 'private' visibility
DROP POLICY IF EXISTS problems_select_visible ON public.problems;
CREATE POLICY problems_select_visible
  ON public.problems FOR SELECT
  USING (
    deleted_at IS NULL
    AND (
      (status <> 'draft' AND visibility = 'public')
      OR (auth.uid() IS NOT NULL AND author_id = auth.uid())
      OR (
        auth.uid() IS NOT NULL
        AND status <> 'draft'
        AND visibility = 'followers'
        AND EXISTS (
          SELECT 1 FROM public.user_follows uf
          WHERE uf.following_id = problems.author_id
            AND uf.follower_id = auth.uid()
        )
      )
      OR public.has_role(ARRAY['admin', 'moderator', 'super_admin'])
    )
  );

-- ---------------------------------------------------------------------------
-- 3. Messaging Tables & Private 'message-media' Storage Bucket
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  is_group boolean NOT NULL DEFAULT false,
  title text,
  direct_key text UNIQUE,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  last_message_at timestamptz,
  last_message_preview text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS conversations_last_message_idx
  ON public.conversations (last_message_at DESC NULLS LAST, updated_at DESC);

DROP TRIGGER IF EXISTS trg_conversations_updated_at ON public.conversations;
CREATE TRIGGER trg_conversations_updated_at
  BEFORE UPDATE ON public.conversations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.conversation_participants (
  conversation_id uuid NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  request_status text NOT NULL DEFAULT 'accepted'
    CHECK (request_status IN ('accepted', 'pending', 'declined')),
  last_read_at timestamptz,
  is_muted boolean NOT NULL DEFAULT false,
  is_archived boolean NOT NULL DEFAULT false,
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (conversation_id, user_id)
);

CREATE INDEX IF NOT EXISTS conversation_participants_user_idx
  ON public.conversation_participants (user_id, request_status, is_archived);

CREATE TABLE IF NOT EXISTS public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  message_type text NOT NULL DEFAULT 'text'
    CHECK (message_type IN ('text', 'image', 'video')),
  body text NOT NULL DEFAULT '' CHECK (char_length(body) <= 4000),
  media_url text,
  thumbnail_url text,
  reply_to_id uuid REFERENCES public.messages(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  edited_at timestamptz,
  deleted_at timestamptz,
  CONSTRAINT messages_non_empty CHECK (
    deleted_at IS NOT NULL
    OR media_url IS NOT NULL
    OR char_length(trim(body)) > 0
  )
);

CREATE INDEX IF NOT EXISTS messages_conversation_created_idx
  ON public.messages (conversation_id, created_at DESC);
CREATE INDEX IF NOT EXISTS messages_sender_idx
  ON public.messages (sender_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.is_conversation_participant(p_conversation_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.conversation_participants cp
    WHERE cp.conversation_id = p_conversation_id
      AND cp.user_id = auth.uid()
      AND cp.request_status <> 'declined'
  );
$$;

GRANT EXECUTE ON FUNCTION public.is_conversation_participant(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.validate_message_send()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_can_msg boolean;
  v_is_group boolean;
  v_other uuid;
BEGIN
  SELECT can_message INTO v_can_msg FROM public.profiles WHERE id = NEW.sender_id;
  IF coalesce(v_can_msg, true) = false THEN
    RAISE EXCEPTION 'Messaging is currently disabled for your account.' USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.conversation_participants cp
    WHERE cp.conversation_id = NEW.conversation_id
      AND cp.user_id = NEW.sender_id
      AND cp.request_status <> 'declined'
  ) THEN
    RAISE EXCEPTION 'You are not an active participant in this conversation.' USING ERRCODE = '42501';
  END IF;

  SELECT is_group INTO v_is_group FROM public.conversations WHERE id = NEW.conversation_id;
  IF NOT coalesce(v_is_group, false) THEN
    SELECT user_id INTO v_other
    FROM public.conversation_participants
    WHERE conversation_id = NEW.conversation_id AND user_id <> NEW.sender_id
    LIMIT 1;
    IF v_other IS NOT NULL AND public.is_blocked_between(NEW.sender_id, v_other) THEN
      RAISE EXCEPTION 'You cannot message this user.' USING ERRCODE = '42501';
    END IF;
  END IF;

  IF NEW.reply_to_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.messages m
    WHERE m.id = NEW.reply_to_id AND m.conversation_id = NEW.conversation_id
  ) THEN
    RAISE EXCEPTION 'Replied message does not belong to this conversation.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_message_send ON public.messages;
CREATE TRIGGER trg_validate_message_send
  BEFORE INSERT ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.validate_message_send();

ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversation_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS conversations_select_participant ON public.conversations;
CREATE POLICY conversations_select_participant ON public.conversations
  FOR SELECT TO authenticated
  USING (public.is_conversation_participant(id));

DROP POLICY IF EXISTS conversation_participants_select_participant ON public.conversation_participants;
CREATE POLICY conversation_participants_select_participant ON public.conversation_participants
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_conversation_participant(conversation_id));

DROP POLICY IF EXISTS conversation_participants_update_own ON public.conversation_participants;
CREATE POLICY conversation_participants_update_own ON public.conversation_participants
  FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS conversation_participants_delete_own ON public.conversation_participants;
CREATE POLICY conversation_participants_delete_own ON public.conversation_participants
  FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS messages_select_participant ON public.messages;
CREATE POLICY messages_select_participant ON public.messages
  FOR SELECT TO authenticated
  USING (public.is_conversation_participant(conversation_id));

DROP POLICY IF EXISTS messages_insert_sender ON public.messages;
CREATE POLICY messages_insert_sender ON public.messages
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = sender_id
    AND public.is_conversation_participant(conversation_id)
  );

DROP POLICY IF EXISTS messages_update_sender ON public.messages;
CREATE POLICY messages_update_sender ON public.messages
  FOR UPDATE TO authenticated
  USING (auth.uid() = sender_id AND public.is_conversation_participant(conversation_id))
  WITH CHECK (auth.uid() = sender_id AND public.is_conversation_participant(conversation_id));

GRANT SELECT ON TABLE public.conversations TO authenticated;
REVOKE UPDATE ON TABLE public.conversation_participants FROM authenticated;
GRANT SELECT, DELETE ON TABLE public.conversation_participants TO authenticated;
GRANT UPDATE (request_status, last_read_at, is_muted, is_archived) ON TABLE public.conversation_participants TO authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.messages TO authenticated;

-- Private storage bucket 'message-media' (50 MB, image/video allowlist, participant-scoped)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'message-media',
  'message-media',
  false,
  52428800,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'video/webm']
)
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = 52428800,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'video/webm'];

DROP POLICY IF EXISTS message_media_participant_select ON storage.objects;
CREATE POLICY message_media_participant_select ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'message-media'
    AND (storage.foldername(name))[1] ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
    AND public.is_conversation_participant(((storage.foldername(name))[1])::uuid)
  );

DROP POLICY IF EXISTS message_media_participant_insert ON storage.objects;
CREATE POLICY message_media_participant_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'message-media'
    AND (storage.foldername(name))[1] ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
    AND public.is_conversation_participant(((storage.foldername(name))[1])::uuid)
    AND (storage.foldername(name))[2] = auth.uid()::text
  );

DROP POLICY IF EXISTS message_media_owner_delete ON storage.objects;
CREATE POLICY message_media_owner_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'message-media'
    AND (storage.foldername(name))[2] = auth.uid()::text
  );

-- ---------------------------------------------------------------------------
-- 4. Engagement, Activity & Collections Tables
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.reposts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  problem_id uuid NOT NULL REFERENCES public.problems(id) ON DELETE CASCADE,
  note text CHECK (char_length(coalesce(note, '')) <= 280),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, problem_id)
);

CREATE INDEX IF NOT EXISTS reposts_problem_idx ON public.reposts (problem_id);
CREATE INDEX IF NOT EXISTS reposts_user_created_idx ON public.reposts (user_id, created_at DESC);
ALTER TABLE public.reposts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS reposts_select_public ON public.reposts;
CREATE POLICY reposts_select_public ON public.reposts
  FOR SELECT USING (
    user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.problems p
      WHERE p.id = reposts.problem_id
        AND p.deleted_at IS NULL
        AND p.visibility = 'public'
    )
  );
DROP POLICY IF EXISTS reposts_insert_own ON public.reposts;
CREATE POLICY reposts_insert_own ON public.reposts
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.problems p
      WHERE p.id = problem_id
        AND p.deleted_at IS NULL
        AND p.visibility = 'public'
    )
  );
DROP POLICY IF EXISTS reposts_delete_own ON public.reposts;
CREATE POLICY reposts_delete_own ON public.reposts
  FOR DELETE TO authenticated USING (auth.uid() = user_id);

GRANT SELECT ON TABLE public.reposts TO anon, authenticated;
GRANT INSERT, DELETE ON TABLE public.reposts TO authenticated;

CREATE TABLE IF NOT EXISTS public.problem_follows (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  problem_id uuid NOT NULL REFERENCES public.problems(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, problem_id)
);

CREATE INDEX IF NOT EXISTS problem_follows_problem_idx ON public.problem_follows (problem_id);
ALTER TABLE public.problem_follows ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS problem_follows_owner_all ON public.problem_follows;
CREATE POLICY problem_follows_owner_all ON public.problem_follows
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

GRANT SELECT, INSERT, DELETE ON TABLE public.problem_follows TO authenticated;

CREATE TABLE IF NOT EXISTS public.recently_viewed (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  problem_id uuid NOT NULL REFERENCES public.problems(id) ON DELETE CASCADE,
  viewed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, problem_id)
);

CREATE INDEX IF NOT EXISTS recently_viewed_user_time_idx
  ON public.recently_viewed (user_id, viewed_at DESC);
ALTER TABLE public.recently_viewed ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS recently_viewed_owner_all ON public.recently_viewed;
CREATE POLICY recently_viewed_owner_all ON public.recently_viewed
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.recently_viewed TO authenticated;

CREATE TABLE IF NOT EXISTS public.saved_collections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 80),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 300),
  is_private boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, name)
);

CREATE INDEX IF NOT EXISTS saved_collections_user_idx
  ON public.saved_collections (user_id, updated_at DESC);

DROP TRIGGER IF EXISTS trg_saved_collections_updated_at ON public.saved_collections;
CREATE TRIGGER trg_saved_collections_updated_at
  BEFORE UPDATE ON public.saved_collections
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.saved_collections ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS saved_collections_select ON public.saved_collections;
CREATE POLICY saved_collections_select ON public.saved_collections
  FOR SELECT USING (auth.uid() = user_id OR is_private = false);
DROP POLICY IF EXISTS saved_collections_insert_own ON public.saved_collections;
CREATE POLICY saved_collections_insert_own ON public.saved_collections
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS saved_collections_update_own ON public.saved_collections;
CREATE POLICY saved_collections_update_own ON public.saved_collections
  FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS saved_collections_delete_own ON public.saved_collections;
CREATE POLICY saved_collections_delete_own ON public.saved_collections
  FOR DELETE TO authenticated USING (auth.uid() = user_id);

GRANT SELECT ON TABLE public.saved_collections TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.saved_collections TO authenticated;

CREATE TABLE IF NOT EXISTS public.saved_collection_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  collection_id uuid NOT NULL REFERENCES public.saved_collections(id) ON DELETE CASCADE,
  problem_id uuid REFERENCES public.problems(id) ON DELETE CASCADE,
  solution_id uuid REFERENCES public.solutions(id) ON DELETE CASCADE,
  added_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT saved_collection_items_one_target CHECK (num_nonnulls(problem_id, solution_id) = 1)
);

CREATE UNIQUE INDEX IF NOT EXISTS saved_collection_items_problem_uidx
  ON public.saved_collection_items (collection_id, problem_id)
  WHERE problem_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS saved_collection_items_solution_uidx
  ON public.saved_collection_items (collection_id, solution_id)
  WHERE solution_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS saved_collection_items_col_idx
  ON public.saved_collection_items (collection_id, added_at DESC);

ALTER TABLE public.saved_collection_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS saved_collection_items_select ON public.saved_collection_items;
CREATE POLICY saved_collection_items_select ON public.saved_collection_items
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.saved_collections sc
      WHERE sc.id = saved_collection_items.collection_id
        AND (sc.user_id = auth.uid() OR sc.is_private = false)
    )
  );
DROP POLICY IF EXISTS saved_collection_items_insert_own ON public.saved_collection_items;
CREATE POLICY saved_collection_items_insert_own ON public.saved_collection_items
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.saved_collections sc
      WHERE sc.id = saved_collection_items.collection_id
        AND sc.user_id = auth.uid()
    )
  );
DROP POLICY IF EXISTS saved_collection_items_delete_own ON public.saved_collection_items;
CREATE POLICY saved_collection_items_delete_own ON public.saved_collection_items
  FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.saved_collections sc
      WHERE sc.id = saved_collection_items.collection_id
        AND sc.user_id = auth.uid()
    )
  );

GRANT SELECT ON TABLE public.saved_collection_items TO anon, authenticated;
GRANT INSERT, DELETE ON TABLE public.saved_collection_items TO authenticated;

-- ---------------------------------------------------------------------------
-- 5. Rich Solutions Tables (reactions, threaded replies, media)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.solution_reactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  solution_id uuid NOT NULL REFERENCES public.solutions(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  vote smallint NOT NULL CHECK (vote IN (1, -1)),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (solution_id, user_id)
);

CREATE INDEX IF NOT EXISTS solution_reactions_solution_idx ON public.solution_reactions (solution_id);

DROP TRIGGER IF EXISTS trg_solution_reactions_updated_at ON public.solution_reactions;
CREATE TRIGGER trg_solution_reactions_updated_at
  BEFORE UPDATE ON public.solution_reactions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.solution_reactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS solution_reactions_select_public ON public.solution_reactions;
CREATE POLICY solution_reactions_select_public ON public.solution_reactions
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.solutions s
      WHERE s.id = solution_reactions.solution_id AND s.deleted_at IS NULL
    )
  );
DROP POLICY IF EXISTS solution_reactions_insert_own ON public.solution_reactions;
CREATE POLICY solution_reactions_insert_own ON public.solution_reactions
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.solutions s
      WHERE s.id = solution_id AND s.deleted_at IS NULL AND s.author_id <> auth.uid()
    )
  );
DROP POLICY IF EXISTS solution_reactions_update_own ON public.solution_reactions;
CREATE POLICY solution_reactions_update_own ON public.solution_reactions
  FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS solution_reactions_delete_own ON public.solution_reactions;
CREATE POLICY solution_reactions_delete_own ON public.solution_reactions
  FOR DELETE TO authenticated USING (auth.uid() = user_id);

GRANT SELECT ON TABLE public.solution_reactions TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.solution_reactions TO authenticated;

CREATE TABLE IF NOT EXISTS public.solution_replies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  solution_id uuid NOT NULL REFERENCES public.solutions(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  parent_reply_id uuid REFERENCES public.solution_replies(id) ON DELETE CASCADE,
  content text NOT NULL CHECK (char_length(trim(content)) BETWEEN 1 AND 4000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE INDEX IF NOT EXISTS solution_replies_solution_idx
  ON public.solution_replies (solution_id, created_at ASC)
  WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS solution_replies_parent_idx
  ON public.solution_replies (parent_reply_id)
  WHERE parent_reply_id IS NOT NULL;

DROP TRIGGER IF EXISTS trg_solution_replies_updated_at ON public.solution_replies;
CREATE TRIGGER trg_solution_replies_updated_at
  BEFORE UPDATE ON public.solution_replies
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.validate_solution_reply_parent()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.parent_reply_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.solution_replies sr
    WHERE sr.id = NEW.parent_reply_id AND sr.solution_id = NEW.solution_id
  ) THEN
    RAISE EXCEPTION 'Parent reply must belong to the same solution.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_solution_reply_parent ON public.solution_replies;
CREATE TRIGGER trg_validate_solution_reply_parent
  BEFORE INSERT OR UPDATE OF parent_reply_id, solution_id ON public.solution_replies
  FOR EACH ROW EXECUTE FUNCTION public.validate_solution_reply_parent();

ALTER TABLE public.solution_replies ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS solution_replies_select_public ON public.solution_replies;
CREATE POLICY solution_replies_select_public ON public.solution_replies
  FOR SELECT USING (
    deleted_at IS NULL
    AND EXISTS (
      SELECT 1 FROM public.solutions s
      JOIN public.problems p ON p.id = s.problem_id
      WHERE s.id = solution_replies.solution_id
        AND s.deleted_at IS NULL
        AND p.deleted_at IS NULL
        AND (p.visibility = 'public' OR p.author_id = auth.uid())
    )
  );
DROP POLICY IF EXISTS solution_replies_insert_own ON public.solution_replies;
CREATE POLICY solution_replies_insert_own ON public.solution_replies
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = author_id
    AND EXISTS (
      SELECT 1 FROM public.solutions s
      WHERE s.id = solution_id AND s.deleted_at IS NULL
    )
  );
DROP POLICY IF EXISTS solution_replies_update_own ON public.solution_replies;
CREATE POLICY solution_replies_update_own ON public.solution_replies
  FOR UPDATE TO authenticated
  USING (auth.uid() = author_id AND deleted_at IS NULL)
  WITH CHECK (auth.uid() = author_id);

GRANT SELECT ON TABLE public.solution_replies TO anon, authenticated;
GRANT INSERT, UPDATE ON TABLE public.solution_replies TO authenticated;

CREATE TABLE IF NOT EXISTS public.solution_media (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  solution_id uuid NOT NULL REFERENCES public.solutions(id) ON DELETE CASCADE,
  uploader_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  storage_bucket text NOT NULL DEFAULT 'post-media',
  storage_path text NOT NULL,
  media_type text NOT NULL CHECK (media_type IN ('image', 'video', 'document')),
  mime_type text NOT NULL,
  size_bytes bigint NOT NULL CHECK (size_bytes > 0),
  width integer,
  height integer,
  duration_sec numeric,
  thumbnail_path text,
  alt_text text,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS solution_media_solution_idx
  ON public.solution_media (solution_id, sort_order ASC);
ALTER TABLE public.solution_media ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS solution_media_select_public ON public.solution_media;
CREATE POLICY solution_media_select_public ON public.solution_media
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.solutions s
      JOIN public.problems p ON p.id = s.problem_id
      WHERE s.id = solution_media.solution_id
        AND s.deleted_at IS NULL
        AND p.deleted_at IS NULL
        AND (p.visibility = 'public' OR p.author_id = auth.uid())
    )
  );
DROP POLICY IF EXISTS solution_media_insert_own ON public.solution_media;
CREATE POLICY solution_media_insert_own ON public.solution_media
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = uploader_id
    AND EXISTS (
      SELECT 1 FROM public.solutions s
      WHERE s.id = solution_id AND s.author_id = auth.uid() AND s.deleted_at IS NULL
    )
  );
DROP POLICY IF EXISTS solution_media_delete_own ON public.solution_media;
CREATE POLICY solution_media_delete_own ON public.solution_media
  FOR DELETE TO authenticated
  USING (auth.uid() = uploader_id OR public.has_role(ARRAY['admin', 'moderator', 'super_admin']));

GRANT SELECT ON TABLE public.solution_media TO anon, authenticated;
GRANT INSERT, DELETE ON TABLE public.solution_media TO authenticated;

-- ---------------------------------------------------------------------------
-- 6. Gamification Tables (badges, user_badges, user_streaks)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.badges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  icon text NOT NULL DEFAULT 'award',
  color text NOT NULL DEFAULT 'blue',
  criteria_type text NOT NULL CHECK (
    criteria_type IN ('solutions_submitted', 'solutions_accepted', 'problems_posted', 'points_total', 'streak_days', 'likes_received')
  ),
  criteria_threshold integer NOT NULL DEFAULT 1 CHECK (criteria_threshold >= 1),
  points_bonus integer NOT NULL DEFAULT 0 CHECK (points_bonus >= 0),
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.badges ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS badges_select_public ON public.badges;
CREATE POLICY badges_select_public ON public.badges FOR SELECT USING (true);
DROP POLICY IF EXISTS badges_admin_manage ON public.badges;
CREATE POLICY badges_admin_manage ON public.badges
  FOR ALL TO authenticated
  USING (public.has_role(ARRAY['admin', 'super_admin']))
  WITH CHECK (public.has_role(ARRAY['admin', 'super_admin']));

GRANT SELECT ON TABLE public.badges TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.badges TO authenticated;

-- Structural badge definitions only (zero fake user/activity rows)
INSERT INTO public.badges (slug, name, description, icon, color, criteria_type, criteria_threshold, points_bonus, sort_order)
VALUES
  ('first-problem', 'First Post', 'Published your first real-world problem on CrowdSolve.', 'sparkles', 'sky', 'problems_posted', 1, 5, 1),
  ('first-solution', 'First Solution', 'Submitted your first solution to help the community.', 'lightbulb', 'amber', 'solutions_submitted', 1, 10, 2),
  ('problem-solver', 'Problem Solver', 'Had a solution accepted as the verified answer.', 'check-circle', 'emerald', 'solutions_accepted', 1, 25, 3),
  ('expert-contributor', 'Expert Contributor', 'Earned 5 accepted solutions solving real problems.', 'award', 'indigo', 'solutions_accepted', 5, 100, 4),
  ('rising-star', 'Rising Star', 'Reached 100 community reputation points.', 'star', 'teal', 'points_total', 100, 20, 5),
  ('top-contributor', 'Top Contributor', 'Reached 500 community reputation points.', 'trophy', 'gold', 'points_total', 500, 50, 6),
  ('streak-starter', 'Streak Starter', 'Contributed for 3 consecutive days.', 'flame', 'orange', 'streak_days', 3, 15, 7),
  ('dedicated-solver', 'Dedicated Solver', 'Maintained a 14-day active solving streak.', 'zap', 'rose', 'streak_days', 14, 50, 8),
  ('community-favorite', 'Community Favorite', 'Received 25 likes across your posts and solutions.', 'heart', 'pink', 'likes_received', 25, 30, 9)
ON CONFLICT (slug) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.user_badges (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  badge_id uuid NOT NULL REFERENCES public.badges(id) ON DELETE CASCADE,
  awarded_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, badge_id)
);

CREATE INDEX IF NOT EXISTS user_badges_user_idx ON public.user_badges (user_id, awarded_at DESC);
ALTER TABLE public.user_badges ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS user_badges_select_public ON public.user_badges;
CREATE POLICY user_badges_select_public ON public.user_badges FOR SELECT USING (true);

GRANT SELECT ON TABLE public.user_badges TO anon, authenticated;

CREATE TABLE IF NOT EXISTS public.user_streaks (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  current_streak integer NOT NULL DEFAULT 0 CHECK (current_streak >= 0),
  longest_streak integer NOT NULL DEFAULT 0 CHECK (longest_streak >= 0),
  last_activity_date date,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.user_streaks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS user_streaks_select_public ON public.user_streaks;
CREATE POLICY user_streaks_select_public ON public.user_streaks FOR SELECT USING (true);

GRANT SELECT ON TABLE public.user_streaks TO anon, authenticated;

-- ---------------------------------------------------------------------------
-- 7. Notification Safety Helper & Event Triggers
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.create_notification_safe(
  p_recipient_id uuid,
  p_actor_id uuid,
  p_type text,
  p_entity_type text,
  p_entity_id uuid,
  p_title text,
  p_message text,
  p_pref_key text DEFAULT NULL,
  p_allow_self boolean DEFAULT false
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_pref_enabled text;
BEGIN
  IF p_recipient_id IS NULL THEN
    RETURN;
  END IF;
  IF NOT p_allow_self AND p_actor_id IS NOT NULL AND p_recipient_id = p_actor_id THEN
    RETURN;
  END IF;

  IF NOT p_allow_self AND p_actor_id IS NOT NULL THEN
    IF public.is_blocked_between(p_recipient_id, p_actor_id) THEN
      RETURN;
    END IF;
    IF EXISTS (
      SELECT 1 FROM public.user_mutes um
      WHERE um.muter_id = p_recipient_id AND um.muted_id = p_actor_id
    ) THEN
      RETURN;
    END IF;
  END IF;

  IF p_pref_key IS NOT NULL THEN
    SELECT (up.notification_prefs ->> p_pref_key)
    INTO v_pref_enabled
    FROM public.user_preferences up
    WHERE up.user_id = p_recipient_id;

    IF v_pref_enabled = 'false' THEN
      RETURN;
    END IF;
  END IF;

  INSERT INTO public.notifications (recipient_id, actor_id, type, entity_type, entity_id, title, message)
  VALUES (
    p_recipient_id,
    p_actor_id,
    p_type,
    p_entity_type,
    p_entity_id,
    left(p_title, 160),
    left(p_message, 320)
  );
END;
$$;

-- Trigger: update conversation metadata & notify recipients on new message
CREATE OR REPLACE FUNCTION public.handle_new_message()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_preview text;
  v_actor_name text;
  v_rec record;
BEGIN
  v_preview := CASE
    WHEN NEW.message_type = 'image' AND char_length(trim(NEW.body)) = 0 THEN 'Sent a photo'
    WHEN NEW.message_type = 'video' AND char_length(trim(NEW.body)) = 0 THEN 'Sent a video'
    ELSE left(trim(NEW.body), 140)
  END;

  UPDATE public.conversations
  SET last_message_at = NEW.created_at,
      last_message_preview = v_preview,
      updated_at = now()
  WHERE id = NEW.conversation_id;

  UPDATE public.conversation_participants
  SET last_read_at = NEW.created_at
  WHERE conversation_id = NEW.conversation_id AND user_id = NEW.sender_id;

  SELECT display_name INTO v_actor_name FROM public.profiles WHERE id = NEW.sender_id;
  v_actor_name := coalesce(v_actor_name, 'Someone');

  FOR v_rec IN
    SELECT cp.user_id
    FROM public.conversation_participants cp
    WHERE cp.conversation_id = NEW.conversation_id
      AND cp.user_id <> NEW.sender_id
      AND cp.is_muted = false
      AND cp.request_status <> 'declined'
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM public.notifications n
      WHERE n.recipient_id = v_rec.user_id
        AND n.actor_id = NEW.sender_id
        AND n.type = 'new_message'
        AND n.entity_id = NEW.conversation_id
        AND n.created_at >= now() - interval '25 seconds'
    ) THEN
      PERFORM public.create_notification_safe(
        v_rec.user_id,
        NEW.sender_id,
        'new_message',
        'conversation',
        NEW.conversation_id,
        'New message from ' || v_actor_name,
        v_preview,
        'messages'
      );
    END IF;
  END LOOP;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_handle_new_message ON public.messages;
CREATE TRIGGER trg_handle_new_message
  AFTER INSERT ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_message();

-- Trigger: repost notification
CREATE OR REPLACE FUNCTION public.notify_on_repost()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_owner uuid;
  v_title text;
  v_actor text;
BEGIN
  SELECT author_id, title INTO v_owner, v_title FROM public.problems WHERE id = NEW.problem_id;
  SELECT display_name INTO v_actor FROM public.profiles WHERE id = NEW.user_id;
  IF v_owner IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.notifications n
    WHERE n.recipient_id = v_owner AND n.actor_id = NEW.user_id
      AND n.type = 'repost' AND n.entity_id = NEW.problem_id
  ) THEN
    PERFORM public.create_notification_safe(
      v_owner,
      NEW.user_id,
      'repost',
      'problem',
      NEW.problem_id,
      coalesce(v_actor, 'Someone') || ' reposted your post',
      '"' || left(coalesce(v_title, 'a post'), 90) || '"',
      'reposts'
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_on_repost ON public.reposts;
CREATE TRIGGER trg_notify_on_repost
  AFTER INSERT ON public.reposts
  FOR EACH ROW EXECUTE FUNCTION public.notify_on_repost();

-- Trigger: solution reaction (upvote) notification
CREATE OR REPLACE FUNCTION public.notify_on_solution_reaction()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_owner uuid;
  v_title text;
  v_actor text;
BEGIN
  IF NEW.vote <> 1 THEN
    RETURN NEW;
  END IF;
  SELECT author_id, title INTO v_owner, v_title FROM public.solutions WHERE id = NEW.solution_id;
  SELECT display_name INTO v_actor FROM public.profiles WHERE id = NEW.user_id;
  IF v_owner IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.notifications n
    WHERE n.recipient_id = v_owner AND n.actor_id = NEW.user_id
      AND n.type = 'solution_liked' AND n.entity_id = NEW.solution_id
  ) THEN
    PERFORM public.create_notification_safe(
      v_owner,
      NEW.user_id,
      'solution_liked',
      'solution',
      NEW.solution_id,
      coalesce(v_actor, 'Someone') || ' upvoted your solution',
      '"' || left(coalesce(v_title, 'your solution'), 90) || '"',
      'likes'
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_on_solution_reaction ON public.solution_reactions;
CREATE TRIGGER trg_notify_on_solution_reaction
  AFTER INSERT ON public.solution_reactions
  FOR EACH ROW EXECUTE FUNCTION public.notify_on_solution_reaction();

-- Trigger: solution reply notification
CREATE OR REPLACE FUNCTION public.notify_on_solution_reply()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_recipient uuid;
  v_actor text;
BEGIN
  IF NEW.parent_reply_id IS NOT NULL THEN
    SELECT author_id INTO v_recipient FROM public.solution_replies WHERE id = NEW.parent_reply_id;
  ELSE
    SELECT author_id INTO v_recipient FROM public.solutions WHERE id = NEW.solution_id;
  END IF;
  SELECT display_name INTO v_actor FROM public.profiles WHERE id = NEW.author_id;
  IF v_recipient IS NOT NULL THEN
    PERFORM public.create_notification_safe(
      v_recipient,
      NEW.author_id,
      'solution_reply',
      'solution',
      NEW.solution_id,
      coalesce(v_actor, 'Someone') || ' replied to a solution thread',
      left(NEW.content, 140),
      'replies'
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_on_solution_reply ON public.solution_replies;
CREATE TRIGGER trg_notify_on_solution_reply
  AFTER INSERT ON public.solution_replies
  FOR EACH ROW EXECUTE FUNCTION public.notify_on_solution_reply();

-- Trigger: notify followers when followed user publishes a non-anonymous post
CREATE OR REPLACE FUNCTION public.notify_followers_on_post()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor text;
  v_rec record;
  v_newly_published boolean := false;
BEGIN
  IF NEW.deleted_at IS NOT NULL OR NEW.is_anonymous = true THEN
    RETURN NEW;
  END IF;
  IF NEW.visibility NOT IN ('public', 'followers') OR NEW.status <> 'open' THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    v_newly_published := true;
  ELSIF TG_OP = 'UPDATE' AND OLD.status = 'draft' AND NEW.status = 'open' THEN
    v_newly_published := true;
  END IF;

  IF NOT v_newly_published THEN
    RETURN NEW;
  END IF;

  SELECT display_name INTO v_actor FROM public.profiles WHERE id = NEW.author_id;
  v_actor := coalesce(v_actor, 'Someone you follow');

  FOR v_rec IN
    SELECT uf.follower_id
    FROM public.user_follows uf
    WHERE uf.following_id = NEW.author_id
    LIMIT 200
  LOOP
    PERFORM public.create_notification_safe(
      v_rec.follower_id,
      NEW.author_id,
      'followed_user_post',
      'problem',
      NEW.id,
      v_actor || ' posted a new problem',
      left(NEW.title, 120),
      'followed_posts'
    );
  END LOOP;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_followers_on_post ON public.problems;
CREATE TRIGGER trg_notify_followers_on_post
  AFTER INSERT OR UPDATE OF status ON public.problems
  FOR EACH ROW EXECUTE FUNCTION public.notify_followers_on_post();

-- Trigger: achievement unlocked notification
CREATE OR REPLACE FUNCTION public.notify_on_user_badge()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_badge_name text;
  v_badge_desc text;
BEGIN
  SELECT name, description INTO v_badge_name, v_badge_desc
  FROM public.badges WHERE id = NEW.badge_id;

  PERFORM public.create_notification_safe(
    NEW.user_id,
    NULL,
    'achievement_unlocked',
    'badge',
    NEW.badge_id,
    'Achievement unlocked: ' || coalesce(v_badge_name, 'Badge'),
    coalesce(v_badge_desc, 'You earned a new CrowdSolve badge!'),
    'achievements',
    true
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_on_user_badge ON public.user_badges;
CREATE TRIGGER trg_notify_on_user_badge
  AFTER INSERT ON public.user_badges
  FOR EACH ROW EXECUTE FUNCTION public.notify_on_user_badge();

-- Trigger: reputation update notification
CREATE OR REPLACE FUNCTION public.notify_on_reputation_history()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.create_notification_safe(
    NEW.user_id,
    NEW.actor_id,
    'reputation_update',
    'profile',
    NEW.user_id,
    'Reputation ' || CASE WHEN NEW.delta >= 0 THEN '+' ELSE '' END || NEW.delta::text || ' points',
    coalesce(NEW.reason, 'Your CrowdSolve reputation score changed.'),
    'reputation',
    true
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_on_reputation_history ON public.reputation_history;
CREATE TRIGGER trg_notify_on_reputation_history
  AFTER INSERT ON public.reputation_history
  FOR EACH ROW EXECUTE FUNCTION public.notify_on_reputation_history();

-- ---------------------------------------------------------------------------
-- 8. Messaging RPCs
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.get_or_create_direct_conversation(p_target_user_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_direct_key text;
  v_conv_id uuid;
  v_caller_can_msg boolean;
  v_target_can_msg boolean;
  v_target_follows_caller boolean;
  v_target_allows_requests boolean;
  v_recipient_status text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;
  IF p_target_user_id IS NULL OR p_target_user_id = v_uid THEN
    RAISE EXCEPTION 'Select another user to start a conversation.' USING ERRCODE = '22023';
  END IF;

  SELECT can_message INTO v_caller_can_msg FROM public.profiles WHERE id = v_uid AND deleted_at IS NULL;
  IF NOT FOUND OR coalesce(v_caller_can_msg, true) = false THEN
    RAISE EXCEPTION 'Messaging is disabled for your account.' USING ERRCODE = '42501';
  END IF;

  SELECT can_message INTO v_target_can_msg FROM public.profiles WHERE id = p_target_user_id AND deleted_at IS NULL;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'User not found.' USING ERRCODE = 'P0002';
  END IF;
  IF coalesce(v_target_can_msg, true) = false THEN
    RAISE EXCEPTION 'This user cannot receive messages right now.' USING ERRCODE = '42501';
  END IF;

  IF public.is_blocked_between(v_uid, p_target_user_id) THEN
    RAISE EXCEPTION 'Cannot start a conversation with this user.' USING ERRCODE = '42501';
  END IF;

  v_direct_key := least(v_uid::text, p_target_user_id::text) || ':' || greatest(v_uid::text, p_target_user_id::text);

  SELECT id INTO v_conv_id
  FROM public.conversations
  WHERE direct_key = v_direct_key
  LIMIT 1;

  IF v_conv_id IS NOT NULL THEN
    UPDATE public.conversation_participants
    SET is_archived = false,
        request_status = CASE WHEN request_status = 'declined' THEN 'accepted' ELSE request_status END
    WHERE conversation_id = v_conv_id AND user_id = v_uid;
    RETURN v_conv_id;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.user_follows uf
    WHERE uf.follower_id = p_target_user_id AND uf.following_id = v_uid
  ) INTO v_target_follows_caller;

  SELECT coalesce(up.allow_message_requests, true)
  INTO v_target_allows_requests
  FROM public.user_preferences up
  WHERE up.user_id = p_target_user_id;
  v_target_allows_requests := coalesce(v_target_allows_requests, true);

  IF v_target_follows_caller THEN
    v_recipient_status := 'accepted';
  ELSIF v_target_allows_requests THEN
    v_recipient_status := 'pending';
  ELSE
    RAISE EXCEPTION 'This user is not accepting message requests.' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.conversations (is_group, direct_key, created_by)
  VALUES (false, v_direct_key, v_uid)
  ON CONFLICT (direct_key) DO UPDATE SET updated_at = public.conversations.updated_at
  RETURNING id INTO v_conv_id;

  INSERT INTO public.conversation_participants (conversation_id, user_id, request_status, last_read_at)
  VALUES
    (v_conv_id, v_uid, 'accepted', now()),
    (v_conv_id, p_target_user_id, v_recipient_status, NULL)
  ON CONFLICT (conversation_id, user_id) DO NOTHING;

  RETURN v_conv_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.mark_conversation_read(p_conversation_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;
  UPDATE public.conversation_participants
  SET last_read_at = now()
  WHERE conversation_id = p_conversation_id AND user_id = auth.uid();
END;
$$;

CREATE OR REPLACE FUNCTION public.get_unread_message_count()
RETURNS bigint
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN auth.uid() IS NULL THEN 0::bigint
    ELSE (
      SELECT count(*)
      FROM public.messages m
      JOIN public.conversation_participants cp
        ON cp.conversation_id = m.conversation_id
       AND cp.user_id = auth.uid()
      WHERE cp.request_status = 'accepted'
        AND cp.is_archived = false
        AND m.sender_id <> auth.uid()
        AND m.deleted_at IS NULL
        AND m.created_at > coalesce(cp.last_read_at, '1970-01-01'::timestamptz)
    )
  END;
$$;

CREATE OR REPLACE FUNCTION public.get_my_conversations(p_include_archived boolean DEFAULT false)
RETURNS TABLE (
  conversation_id uuid,
  is_group boolean,
  title text,
  last_message_at timestamptz,
  last_message_preview text,
  my_request_status text,
  my_is_muted boolean,
  my_is_archived boolean,
  my_last_read_at timestamptz,
  unread_count bigint,
  other_user_id uuid,
  other_username text,
  other_display_name text,
  other_avatar_url text,
  other_is_verified boolean,
  other_last_seen_at timestamptz,
  other_last_read_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    c.id AS conversation_id,
    c.is_group,
    c.title,
    c.last_message_at,
    c.last_message_preview,
    me.request_status AS my_request_status,
    me.is_muted AS my_is_muted,
    me.is_archived AS my_is_archived,
    me.last_read_at AS my_last_read_at,
    (
      SELECT count(*)
      FROM public.messages m
      WHERE m.conversation_id = c.id
        AND m.sender_id <> auth.uid()
        AND m.deleted_at IS NULL
        AND m.created_at > coalesce(me.last_read_at, '1970-01-01'::timestamptz)
    ) AS unread_count,
    op.user_id AS other_user_id,
    pr.username AS other_username,
    pr.display_name AS other_display_name,
    pr.avatar_url AS other_avatar_url,
    coalesce(pr.is_verified, false) AS other_is_verified,
    CASE WHEN coalesce((SELECT up.show_online_status FROM public.user_preferences up WHERE up.user_id = op.user_id), true)
         THEN pr.last_seen_at ELSE NULL END AS other_last_seen_at,
    CASE WHEN coalesce((SELECT up.show_read_receipts FROM public.user_preferences up WHERE up.user_id = op.user_id), true)
         AND coalesce((SELECT up.show_read_receipts FROM public.user_preferences up WHERE up.user_id = auth.uid()), true)
         THEN op.last_read_at ELSE NULL END AS other_last_read_at
  FROM public.conversation_participants me
  JOIN public.conversations c ON c.id = me.conversation_id
  LEFT JOIN LATERAL (
    SELECT cp2.user_id, cp2.last_read_at
    FROM public.conversation_participants cp2
    WHERE cp2.conversation_id = c.id AND cp2.user_id <> auth.uid()
    LIMIT 1
  ) op ON true
  LEFT JOIN public.profiles pr ON pr.id = op.user_id
  WHERE me.user_id = auth.uid()
    AND me.request_status <> 'declined'
    AND (p_include_archived OR me.is_archived = false)
    AND (op.user_id IS NULL OR NOT public.is_blocked_between(auth.uid(), op.user_id))
  ORDER BY coalesce(c.last_message_at, c.created_at) DESC;
$$;

GRANT EXECUTE ON FUNCTION public.get_or_create_direct_conversation(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.mark_conversation_read(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_unread_message_count() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_conversations(boolean) TO authenticated;

-- ---------------------------------------------------------------------------
-- 9. Deterministic Similarity, Related Problems, Search & Popular Solutions RPCs
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.find_similar_problems(
  p_title text,
  p_category_id uuid DEFAULT NULL,
  p_exclude_id uuid DEFAULT NULL
)
RETURNS TABLE (
  id uuid,
  title text,
  status text,
  solutions_count integer,
  votes_score integer,
  created_at timestamptz,
  similarity_score real
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH input AS (
    SELECT
      trim(coalesce(p_title, '')) AS raw_title,
      websearch_to_tsquery('english', trim(coalesce(p_title, ''))) AS tsq,
      plainto_tsquery('english', trim(coalesce(p_title, ''))) AS ptsq
  )
  SELECT
    p.id,
    p.title,
    p.status,
    p.solutions_count,
    p.votes_score,
    p.created_at,
    (
      ts_rank_cd(p.search_vector, inp.ptsq) * 2.0
      + CASE WHEN p.title ILIKE '%' || inp.raw_title || '%' THEN 0.8 ELSE 0.0 END
      + CASE WHEN p_category_id IS NOT NULL AND p.category_id = p_category_id THEN 0.35 ELSE 0.0 END
    )::real AS similarity_score
  FROM public.problems p
  CROSS JOIN input inp
  WHERE char_length(inp.raw_title) >= 3
    AND p.deleted_at IS NULL
    AND p.visibility = 'public'
    AND p.status IN ('open', 'in_progress', 'solved')
    AND (p_exclude_id IS NULL OR p.id <> p_exclude_id)
    AND (
      p.search_vector @@ inp.ptsq
      OR p.search_vector @@ inp.tsq
      OR p.title ILIKE '%' || inp.raw_title || '%'
      OR EXISTS (
        SELECT 1
        FROM unnest(string_to_array(lower(regexp_replace(inp.raw_title, '[^a-zA-Z0-9\s]', ' ', 'g')), ' ')) AS w
        WHERE char_length(w) >= 4 AND p.title ILIKE '%' || w || '%'
      )
    )
  ORDER BY similarity_score DESC, p.solutions_count DESC, p.created_at DESC
  LIMIT 6;
$$;

CREATE OR REPLACE FUNCTION public.get_related_problems(
  p_problem_id uuid,
  p_limit integer DEFAULT 6
)
RETURNS TABLE (
  id uuid,
  title text,
  category_id uuid,
  category_name text,
  category_slug text,
  status text,
  solutions_count integer,
  comments_count integer,
  votes_score integer,
  created_at timestamptz,
  relevance_score numeric
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH src AS (
    SELECT p.id, p.category_id, p.title,
           plainto_tsquery('english', coalesce(p.title, '')) AS tsq
    FROM public.problems p
    WHERE p.id = p_problem_id
    LIMIT 1
  ),
  src_tags AS (
    SELECT tag_id FROM public.problem_tags WHERE problem_id = p_problem_id
  )
  SELECT
    p.id,
    p.title,
    p.category_id,
    c.name AS category_name,
    c.slug AS category_slug,
    p.status,
    p.solutions_count,
    p.comments_count,
    p.votes_score,
    p.created_at,
    ROUND((
      (SELECT count(*) FROM public.problem_tags pt WHERE pt.problem_id = p.id AND pt.tag_id IN (SELECT tag_id FROM src_tags)) * 3.0
      + CASE WHEN p.category_id = src.category_id THEN 2.0 ELSE 0.0 END
      + ts_rank_cd(p.search_vector, src.tsq) * 4.0
      + ln(1.0 + GREATEST(p.solutions_count, 0)) * 0.5
    )::numeric, 3) AS relevance_score
  FROM public.problems p
  CROSS JOIN src
  JOIN public.categories c ON c.id = p.category_id
  WHERE p.id <> src.id
    AND p.deleted_at IS NULL
    AND p.visibility = 'public'
    AND p.status IN ('open', 'in_progress', 'solved')
    AND (
      p.category_id = src.category_id
      OR p.search_vector @@ src.tsq
      OR EXISTS (
        SELECT 1 FROM public.problem_tags pt
        WHERE pt.problem_id = p.id AND pt.tag_id IN (SELECT tag_id FROM src_tags)
      )
    )
  ORDER BY relevance_score DESC, p.created_at DESC
  LIMIT LEAST(GREATEST(coalesce(p_limit, 6), 1), 20);
$$;

CREATE OR REPLACE FUNCTION public.get_popular_solutions(
  p_limit integer DEFAULT 20,
  p_offset integer DEFAULT 0
)
RETURNS TABLE (
  id uuid,
  problem_id uuid,
  problem_title text,
  problem_status text,
  category_name text,
  category_slug text,
  author_id uuid,
  author_username text,
  author_display_name text,
  author_avatar_url text,
  author_is_verified boolean,
  title text,
  content text,
  votes_score integer,
  upvotes_count bigint,
  downvotes_count bigint,
  replies_count bigint,
  is_accepted boolean,
  created_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    s.id,
    s.problem_id,
    p.title AS problem_title,
    p.status AS problem_status,
    c.name AS category_name,
    c.slug AS category_slug,
    s.author_id,
    pr.username AS author_username,
    pr.display_name AS author_display_name,
    pr.avatar_url AS author_avatar_url,
    coalesce(pr.is_verified, false) AS author_is_verified,
    s.title,
    s.content,
    s.votes_score,
    (SELECT count(*) FROM public.solution_reactions sr WHERE sr.solution_id = s.id AND sr.vote = 1) AS upvotes_count,
    (SELECT count(*) FROM public.solution_reactions sr WHERE sr.solution_id = s.id AND sr.vote = -1) AS downvotes_count,
    (SELECT count(*) FROM public.solution_replies r WHERE r.solution_id = s.id AND r.deleted_at IS NULL) AS replies_count,
    (p.accepted_solution_id = s.id) AS is_accepted,
    s.created_at
  FROM public.solutions s
  JOIN public.problems p ON p.id = s.problem_id
  JOIN public.categories c ON c.id = p.category_id
  JOIN public.profiles pr ON pr.id = s.author_id
  WHERE s.deleted_at IS NULL
    AND p.deleted_at IS NULL
    AND p.visibility = 'public'
    AND (auth.uid() IS NULL OR NOT public.is_blocked_between(auth.uid(), s.author_id))
  ORDER BY
    (CASE WHEN p.accepted_solution_id = s.id THEN 1 ELSE 0 END) DESC,
    (
      s.votes_score
      + (SELECT count(*) FROM public.solution_reactions sr WHERE sr.solution_id = s.id AND sr.vote = 1) * 2
    ) DESC,
    s.created_at DESC
  LIMIT LEAST(GREATEST(coalesce(p_limit, 20), 1), 50)
  OFFSET GREATEST(coalesce(p_offset, 0), 0);
$$;

CREATE OR REPLACE FUNCTION public.get_trending_searches(p_limit integer DEFAULT 10)
RETURNS TABLE (
  query text,
  search_count bigint
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    lower(trim(sh.query)) AS query,
    count(*) AS search_count
  FROM public.search_history sh
  WHERE sh.created_at >= now() - interval '7 days'
    AND char_length(trim(sh.query)) BETWEEN 2 AND 60
  GROUP BY lower(trim(sh.query))
  ORDER BY count(*) DESC, max(sh.created_at) DESC
  LIMIT LEAST(GREATEST(coalesce(p_limit, 10), 1), 25);
$$;

CREATE OR REPLACE FUNCTION public.search_by_hashtag(
  p_tag text,
  p_limit integer DEFAULT 20
)
RETURNS TABLE (
  id uuid,
  title text,
  description text,
  status text,
  post_type text,
  created_at timestamptz,
  category_name text,
  category_slug text,
  author_username text,
  author_display_name text,
  author_avatar_url text,
  author_is_verified boolean,
  is_anonymous boolean,
  likes_count bigint,
  comments_count bigint,
  solutions_count bigint
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH cleaned AS (
    SELECT lower(regexp_replace(trim(coalesce(p_tag, '')), '^#+', '')) AS slug
  )
  SELECT
    p.id,
    p.title,
    left(p.description, 220) AS description,
    p.status,
    p.post_type,
    p.created_at,
    cat.name AS category_name,
    cat.slug AS category_slug,
    CASE WHEN p.is_anonymous AND p.author_id IS DISTINCT FROM auth.uid() THEN 'anonymous' ELSE pr.username END AS author_username,
    CASE WHEN p.is_anonymous AND p.author_id IS DISTINCT FROM auth.uid() THEN 'Anonymous' ELSE pr.display_name END AS author_display_name,
    CASE WHEN p.is_anonymous AND p.author_id IS DISTINCT FROM auth.uid() THEN NULL ELSE pr.avatar_url END AS author_avatar_url,
    CASE WHEN p.is_anonymous AND p.author_id IS DISTINCT FROM auth.uid() THEN false ELSE coalesce(pr.is_verified, false) END AS author_is_verified,
    p.is_anonymous,
    (SELECT count(*) FROM public.post_likes pl WHERE pl.problem_id = p.id) AS likes_count,
    (SELECT count(*) FROM public.comments c WHERE c.problem_id = p.id AND c.deleted_at IS NULL) AS comments_count,
    (SELECT count(*) FROM public.solutions s WHERE s.problem_id = p.id AND s.deleted_at IS NULL) AS solutions_count
  FROM public.problems p
  JOIN public.problem_tags pt ON pt.problem_id = p.id
  JOIN public.tags t ON t.id = pt.tag_id
  JOIN public.categories cat ON cat.id = p.category_id
  JOIN public.profiles pr ON pr.id = p.author_id
  CROSS JOIN cleaned
  WHERE cleaned.slug <> ''
    AND (lower(t.slug) = cleaned.slug OR lower(t.name) = cleaned.slug)
    AND p.deleted_at IS NULL
    AND p.visibility = 'public'
    AND p.status IN ('open', 'in_progress', 'solved')
  ORDER BY p.created_at DESC
  LIMIT LEAST(GREATEST(coalesce(p_limit, 20), 1), 50);
$$;

GRANT EXECUTE ON FUNCTION public.find_similar_problems(text, uuid, uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_related_problems(uuid, integer) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_popular_solutions(integer, integer) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_trending_searches(integer) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.search_by_hashtag(text, integer) TO anon, authenticated;

-- ---------------------------------------------------------------------------
-- 10. Leaderboard, Dashboard Stats, Social Graph & Upgraded Profile Stats RPCs
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.get_leaderboard_period(
  p_period text DEFAULT 'all',
  p_category_id uuid DEFAULT NULL,
  p_limit integer DEFAULT 30
)
RETURNS TABLE (
  id uuid,
  username text,
  display_name text,
  avatar_url text,
  bio text,
  is_verified boolean,
  created_at timestamptz,
  problems_count bigint,
  solutions_count bigint,
  accepted_count bigint,
  badges_count bigint,
  current_streak integer,
  reputation integer,
  period_points bigint
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH win AS (
    SELECT CASE p_period
      WHEN 'weekly' THEN now() - interval '7 days'
      WHEN 'monthly' THEN now() - interval '30 days'
      ELSE '1970-01-01'::timestamptz
    END AS since_ts
  ),
  scored AS (
    SELECT
      pr.id,
      pr.username,
      pr.display_name,
      pr.avatar_url,
      coalesce(pr.bio, '') AS bio,
      coalesce(pr.is_verified, false) AS is_verified,
      pr.created_at,
      (
        SELECT count(*) FROM public.problems p
        WHERE p.author_id = pr.id AND p.deleted_at IS NULL AND p.is_anonymous = false
          AND p.created_at >= win.since_ts
          AND (p_category_id IS NULL OR p.category_id = p_category_id)
      ) AS problems_count,
      (
        SELECT count(*) FROM public.solutions s
        JOIN public.problems p ON p.id = s.problem_id
        WHERE s.author_id = pr.id AND s.deleted_at IS NULL
          AND s.created_at >= win.since_ts
          AND (p_category_id IS NULL OR p.category_id = p_category_id)
      ) AS solutions_count,
      (
        SELECT count(*) FROM public.solutions s
        JOIN public.problems p ON p.id = s.problem_id
        WHERE s.author_id = pr.id AND s.deleted_at IS NULL
          AND p.accepted_solution_id = s.id
          AND s.created_at >= win.since_ts
          AND (p_category_id IS NULL OR p.category_id = p_category_id)
      ) AS accepted_count,
      (SELECT count(*) FROM public.user_badges ub WHERE ub.user_id = pr.id) AS badges_count,
      coalesce((SELECT us.current_streak FROM public.user_streaks us WHERE us.user_id = pr.id), 0) AS current_streak,
      coalesce((SELECT up.total_points FROM public.user_points up WHERE up.user_id = pr.id), 0) AS reputation,
      (
        SELECT count(*) FROM public.solution_reactions sr
        JOIN public.solutions s ON s.id = sr.solution_id
        JOIN public.problems p ON p.id = s.problem_id
        WHERE s.author_id = pr.id AND sr.vote = 1
          AND sr.created_at >= win.since_ts
          AND (p_category_id IS NULL OR p.category_id = p_category_id)
      ) AS sol_upvotes,
      (
        SELECT count(*) FROM public.post_likes pl
        JOIN public.problems p ON p.id = pl.problem_id
        WHERE p.author_id = pr.id AND p.is_anonymous = false
          AND pl.created_at >= win.since_ts
          AND (p_category_id IS NULL OR p.category_id = p_category_id)
      ) AS post_upvotes
    FROM public.profiles pr
    CROSS JOIN win
    WHERE pr.deleted_at IS NULL
      AND coalesce(pr.account_status, 'active') = 'active'
  )
  SELECT
    s.id,
    s.username,
    s.display_name,
    s.avatar_url,
    s.bio,
    s.is_verified,
    s.created_at,
    s.problems_count,
    s.solutions_count,
    s.accepted_count,
    s.badges_count,
    s.current_streak,
    s.reputation,
    CASE
      WHEN p_period = 'all' AND p_category_id IS NULL THEN s.reputation::bigint
      ELSE (s.solutions_count * 10 + s.accepted_count * 25 + s.problems_count * 5 + s.sol_upvotes * 2 + s.post_upvotes)::bigint
    END AS period_points
  FROM scored s
  ORDER BY
    CASE
      WHEN p_period = 'all' AND p_category_id IS NULL THEN s.reputation::bigint
      ELSE (s.solutions_count * 10 + s.accepted_count * 25 + s.problems_count * 5 + s.sol_upvotes * 2 + s.post_upvotes)::bigint
    END DESC,
    s.accepted_count DESC,
    s.solutions_count DESC,
    s.created_at ASC
  LIMIT LEAST(GREATEST(coalesce(p_limit, 30), 1), 100);
$$;

CREATE OR REPLACE FUNCTION public.get_user_dashboard_stats()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  RETURN jsonb_build_object(
    'posts_count', (SELECT count(*) FROM public.problems WHERE author_id = v_uid AND deleted_at IS NULL),
    'solutions_count', (SELECT count(*) FROM public.solutions WHERE author_id = v_uid AND deleted_at IS NULL),
    'accepted_solutions_count', (
      SELECT count(*) FROM public.solutions s
      JOIN public.problems p ON p.accepted_solution_id = s.id
      WHERE s.author_id = v_uid AND s.deleted_at IS NULL
    ),
    'comments_count', (SELECT count(*) FROM public.comments WHERE author_id = v_uid AND deleted_at IS NULL),
    'likes_received', (
      (SELECT count(*) FROM public.post_likes pl JOIN public.problems p ON p.id = pl.problem_id WHERE p.author_id = v_uid)
      + (SELECT count(*) FROM public.solution_reactions sr JOIN public.solutions s ON s.id = sr.solution_id WHERE s.author_id = v_uid AND sr.vote = 1)
      + (SELECT count(*) FROM public.comment_likes cl JOIN public.comments c ON c.id = cl.comment_id WHERE c.author_id = v_uid)
    ),
    'saves_count', (
      (SELECT count(*) FROM public.saved_problems WHERE user_id = v_uid)
      + (SELECT count(*) FROM public.saved_solutions WHERE user_id = v_uid)
    ),
    'followers_count', (SELECT count(*) FROM public.user_follows WHERE following_id = v_uid),
    'following_count', (SELECT count(*) FROM public.user_follows WHERE follower_id = v_uid),
    'reputation', coalesce((SELECT total_points FROM public.user_points WHERE user_id = v_uid), 0),
    'unread_notifications', (SELECT count(*) FROM public.notifications WHERE recipient_id = v_uid AND is_read = false),
    'unread_messages', public.get_unread_message_count(),
    'current_streak', coalesce((SELECT current_streak FROM public.user_streaks WHERE user_id = v_uid), 0),
    'longest_streak', coalesce((SELECT longest_streak FROM public.user_streaks WHERE user_id = v_uid), 0),
    'badges_count', (SELECT count(*) FROM public.user_badges WHERE user_id = v_uid),
    'weekly_series', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'day', d.day::text,
        'posts', d.posts,
        'solutions', d.solutions,
        'comments', d.comments,
        'likes', d.likes
      ) ORDER BY d.day ASC)
      FROM (
        SELECT
          gs.day::date AS day,
          (SELECT count(*)::int FROM public.problems p WHERE p.author_id = v_uid AND p.deleted_at IS NULL AND p.created_at::date = gs.day::date) AS posts,
          (SELECT count(*)::int FROM public.solutions s WHERE s.author_id = v_uid AND s.deleted_at IS NULL AND s.created_at::date = gs.day::date) AS solutions,
          (SELECT count(*)::int FROM public.comments c WHERE c.author_id = v_uid AND c.deleted_at IS NULL AND c.created_at::date = gs.day::date) AS comments,
          (SELECT count(*)::int FROM public.post_likes pl JOIN public.problems p ON p.id = pl.problem_id WHERE p.author_id = v_uid AND pl.created_at::date = gs.day::date) AS likes
        FROM generate_series(current_date - 6, current_date, interval '1 day') AS gs(day)
      ) d
    ), '[]'::jsonb),
    'monthly_series', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'day', d.day::text,
        'posts', d.posts,
        'solutions', d.solutions,
        'comments', d.comments,
        'likes', d.likes
      ) ORDER BY d.day ASC)
      FROM (
        SELECT
          gs.day::date AS day,
          (SELECT count(*)::int FROM public.problems p WHERE p.author_id = v_uid AND p.deleted_at IS NULL AND p.created_at::date = gs.day::date) AS posts,
          (SELECT count(*)::int FROM public.solutions s WHERE s.author_id = v_uid AND s.deleted_at IS NULL AND s.created_at::date = gs.day::date) AS solutions,
          (SELECT count(*)::int FROM public.comments c WHERE c.author_id = v_uid AND c.deleted_at IS NULL AND c.created_at::date = gs.day::date) AS comments,
          (SELECT count(*)::int FROM public.post_likes pl JOIN public.problems p ON p.id = pl.problem_id WHERE p.author_id = v_uid AND pl.created_at::date = gs.day::date) AS likes
        FROM generate_series(current_date - 29, current_date, interval '1 day') AS gs(day)
      ) d
    ), '[]'::jsonb)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.get_followers_list(
  p_user_id uuid,
  p_limit integer DEFAULT 50
)
RETURNS TABLE (
  id uuid,
  username text,
  display_name text,
  avatar_url text,
  bio text,
  is_verified boolean,
  is_following boolean,
  followed_at timestamptz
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
    coalesce(pr.is_verified, false) AS is_verified,
    EXISTS (
      SELECT 1 FROM public.user_follows uf2
      WHERE uf2.follower_id = auth.uid() AND uf2.following_id = pr.id
    ) AS is_following,
    uf.created_at AS followed_at
  FROM public.user_follows uf
  JOIN public.profiles pr ON pr.id = uf.follower_id
  WHERE uf.following_id = p_user_id
    AND pr.deleted_at IS NULL
    AND (auth.uid() IS NULL OR NOT public.is_blocked_between(auth.uid(), pr.id))
  ORDER BY uf.created_at DESC
  LIMIT LEAST(GREATEST(coalesce(p_limit, 50), 1), 100);
$$;

CREATE OR REPLACE FUNCTION public.get_following_list(
  p_user_id uuid,
  p_limit integer DEFAULT 50
)
RETURNS TABLE (
  id uuid,
  username text,
  display_name text,
  avatar_url text,
  bio text,
  is_verified boolean,
  is_following boolean,
  followed_at timestamptz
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
    coalesce(pr.is_verified, false) AS is_verified,
    EXISTS (
      SELECT 1 FROM public.user_follows uf2
      WHERE uf2.follower_id = auth.uid() AND uf2.following_id = pr.id
    ) AS is_following,
    uf.created_at AS followed_at
  FROM public.user_follows uf
  JOIN public.profiles pr ON pr.id = uf.following_id
  WHERE uf.follower_id = p_user_id
    AND pr.deleted_at IS NULL
    AND (auth.uid() IS NULL OR NOT public.is_blocked_between(auth.uid(), pr.id))
  ORDER BY uf.created_at DESC
  LIMIT LEAST(GREATEST(coalesce(p_limit, 50), 1), 100);
$$;

CREATE OR REPLACE FUNCTION public.get_mutual_followers(
  p_user_id uuid,
  p_limit integer DEFAULT 20
)
RETURNS TABLE (
  id uuid,
  username text,
  display_name text,
  avatar_url text,
  is_verified boolean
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
    coalesce(pr.is_verified, false) AS is_verified
  FROM public.user_follows mine
  JOIN public.user_follows theirs ON theirs.follower_id = mine.following_id
  JOIN public.profiles pr ON pr.id = mine.following_id
  WHERE auth.uid() IS NOT NULL
    AND mine.follower_id = auth.uid()
    AND theirs.following_id = p_user_id
    AND pr.id <> auth.uid()
    AND pr.id <> p_user_id
    AND pr.deleted_at IS NULL
    AND NOT public.is_blocked_between(auth.uid(), pr.id)
  ORDER BY mine.created_at DESC
  LIMIT LEAST(GREATEST(coalesce(p_limit, 20), 1), 50);
$$;

CREATE OR REPLACE FUNCTION public.get_suggested_users(p_limit integer DEFAULT 12)
RETURNS TABLE (
  id uuid,
  username text,
  display_name text,
  avatar_url text,
  bio text,
  is_verified boolean,
  followers_count bigint,
  reputation integer,
  shared_interests bigint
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
    coalesce(pr.is_verified, false) AS is_verified,
    (SELECT count(*) FROM public.user_follows uf WHERE uf.following_id = pr.id) AS followers_count,
    coalesce((SELECT up.total_points FROM public.user_points up WHERE up.user_id = pr.id), 0) AS reputation,
    CASE
      WHEN auth.uid() IS NULL THEN 0::bigint
      ELSE (
        SELECT count(*)
        FROM public.user_interests ui_other
        JOIN public.user_interests ui_me ON ui_me.category_id = ui_other.category_id
        WHERE ui_other.user_id = pr.id AND ui_me.user_id = auth.uid()
      )
    END AS shared_interests
  FROM public.profiles pr
  WHERE pr.deleted_at IS NULL
    AND coalesce(pr.account_status, 'active') = 'active'
    AND (auth.uid() IS NULL OR pr.id <> auth.uid())
    AND (
      auth.uid() IS NULL
      OR NOT EXISTS (
        SELECT 1 FROM public.user_follows uf
        WHERE uf.follower_id = auth.uid() AND uf.following_id = pr.id
      )
    )
    AND (auth.uid() IS NULL OR NOT public.is_blocked_between(auth.uid(), pr.id))
    AND (
      auth.uid() IS NULL
      OR NOT EXISTS (
        SELECT 1 FROM public.user_mutes um
        WHERE um.muter_id = auth.uid() AND um.muted_id = pr.id
      )
    )
  ORDER BY shared_interests DESC, reputation DESC, followers_count DESC, pr.created_at DESC
  LIMIT LEAST(GREATEST(coalesce(p_limit, 12), 1), 30);
$$;

-- DROP before changing RETURNS TABLE columns on get_profile_stats
DROP FUNCTION IF EXISTS public.get_profile_stats(text);
CREATE OR REPLACE FUNCTION public.get_profile_stats(p_username text)
RETURNS TABLE (
  id uuid,
  username text,
  display_name text,
  avatar_url text,
  cover_url text,
  location text,
  website_url text,
  social_links jsonb,
  bio text,
  is_verified boolean,
  is_private boolean,
  last_seen_at timestamptz,
  created_at timestamptz,
  followers_count bigint,
  following_count bigint,
  problems_count bigint,
  posts_count bigint,
  solutions_count bigint,
  accepted_count bigint,
  total_likes_received bigint,
  badges_count bigint,
  current_streak integer,
  longest_streak integer,
  reputation integer,
  is_following boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH flags AS (
    SELECT
      pr.id,
      (
        pr.is_private = false
        OR pr.id = auth.uid()
        OR EXISTS (SELECT 1 FROM public.user_follows uf WHERE uf.follower_id = auth.uid() AND uf.following_id = pr.id)
        OR public.has_role(ARRAY['admin', 'moderator', 'super_admin'])
      ) AS can_view_details
    FROM public.profiles pr
    WHERE lower(pr.username) = lower(p_username)
    LIMIT 1
  )
  SELECT
    pr.id,
    pr.username,
    pr.display_name,
    pr.avatar_url,
    pr.cover_url,
    CASE WHEN f.can_view_details THEN pr.location ELSE NULL END AS location,
    CASE WHEN f.can_view_details THEN pr.website_url ELSE NULL END AS website_url,
    CASE WHEN f.can_view_details THEN coalesce(pr.social_links, '{}'::jsonb) ELSE '{}'::jsonb END AS social_links,
    coalesce(pr.bio, '') AS bio,
    coalesce(pr.is_verified, false) AS is_verified,
    coalesce(pr.is_private, false) AS is_private,
    CASE WHEN coalesce((SELECT up.show_online_status FROM public.user_preferences up WHERE up.user_id = pr.id), true)
         THEN pr.last_seen_at ELSE NULL END AS last_seen_at,
    pr.created_at,
    (SELECT count(*) FROM public.user_follows uf WHERE uf.following_id = pr.id) AS followers_count,
    (SELECT count(*) FROM public.user_follows uf WHERE uf.follower_id = pr.id) AS following_count,
    (SELECT count(*) FROM public.problems p WHERE p.author_id = pr.id AND p.deleted_at IS NULL AND (p.author_id = auth.uid() OR (p.visibility = 'public' AND p.is_anonymous = false))) AS problems_count,
    (SELECT count(*) FROM public.problems p WHERE p.author_id = pr.id AND p.deleted_at IS NULL AND (p.author_id = auth.uid() OR (p.visibility = 'public' AND p.is_anonymous = false))) AS posts_count,
    (SELECT count(*) FROM public.solutions s WHERE s.author_id = pr.id AND s.deleted_at IS NULL) AS solutions_count,
    (SELECT count(*) FROM public.solutions s JOIN public.problems p ON p.accepted_solution_id = s.id WHERE s.author_id = pr.id AND s.deleted_at IS NULL) AS accepted_count,
    (
      (SELECT count(*) FROM public.post_likes pl JOIN public.problems p ON p.id = pl.problem_id WHERE p.author_id = pr.id)
      + (SELECT count(*) FROM public.solution_reactions sr JOIN public.solutions s ON s.id = sr.solution_id WHERE s.author_id = pr.id AND sr.vote = 1)
      + (SELECT count(*) FROM public.comment_likes cl JOIN public.comments c ON c.id = cl.comment_id WHERE c.author_id = pr.id)
    ) AS total_likes_received,
    (SELECT count(*) FROM public.user_badges ub WHERE ub.user_id = pr.id) AS badges_count,
    coalesce((SELECT us.current_streak FROM public.user_streaks us WHERE us.user_id = pr.id), 0) AS current_streak,
    coalesce((SELECT us.longest_streak FROM public.user_streaks us WHERE us.user_id = pr.id), 0) AS longest_streak,
    coalesce((SELECT up.total_points FROM public.user_points up WHERE up.user_id = pr.id), 0) AS reputation,
    EXISTS (SELECT 1 FROM public.user_follows uf WHERE uf.follower_id = auth.uid() AND uf.following_id = pr.id) AS is_following
  FROM public.profiles pr
  JOIN flags f ON f.id = pr.id
  LIMIT 1;
$$;

GRANT EXECUTE ON FUNCTION public.get_leaderboard_period(text, uuid, integer) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_user_dashboard_stats() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_followers_list(uuid, integer) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_following_list(uuid, integer) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_mutual_followers(uuid, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_suggested_users(integer) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_profile_stats(text) TO anon, authenticated;

-- ---------------------------------------------------------------------------
-- 11. Gamification, Moderation, Engagement, Export & Deactivation RPCs
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.evaluate_user_badges(p_user_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_problems bigint;
  v_solutions bigint;
  v_accepted bigint;
  v_points integer;
  v_streak integer;
  v_likes bigint;
  v_badge record;
  v_awarded integer := 0;
  v_inserted integer;
  v_prev_points integer;
BEGIN
  IF p_user_id IS NULL THEN
    RETURN 0;
  END IF;

  IF p_user_id IS DISTINCT FROM auth.uid()
     AND pg_trigger_depth() = 0
     AND current_setting('crowdsolve.trusted_rpc', true) IS DISTINCT FROM 'on'
     AND NOT public.is_owner_super_admin() THEN
    RAISE EXCEPTION 'You can only evaluate badges for your own account.' USING ERRCODE = '42501';
  END IF;

  SELECT count(*) INTO v_problems FROM public.problems WHERE author_id = p_user_id AND deleted_at IS NULL;
  SELECT count(*) INTO v_solutions FROM public.solutions WHERE author_id = p_user_id AND deleted_at IS NULL;
  SELECT count(*) INTO v_accepted
  FROM public.solutions s JOIN public.problems p ON p.accepted_solution_id = s.id
  WHERE s.author_id = p_user_id AND s.deleted_at IS NULL;
  SELECT coalesce(total_points, 0) INTO v_points FROM public.user_points WHERE user_id = p_user_id;
  v_points := coalesce(v_points, 0);
  SELECT coalesce(longest_streak, 0) INTO v_streak FROM public.user_streaks WHERE user_id = p_user_id;
  v_streak := coalesce(v_streak, 0);
  SELECT (
    (SELECT count(*) FROM public.post_likes pl JOIN public.problems p ON p.id = pl.problem_id WHERE p.author_id = p_user_id)
    + (SELECT count(*) FROM public.solution_reactions sr JOIN public.solutions s ON s.id = sr.solution_id WHERE s.author_id = p_user_id AND sr.vote = 1)
  ) INTO v_likes;

  FOR v_badge IN SELECT * FROM public.badges LOOP
    IF (v_badge.criteria_type = 'problems_posted' AND v_problems >= v_badge.criteria_threshold)
       OR (v_badge.criteria_type = 'solutions_submitted' AND v_solutions >= v_badge.criteria_threshold)
       OR (v_badge.criteria_type = 'solutions_accepted' AND v_accepted >= v_badge.criteria_threshold)
       OR (v_badge.criteria_type = 'points_total' AND v_points >= v_badge.criteria_threshold)
       OR (v_badge.criteria_type = 'streak_days' AND v_streak >= v_badge.criteria_threshold)
       OR (v_badge.criteria_type = 'likes_received' AND v_likes >= v_badge.criteria_threshold)
    THEN
      INSERT INTO public.user_badges (user_id, badge_id)
      VALUES (p_user_id, v_badge.id)
      ON CONFLICT (user_id, badge_id) DO NOTHING;

      GET DIAGNOSTICS v_inserted = ROW_COUNT;
      IF v_inserted > 0 THEN
        v_awarded := v_awarded + 1;
        IF v_badge.points_bonus > 0 THEN
          SELECT coalesce(total_points, 0) INTO v_prev_points FROM public.user_points WHERE user_id = p_user_id;
          v_prev_points := coalesce(v_prev_points, 0);
          INSERT INTO public.user_points (user_id, total_points)
          VALUES (p_user_id, v_badge.points_bonus)
          ON CONFLICT (user_id) DO UPDATE SET
            total_points = public.user_points.total_points + v_badge.points_bonus,
            updated_at = now();
          INSERT INTO public.reputation_history (user_id, actor_id, delta, previous_points, new_points, reason)
          VALUES (
            p_user_id,
            NULL,
            v_badge.points_bonus,
            v_prev_points,
            v_prev_points + v_badge.points_bonus,
            'Badge earned: ' || v_badge.name
          );
          v_points := v_prev_points + v_badge.points_bonus;
        END IF;
      END IF;
    END IF;
  END LOOP;

  RETURN v_awarded;
END;
$$;

CREATE OR REPLACE FUNCTION public.record_daily_activity_streak()
RETURNS public.user_streaks
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_today date := current_date;
  v_row public.user_streaks%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_row FROM public.user_streaks WHERE user_id = v_uid FOR UPDATE;

  IF NOT FOUND THEN
    INSERT INTO public.user_streaks (user_id, current_streak, longest_streak, last_activity_date)
    VALUES (v_uid, 1, 1, v_today)
    RETURNING * INTO v_row;
  ELSIF v_row.last_activity_date = v_today THEN
    RETURN v_row;
  ELSIF v_row.last_activity_date = v_today - 1 THEN
    UPDATE public.user_streaks
    SET current_streak = v_row.current_streak + 1,
        longest_streak = greatest(v_row.longest_streak, v_row.current_streak + 1),
        last_activity_date = v_today,
        updated_at = now()
    WHERE user_id = v_uid
    RETURNING * INTO v_row;
  ELSE
    UPDATE public.user_streaks
    SET current_streak = 1,
        longest_streak = greatest(v_row.longest_streak, 1),
        last_activity_date = v_today,
        updated_at = now()
    WHERE user_id = v_uid
    RETURNING * INTO v_row;
  END IF;

  PERFORM public.evaluate_user_badges(v_uid);
  RETURN v_row;
END;
$$;

CREATE OR REPLACE FUNCTION public.toggle_hide_comment(p_comment_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_comment public.comments%ROWTYPE;
  v_problem_owner uuid;
  v_next boolean;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_comment FROM public.comments WHERE id = p_comment_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Comment not found.' USING ERRCODE = 'P0002';
  END IF;

  IF v_comment.problem_id IS NOT NULL THEN
    SELECT author_id INTO v_problem_owner FROM public.problems WHERE id = v_comment.problem_id;
  ELSIF v_comment.solution_id IS NOT NULL THEN
    SELECT p.author_id INTO v_problem_owner
    FROM public.solutions s JOIN public.problems p ON p.id = s.problem_id
    WHERE s.id = v_comment.solution_id;
  END IF;

  IF v_comment.author_id <> v_uid
     AND v_problem_owner IS DISTINCT FROM v_uid
     AND NOT public.has_role(ARRAY['moderator', 'admin', 'super_admin']) THEN
    RAISE EXCEPTION 'Not allowed to hide this comment.' USING ERRCODE = '42501';
  END IF;

  UPDATE public.comments
  SET is_hidden = NOT coalesce(is_hidden, false)
  WHERE id = p_comment_id
  RETURNING is_hidden INTO v_next;

  RETURN v_next;
END;
$$;

CREATE OR REPLACE FUNCTION public.toggle_repost(p_problem_id uuid, p_note text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_existing uuid;
  v_reposted boolean;
  v_count bigint;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.problems p
    WHERE p.id = p_problem_id AND p.deleted_at IS NULL AND p.visibility = 'public'
  ) THEN
    RAISE EXCEPTION 'Problem not found or cannot be reposted.' USING ERRCODE = 'P0002';
  END IF;

  SELECT id INTO v_existing FROM public.reposts WHERE user_id = v_uid AND problem_id = p_problem_id;
  IF v_existing IS NOT NULL THEN
    DELETE FROM public.reposts WHERE id = v_existing;
    v_reposted := false;
  ELSE
    INSERT INTO public.reposts (user_id, problem_id, note)
    VALUES (v_uid, p_problem_id, nullif(left(trim(coalesce(p_note, '')), 280), ''))
    ON CONFLICT (user_id, problem_id) DO NOTHING;
    v_reposted := true;
  END IF;

  SELECT count(*) INTO v_count FROM public.reposts WHERE problem_id = p_problem_id;
  RETURN jsonb_build_object('reposted', v_reposted, 'count', v_count);
END;
$$;

CREATE OR REPLACE FUNCTION public.toggle_problem_follow(p_problem_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_following boolean;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  IF EXISTS (SELECT 1 FROM public.problem_follows WHERE user_id = v_uid AND problem_id = p_problem_id) THEN
    DELETE FROM public.problem_follows WHERE user_id = v_uid AND problem_id = p_problem_id;
    v_following := false;
  ELSE
    INSERT INTO public.problem_follows (user_id, problem_id)
    VALUES (v_uid, p_problem_id)
    ON CONFLICT (user_id, problem_id) DO NOTHING;
    v_following := true;
  END IF;

  RETURN jsonb_build_object('following', v_following);
END;
$$;

CREATE OR REPLACE FUNCTION public.toggle_solution_reaction(p_solution_id uuid, p_vote smallint)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_author uuid;
  v_existing smallint;
  v_next smallint := NULL;
  v_up bigint;
  v_down bigint;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;
  IF p_vote NOT IN (1, -1) THEN
    RAISE EXCEPTION 'Reaction vote must be 1 or -1.' USING ERRCODE = '22023';
  END IF;

  SELECT author_id INTO v_author FROM public.solutions WHERE id = p_solution_id AND deleted_at IS NULL;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Solution not found.' USING ERRCODE = 'P0002';
  END IF;
  IF v_author = v_uid THEN
    RAISE EXCEPTION 'You cannot react to your own solution.' USING ERRCODE = '42501';
  END IF;

  SELECT vote INTO v_existing FROM public.solution_reactions
  WHERE solution_id = p_solution_id AND user_id = v_uid;

  IF v_existing = p_vote THEN
    DELETE FROM public.solution_reactions WHERE solution_id = p_solution_id AND user_id = v_uid;
    v_next := NULL;
  ELSIF v_existing IS NOT NULL THEN
    UPDATE public.solution_reactions SET vote = p_vote, updated_at = now()
    WHERE solution_id = p_solution_id AND user_id = v_uid;
    v_next := p_vote;
  ELSE
    INSERT INTO public.solution_reactions (solution_id, user_id, vote)
    VALUES (p_solution_id, v_uid, p_vote);
    v_next := p_vote;
  END IF;

  SELECT count(*) INTO v_up FROM public.solution_reactions WHERE solution_id = p_solution_id AND vote = 1;
  SELECT count(*) INTO v_down FROM public.solution_reactions WHERE solution_id = p_solution_id AND vote = -1;

  RETURN jsonb_build_object(
    'my_vote', v_next,
    'upvotes', v_up,
    'downvotes', v_down,
    'score', v_up - v_down
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.export_my_personal_data()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  RETURN jsonb_build_object(
    'exported_at', now(),
    'profile', (SELECT row_to_json(p) FROM public.profiles p WHERE p.id = v_uid),
    'preferences', (SELECT row_to_json(up) FROM public.user_preferences up WHERE up.user_id = v_uid),
    'points', (SELECT row_to_json(pts) FROM public.user_points pts WHERE pts.user_id = v_uid),
    'streak', (SELECT row_to_json(us) FROM public.user_streaks us WHERE us.user_id = v_uid),
    'badges', coalesce((SELECT jsonb_agg(row_to_json(b)) FROM (
      SELECT bg.slug, bg.name, ub.awarded_at FROM public.user_badges ub
      JOIN public.badges bg ON bg.id = ub.badge_id WHERE ub.user_id = v_uid
    ) b), '[]'::jsonb),
    'problems', coalesce((SELECT jsonb_agg(row_to_json(pr)) FROM (
      SELECT id, title, description, status, visibility, is_anonymous, bounty_points, created_at
      FROM public.problems WHERE author_id = v_uid ORDER BY created_at DESC
    ) pr), '[]'::jsonb),
    'solutions', coalesce((SELECT jsonb_agg(row_to_json(s)) FROM (
      SELECT id, problem_id, title, content, votes_score, created_at
      FROM public.solutions WHERE author_id = v_uid ORDER BY created_at DESC
    ) s), '[]'::jsonb),
    'comments', coalesce((SELECT jsonb_agg(row_to_json(c)) FROM (
      SELECT id, problem_id, solution_id, content, created_at
      FROM public.comments WHERE author_id = v_uid ORDER BY created_at DESC
    ) c), '[]'::jsonb),
    'saved_problems', coalesce((SELECT jsonb_agg(problem_id) FROM public.saved_problems WHERE user_id = v_uid), '[]'::jsonb),
    'saved_solutions', coalesce((SELECT jsonb_agg(solution_id) FROM public.saved_solutions WHERE user_id = v_uid), '[]'::jsonb),
    'collections', coalesce((SELECT jsonb_agg(row_to_json(sc)) FROM (
      SELECT id, name, description, is_private, created_at FROM public.saved_collections WHERE user_id = v_uid
    ) sc), '[]'::jsonb),
    'following_ids', coalesce((SELECT jsonb_agg(following_id) FROM public.user_follows WHERE follower_id = v_uid), '[]'::jsonb),
    'interests', coalesce((SELECT jsonb_agg(category_id) FROM public.user_interests WHERE user_id = v_uid), '[]'::jsonb),
    'notifications', coalesce((SELECT jsonb_agg(row_to_json(n)) FROM (
      SELECT id, type, title, message, is_read, created_at
      FROM public.notifications WHERE recipient_id = v_uid ORDER BY created_at DESC LIMIT 200
    ) n), '[]'::jsonb)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.deactivate_my_account()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_anon_username text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  IF public.is_owner_super_admin() THEN
    RAISE EXCEPTION 'Owner Super Admin account cannot be deactivated through self-service.' USING ERRCODE = '42501';
  END IF;

  PERFORM set_config('crowdsolve.trusted_rpc', 'on', true);

  v_anon_username := 'deactivated_' || substr(replace(v_uid::text, '-', ''), 1, 12);

  UPDATE public.profiles
  SET username = v_anon_username,
      display_name = 'Deactivated Member',
      bio = '',
      avatar_url = NULL,
      cover_url = NULL,
      location = NULL,
      website_url = NULL,
      social_links = '{}'::jsonb,
      is_private = true,
      account_status = 'deleted',
      is_suspended = true,
      can_post = false,
      can_comment = false,
      can_message = false,
      deleted_at = now(),
      updated_at = now()
  WHERE id = v_uid;

  UPDATE public.problems
  SET deleted_at = now()
  WHERE author_id = v_uid AND status = 'draft' AND deleted_at IS NULL;

  DELETE FROM public.user_preferences WHERE user_id = v_uid;

  INSERT INTO public.activity_logs (actor_id, event_type, entity_type, entity_id, summary)
  VALUES (v_uid, 'account_deactivated', 'profile', v_uid, 'User deactivated their own account');

  RETURN jsonb_build_object('ok', true, 'deactivated_at', now());
END;
$$;

GRANT EXECUTE ON FUNCTION public.evaluate_user_badges(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.record_daily_activity_streak() TO authenticated;
GRANT EXECUTE ON FUNCTION public.toggle_hide_comment(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.toggle_repost(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.toggle_problem_follow(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.toggle_solution_reaction(uuid, smallint) TO authenticated;
GRANT EXECUTE ON FUNCTION public.export_my_personal_data() TO authenticated;
GRANT EXECUTE ON FUNCTION public.deactivate_my_account() TO authenticated;

-- ---------------------------------------------------------------------------
-- 12. Upgrade get_feed_v2 (anonymous masking, followers visibility, blocks/mutes,
--     reposts, bounty_points, links, popular_solutions alias)
-- ---------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.get_feed_v2(text, int, int, text, uuid[]);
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
  score numeric,
  is_anonymous boolean,
  bounty_points integer,
  links jsonb,
  reposts_count bigint,
  reposted_by_me boolean,
  is_following_problem boolean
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
      p.author_id AS real_author_id,
      CASE WHEN p.is_anonymous AND p.author_id IS DISTINCT FROM auth.uid() THEN NULL ELSE p.author_id END AS author_id,
      CASE WHEN p.is_anonymous AND p.author_id IS DISTINCT FROM auth.uid() THEN 'anonymous' ELSE pr.username END AS author_username,
      CASE WHEN p.is_anonymous AND p.author_id IS DISTINCT FROM auth.uid() THEN 'Anonymous' ELSE pr.display_name END AS author_display_name,
      CASE WHEN p.is_anonymous AND p.author_id IS DISTINCT FROM auth.uid() THEN NULL ELSE pr.avatar_url END AS author_avatar_url,
      CASE WHEN p.is_anonymous AND p.author_id IS DISTINCT FROM auth.uid() THEN false ELSE coalesce(pr.is_verified, false) END AS author_is_verified,
      p.category_id,
      cat.name AS category_name,
      cat.slug AS category_slug,
      p.title,
      p.description,
      p.status,
      p.post_type,
      p.accepted_solution_id,
      p.created_at,
      coalesce(p.is_anonymous, false) AS is_anonymous,
      coalesce(p.bounty_points, 0) AS bounty_points,
      coalesce(p.links, '[]'::jsonb) AS links,
      (SELECT count(*) FROM public.post_likes pl WHERE pl.problem_id = p.id) AS likes_count,
      (SELECT count(*) FROM public.comments c WHERE c.problem_id = p.id AND c.deleted_at IS NULL AND coalesce(c.is_hidden, false) = false) AS comments_count,
      (SELECT count(*) FROM public.solutions s WHERE s.problem_id = p.id AND s.deleted_at IS NULL) AS solutions_count,
      (SELECT count(*) FROM public.engagement_events ev WHERE ev.problem_id = p.id AND ev.event_type = 'share') AS shares_count,
      (SELECT count(*) FROM public.engagement_events ev WHERE ev.problem_id = p.id AND ev.event_type = 'view') AS views_count,
      (SELECT count(*) FROM public.reposts rp WHERE rp.problem_id = p.id) AS reposts_count,
      (SELECT count(*) FROM public.post_likes pl WHERE pl.problem_id = p.id AND pl.created_at >= now() - interval '48 hours') AS recent_likes,
      (SELECT count(*) FROM public.comments c WHERE c.problem_id = p.id AND c.deleted_at IS NULL AND c.created_at >= now() - interval '48 hours') AS recent_comments,
      (SELECT count(*) FROM public.reports r WHERE r.target_type = 'problem' AND r.target_id = p.id AND r.status = 'open') AS open_reports,
      EXISTS (SELECT 1 FROM public.post_likes pl WHERE pl.problem_id = p.id AND pl.user_id = auth.uid()) AS liked_by_me,
      EXISTS (SELECT 1 FROM public.saved_problems sp WHERE sp.problem_id = p.id AND sp.user_id = auth.uid()) AS saved_by_me,
      EXISTS (SELECT 1 FROM public.reposts rp WHERE rp.problem_id = p.id AND rp.user_id = auth.uid()) AS reposted_by_me,
      EXISTS (SELECT 1 FROM public.problem_follows pf WHERE pf.problem_id = p.id AND pf.user_id = auth.uid()) AS is_following_problem,
      EXISTS (SELECT 1 FROM public.user_interests ui WHERE ui.category_id = p.category_id AND ui.user_id = auth.uid()) AS matches_interest,
      coalesce((SELECT uts.score FROM public.user_topic_signals uts WHERE uts.category_id = p.category_id AND uts.user_id = auth.uid()), 0) AS topic_signal,
      CASE WHEN p.is_anonymous AND p.author_id IS DISTINCT FROM auth.uid() THEN false ELSE EXISTS (SELECT 1 FROM public.user_follows uf WHERE uf.following_id = p.author_id AND uf.follower_id = auth.uid()) END AS is_following_author,
      EXISTS (SELECT 1 FROM public.user_follows uf WHERE uf.following_id = p.author_id AND uf.follower_id = auth.uid()) AS follows_real_author,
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
    WHERE p.deleted_at IS NULL
      AND p.status IN ('open', 'in_progress', 'solved')
      AND (
        p.visibility = 'public'
        OR p.author_id = auth.uid()
        OR (
          p.visibility = 'followers'
          AND auth.uid() IS NOT NULL
          AND EXISTS (
            SELECT 1 FROM public.user_follows uf
            WHERE uf.following_id = p.author_id AND uf.follower_id = auth.uid()
          )
        )
      )
      AND (p_category_slug IS NULL OR cat.slug = p_category_slug)
      AND (coalesce(array_length(p_exclude_ids, 1), 0) = 0 OR NOT (p.id = ANY(p_exclude_ids)))
      AND (auth.uid() IS NULL OR NOT public.is_blocked_between(auth.uid(), p.author_id))
      AND (
        auth.uid() IS NULL
        OR NOT EXISTS (
          SELECT 1 FROM public.user_mutes um
          WHERE um.muter_id = auth.uid() AND um.muted_id = p.author_id
        )
      )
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
        OR (
          p.is_anonymous = false
          AND EXISTS (
            SELECT 1 FROM public.user_follows uf
            WHERE uf.following_id = p.author_id AND uf.follower_id = auth.uid()
          )
        )
      )
      AND (p_mode <> 'unanswered' OR p.accepted_solution_id IS NULL)
      AND (p_mode <> 'popular_solutions' OR p.solutions_count > 0)
  ),
  raw_scored AS (
    SELECT
      b.*,
      row_number() OVER (PARTITION BY b.real_author_id ORDER BY b.created_at DESC) AS author_rank,
      (
        CASE p_mode
          WHEN 'latest' THEN 0
          WHEN 'trending' THEN
            (b.recent_likes * 2.0 + b.recent_comments * 3.0 + b.shares_count * 1.5 + b.reposts_count * 2.0)
            / POWER(b.age_hours + 2.0, 1.35)
            - (b.open_reports * cfg.spam_penalty_weight)
          WHEN 'most_helpful' THEN
            (CASE WHEN b.accepted_solution_id IS NOT NULL THEN cfg.accepted_solution_weight ELSE 0 END)
            + (b.solutions_count * cfg.solution_weight)
            + (ln(1.0 + b.likes_count) * cfg.like_weight)
            - (b.open_reports * cfg.spam_penalty_weight)
          WHEN 'popular_solutions' THEN
            (CASE WHEN b.accepted_solution_id IS NOT NULL THEN cfg.accepted_solution_weight * 1.5 ELSE 0 END)
            + (b.solutions_count * cfg.solution_weight * 1.4)
            + (ln(1.0 + b.likes_count + b.reposts_count) * cfg.like_weight)
            - (b.open_reports * cfg.spam_penalty_weight)
          ELSE
            (CASE WHEN b.matches_interest THEN cfg.interest_match_weight ELSE 0 END)
            + (LEAST(b.topic_signal, 10.0) * 0.25 * cfg.topic_relevance_weight)
            + (CASE WHEN b.follows_real_author AND NOT b.is_anonymous THEN cfg.following_author_weight ELSE 0 END)
            + (cfg.freshness_weight / (1.0 + (b.age_hours / GREATEST(cfg.freshness_half_life_hours, 1.0))))
            + (ln(1.0 + b.likes_count + b.reposts_count) * cfg.like_weight)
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
    ROUND((s.base_score - CASE WHEN p_mode IN ('latest', 'following') THEN 0 ELSE GREATEST(s.author_rank - 1, 0) * s.diversity_penalty END)::numeric, 4) AS score,
    s.is_anonymous, s.bounty_points, s.links, s.reposts_count, s.reposted_by_me, s.is_following_problem
  FROM raw_scored s
  ORDER BY
    CASE WHEN p_mode = 'latest' THEN s.created_at END DESC,
    CASE WHEN p_mode <> 'latest' THEN (s.base_score - CASE WHEN p_mode = 'following' THEN 0 ELSE GREATEST(s.author_rank - 1, 0) * s.diversity_penalty END) END DESC,
    s.created_at DESC
  LIMIT LEAST(GREATEST(p_limit, 1), 50)
  OFFSET GREATEST(p_offset, 0);
$$;

GRANT EXECUTE ON FUNCTION public.get_feed_v2(text, int, int, text, uuid[]) TO anon, authenticated;

-- ---------------------------------------------------------------------------
-- 13. Realtime Publication (idempotent guarded DO block)
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  v_table text;
  v_tables text[] := ARRAY['messages', 'conversation_participants', 'notifications', 'comments', 'post_likes'];
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    FOREACH v_table IN ARRAY v_tables LOOP
      IF NOT EXISTS (
        SELECT 1
        FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime'
          AND schemaname = 'public'
          AND tablename = v_table
      ) THEN
        EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', v_table);
      END IF;
    END LOOP;
  END IF;
END;
$$;
