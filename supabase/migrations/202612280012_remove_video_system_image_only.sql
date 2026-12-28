-- CrowdSolve — Migration 012: Complete Video System Removal (Image-Only Platform)
-- Safely removes video-specific RPCs, obsolete video tables, video MIME types from
-- active storage buckets, and updates platform_settings to image-only defaults.
-- Does NOT destroy problems, solutions, comments, communities, profiles, messages,
-- notifications, polls, or any unrelated user content.
-- Idempotent and safe to re-run.

-- 1. Drop obsolete video RPCs (if present)
DROP FUNCTION IF EXISTS public.get_reels_feed(text, text, integer, integer, uuid[]);
DROP FUNCTION IF EXISTS public.get_videos_feed(text, text, text, integer, integer);
DROP FUNCTION IF EXISTS public.get_video_by_id(uuid);
DROP FUNCTION IF EXISTS public.get_user_videos(uuid, text, integer);
DROP FUNCTION IF EXISTS public.get_user_video_stats(uuid);
DROP FUNCTION IF EXISTS public.toggle_video_like(uuid);
DROP FUNCTION IF EXISTS public.toggle_save_video(uuid);
DROP FUNCTION IF EXISTS public.toggle_video_comment_like(uuid);
DROP FUNCTION IF EXISTS public.record_video_view(uuid, text, numeric, boolean);
DROP FUNCTION IF EXISTS public.record_video_share(uuid, text);
DROP FUNCTION IF EXISTS public.delete_video_with_media(uuid);
DROP FUNCTION IF EXISTS public.search_videos(text, text, integer);
DROP FUNCTION IF EXISTS public.admin_get_media_pipeline_stats();
DROP FUNCTION IF EXISTS public.admin_list_videos(integer, text);
DROP FUNCTION IF EXISTS public.admin_update_upload_limits(integer, integer, integer, integer, integer, text[], text[]);
DROP FUNCTION IF EXISTS public.admin_moderate_video(uuid, text, text);
DROP FUNCTION IF EXISTS public.video_to_feed_json(public.videos, uuid, numeric);

-- 2. Remove video tables from supabase_realtime publication (guarded)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'videos') THEN
      ALTER PUBLICATION supabase_realtime DROP TABLE public.videos;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'video_comments') THEN
      ALTER PUBLICATION supabase_realtime DROP TABLE public.video_comments;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'video_likes') THEN
      ALTER PUBLICATION supabase_realtime DROP TABLE public.video_likes;
    END IF;
  END IF;
END $$;

-- 3. Drop video-specific FK on media_assets (if present) and obsolete video tables
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE table_schema = 'public' AND table_name = 'media_assets'
      AND constraint_name = 'media_assets_video_id_fkey'
  ) THEN
    ALTER TABLE public.media_assets DROP CONSTRAINT media_assets_video_id_fkey;
  END IF;
END $$;

DROP TABLE IF EXISTS public.video_comment_likes CASCADE;
DROP TABLE IF EXISTS public.video_comments CASCADE;
DROP TABLE IF EXISTS public.video_likes CASCADE;
DROP TABLE IF EXISTS public.video_views CASCADE;
DROP TABLE IF EXISTS public.saved_videos CASCADE;
DROP TABLE IF EXISTS public.video_shares CASCADE;
DROP TABLE IF EXISTS public.media_processing_jobs CASCADE;
DROP TABLE IF EXISTS public.videos CASCADE;

-- 4. Update storage buckets to image-only MIME types (10 MB default for images)
-- Note: post-videos & video-thumbnails buckets are NOT hard-deleted automatically so
-- existing objects can be reviewed/archived safely by the administrator.
UPDATE storage.buckets
SET
  file_size_limit = 10485760,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif']
WHERE id IN ('post-images', 'image-thumbnails', 'profile-media');

UPDATE storage.buckets
SET
  file_size_limit = 10485760,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif', 'application/pdf']
WHERE id IN ('post-media', 'solution-attachments', 'attachments');

UPDATE storage.buckets
SET
  file_size_limit = 10485760,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif']
WHERE id IN ('stories', 'avatars', 'challenge-images', 'message-media');

-- 5. Lock down platform_settings to image-only defaults
UPDATE public.platform_settings
SET
  max_upload_mb = 10,
  max_image_mb = 10,
  max_video_mb = 0,
  max_video_duration_sec = 0,
  max_reel_duration_sec = 0,
  allowed_video_formats = ARRAY[]::text[],
  allowed_image_formats = ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'],
  allowed_file_formats = ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif', 'application/pdf'],
  feature_flags = COALESCE(feature_flags, '{}'::jsonb) || '{"video_uploads":false,"reels":false}'::jsonb
WHERE id = 'default';

-- 6. Remove video-only target types from reports check constraint (keeps existing rows safe)
-- Existing video reports, if any, are preserved in the table for admin audit.
