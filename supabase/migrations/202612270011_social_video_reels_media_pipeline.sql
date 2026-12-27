-- ============================================================================
-- Migration 011: Social Video, Reels & Media Optimization Pipeline
-- CrowdSolve — Fully idempotent, RLS-enforced, zero AI / paid media deps.
-- Preserves public.is_owner_super_admin() locked to ekanshtwr@gmail.com.
-- Never writes 'super_admin' into public.profiles.role.
-- Never stores raw image or video binary payloads in PostgreSQL.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Storage Buckets (5 organized public-read buckets, owner-scoped writes)
-- ---------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  (
    'post-images',
    'post-images',
    true,
    15728640,
    ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/heic', 'image/heif', 'image/avif']
  ),
  (
    'post-videos',
    'post-videos',
    true,
    104857600,
    ARRAY['video/mp4', 'video/quicktime', 'video/webm']
  ),
  (
    'video-thumbnails',
    'video-thumbnails',
    true,
    5242880,
    ARRAY['image/webp', 'image/jpeg', 'image/png']
  ),
  (
    'image-thumbnails',
    'image-thumbnails',
    true,
    5242880,
    ARRAY['image/webp', 'image/jpeg', 'image/png']
  ),
  (
    'profile-media',
    'profile-media',
    true,
    5242880,
    ARRAY['image/webp', 'image/jpeg', 'image/png', 'image/gif']
  )
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Public SELECT on the 5 media buckets (private/unpublished metadata stays gated by PG RLS)
DROP POLICY IF EXISTS crowdsolve_media_buckets_select ON storage.objects;
CREATE POLICY crowdsolve_media_buckets_select ON storage.objects
  FOR SELECT
  USING (bucket_id IN ('post-images', 'post-videos', 'video-thumbnails', 'image-thumbnails', 'profile-media'));

-- Authenticated INSERT strictly under own {auth.uid()}/ folder
DROP POLICY IF EXISTS crowdsolve_media_buckets_insert ON storage.objects;
CREATE POLICY crowdsolve_media_buckets_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id IN ('post-images', 'post-videos', 'video-thumbnails', 'image-thumbnails', 'profile-media')
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- Authenticated UPDATE strictly for owner only (no overwrite by other users)
DROP POLICY IF EXISTS crowdsolve_media_buckets_update ON storage.objects;
CREATE POLICY crowdsolve_media_buckets_update ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id IN ('post-images', 'post-videos', 'video-thumbnails', 'image-thumbnails', 'profile-media')
    AND (storage.foldername(name))[1] = auth.uid()::text
  )
  WITH CHECK (
    bucket_id IN ('post-images', 'post-videos', 'video-thumbnails', 'image-thumbnails', 'profile-media')
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- Authenticated DELETE strictly for owner or owner super admin
DROP POLICY IF EXISTS crowdsolve_media_buckets_delete ON storage.objects;
CREATE POLICY crowdsolve_media_buckets_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id IN ('post-images', 'post-videos', 'video-thumbnails', 'image-thumbnails', 'profile-media')
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_owner_super_admin()
    )
  );

-- ---------------------------------------------------------------------------
-- 2. Extend public.platform_settings with configurable media upload limits
-- ---------------------------------------------------------------------------
ALTER TABLE public.platform_settings
  ADD COLUMN IF NOT EXISTS max_video_mb integer NOT NULL DEFAULT 100,
  ADD COLUMN IF NOT EXISTS max_video_duration_sec integer NOT NULL DEFAULT 600,
  ADD COLUMN IF NOT EXISTS max_reel_duration_sec integer NOT NULL DEFAULT 180,
  ADD COLUMN IF NOT EXISTS max_image_mb integer NOT NULL DEFAULT 15,
  ADD COLUMN IF NOT EXISTS max_video_resolution integer NOT NULL DEFAULT 1920,
  ADD COLUMN IF NOT EXISTS allowed_video_formats text[] NOT NULL DEFAULT ARRAY['video/mp4','video/quicktime','video/webm'],
  ADD COLUMN IF NOT EXISTS allowed_image_formats text[] NOT NULL DEFAULT ARRAY['image/jpeg','image/png','image/webp','image/gif','image/heic','image/heif','image/avif'];

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'platform_settings_max_video_mb_chk') THEN
    ALTER TABLE public.platform_settings
      ADD CONSTRAINT platform_settings_max_video_mb_chk CHECK (max_video_mb BETWEEN 5 AND 500);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'platform_settings_max_video_dur_chk') THEN
    ALTER TABLE public.platform_settings
      ADD CONSTRAINT platform_settings_max_video_dur_chk CHECK (max_video_duration_sec BETWEEN 10 AND 3600);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'platform_settings_max_reel_dur_chk') THEN
    ALTER TABLE public.platform_settings
      ADD CONSTRAINT platform_settings_max_reel_dur_chk CHECK (max_reel_duration_sec BETWEEN 10 AND 600);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'platform_settings_max_image_mb_chk') THEN
    ALTER TABLE public.platform_settings
      ADD CONSTRAINT platform_settings_max_image_mb_chk CHECK (max_image_mb BETWEEN 1 AND 100);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'platform_settings_max_video_res_chk') THEN
    ALTER TABLE public.platform_settings
      ADD CONSTRAINT platform_settings_max_video_res_chk CHECK (max_video_resolution BETWEEN 480 AND 3840);
  END IF;
END;
$$;

-- Helper updated_at trigger function
CREATE OR REPLACE FUNCTION public.media_set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------------
-- 3. Core Media & Video Tables (metadata + storage paths only)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.media_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  post_id uuid NULL REFERENCES public.problems(id) ON DELETE CASCADE,
  video_id uuid NULL,
  media_type text NOT NULL CHECK (media_type IN ('image', 'video', 'reel', 'thumbnail', 'avatar', 'cover')),
  bucket_name text NOT NULL,
  storage_path text NOT NULL,
  thumbnail_path text NULL,
  preview_path text NULL,
  original_filename text NOT NULL DEFAULT '',
  optimized_filename text NOT NULL DEFAULT '',
  mime_type text NOT NULL,
  file_size bigint NOT NULL CHECK (file_size > 0),
  original_file_size bigint NOT NULL CHECK (original_file_size > 0),
  width integer NULL CHECK (width IS NULL OR width > 0),
  height integer NULL CHECK (height IS NULL OR height > 0),
  duration_sec numeric NULL CHECK (duration_sec IS NULL OR duration_sec >= 0),
  format text NOT NULL DEFAULT '',
  aspect_ratio text NULL,
  processing_status text NOT NULL DEFAULT 'UPLOADING'
    CHECK (processing_status IN ('UPLOADING', 'PROCESSING', 'READY', 'FAILED', 'DELETED')),
  processing_error text NULL,
  visibility text NOT NULL DEFAULT 'public'
    CHECK (visibility IN ('public', 'unlisted', 'followers', 'private')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz NULL
);

CREATE INDEX IF NOT EXISTS idx_media_assets_user_created ON public.media_assets(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_media_assets_post ON public.media_assets(post_id) WHERE post_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_media_assets_video ON public.media_assets(video_id) WHERE video_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_media_assets_status ON public.media_assets(processing_status, media_type);

DROP TRIGGER IF EXISTS trg_media_assets_updated_at ON public.media_assets;
CREATE TRIGGER trg_media_assets_updated_at
  BEFORE UPDATE ON public.media_assets
  FOR EACH ROW EXECUTE FUNCTION public.media_set_updated_at();

ALTER TABLE public.media_assets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS media_assets_select_policy ON public.media_assets;
CREATE POLICY media_assets_select_policy ON public.media_assets
  FOR SELECT USING (
    user_id = auth.uid()
    OR public.is_owner_super_admin()
    OR (
      deleted_at IS NULL
      AND processing_status = 'READY'
      AND (auth.uid() IS NULL OR NOT public.is_blocked_between(auth.uid(), user_id))
      AND (
        visibility = 'public'
        OR (
          visibility = 'followers'
          AND auth.uid() IS NOT NULL
          AND EXISTS (
            SELECT 1 FROM public.user_follows uf
            WHERE uf.follower_id = auth.uid() AND uf.following_id = media_assets.user_id
          )
        )
      )
    )
  );

DROP POLICY IF EXISTS media_assets_insert_own ON public.media_assets;
CREATE POLICY media_assets_insert_own ON public.media_assets
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS media_assets_update_own ON public.media_assets;
CREATE POLICY media_assets_update_own ON public.media_assets
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid() OR public.is_owner_super_admin())
  WITH CHECK (user_id = auth.uid() OR public.is_owner_super_admin());

DROP POLICY IF EXISTS media_assets_delete_own ON public.media_assets;
CREATE POLICY media_assets_delete_own ON public.media_assets
  FOR DELETE TO authenticated
  USING (user_id = auth.uid() OR public.is_owner_super_admin());

GRANT SELECT ON TABLE public.media_assets TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.media_assets TO authenticated;

CREATE TABLE IF NOT EXISTS public.videos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  kind text NOT NULL DEFAULT 'video' CHECK (kind IN ('video', 'reel')),
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 200),
  description text NOT NULL DEFAULT '',
  category_id uuid NULL REFERENCES public.categories(id) ON DELETE SET NULL,
  category_slug text NULL,
  hashtags text[] NOT NULL DEFAULT '{}'::text[],
  media_asset_id uuid NULL REFERENCES public.media_assets(id) ON DELETE SET NULL,
  storage_bucket text NOT NULL DEFAULT 'post-videos',
  storage_path text NOT NULL,
  thumbnail_bucket text NOT NULL DEFAULT 'video-thumbnails',
  thumbnail_path text NULL,
  hls_manifest_path text NULL,
  quality_variants jsonb NOT NULL DEFAULT '[]'::jsonb,
  mime_type text NOT NULL,
  file_size bigint NOT NULL DEFAULT 0 CHECK (file_size >= 0),
  original_file_size bigint NOT NULL DEFAULT 0 CHECK (original_file_size >= 0),
  width integer NULL CHECK (width IS NULL OR width > 0),
  height integer NULL CHECK (height IS NULL OR height > 0),
  duration_sec numeric NOT NULL DEFAULT 0 CHECK (duration_sec >= 0),
  trim_start_sec numeric NOT NULL DEFAULT 0 CHECK (trim_start_sec >= 0),
  trim_end_sec numeric NULL CHECK (trim_end_sec IS NULL OR trim_end_sec >= 0),
  aspect_ratio text NULL,
  processing_status text NOT NULL DEFAULT 'PROCESSING'
    CHECK (processing_status IN ('UPLOADING', 'PROCESSING', 'READY', 'FAILED', 'DELETED')),
  processing_error text NULL,
  processing_mode text NOT NULL DEFAULT 'client_optimized'
    CHECK (processing_mode IN ('server_transcoded', 'client_optimized', 'passthrough_validated')),
  visibility text NOT NULL DEFAULT 'public'
    CHECK (visibility IN ('public', 'unlisted', 'followers', 'private')),
  moderation_status text NOT NULL DEFAULT 'approved'
    CHECK (moderation_status IN ('approved', 'pending', 'flagged', 'removed')),
  likes_count integer NOT NULL DEFAULT 0 CHECK (likes_count >= 0),
  comments_count integer NOT NULL DEFAULT 0 CHECK (comments_count >= 0),
  shares_count integer NOT NULL DEFAULT 0 CHECK (shares_count >= 0),
  saves_count integer NOT NULL DEFAULT 0 CHECK (saves_count >= 0),
  views_count integer NOT NULL DEFAULT 0 CHECK (views_count >= 0),
  watch_time_total_sec numeric NOT NULL DEFAULT 0 CHECK (watch_time_total_sec >= 0),
  completion_count integer NOT NULL DEFAULT 0 CHECK (completion_count >= 0),
  is_featured boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz NULL,
  deleted_at timestamptz NULL
);

CREATE INDEX IF NOT EXISTS idx_videos_feed_ready
  ON public.videos(kind, processing_status, moderation_status, visibility, published_at DESC)
  WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_videos_user_created ON public.videos(user_id, created_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_videos_category ON public.videos(category_slug, kind) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_videos_hashtags_gin ON public.videos USING gin(hashtags);

DROP TRIGGER IF EXISTS trg_videos_updated_at ON public.videos;
CREATE TRIGGER trg_videos_updated_at
  BEFORE UPDATE ON public.videos
  FOR EACH ROW EXECUTE FUNCTION public.media_set_updated_at();

-- Add deferred FK from media_assets.video_id -> videos(id) ON DELETE CASCADE safely
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'media_assets_video_id_fkey'
  ) THEN
    ALTER TABLE public.media_assets
      ADD CONSTRAINT media_assets_video_id_fkey
      FOREIGN KEY (video_id) REFERENCES public.videos(id) ON DELETE CASCADE;
  END IF;
END;
$$;

ALTER TABLE public.videos ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS videos_select_policy ON public.videos;
CREATE POLICY videos_select_policy ON public.videos
  FOR SELECT USING (
    user_id = auth.uid()
    OR public.is_owner_super_admin()
    OR (
      deleted_at IS NULL
      AND processing_status = 'READY'
      AND moderation_status = 'approved'
      AND (auth.uid() IS NULL OR NOT public.is_blocked_between(auth.uid(), user_id))
      AND (
        visibility IN ('public', 'unlisted')
        OR (
          visibility = 'followers'
          AND auth.uid() IS NOT NULL
          AND EXISTS (
            SELECT 1 FROM public.user_follows uf
            WHERE uf.follower_id = auth.uid() AND uf.following_id = videos.user_id
          )
        )
      )
    )
  );

DROP POLICY IF EXISTS videos_insert_own ON public.videos;
CREATE POLICY videos_insert_own ON public.videos
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND moderation_status = 'approved'
    AND is_featured = false
    AND likes_count = 0
    AND comments_count = 0
    AND shares_count = 0
    AND saves_count = 0
    AND views_count = 0
    AND completion_count = 0
    AND watch_time_total_sec = 0
  );

DROP POLICY IF EXISTS videos_update_own ON public.videos;
CREATE POLICY videos_update_own ON public.videos
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid() OR public.is_owner_super_admin())
  WITH CHECK (user_id = auth.uid() OR public.is_owner_super_admin());

DROP POLICY IF EXISTS videos_delete_own ON public.videos;
CREATE POLICY videos_delete_own ON public.videos
  FOR DELETE TO authenticated
  USING (user_id = auth.uid() OR public.is_owner_super_admin());

GRANT SELECT ON TABLE public.videos TO anon, authenticated;
GRANT INSERT, DELETE ON TABLE public.videos TO authenticated;
-- Restrict direct client UPDATE away from engagement counters & moderation flags
GRANT UPDATE (
  title,
  description,
  category_id,
  category_slug,
  hashtags,
  media_asset_id,
  storage_bucket,
  storage_path,
  thumbnail_bucket,
  thumbnail_path,
  hls_manifest_path,
  quality_variants,
  mime_type,
  file_size,
  original_file_size,
  width,
  height,
  duration_sec,
  trim_start_sec,
  trim_end_sec,
  aspect_ratio,
  processing_status,
  processing_error,
  processing_mode,
  visibility,
  published_at,
  deleted_at,
  updated_at
) ON TABLE public.videos TO authenticated;

-- ---------------------------------------------------------------------------
-- 4. Video Engagement Tables & Counter Triggers
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.video_likes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  video_id uuid NOT NULL REFERENCES public.videos(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (video_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_video_likes_video ON public.video_likes(video_id);
CREATE INDEX IF NOT EXISTS idx_video_likes_user ON public.video_likes(user_id);

ALTER TABLE public.video_likes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS video_likes_select_public ON public.video_likes;
CREATE POLICY video_likes_select_public ON public.video_likes FOR SELECT USING (true);

DROP POLICY IF EXISTS video_likes_insert_own ON public.video_likes;
CREATE POLICY video_likes_insert_own ON public.video_likes
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS video_likes_delete_own ON public.video_likes;
CREATE POLICY video_likes_delete_own ON public.video_likes
  FOR DELETE TO authenticated
  USING (user_id = auth.uid() OR public.is_owner_super_admin());

GRANT SELECT ON TABLE public.video_likes TO anon, authenticated;
GRANT INSERT, DELETE ON TABLE public.video_likes TO authenticated;

CREATE TABLE IF NOT EXISTS public.video_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  video_id uuid NOT NULL REFERENCES public.videos(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  parent_comment_id uuid NULL REFERENCES public.video_comments(id) ON DELETE CASCADE,
  content text NOT NULL CHECK (char_length(trim(content)) BETWEEN 1 AND 2000),
  is_hidden boolean NOT NULL DEFAULT false,
  likes_count integer NOT NULL DEFAULT 0 CHECK (likes_count >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz NULL
);

CREATE INDEX IF NOT EXISTS idx_video_comments_video_created
  ON public.video_comments(video_id, created_at ASC)
  WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_video_comments_parent
  ON public.video_comments(parent_comment_id)
  WHERE parent_comment_id IS NOT NULL;

DROP TRIGGER IF EXISTS trg_video_comments_updated_at ON public.video_comments;
CREATE TRIGGER trg_video_comments_updated_at
  BEFORE UPDATE ON public.video_comments
  FOR EACH ROW EXECUTE FUNCTION public.media_set_updated_at();

ALTER TABLE public.video_comments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS video_comments_select_policy ON public.video_comments;
CREATE POLICY video_comments_select_policy ON public.video_comments
  FOR SELECT USING (
    deleted_at IS NULL
    AND (auth.uid() IS NULL OR NOT public.is_blocked_between(auth.uid(), user_id))
    AND (
      is_hidden = false
      OR user_id = auth.uid()
      OR public.is_owner_super_admin()
      OR EXISTS (SELECT 1 FROM public.videos v WHERE v.id = video_comments.video_id AND v.user_id = auth.uid())
    )
    AND EXISTS (
      SELECT 1 FROM public.videos v
      WHERE v.id = video_comments.video_id
        AND (
          v.user_id = auth.uid()
          OR public.is_owner_super_admin()
          OR (v.deleted_at IS NULL AND v.processing_status = 'READY' AND v.moderation_status = 'approved')
        )
    )
  );

DROP POLICY IF EXISTS video_comments_insert_own ON public.video_comments;
CREATE POLICY video_comments_insert_own ON public.video_comments
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.videos v
      WHERE v.id = video_comments.video_id
        AND v.deleted_at IS NULL
        AND v.processing_status = 'READY'
        AND v.moderation_status = 'approved'
    )
  );

DROP POLICY IF EXISTS video_comments_update_policy ON public.video_comments;
CREATE POLICY video_comments_update_policy ON public.video_comments
  FOR UPDATE TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_owner_super_admin()
    OR EXISTS (SELECT 1 FROM public.videos v WHERE v.id = video_comments.video_id AND v.user_id = auth.uid())
  )
  WITH CHECK (
    user_id = auth.uid()
    OR public.is_owner_super_admin()
    OR EXISTS (SELECT 1 FROM public.videos v WHERE v.id = video_comments.video_id AND v.user_id = auth.uid())
  );

DROP POLICY IF EXISTS video_comments_delete_own ON public.video_comments;
CREATE POLICY video_comments_delete_own ON public.video_comments
  FOR DELETE TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_owner_super_admin()
    OR EXISTS (SELECT 1 FROM public.videos v WHERE v.id = video_comments.video_id AND v.user_id = auth.uid())
  );

GRANT SELECT ON TABLE public.video_comments TO anon, authenticated;
GRANT INSERT, DELETE ON TABLE public.video_comments TO authenticated;
GRANT UPDATE (content, is_hidden, deleted_at, updated_at) ON TABLE public.video_comments TO authenticated;

CREATE TABLE IF NOT EXISTS public.video_comment_likes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  comment_id uuid NOT NULL REFERENCES public.video_comments(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (comment_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_video_comment_likes_comment ON public.video_comment_likes(comment_id);
CREATE INDEX IF NOT EXISTS idx_video_comment_likes_user ON public.video_comment_likes(user_id);

ALTER TABLE public.video_comment_likes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS video_comment_likes_select_public ON public.video_comment_likes;
CREATE POLICY video_comment_likes_select_public ON public.video_comment_likes FOR SELECT USING (true);

DROP POLICY IF EXISTS video_comment_likes_insert_own ON public.video_comment_likes;
CREATE POLICY video_comment_likes_insert_own ON public.video_comment_likes
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS video_comment_likes_delete_own ON public.video_comment_likes;
CREATE POLICY video_comment_likes_delete_own ON public.video_comment_likes
  FOR DELETE TO authenticated
  USING (user_id = auth.uid() OR public.is_owner_super_admin());

GRANT SELECT ON TABLE public.video_comment_likes TO anon, authenticated;
GRANT INSERT, DELETE ON TABLE public.video_comment_likes TO authenticated;

CREATE TABLE IF NOT EXISTS public.video_views (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  video_id uuid NOT NULL REFERENCES public.videos(id) ON DELETE CASCADE,
  viewer_id uuid NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  session_key text NOT NULL CHECK (char_length(trim(session_key)) BETWEEN 1 AND 128),
  watch_duration_sec numeric NOT NULL DEFAULT 0 CHECK (watch_duration_sec >= 0),
  completed boolean NOT NULL DEFAULT false,
  qualified boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_video_views_dedup ON public.video_views(video_id, session_key, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_video_views_viewer ON public.video_views(video_id, viewer_id, created_at DESC)
  WHERE viewer_id IS NOT NULL;

ALTER TABLE public.video_views ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS video_views_select_policy ON public.video_views;
CREATE POLICY video_views_select_policy ON public.video_views
  FOR SELECT TO authenticated
  USING (
    viewer_id = auth.uid()
    OR public.is_owner_super_admin()
    OR EXISTS (SELECT 1 FROM public.videos v WHERE v.id = video_views.video_id AND v.user_id = auth.uid())
  );

-- Views are recorded exclusively through SECURITY DEFINER record_video_view RPC
GRANT SELECT ON TABLE public.video_views TO authenticated;

CREATE TABLE IF NOT EXISTS public.saved_videos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  video_id uuid NOT NULL REFERENCES public.videos(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (video_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_saved_videos_user ON public.saved_videos(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_saved_videos_video ON public.saved_videos(video_id);

ALTER TABLE public.saved_videos ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS saved_videos_select_own ON public.saved_videos;
CREATE POLICY saved_videos_select_own ON public.saved_videos
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS saved_videos_insert_own ON public.saved_videos;
CREATE POLICY saved_videos_insert_own ON public.saved_videos
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS saved_videos_delete_own ON public.saved_videos;
CREATE POLICY saved_videos_delete_own ON public.saved_videos
  FOR DELETE TO authenticated
  USING (user_id = auth.uid());

GRANT SELECT, INSERT, DELETE ON TABLE public.saved_videos TO authenticated;

CREATE TABLE IF NOT EXISTS public.video_shares (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  video_id uuid NOT NULL REFERENCES public.videos(id) ON DELETE CASCADE,
  user_id uuid NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  channel text NOT NULL DEFAULT 'link'
    CHECK (channel IN ('link', 'copy', 'dm', 'whatsapp', 'twitter', 'native', 'other')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_video_shares_video ON public.video_shares(video_id, created_at DESC);

ALTER TABLE public.video_shares ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS video_shares_select_policy ON public.video_shares;
CREATE POLICY video_shares_select_policy ON public.video_shares
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_owner_super_admin()
    OR EXISTS (SELECT 1 FROM public.videos v WHERE v.id = video_shares.video_id AND v.user_id = auth.uid())
  );

-- Shares are recorded exclusively through SECURITY DEFINER record_video_share RPC
GRANT SELECT ON TABLE public.video_shares TO authenticated;

CREATE TABLE IF NOT EXISTS public.media_processing_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  media_asset_id uuid NULL REFERENCES public.media_assets(id) ON DELETE CASCADE,
  video_id uuid NULL REFERENCES public.videos(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  job_type text NOT NULL,
  status text NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'processing', 'completed', 'failed', 'cancelled')),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  max_attempts integer NOT NULL DEFAULT 3 CHECK (max_attempts BETWEEN 1 AND 10),
  error_message text NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_media_jobs_status ON public.media_processing_jobs(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_media_jobs_video ON public.media_processing_jobs(video_id) WHERE video_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_media_jobs_user ON public.media_processing_jobs(user_id, created_at DESC);

DROP TRIGGER IF EXISTS trg_media_processing_jobs_updated_at ON public.media_processing_jobs;
CREATE TRIGGER trg_media_processing_jobs_updated_at
  BEFORE UPDATE ON public.media_processing_jobs
  FOR EACH ROW EXECUTE FUNCTION public.media_set_updated_at();

ALTER TABLE public.media_processing_jobs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS media_jobs_select_own_or_owner ON public.media_processing_jobs;
CREATE POLICY media_jobs_select_own_or_owner ON public.media_processing_jobs
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_owner_super_admin());

DROP POLICY IF EXISTS media_jobs_insert_own ON public.media_processing_jobs;
CREATE POLICY media_jobs_insert_own ON public.media_processing_jobs
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS media_jobs_update_own_or_owner ON public.media_processing_jobs;
CREATE POLICY media_jobs_update_own_or_owner ON public.media_processing_jobs
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid() OR public.is_owner_super_admin())
  WITH CHECK (user_id = auth.uid() OR public.is_owner_super_admin());

DROP POLICY IF EXISTS media_jobs_delete_owner ON public.media_processing_jobs;
CREATE POLICY media_jobs_delete_owner ON public.media_processing_jobs
  FOR DELETE TO authenticated
  USING (public.is_owner_super_admin());

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.media_processing_jobs TO authenticated;

-- ---------------------------------------------------------------------------
-- 5. Counter Sync Triggers (SECURITY DEFINER, SET search_path = public)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.sync_video_likes_count()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE public.videos SET likes_count = likes_count + 1 WHERE id = NEW.video_id;
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE public.videos SET likes_count = GREATEST(0, likes_count - 1) WHERE id = OLD.video_id;
    RETURN OLD;
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_video_likes_count ON public.video_likes;
CREATE TRIGGER trg_video_likes_count
  AFTER INSERT OR DELETE ON public.video_likes
  FOR EACH ROW EXECUTE FUNCTION public.sync_video_likes_count();

CREATE OR REPLACE FUNCTION public.sync_video_comments_count()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.deleted_at IS NULL THEN
      UPDATE public.videos SET comments_count = comments_count + 1 WHERE id = NEW.video_id;
    END IF;
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    IF OLD.deleted_at IS NULL THEN
      UPDATE public.videos SET comments_count = GREATEST(0, comments_count - 1) WHERE id = OLD.video_id;
    END IF;
    RETURN OLD;
  ELSIF TG_OP = 'UPDATE' THEN
    IF OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL THEN
      UPDATE public.videos SET comments_count = GREATEST(0, comments_count - 1) WHERE id = NEW.video_id;
    ELSIF OLD.deleted_at IS NOT NULL AND NEW.deleted_at IS NULL THEN
      UPDATE public.videos SET comments_count = comments_count + 1 WHERE id = NEW.video_id;
    END IF;
    RETURN NEW;
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_video_comments_count ON public.video_comments;
CREATE TRIGGER trg_video_comments_count
  AFTER INSERT OR UPDATE OF deleted_at OR DELETE ON public.video_comments
  FOR EACH ROW EXECUTE FUNCTION public.sync_video_comments_count();

CREATE OR REPLACE FUNCTION public.sync_video_comment_likes_count()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE public.video_comments SET likes_count = likes_count + 1 WHERE id = NEW.comment_id;
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE public.video_comments SET likes_count = GREATEST(0, likes_count - 1) WHERE id = OLD.comment_id;
    RETURN OLD;
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_video_comment_likes_count ON public.video_comment_likes;
CREATE TRIGGER trg_video_comment_likes_count
  AFTER INSERT OR DELETE ON public.video_comment_likes
  FOR EACH ROW EXECUTE FUNCTION public.sync_video_comment_likes_count();

CREATE OR REPLACE FUNCTION public.sync_saved_videos_count()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE public.videos SET saves_count = saves_count + 1 WHERE id = NEW.video_id;
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE public.videos SET saves_count = GREATEST(0, saves_count - 1) WHERE id = OLD.video_id;
    RETURN OLD;
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_saved_videos_count ON public.saved_videos;
CREATE TRIGGER trg_saved_videos_count
  AFTER INSERT OR DELETE ON public.saved_videos
  FOR EACH ROW EXECUTE FUNCTION public.sync_saved_videos_count();

CREATE OR REPLACE FUNCTION public.sync_video_shares_count()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE public.videos SET shares_count = shares_count + 1 WHERE id = NEW.video_id;
    RETURN NEW;
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_video_shares_count ON public.video_shares;
CREATE TRIGGER trg_video_shares_count
  AFTER INSERT ON public.video_shares
  FOR EACH ROW EXECUTE FUNCTION public.sync_video_shares_count();

-- ---------------------------------------------------------------------------
-- 6. Notifications & Reports Extensions + Safe Notification Triggers
-- ---------------------------------------------------------------------------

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
  'reputation_update',
  'video_liked',
  'video_comment',
  'video_reply',
  'video_shared',
  'video_ready',
  'video_failed'
));

-- Dynamically expand public.reports target_type CHECK constraint to allow video & video_comment
DO $$
DECLARE
  v_conname text;
BEGIN
  FOR v_conname IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    WHERE n.nspname = 'public'
      AND t.relname = 'reports'
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) ILIKE '%target_type%'
  LOOP
    EXECUTE format('ALTER TABLE public.reports DROP CONSTRAINT IF EXISTS %I', v_conname);
  END LOOP;

  ALTER TABLE public.reports
    ADD CONSTRAINT reports_target_type_check
    CHECK (target_type IN ('problem', 'solution', 'comment', 'community', 'profile', 'video', 'video_comment'));
END;
$$;

CREATE OR REPLACE FUNCTION public.notify_on_video_like()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_owner uuid;
  v_title text;
  v_actor_name text;
BEGIN
  SELECT v.user_id, v.title INTO v_owner, v_title
  FROM public.videos v WHERE v.id = NEW.video_id;

  SELECT p.display_name INTO v_actor_name
  FROM public.profiles p WHERE p.id = NEW.user_id;

  PERFORM public.create_notification_safe(
    v_owner,
    NEW.user_id,
    'video_liked',
    'video',
    NEW.video_id,
    COALESCE(v_actor_name, 'Someone') || ' liked your video',
    left(COALESCE(v_title, 'Untitled video'), 120),
    'likes',
    false
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_video_like ON public.video_likes;
CREATE TRIGGER trg_notify_video_like
  AFTER INSERT ON public.video_likes
  FOR EACH ROW EXECUTE FUNCTION public.notify_on_video_like();

CREATE OR REPLACE FUNCTION public.notify_on_video_comment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_owner uuid;
  v_title text;
  v_parent_owner uuid;
  v_actor_name text;
BEGIN
  SELECT v.user_id, v.title INTO v_owner, v_title
  FROM public.videos v WHERE v.id = NEW.video_id;

  SELECT p.display_name INTO v_actor_name
  FROM public.profiles p WHERE p.id = NEW.user_id;

  IF NEW.parent_comment_id IS NOT NULL THEN
    SELECT c.user_id INTO v_parent_owner
    FROM public.video_comments c WHERE c.id = NEW.parent_comment_id;

    PERFORM public.create_notification_safe(
      v_parent_owner,
      NEW.user_id,
      'video_reply',
      'video',
      NEW.video_id,
      COALESCE(v_actor_name, 'Someone') || ' replied to your comment',
      left(NEW.content, 160),
      'comments',
      false
    );
  ELSE
    PERFORM public.create_notification_safe(
      v_owner,
      NEW.user_id,
      'video_comment',
      'video',
      NEW.video_id,
      COALESCE(v_actor_name, 'Someone') || ' commented on ' || left(COALESCE(v_title, 'your video'), 80),
      left(NEW.content, 160),
      'comments',
      false
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_video_comment ON public.video_comments;
CREATE TRIGGER trg_notify_video_comment
  AFTER INSERT ON public.video_comments
  FOR EACH ROW EXECUTE FUNCTION public.notify_on_video_comment();

CREATE OR REPLACE FUNCTION public.notify_on_video_share()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_owner uuid;
  v_title text;
  v_actor_name text;
BEGIN
  IF NEW.user_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT v.user_id, v.title INTO v_owner, v_title
  FROM public.videos v WHERE v.id = NEW.video_id;

  SELECT p.display_name INTO v_actor_name
  FROM public.profiles p WHERE p.id = NEW.user_id;

  PERFORM public.create_notification_safe(
    v_owner,
    NEW.user_id,
    'video_shared',
    'video',
    NEW.video_id,
    COALESCE(v_actor_name, 'Someone') || ' shared your video',
    left(COALESCE(v_title, 'Untitled video'), 120),
    'likes',
    false
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_video_share ON public.video_shares;
CREATE TRIGGER trg_notify_video_share
  AFTER INSERT ON public.video_shares
  FOR EACH ROW EXECUTE FUNCTION public.notify_on_video_share();

-- ---------------------------------------------------------------------------
-- 7. RPCs (SECURITY DEFINER, SET search_path = public)
-- ---------------------------------------------------------------------------

-- Internal helper to compute unified feed row JSON
CREATE OR REPLACE FUNCTION public.video_to_feed_json(v public.videos, p_viewer_id uuid, p_score numeric DEFAULT 0)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'id', v.id,
    'user_id', v.user_id,
    'kind', v.kind,
    'title', v.title,
    'description', v.description,
    'category_id', v.category_id,
    'category_slug', v.category_slug,
    'hashtags', COALESCE(v.hashtags, '{}'::text[]),
    'media_asset_id', v.media_asset_id,
    'storage_bucket', v.storage_bucket,
    'storage_path', v.storage_path,
    'thumbnail_bucket', v.thumbnail_bucket,
    'thumbnail_path', v.thumbnail_path,
    'hls_manifest_path', v.hls_manifest_path,
    'quality_variants', COALESCE(v.quality_variants, '[]'::jsonb),
    'mime_type', v.mime_type,
    'file_size', v.file_size,
    'original_file_size', v.original_file_size,
    'width', v.width,
    'height', v.height,
    'duration_sec', v.duration_sec,
    'trim_start_sec', v.trim_start_sec,
    'trim_end_sec', v.trim_end_sec,
    'aspect_ratio', v.aspect_ratio,
    'processing_status', v.processing_status,
    'processing_error', v.processing_error,
    'processing_mode', v.processing_mode,
    'visibility', v.visibility,
    'moderation_status', v.moderation_status,
    'likes_count', v.likes_count,
    'comments_count', v.comments_count,
    'shares_count', v.shares_count,
    'saves_count', v.saves_count,
    'views_count', v.views_count,
    'watch_time_total_sec', v.watch_time_total_sec,
    'completion_count', v.completion_count,
    'is_featured', v.is_featured,
    'created_at', v.created_at,
    'updated_at', v.updated_at,
    'published_at', v.published_at,
    'author_username', pr.username,
    'author_display_name', pr.display_name,
    'author_avatar_url', pr.avatar_url,
    'author_is_verified', COALESCE(pr.is_verified, false),
    'is_following', CASE WHEN p_viewer_id IS NULL THEN false ELSE EXISTS (
      SELECT 1 FROM public.user_follows uf WHERE uf.follower_id = p_viewer_id AND uf.following_id = v.user_id
    ) END,
    'liked_by_me', CASE WHEN p_viewer_id IS NULL THEN false ELSE EXISTS (
      SELECT 1 FROM public.video_likes vl WHERE vl.video_id = v.id AND vl.user_id = p_viewer_id
    ) END,
    'saved_by_me', CASE WHEN p_viewer_id IS NULL THEN false ELSE EXISTS (
      SELECT 1 FROM public.saved_videos sv WHERE sv.video_id = v.id AND sv.user_id = p_viewer_id
    ) END,
    'score', round(p_score, 3)
  )
  FROM public.profiles pr
  WHERE pr.id = v.user_id;
$$;

CREATE OR REPLACE FUNCTION public.get_reels_feed(
  p_category text DEFAULT NULL,
  p_mode text DEFAULT 'for_you',
  p_limit integer DEFAULT 10,
  p_offset integer DEFAULT 0,
  p_exclude_ids uuid[] DEFAULT ARRAY[]::uuid[]
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_limit integer := LEAST(GREATEST(COALESCE(p_limit, 10), 1), 40);
  v_offset integer := GREATEST(COALESCE(p_offset, 0), 0);
  v_mode text := lower(COALESCE(NULLIF(trim(p_mode), ''), 'for_you'));
  v_category text := NULLIF(lower(trim(COALESCE(p_category, ''))), '');
  v_result jsonb;
BEGIN
  WITH scored AS (
    SELECT
      v,
      (
        CASE
          WHEN v_uid IS NOT NULL AND v.category_id IS NOT NULL AND EXISTS (
            SELECT 1 FROM public.user_interests ui WHERE ui.user_id = v_uid AND ui.category_id = v.category_id
          ) THEN 35.0
          ELSE 0.0
        END
        + CASE
          WHEN v_uid IS NOT NULL AND EXISTS (
            SELECT 1 FROM public.user_follows uf WHERE uf.follower_id = v_uid AND uf.following_id = v.user_id
          ) THEN 28.0
          ELSE 0.0
        END
        + CASE WHEN v.is_featured THEN 18.0 ELSE 0.0 END
        + ((v.completion_count::numeric / GREATEST(v.views_count, 1)::numeric) * 25.0)
        + (LEAST(1.5, (v.watch_time_total_sec / GREATEST(v.views_count, 1)::numeric) / GREATEST(v.duration_sec, 1)::numeric) * 15.0)
        + (LN(1.0 + v.likes_count * 2.0 + v.comments_count * 3.0 + v.shares_count * 4.0 + v.saves_count * 3.0 + v.views_count * 0.2) * 10.0)
        + (30.0 / POWER(GREATEST(EXTRACT(EPOCH FROM (now() - COALESCE(v.published_at, v.created_at))) / 3600.0, 0) + 2.0, 0.8))
      )::numeric AS rank_score,
      (
        (LN(1.0 + v.likes_count * 2.5 + v.comments_count * 3.5 + v.shares_count * 4.5 + v.saves_count * 3.0 + v.views_count * 0.35) * 14.0)
        + ((v.completion_count::numeric / GREATEST(v.views_count, 1)::numeric) * 20.0)
        + (24.0 / POWER(GREATEST(EXTRACT(EPOCH FROM (now() - COALESCE(v.published_at, v.created_at))) / 3600.0, 0) + 1.5, 0.9))
      )::numeric AS trending_score,
      EXTRACT(EPOCH FROM COALESCE(v.published_at, v.created_at)) AS sort_ts
    FROM public.videos v
    WHERE v.kind = 'reel'
      AND v.processing_status = 'READY'
      AND v.moderation_status = 'approved'
      AND v.deleted_at IS NULL
      AND (v_uid IS NULL OR NOT public.is_blocked_between(v_uid, v.user_id))
      AND (
        v.visibility = 'public'
        OR v.user_id = v_uid
        OR (
          v.visibility = 'followers'
          AND v_uid IS NOT NULL
          AND EXISTS (SELECT 1 FROM public.user_follows uf WHERE uf.follower_id = v_uid AND uf.following_id = v.user_id)
        )
      )
      AND (v_category IS NULL OR v_category = 'all' OR lower(COALESCE(v.category_slug, '')) = v_category)
      AND (
        v_mode <> 'following'
        OR (
          v_uid IS NOT NULL
          AND EXISTS (SELECT 1 FROM public.user_follows uf WHERE uf.follower_id = v_uid AND uf.following_id = v.user_id)
        )
      )
      AND (
        p_exclude_ids IS NULL
        OR array_length(p_exclude_ids, 1) IS NULL
        OR NOT (v.id = ANY(p_exclude_ids))
      )
  ),
  ranked AS (
    SELECT s.v, s.rank_score, s.trending_score
    FROM scored s
    ORDER BY
      CASE WHEN v_mode = 'latest' THEN s.sort_ts END DESC NULLS LAST,
      CASE WHEN v_mode = 'trending' THEN s.trending_score END DESC NULLS LAST,
      CASE WHEN v_mode NOT IN ('latest', 'trending') THEN s.rank_score END DESC NULLS LAST,
      s.sort_ts DESC
    LIMIT v_limit
    OFFSET v_offset
  )
  SELECT COALESCE(jsonb_agg(public.video_to_feed_json(r.v, v_uid, CASE WHEN v_mode = 'trending' THEN r.trending_score ELSE r.rank_score END)), '[]'::jsonb)
  INTO v_result
  FROM ranked r;

  RETURN v_result;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_videos_feed(
  p_kind text DEFAULT NULL,
  p_category text DEFAULT NULL,
  p_mode text DEFAULT 'for_you',
  p_limit integer DEFAULT 18,
  p_offset integer DEFAULT 0
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_limit integer := LEAST(GREATEST(COALESCE(p_limit, 18), 1), 60);
  v_offset integer := GREATEST(COALESCE(p_offset, 0), 0);
  v_kind text := NULLIF(lower(trim(COALESCE(p_kind, ''))), '');
  v_mode text := lower(COALESCE(NULLIF(trim(p_mode), ''), 'for_you'));
  v_category text := NULLIF(lower(trim(COALESCE(p_category, ''))), '');
  v_result jsonb;
BEGIN
  WITH scored AS (
    SELECT
      v,
      (
        CASE
          WHEN v_uid IS NOT NULL AND v.category_id IS NOT NULL AND EXISTS (
            SELECT 1 FROM public.user_interests ui WHERE ui.user_id = v_uid AND ui.category_id = v.category_id
          ) THEN 32.0
          ELSE 0.0
        END
        + CASE
          WHEN v_uid IS NOT NULL AND EXISTS (
            SELECT 1 FROM public.user_follows uf WHERE uf.follower_id = v_uid AND uf.following_id = v.user_id
          ) THEN 26.0
          ELSE 0.0
        END
        + CASE WHEN v.is_featured THEN 16.0 ELSE 0.0 END
        + ((v.completion_count::numeric / GREATEST(v.views_count, 1)::numeric) * 20.0)
        + (LN(1.0 + v.likes_count * 2.0 + v.comments_count * 3.0 + v.shares_count * 4.0 + v.saves_count * 3.0 + v.views_count * 0.25) * 10.0)
        + (26.0 / POWER(GREATEST(EXTRACT(EPOCH FROM (now() - COALESCE(v.published_at, v.created_at))) / 3600.0, 0) + 2.0, 0.8))
      )::numeric AS rank_score,
      (
        (LN(1.0 + v.likes_count * 2.5 + v.comments_count * 3.5 + v.shares_count * 4.5 + v.saves_count * 3.0 + v.views_count * 0.35) * 14.0)
        + (24.0 / POWER(GREATEST(EXTRACT(EPOCH FROM (now() - COALESCE(v.published_at, v.created_at))) / 3600.0, 0) + 1.5, 0.9))
      )::numeric AS trending_score,
      EXTRACT(EPOCH FROM COALESCE(v.published_at, v.created_at)) AS sort_ts
    FROM public.videos v
    WHERE (v_kind IS NULL OR v_kind = 'all' OR v.kind = v_kind)
      AND v.processing_status = 'READY'
      AND v.moderation_status = 'approved'
      AND v.deleted_at IS NULL
      AND (v_uid IS NULL OR NOT public.is_blocked_between(v_uid, v.user_id))
      AND (
        v.visibility = 'public'
        OR v.user_id = v_uid
        OR (
          v.visibility = 'followers'
          AND v_uid IS NOT NULL
          AND EXISTS (SELECT 1 FROM public.user_follows uf WHERE uf.follower_id = v_uid AND uf.following_id = v.user_id)
        )
      )
      AND (v_category IS NULL OR v_category = 'all' OR lower(COALESCE(v.category_slug, '')) = v_category)
      AND (
        v_mode <> 'following'
        OR (
          v_uid IS NOT NULL
          AND EXISTS (SELECT 1 FROM public.user_follows uf WHERE uf.follower_id = v_uid AND uf.following_id = v.user_id)
        )
      )
  ),
  ranked AS (
    SELECT s.v, s.rank_score, s.trending_score
    FROM scored s
    ORDER BY
      CASE WHEN v_mode = 'latest' THEN s.sort_ts END DESC NULLS LAST,
      CASE WHEN v_mode = 'trending' THEN s.trending_score END DESC NULLS LAST,
      CASE WHEN v_mode NOT IN ('latest', 'trending') THEN s.rank_score END DESC NULLS LAST,
      s.sort_ts DESC
    LIMIT v_limit
    OFFSET v_offset
  )
  SELECT COALESCE(jsonb_agg(public.video_to_feed_json(r.v, v_uid, CASE WHEN v_mode = 'trending' THEN r.trending_score ELSE r.rank_score END)), '[]'::jsonb)
  INTO v_result
  FROM ranked r;

  RETURN v_result;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_video_by_id(p_video_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_row public.videos;
BEGIN
  SELECT * INTO v_row
  FROM public.videos v
  WHERE v.id = p_video_id
    AND (
      v.user_id = v_uid
      OR public.is_owner_super_admin()
      OR (
        v.deleted_at IS NULL
        AND v.processing_status = 'READY'
        AND v.moderation_status = 'approved'
        AND (v_uid IS NULL OR NOT public.is_blocked_between(v_uid, v.user_id))
        AND (
          v.visibility IN ('public', 'unlisted')
          OR (
            v.visibility = 'followers'
            AND v_uid IS NOT NULL
            AND EXISTS (SELECT 1 FROM public.user_follows uf WHERE uf.follower_id = v_uid AND uf.following_id = v.user_id)
          )
        )
      )
    );

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  RETURN public.video_to_feed_json(v_row, v_uid, 0);
END;
$$;

CREATE OR REPLACE FUNCTION public.get_user_videos(
  p_user_id uuid,
  p_kind text DEFAULT NULL,
  p_limit integer DEFAULT 24
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_limit integer := LEAST(GREATEST(COALESCE(p_limit, 24), 1), 60);
  v_kind text := NULLIF(lower(trim(COALESCE(p_kind, ''))), '');
  v_is_self_or_admin boolean := (v_uid IS NOT NULL AND v_uid = p_user_id) OR public.is_owner_super_admin();
  v_result jsonb;
BEGIN
  IF NOT v_is_self_or_admin AND v_uid IS NOT NULL AND public.is_blocked_between(v_uid, p_user_id) THEN
    RETURN '[]'::jsonb;
  END IF;

  WITH rows AS (
    SELECT v
    FROM public.videos v
    WHERE v.user_id = p_user_id
      AND v.deleted_at IS NULL
      AND (v_kind IS NULL OR v_kind = 'all' OR v.kind = v_kind)
      AND (
        v_is_self_or_admin
        OR (
          v.processing_status = 'READY'
          AND v.moderation_status = 'approved'
          AND (
            v.visibility = 'public'
            OR (
              v.visibility = 'followers'
              AND v_uid IS NOT NULL
              AND EXISTS (SELECT 1 FROM public.user_follows uf WHERE uf.follower_id = v_uid AND uf.following_id = v.user_id)
            )
          )
        )
      )
    ORDER BY COALESCE(v.published_at, v.created_at) DESC
    LIMIT v_limit
  )
  SELECT COALESCE(jsonb_agg(public.video_to_feed_json(r.v, v_uid, 0)), '[]'::jsonb)
  INTO v_result
  FROM rows r;

  RETURN v_result;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_user_video_stats(p_user_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'total_videos', COALESCE(COUNT(*) FILTER (WHERE kind = 'video'), 0),
    'total_reels', COALESCE(COUNT(*) FILTER (WHERE kind = 'reel'), 0),
    'total_views', COALESCE(SUM(views_count), 0)
  )
  FROM public.videos
  WHERE user_id = p_user_id
    AND deleted_at IS NULL
    AND processing_status = 'READY'
    AND moderation_status = 'approved';
$$;

CREATE OR REPLACE FUNCTION public.toggle_video_like(p_video_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_liked boolean;
  v_count integer;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF EXISTS (SELECT 1 FROM public.video_likes WHERE video_id = p_video_id AND user_id = v_uid) THEN
    DELETE FROM public.video_likes WHERE video_id = p_video_id AND user_id = v_uid;
    v_liked := false;
  ELSE
    INSERT INTO public.video_likes (video_id, user_id)
    VALUES (p_video_id, v_uid)
    ON CONFLICT (video_id, user_id) DO NOTHING;
    v_liked := true;
  END IF;

  SELECT likes_count INTO v_count FROM public.videos WHERE id = p_video_id;
  RETURN jsonb_build_object('liked', v_liked, 'likes_count', COALESCE(v_count, 0));
END;
$$;

CREATE OR REPLACE FUNCTION public.toggle_save_video(p_video_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_saved boolean;
  v_count integer;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF EXISTS (SELECT 1 FROM public.saved_videos WHERE video_id = p_video_id AND user_id = v_uid) THEN
    DELETE FROM public.saved_videos WHERE video_id = p_video_id AND user_id = v_uid;
    v_saved := false;
  ELSE
    INSERT INTO public.saved_videos (video_id, user_id)
    VALUES (p_video_id, v_uid)
    ON CONFLICT (video_id, user_id) DO NOTHING;
    v_saved := true;
  END IF;

  SELECT saves_count INTO v_count FROM public.videos WHERE id = p_video_id;
  RETURN jsonb_build_object('saved', v_saved, 'saves_count', COALESCE(v_count, 0));
END;
$$;

CREATE OR REPLACE FUNCTION public.toggle_video_comment_like(p_comment_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_liked boolean;
  v_count integer;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF EXISTS (SELECT 1 FROM public.video_comment_likes WHERE comment_id = p_comment_id AND user_id = v_uid) THEN
    DELETE FROM public.video_comment_likes WHERE comment_id = p_comment_id AND user_id = v_uid;
    v_liked := false;
  ELSE
    INSERT INTO public.video_comment_likes (comment_id, user_id)
    VALUES (p_comment_id, v_uid)
    ON CONFLICT (comment_id, user_id) DO NOTHING;
    v_liked := true;
  END IF;

  SELECT likes_count INTO v_count FROM public.video_comments WHERE id = p_comment_id;
  RETURN jsonb_build_object('liked', v_liked, 'likes_count', COALESCE(v_count, 0));
END;
$$;

CREATE OR REPLACE FUNCTION public.record_video_view(
  p_video_id uuid,
  p_session_key text,
  p_watch_sec numeric,
  p_completed boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_key text := left(trim(COALESCE(p_session_key, '')), 128);
  v_watch numeric := LEAST(GREATEST(COALESCE(p_watch_sec, 0), 0), 86400);
  v_completed boolean := COALESCE(p_completed, false);
  v_qualified boolean := (v_watch >= 3 OR v_completed);
  v_existing public.video_views;
  v_views_count integer;
  v_dedup boolean := false;
BEGIN
  IF v_key = '' THEN
    RETURN jsonb_build_object('recorded', false, 'qualified', false, 'views_count', 0, 'deduplicated', false);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.videos
    WHERE id = p_video_id
      AND deleted_at IS NULL
      AND processing_status = 'READY'
      AND moderation_status = 'approved'
  ) THEN
    RETURN jsonb_build_object('recorded', false, 'qualified', false, 'views_count', 0, 'deduplicated', false);
  END IF;

  SELECT * INTO v_existing
  FROM public.video_views vv
  WHERE vv.video_id = p_video_id
    AND vv.created_at >= now() - interval '6 hours'
    AND (
      (v_uid IS NOT NULL AND vv.viewer_id = v_uid)
      OR vv.session_key = v_key
    )
  ORDER BY vv.created_at DESC
  LIMIT 1;

  IF FOUND THEN
    v_dedup := true;
    UPDATE public.video_views
    SET watch_duration_sec = GREATEST(watch_duration_sec, v_watch),
        completed = (completed OR v_completed),
        qualified = (qualified OR v_qualified)
    WHERE id = v_existing.id;

    UPDATE public.videos
    SET watch_time_total_sec = watch_time_total_sec + GREATEST(0, v_watch - v_existing.watch_duration_sec),
        completion_count = completion_count + CASE WHEN NOT v_existing.completed AND v_completed THEN 1 ELSE 0 END,
        views_count = views_count + CASE WHEN NOT v_existing.qualified AND v_qualified THEN 1 ELSE 0 END
    WHERE id = p_video_id
    RETURNING views_count INTO v_views_count;

    RETURN jsonb_build_object(
      'recorded', true,
      'qualified', (v_existing.qualified OR v_qualified),
      'views_count', COALESCE(v_views_count, 0),
      'deduplicated', v_dedup
    );
  END IF;

  INSERT INTO public.video_views (video_id, viewer_id, session_key, watch_duration_sec, completed, qualified)
  VALUES (p_video_id, v_uid, v_key, v_watch, v_completed, v_qualified);

  UPDATE public.videos
  SET watch_time_total_sec = watch_time_total_sec + v_watch,
      completion_count = completion_count + CASE WHEN v_completed THEN 1 ELSE 0 END,
      views_count = views_count + CASE WHEN v_qualified THEN 1 ELSE 0 END
  WHERE id = p_video_id
  RETURNING views_count INTO v_views_count;

  RETURN jsonb_build_object(
    'recorded', true,
    'qualified', v_qualified,
    'views_count', COALESCE(v_views_count, 0),
    'deduplicated', false
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.record_video_share(
  p_video_id uuid,
  p_channel text DEFAULT 'link'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_channel text := lower(trim(COALESCE(p_channel, 'link')));
  v_count integer;
BEGIN
  IF v_channel NOT IN ('link', 'copy', 'dm', 'whatsapp', 'twitter', 'native', 'other') THEN
    v_channel := 'other';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.videos
    WHERE id = p_video_id AND deleted_at IS NULL AND processing_status = 'READY'
  ) THEN
    RETURN jsonb_build_object('shared', false, 'shares_count', 0);
  END IF;

  INSERT INTO public.video_shares (video_id, user_id, channel)
  VALUES (p_video_id, v_uid, v_channel);

  SELECT shares_count INTO v_count FROM public.videos WHERE id = p_video_id;
  RETURN jsonb_build_object('shared', true, 'shares_count', COALESCE(v_count, 0));
END;
$$;

CREATE OR REPLACE FUNCTION public.delete_video_with_media(p_video_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_is_admin boolean := public.is_owner_super_admin();
  v_video public.videos;
  v_paths jsonb := '[]'::jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_video FROM public.videos WHERE id = p_video_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('deleted', false, 'paths', '[]'::jsonb);
  END IF;

  IF v_video.user_id <> v_uid AND NOT v_is_admin THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;

  SELECT COALESCE(jsonb_agg(DISTINCT item), '[]'::jsonb)
  INTO v_paths
  FROM (
    SELECT jsonb_build_object('bucket', v_video.storage_bucket, 'path', v_video.storage_path) AS item
    WHERE NULLIF(v_video.storage_path, '') IS NOT NULL
    UNION ALL
    SELECT jsonb_build_object('bucket', v_video.thumbnail_bucket, 'path', v_video.thumbnail_path) AS item
    WHERE NULLIF(v_video.thumbnail_path, '') IS NOT NULL
    UNION ALL
    SELECT jsonb_build_object('bucket', ma.bucket_name, 'path', ma.storage_path) AS item
    FROM public.media_assets ma
    WHERE ma.video_id = p_video_id AND NULLIF(ma.storage_path, '') IS NOT NULL
    UNION ALL
    SELECT jsonb_build_object(
      'bucket',
      CASE WHEN ma.media_type IN ('video', 'reel') THEN 'video-thumbnails' ELSE 'image-thumbnails' END,
      'path',
      ma.thumbnail_path
    ) AS item
    FROM public.media_assets ma
    WHERE ma.video_id = p_video_id AND NULLIF(ma.thumbnail_path, '') IS NOT NULL
    UNION ALL
    SELECT jsonb_build_object('bucket', ma.bucket_name, 'path', ma.preview_path) AS item
    FROM public.media_assets ma
    WHERE ma.video_id = p_video_id AND NULLIF(ma.preview_path, '') IS NOT NULL
  ) collected;

  IF v_video.user_id <> v_uid AND v_is_admin THEN
    INSERT INTO public.moderation_logs (actor_id, action, target_type, target_id, reason)
    VALUES (v_uid, 'delete_video', 'video', p_video_id, 'Deleted by owner super admin');
  END IF;

  DELETE FROM public.media_processing_jobs WHERE video_id = p_video_id;
  DELETE FROM public.media_assets WHERE video_id = p_video_id;
  DELETE FROM public.videos WHERE id = p_video_id;

  RETURN jsonb_build_object('deleted', true, 'paths', v_paths);
END;
$$;

CREATE OR REPLACE FUNCTION public.search_videos(
  p_query text,
  p_kind text DEFAULT NULL,
  p_limit integer DEFAULT 20
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_q text := trim(COALESCE(p_query, ''));
  v_like text := '%' || replace(replace(v_q, '%', '\%'), '_', '\_') || '%';
  v_kind text := NULLIF(lower(trim(COALESCE(p_kind, ''))), '');
  v_limit integer := LEAST(GREATEST(COALESCE(p_limit, 20), 1), 50);
  v_result jsonb;
BEGIN
  IF v_q = '' THEN
    RETURN '[]'::jsonb;
  END IF;

  WITH matches AS (
    SELECT v
    FROM public.videos v
    JOIN public.profiles pr ON pr.id = v.user_id
    WHERE v.deleted_at IS NULL
      AND v.processing_status = 'READY'
      AND v.moderation_status = 'approved'
      AND v.visibility = 'public'
      AND (v_kind IS NULL OR v_kind = 'all' OR v.kind = v_kind)
      AND (v_uid IS NULL OR NOT public.is_blocked_between(v_uid, v.user_id))
      AND (
        v.title ILIKE v_like ESCAPE '\'
        OR v.description ILIKE v_like ESCAPE '\'
        OR COALESCE(v.category_slug, '') ILIKE v_like ESCAPE '\'
        OR pr.username ILIKE v_like ESCAPE '\'
        OR pr.display_name ILIKE v_like ESCAPE '\'
        OR EXISTS (SELECT 1 FROM unnest(v.hashtags) h WHERE h ILIKE v_like ESCAPE '\')
      )
    ORDER BY (v.views_count + v.likes_count * 5 + v.comments_count * 6) DESC,
             COALESCE(v.published_at, v.created_at) DESC
    LIMIT v_limit
  )
  SELECT COALESCE(jsonb_agg(public.video_to_feed_json(m.v, v_uid, 0)), '[]'::jsonb)
  INTO v_result
  FROM matches m;

  RETURN v_result;
END;
$$;

-- ---------------------------------------------------------------------------
-- 8. Super Admin RPCs (strictly locked to public.is_owner_super_admin())
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.admin_get_media_pipeline_stats()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_settings public.platform_settings;
  v_video_stats jsonb;
  v_asset_stats jsonb;
  v_job_stats jsonb;
BEGIN
  IF NOT public.is_owner_super_admin() THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_settings FROM public.platform_settings WHERE id = 'default';

  SELECT jsonb_build_object(
    'total_videos', COALESCE(COUNT(*) FILTER (WHERE kind = 'video' AND deleted_at IS NULL), 0),
    'total_reels', COALESCE(COUNT(*) FILTER (WHERE kind = 'reel' AND deleted_at IS NULL), 0),
    'ready_count', COALESCE(COUNT(*) FILTER (WHERE processing_status = 'READY' AND deleted_at IS NULL), 0),
    'processing_count', COALESCE(COUNT(*) FILTER (WHERE processing_status = 'PROCESSING' AND deleted_at IS NULL), 0),
    'uploading_count', COALESCE(COUNT(*) FILTER (WHERE processing_status = 'UPLOADING' AND deleted_at IS NULL), 0),
    'failed_count', COALESCE(COUNT(*) FILTER (WHERE processing_status = 'FAILED' AND deleted_at IS NULL), 0),
    'flagged_count', COALESCE(COUNT(*) FILTER (WHERE moderation_status = 'flagged' AND deleted_at IS NULL), 0),
    'removed_count', COALESCE(COUNT(*) FILTER (WHERE moderation_status = 'removed' AND deleted_at IS NULL), 0),
    'total_views', COALESCE(SUM(views_count) FILTER (WHERE deleted_at IS NULL), 0),
    'total_likes', COALESCE(SUM(likes_count) FILTER (WHERE deleted_at IS NULL), 0),
    'total_comments', COALESCE(SUM(comments_count) FILTER (WHERE deleted_at IS NULL), 0),
    'total_shares', COALESCE(SUM(shares_count) FILTER (WHERE deleted_at IS NULL), 0),
    'total_saves', COALESCE(SUM(saves_count) FILTER (WHERE deleted_at IS NULL), 0),
    'total_watch_time_sec', COALESCE(SUM(watch_time_total_sec) FILTER (WHERE deleted_at IS NULL), 0),
    'storage_bytes_videos', COALESCE(SUM(file_size) FILTER (WHERE deleted_at IS NULL), 0),
    'original_bytes_videos', COALESCE(SUM(original_file_size) FILTER (WHERE deleted_at IS NULL), 0)
  )
  INTO v_video_stats
  FROM public.videos;

  SELECT jsonb_build_object(
    'total_media_assets', COALESCE(COUNT(*) FILTER (WHERE deleted_at IS NULL), 0),
    'storage_bytes_images', COALESCE(SUM(file_size) FILTER (WHERE media_type IN ('image', 'avatar', 'cover', 'thumbnail') AND deleted_at IS NULL), 0),
    'storage_bytes_total', COALESCE(SUM(file_size) FILTER (WHERE deleted_at IS NULL), 0),
    'original_bytes_total', COALESCE(SUM(original_file_size) FILTER (WHERE deleted_at IS NULL), 0)
  )
  INTO v_asset_stats
  FROM public.media_assets;

  SELECT jsonb_build_object(
    'queued_jobs', COALESCE(COUNT(*) FILTER (WHERE status IN ('queued', 'processing')), 0),
    'failed_jobs', COALESCE(COUNT(*) FILTER (WHERE status = 'failed'), 0)
  )
  INTO v_job_stats
  FROM public.media_processing_jobs;

  RETURN v_video_stats || v_asset_stats || v_job_stats || jsonb_build_object(
    'bytes_saved', GREATEST(
      0,
      COALESCE((v_asset_stats->>'original_bytes_total')::bigint, 0) - COALESCE((v_asset_stats->>'storage_bytes_total')::bigint, 0)
    ),
    'limits', jsonb_build_object(
      'max_video_mb', COALESCE(v_settings.max_video_mb, 100),
      'max_video_duration_sec', COALESCE(v_settings.max_video_duration_sec, 600),
      'max_reel_duration_sec', COALESCE(v_settings.max_reel_duration_sec, 180),
      'max_image_mb', COALESCE(v_settings.max_image_mb, 15),
      'max_video_resolution', COALESCE(v_settings.max_video_resolution, 1920),
      'allowed_video_formats', COALESCE(v_settings.allowed_video_formats, ARRAY['video/mp4','video/quicktime','video/webm']),
      'allowed_image_formats', COALESCE(v_settings.allowed_image_formats, ARRAY['image/jpeg','image/png','image/webp','image/gif','image/heic','image/heif','image/avif'])
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_list_videos(
  p_limit integer DEFAULT 60,
  p_status text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_limit integer := LEAST(GREATEST(COALESCE(p_limit, 60), 1), 200);
  v_status text := NULLIF(trim(COALESCE(p_status, '')), '');
  v_result jsonb;
BEGIN
  IF NOT public.is_owner_super_admin() THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;

  WITH rows AS (
    SELECT
      v.*,
      pr.username AS author_username,
      pr.display_name AS author_display_name,
      pr.avatar_url AS author_avatar_url
    FROM public.videos v
    JOIN public.profiles pr ON pr.id = v.user_id
    WHERE v.deleted_at IS NULL
      AND (
        v_status IS NULL
        OR lower(v_status) = 'all'
        OR v.processing_status = upper(v_status)
        OR v.moderation_status = lower(v_status)
        OR v.kind = lower(v_status)
      )
    ORDER BY v.created_at DESC
    LIMIT v_limit
  )
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', r.id,
    'user_id', r.user_id,
    'kind', r.kind,
    'title', r.title,
    'category_slug', r.category_slug,
    'storage_bucket', r.storage_bucket,
    'storage_path', r.storage_path,
    'thumbnail_bucket', r.thumbnail_bucket,
    'thumbnail_path', r.thumbnail_path,
    'mime_type', r.mime_type,
    'file_size', r.file_size,
    'original_file_size', r.original_file_size,
    'duration_sec', r.duration_sec,
    'processing_status', r.processing_status,
    'processing_error', r.processing_error,
    'processing_mode', r.processing_mode,
    'visibility', r.visibility,
    'moderation_status', r.moderation_status,
    'is_featured', r.is_featured,
    'likes_count', r.likes_count,
    'comments_count', r.comments_count,
    'shares_count', r.shares_count,
    'saves_count', r.saves_count,
    'views_count', r.views_count,
    'created_at', r.created_at,
    'published_at', r.published_at,
    'author_username', r.author_username,
    'author_display_name', r.author_display_name,
    'author_avatar_url', r.author_avatar_url
  )), '[]'::jsonb)
  INTO v_result
  FROM rows r;

  RETURN v_result;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_update_upload_limits(
  p_max_video_mb integer,
  p_max_video_duration_sec integer,
  p_max_reel_duration_sec integer,
  p_max_image_mb integer,
  p_max_video_resolution integer,
  p_allowed_video_formats text[] DEFAULT NULL,
  p_allowed_image_formats text[] DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.platform_settings;
BEGIN
  IF NOT public.is_owner_super_admin() THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;

  UPDATE public.platform_settings
  SET max_video_mb = LEAST(GREATEST(p_max_video_mb, 5), 500),
      max_video_duration_sec = LEAST(GREATEST(p_max_video_duration_sec, 10), 3600),
      max_reel_duration_sec = LEAST(GREATEST(p_max_reel_duration_sec, 10), 600),
      max_image_mb = LEAST(GREATEST(p_max_image_mb, 1), 100),
      max_video_resolution = LEAST(GREATEST(p_max_video_resolution, 480), 3840),
      allowed_video_formats = COALESCE(NULLIF(p_allowed_video_formats, '{}'::text[]), allowed_video_formats),
      allowed_image_formats = COALESCE(NULLIF(p_allowed_image_formats, '{}'::text[]), allowed_image_formats),
      updated_by = auth.uid(),
      updated_at = now()
  WHERE id = 'default'
  RETURNING * INTO v_row;

  INSERT INTO public.moderation_logs (actor_id, action, target_type, reason, metadata)
  VALUES (
    auth.uid(),
    'update_upload_limits',
    'platform_settings',
    'Updated media upload pipeline limits',
    jsonb_build_object(
      'max_video_mb', v_row.max_video_mb,
      'max_video_duration_sec', v_row.max_video_duration_sec,
      'max_reel_duration_sec', v_row.max_reel_duration_sec,
      'max_image_mb', v_row.max_image_mb,
      'max_video_resolution', v_row.max_video_resolution
    )
  );

  RETURN jsonb_build_object(
    'max_video_mb', v_row.max_video_mb,
    'max_video_duration_sec', v_row.max_video_duration_sec,
    'max_reel_duration_sec', v_row.max_reel_duration_sec,
    'max_image_mb', v_row.max_image_mb,
    'max_video_resolution', v_row.max_video_resolution,
    'allowed_video_formats', v_row.allowed_video_formats,
    'allowed_image_formats', v_row.allowed_image_formats
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_moderate_video(
  p_video_id uuid,
  p_action text,
  p_reason text DEFAULT ''
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_action text := lower(trim(COALESCE(p_action, '')));
  v_video public.videos;
BEGIN
  IF NOT public.is_owner_super_admin() THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;

  IF v_action NOT IN ('approve', 'flag', 'remove', 'restore', 'feature', 'unfeature', 'retry') THEN
    RAISE EXCEPTION 'Invalid moderation action' USING ERRCODE = '22023';
  END IF;

  IF v_action = 'approve' THEN
    UPDATE public.videos SET moderation_status = 'approved', processing_error = NULL WHERE id = p_video_id RETURNING * INTO v_video;
  ELSIF v_action = 'flag' THEN
    UPDATE public.videos SET moderation_status = 'flagged' WHERE id = p_video_id RETURNING * INTO v_video;
  ELSIF v_action = 'remove' THEN
    UPDATE public.videos SET moderation_status = 'removed', deleted_at = COALESCE(deleted_at, now()) WHERE id = p_video_id RETURNING * INTO v_video;
  ELSIF v_action = 'restore' THEN
    UPDATE public.videos SET moderation_status = 'approved', deleted_at = NULL WHERE id = p_video_id RETURNING * INTO v_video;
  ELSIF v_action = 'feature' THEN
    UPDATE public.videos SET is_featured = true WHERE id = p_video_id RETURNING * INTO v_video;
  ELSIF v_action = 'unfeature' THEN
    UPDATE public.videos SET is_featured = false WHERE id = p_video_id RETURNING * INTO v_video;
  ELSIF v_action = 'retry' THEN
    UPDATE public.videos SET processing_status = 'PROCESSING', processing_error = NULL WHERE id = p_video_id RETURNING * INTO v_video;
    INSERT INTO public.media_processing_jobs (video_id, media_asset_id, user_id, job_type, status, metadata)
    SELECT v.id, v.media_asset_id, v.user_id, 'video_retry', 'queued', jsonb_build_object('requested_by', auth.uid(), 'reason', p_reason)
    FROM public.videos v WHERE v.id = p_video_id;
  END IF;

  IF v_video.id IS NULL THEN
    RAISE EXCEPTION 'Video not found' USING ERRCODE = 'P0002';
  END IF;

  INSERT INTO public.moderation_logs (actor_id, action, target_type, target_id, reason)
  VALUES (auth.uid(), 'video_' || v_action, 'video', p_video_id, COALESCE(p_reason, ''));

  RETURN jsonb_build_object(
    'id', v_video.id,
    'moderation_status', v_video.moderation_status,
    'processing_status', v_video.processing_status,
    'is_featured', v_video.is_featured,
    'deleted_at', v_video.deleted_at
  );
END;
$$;

-- Grants for RPCs
REVOKE EXECUTE ON FUNCTION public.video_to_feed_json(public.videos, uuid, numeric) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_reels_feed(text, text, integer, integer, uuid[]) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_videos_feed(text, text, text, integer, integer) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_video_by_id(uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_user_videos(uuid, text, integer) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_user_video_stats(uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_video_view(uuid, text, numeric, boolean) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_video_share(uuid, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.search_videos(text, text, integer) TO anon, authenticated;

GRANT EXECUTE ON FUNCTION public.toggle_video_like(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.toggle_save_video(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.toggle_video_comment_like(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_video_with_media(uuid) TO authenticated;

GRANT EXECUTE ON FUNCTION public.admin_get_media_pipeline_stats() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_list_videos(integer, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_upload_limits(integer, integer, integer, integer, integer, text[], text[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_moderate_video(uuid, text, text) TO authenticated;

-- ---------------------------------------------------------------------------
-- 9. Realtime Publication (idempotent guarded DO block)
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  v_table text;
  v_tables text[] := ARRAY['videos', 'video_comments', 'video_likes'];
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
