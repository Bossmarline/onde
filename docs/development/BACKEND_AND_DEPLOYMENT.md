# CrowdSolve — Backend Setup & Deployment Guide

Deployment Architecture: **Google Antigravity → GitHub (`Bossmarline/onde`) → Vercel → Supabase**

## 1. Create & Configure Supabase Project

1. Sign in at [supabase.com](https://supabase.com) and create a free project (use a separate project for staging/preview testing).
2. In **Settings → API**, copy only these **public** values:
   - `Project URL` → `VITE_SUPABASE_URL`
   - `anon` / `publishable` key → `VITE_SUPABASE_ANON_KEY`
3. **Never** copy `service_role` or database passwords into `.env.local`, `VITE_*` variables, or Vercel frontend settings.

## 2. Apply Ordered Database Migrations

Run these SQL files in order via the Supabase CLI (`supabase db push`) or the Supabase SQL Editor:

1. `supabase/migrations/202612220001_core_schema.sql` — Tables (`profiles`, `categories`, `tags`, `problem_tags`, `problems`, `solutions`, `problem_votes`, `solution_votes`, `comments`, `saved_problems`, `saved_solutions`), constraints, search vectors, GIN indexes, and integrity triggers.
2. `supabase/migrations/202612220002_rls_and_functions.sql` — Row Level Security policies + atomic RPCs (`accept_solution`, `clear_accepted_solution`, `search_problems`).
3. `supabase/migrations/202612220003_storage_buckets.sql` — `attachments` bucket (5 MB, JPEG/PNG/WebP/PDF only) and owner storage policies.
4. `supabase/seed/001_categories.sql` — Idempotent seed for all 11 initial categories.

## 3. Verify RLS & Authorization (Staging Only)

Run `supabase/tests/rls_verification.sql` against a dedicated **staging/local** database (never production). Execute the two-user checklist:
- User A creates a problem; User B cannot edit or soft-delete it.
- User B submits a solution; User B cannot accept it on User A's problem.
- User A accepts User B's solution → status atomically updates to `solved`.
- User A cannot modify User B's votes or read User B's saved items.

## 4. Configure Supabase Auth Redirect URLs

In **Authentication → URL Configuration**:
- Site URL: your production Vercel URL (e.g., `https://crowdsolve.vercel.app`)
- Additional Redirect URLs:
  - `http://localhost:5173/reset-password`
  - `https://<your-vercel-domain>/reset-password`

## 5. Local Development Environment

```bash
cp .env.example .env.local
# Fill in VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
npm install
npm run dev
```

## 6. Deploy from GitHub to Vercel

1. Push the repository to `https://github.com/Bossmarline/onde` (production branch: `main`).
2. Import `Bossmarline/onde` into Vercel:
   - **Framework Preset:** Vite
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
3. Add Environment Variables in Vercel (**Production** and **Preview**, pointing Preview to your staging Supabase project if available):
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
4. `vercel.json` already configures SPA rewrites (without intercepting static assets) and baseline security headers (`CSP`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`).
5. Trigger deployment and verify:
   - Direct navigation and refresh on nested routes (`/problems`, `/problems/create`, `/dashboard`, `/categories/technology`).
   - Browser console shows zero critical errors.
