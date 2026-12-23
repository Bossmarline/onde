# Crowd Solve — Backend Setup, RBAC & Deployment Guide

Deployment Architecture: **Google Antigravity → GitHub (`Bossmarline/onde`) → Vercel (`https://crowdsolve-alpha.vercel.app`) → Supabase**

## 1. Environment Variables (Local & Vercel)

Configure **only public** credentials in `.env.local` and **Vercel → Project Settings → Environment Variables** (Production & Preview):

- `VITE_SUPABASE_URL` — Project URL from **Supabase → Settings → API**
- `VITE_SUPABASE_PUBLISHABLE_KEY` — Publishable key (`sb_publishable_...`) *(legacy `VITE_SUPABASE_ANON_KEY` also supported)*

> **Security:** Never place `sb_secret_...`, `service_role`, or database passwords in `VITE_*` variables or frontend code.

## 2. Apply Ordered SQL Migrations

Run these SQL files in order via Supabase SQL Editor or `supabase db push`:

1. `supabase/migrations/202612220001_core_schema.sql` — `profiles`, `categories`, `tags`, `problem_tags`, `problems`, `solutions`, `problem_votes`, `solution_votes`, `comments`, `saved_problems`, `saved_solutions`.
2. `supabase/migrations/202612220002_rls_and_functions.sql` — Core RLS policies + `accept_solution`, `clear_accepted_solution`, `search_problems`.
3. `supabase/migrations/202612220003_storage_buckets.sql` — `attachments` bucket + owner policies.
4. `supabase/migrations/202612220004_community_notifications_admin.sql` — `communities`, `community_members`, `notifications`, `reports`, `moderation_logs`, `resolve_report`.
5. `supabase/migrations/202612220005_rbac_challenges_rewards_storage.sql` — 4-tier RBAC (`user_roles`: `super_admin`, `admin`, `moderator`, `user`), `challenge_categories`, `challenges`, `challenge_submissions`, `rewards`, `user_points`, `activity_logs`, `get_my_role`, `assign_user_role`, `set_user_suspension`, plus `avatars`, `challenge-images`, and `solution-attachments` storage buckets.
6. `supabase/seed/001_categories.sql` — 11 initial categories.

## 3. Bootstrap the First Super Admin (Manual SQL Only)

Public registration ALWAYS creates a standard `'user'` account. After registering your own account and verifying your email, run this once inside the **Supabase SQL Editor**:

```sql
INSERT INTO public.user_roles (user_id, role)
SELECT id, 'super_admin'
FROM auth.users
WHERE email = 'your-admin-email@example.com'
ON CONFLICT (user_id) DO UPDATE
SET role = 'super_admin', updated_at = now();
```

## 4. Supabase Auth Redirect URLs

In **Authentication → URL Configuration**:
- **Site URL:** `https://crowdsolve-alpha.vercel.app`
- **Additional Redirect URLs:**
  - `http://localhost:5173/login`
  - `http://localhost:5173/dashboard`
  - `http://localhost:5173/reset-password`
  - `https://crowdsolve-alpha.vercel.app/login`
  - `https://crowdsolve-alpha.vercel.app/dashboard`
  - `https://crowdsolve-alpha.vercel.app/reset-password`

## 5. Enable Google OAuth Provider

1. In **Google Cloud Console → APIs & Services → Credentials**, create an **OAuth 2.0 Client ID** (Web application).
2. Add Authorized JavaScript origins:
   - `https://crowdsolve-alpha.vercel.app`
   - `http://localhost:5173`
3. Add the Supabase Authorized redirect URI:
   - `https://<your-project-ref>.supabase.co/auth/v1/callback`
4. In **Supabase → Authentication → Providers → Google**, toggle Google **ON** and paste the Client ID and Client Secret.
5. The frontend **Continue with Google** buttons use PKCE via `authService.signInWithGoogle()` and never expose the OAuth client secret.

## 6. Run Verification & Checks

```bash
npm run typecheck
npm run lint
npm test
npm run build
```
