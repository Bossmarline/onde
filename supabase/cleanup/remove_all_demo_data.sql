-- ============================================================================
-- CrowdSolve — SAFE DEMO DATA CLEANUP SCRIPT (FIXED)
-- Run manually in Supabase SQL Editor ONLY when you are ready to wipe ALL
-- demo/test posts, likes, comments, solutions, communities, stories, polls,
-- notifications, reports, and non-owner accounts.
--
-- PRESERVES:
--   1. The owner Super Admin account: ekanshtwr@gmail.com
--   2. The 12 seeded categories in public.categories
--   3. public.platform_settings ('default') and public.feed_ranking_config ('default')
-- ============================================================================

BEGIN;

-- Mark transaction as trusted for internal guard triggers
SELECT set_config('crowdsolve.trusted_rpc', 'on', true);

-- Clear engagement & social content (child tables first)
DELETE FROM public.story_reactions;
DELETE FROM public.story_views;
DELETE FROM public.stories;
DELETE FROM public.poll_votes;
DELETE FROM public.poll_options;
DELETE FROM public.polls;
DELETE FROM public.post_media;
DELETE FROM public.comment_likes;
DELETE FROM public.post_likes;
DELETE FROM public.engagement_events;
DELETE FROM public.search_history;
DELETE FROM public.user_topic_signals;
DELETE FROM public.user_interests;
DELETE FROM public.user_follows;
DELETE FROM public.saved_solutions;
DELETE FROM public.saved_problems;
DELETE FROM public.comments;
DELETE FROM public.solution_votes;
DELETE FROM public.problem_votes;
DELETE FROM public.problem_tags;
DELETE FROM public.tags;

-- Delete problems BEFORE solutions so FK accepted_solution_id does not trigger
-- validate_problem_mutation() on UPDATE. solutions cascade from problems.
DELETE FROM public.problems;
DELETE FROM public.solutions;

DELETE FROM public.community_members;
DELETE FROM public.communities;
DELETE FROM public.challenge_submissions;
DELETE FROM public.challenges;
DELETE FROM public.reports;
DELETE FROM public.notifications;
DELETE FROM public.user_warnings;
DELETE FROM public.reputation_history;
DELETE FROM public.scheduled_announcements;
DELETE FROM public.support_tickets;
DELETE FROM public.homepage_banners;
DELETE FROM public.system_error_logs;
DELETE FROM public.activity_logs;

-- Reset points for remaining owner account
UPDATE public.user_points
SET total_points = 0, solutions_submitted = 0, solutions_accepted = 0, updated_at = now();

-- Delete all demo/test users EXCEPT ekanshtwr@gmail.com
-- Note: deleting from auth.users cascades cleanly into profiles, user_roles, user_points.
DELETE FROM auth.users
WHERE lower(email) <> 'ekanshtwr@gmail.com';

-- Ensure owner account has super_admin role in public.user_roles (source of truth for RBAC)
INSERT INTO public.user_roles (user_id, role)
SELECT id, 'super_admin'
FROM auth.users
WHERE lower(email) = 'ekanshtwr@gmail.com'
ON CONFLICT (user_id) DO UPDATE SET role = 'super_admin';

-- Update owner profile cleanly with triggers temporarily paused.
-- Note: public.profiles.role constraint allows ('member', 'moderator', 'admin');
-- actual 'super_admin' privilege lives in public.user_roles.
ALTER TABLE public.profiles DISABLE TRIGGER USER;

UPDATE public.profiles p
SET role = 'admin',
    account_status = 'active',
    is_suspended = false,
    is_verified = true,
    can_post = true,
    can_comment = true,
    can_message = true,
    deleted_at = NULL
FROM auth.users u
WHERE u.id = p.id
  AND lower(u.email) = 'ekanshtwr@gmail.com';

ALTER TABLE public.profiles ENABLE TRIGGER USER;

COMMIT;
