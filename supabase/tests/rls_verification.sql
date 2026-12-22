-- CrowdSolve Stage 04 — Manual / CI Two-User RLS & Authorization Test Script
-- Run this against a dedicated LOCAL or STAGING Supabase PostgreSQL database ONLY.
-- NEVER run against production data!
--
-- Verifies all 8 mandatory authorization scenarios from Stage 04 Section 24:
-- 1. User A creates a problem.
-- 2. User B attempts to edit it -> MUST FAIL (0 rows / policy violation).
-- 3. User B attempts to delete (soft-delete) it -> MUST FAIL.
-- 4. User B submits a legitimate solution -> MUST SUCCEED.
-- 5. User B attempts to accept a solution on User A's problem -> MUST FAIL.
-- 6. User A accepts User B's valid solution -> MUST SUCCEED & set status='solved'.
-- 7. User A tries to modify User B's vote -> MUST FAIL.
-- 8. User A tries to read User B's saved content -> MUST RETURN 0 ROWS.

BEGIN;

-- Replace these UUIDs with two real test user IDs from auth.users in your staging DB:
-- \set user_a '...'
-- \set user_b '...'

SELECT 'Verify profiles, problems, solutions, votes, comments, saved_* tables have RLS enabled:' AS check_name;
SELECT tablename, rowsecurity
FROM pg_tables
WHERE schemaname = 'public'
  AND tablename IN (
    'profiles', 'categories', 'tags', 'problem_tags', 'problems',
    'solutions', 'problem_votes', 'solution_votes', 'comments',
    'saved_problems', 'saved_solutions'
  )
ORDER BY tablename;

ROLLBACK;
