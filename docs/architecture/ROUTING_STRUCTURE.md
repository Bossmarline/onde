# CrowdSolve — Routing Structure

All routes are declared in `src/constants/routes.ts` and wired in `src/app/router.tsx`. No component should hardcode route strings when referencing an internal route.

## 1. Layout Groups

| Layout | Purpose | Guard Strategy (Future) |
| :--- | :--- | :--- |
| `PublicLayout` | Landing page, public info, legal pages | Publicly accessible |
| `AuthLayout` | Sign in, register, password recovery | Redirect authenticated users to `/home` |
| `AppLayout` | Core community workspace & account pages | Public read where allowed; auth required for mutations, messages, notifications, settings |
| `AdminLayout` | Platform governance & moderation | Strict role check (`moderator` / `admin`) + PostgreSQL RLS |

## 2. Complete Route Table

### Public Routes (`PublicLayout`)
- `/` — Landing page (product identity, philosophy, foundation overview)
- `/about` — Mission, philosophy, and open-knowledge overview
- `/help` — Help center and community guidelines
- `/privacy` — Privacy policy
- `/terms` — Terms of service

### Authentication Routes (`AuthLayout`)
- `/login` — Sign in with Supabase Auth (PKCE)
- `/register` — Account registration and email verification prompt
- `/forgot-password` — Request password recovery email
- `/reset-password` — Complete recovery and update password

### Main Application Routes (`AppLayout`)
- `/home` — Personalized workspace feed
- `/explore` — Discovery hub across categories and regions
- `/problems` — Filterable problems directory
- `/create-problem` — Structured problem creation workflow
- `/problem/:id` — Problem detail, solutions, comments, votes, bookmarks
- `/solutions` — Actionable solutions directory
- `/communities` — Communities directory
- `/community/:id` — Community hub (problems, discussions, members, rules)
- `/discussions` — Open-ended idea threads
- `/challenges` — Time-bound problem-solving sprints
- `/collaborate` — Team formation & skill-based matching
- `/projects` — Collaborative initiatives derived from solutions
- `/leaderboard` — Transparent contributor recognition & badges
- `/notifications` — Activity notifications inbox
- `/messages` — Direct collaborator messaging
- `/search` — Unified PostgreSQL full-text search
- `/profile/:username` — Member profile and contribution history
- `/settings` — Account, security, privacy, and notification settings

### Administration Routes (`AdminLayout`)
- `/admin` — Governance overview
- `/admin/users` — Member account & role management
- `/admin/problems` — Flagged problems moderation queue
- `/admin/reports` — User report triage queue
- `/admin/communities` — Community verification & governance
- `/admin/moderation` — Immutable moderation audit log
- `/admin/settings` — Platform safety & upload configuration

### Fallback
- `*` — Accessible 404 Not Found page (`NotFoundPage`)

## 3. SPA Hosting Rewrite

`vercel.json` rewrites non-asset paths to `/index.html` so direct browser loads or refreshes on nested routes (e.g., `/problem/123` or `/admin/reports`) resolve cleanly through React Router.
