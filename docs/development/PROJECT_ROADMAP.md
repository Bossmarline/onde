# CrowdSolve — Project Roadmap

A phased delivery plan from foundational architecture to a global community problem-solving ecosystem.

## Phase 01 — Project Architecture & Foundation *(Current — Complete)*
- Strict React + TypeScript + Vite + Tailwind CSS v4 setup.
- Centralized design tokens (Milky White, Soft Ice Blue, Light Blue, Soft Green).
- Complete route hierarchy across `PublicLayout`, `AuthLayout`, `AppLayout`, and `AdminLayout`.
- Reusable accessible UI primitives and native `<dialog>` component.
- Safe Supabase browser client configuration (PKCE, env validation, `.env.example`).
- Architecture, database (20 entities), security, and development documentation.
- Deployment readiness (`vercel.json` SPA rewrites & security headers).

## Phase 02 — Supabase Provisioning & Core Database Migrations
- Connect Supabase project (`.env.local`).
- Implement migrations for `profiles`, `communities`, `community_members`, `problems`, `solutions`, `comments`, `votes`, and `bookmarks`.
- Enable Row Level Security across all tables and write automated policy verification checks.
- Generate strict database types from Supabase into `src/types/database.ts`.

## Phase 03 — Authentication & User Profiles
- Implement `/register`, `/login`, `/forgot-password`, and `/reset-password` with Supabase Auth.
- Add email verification handling and session context provider.
- Build `/profile/:username` and `/settings` with avatar upload to Supabase Storage.

## Phase 04 — Core Problem-Solving Loop
- Build `/create-problem`, `/problems`, `/problem/:id`, and `/solutions`.
- Implement voting, threaded comments, solution acceptance, bookmarking, and PostgreSQL full-text `/search`.

## Phase 05 — Communities & Discussions
- Launch `/communities`, `/community/:id`, and `/discussions`.
- Community moderation roles, guidelines, and scoped problem feeds.

## Phase 06 — Challenges, Collaboration & Recognition
- Launch `/challenges`, `/collaborate`, `/projects`, and `/leaderboard`.
- Server-computed `user_points`, `badges`, and `user_badges`.

## Phase 07 — Communication, Safety & Administration
- Implement `/notifications` and participant-only `/messages` with user blocking.
- Activate `/admin/*` moderation queues, reporting flows, and immutable `moderation_logs`.
- Perform security hardening audit, accessibility audit, and initial India community launch.

## Phase 08 — Global Expansion & Scale
- Multi-language readiness, regional communities, performance tuning, and CDN caching refinements.
