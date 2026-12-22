# CrowdSolve — Security Architecture Plan

Security is a first-class architectural constraint, never a frontend-only afterthought.

## 1. Authentication & Session Security

- **Provider:** Supabase Auth using the **PKCE** authorization code flow (`flowType: 'pkce'`, configured in `src/lib/supabase/client.ts`).
- **Email verification:** Required before publishing problems, solutions, comments, or direct messages.
- **Password recovery:** Handled exclusively through time-limited Supabase recovery tokens (`/forgot-password` -> `/reset-password`).
- **Session handling:** Auto-refresh tokens enabled; sign-out clears local session cleanly and resets client-side cached state.
- **Role-Based Access Control (RBAC):** Roles (`member`, `moderator`, `admin`) live in PostgreSQL. Frontend route guards improve UX only; **PostgreSQL RLS enforces real access control**.

## 2. Secrets & Environment Hygiene

- Only `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (publishable key) are permitted in frontend code.
- **NEVER** include `SUPABASE_SERVICE_ROLE_KEY`, database passwords, or SMTP credentials in `VITE_*` variables or client bundles.
- `.env`, `.env.local`, and `.env.*.local` are ignored in `.gitignore`. Only `.env.example` is tracked.
- `src/lib/supabase/env.ts` validates that `VITE_SUPABASE_URL` uses `https://` (or `http://localhost` for local dev).

## 3. Application Security Controls

- **Input validation:** Validate length, format, and allowed enum values on both client forms and PostgreSQL `CHECK` constraints / triggers.
- **Output encoding & XSS prevention:** Rely on React's default text escaping. Never use `dangerouslySetInnerHTML` with unsanitized user content. If rich text/markdown is added later, enforce strict allowlist sanitization (e.g., DOMPurify with safe URL schemes).
- **SQL injection prevention:** Use parameterized Supabase PostgREST queries and bind variables exclusively. Never construct SQL strings inside `SECURITY DEFINER` functions with untrusted input.
- **Security Headers & CSP (`vercel.json`):**
  - `X-Content-Type-Options: nosniff`
  - `X-Frame-Options: DENY`
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - `Permissions-Policy: camera=(), microphone=(), geolocation=()`
  - `Content-Security-Policy` restricting scripts, frame ancestors, form actions, and outbound `connect-src` to `'self'` and `https://*.supabase.co` / `wss://*.supabase.co`.
- **CSRF protection:** API requests use Bearer JWT headers rather than ambient cross-site cookies; auth redirects use PKCE.
- **Secure file uploads:** Strict MIME allowlist (JPEG, PNG, WebP, PDF for docs — block HTML/SVG/JS), max size caps, user-scoped storage paths, and random filenames.
- **Rate limiting:** Leverage Supabase Auth built-in rate limits and add PostgreSQL/edge-level throttling for content creation, voting, messaging, and reporting before public launch.

## 4. Database & Row Level Security (RLS)

- Default deny on every table (`ENABLE ROW LEVEL SECURITY`).
- Explicit least-privilege policies per operation (`SELECT`, `INSERT`, `UPDATE`, `DELETE`).
- Denormalized counters (`votes_count`, `solutions_count`, `members_count`) and gamification (`user_points`, `user_badges`) are updated solely by trusted PostgreSQL triggers — never by client payloads.
- Privilege-escalation fields (`profiles.role`, `profiles.is_suspended`) are blocked from user self-updates.
- `moderation_logs` is append-only; no user (not even admins) can mutate or delete historical entries via PostgREST.

## 5. Community Safety & Abuse Prevention

- **Reporting:** Any verified member can report abusive, fraudulent, or spam content; duplicate open reports are prevented by partial unique indexes.
- **Blocking:** Users can block others, preventing direct messages and hiding unwanted contact.
- **Moderation workflow:** Every action recorded in `moderation_logs` with actor, target, action, and rationale.
- **Spam prevention:** Email verification gate, rate limits on new accounts, duplicate checks, and report triage queue.

## 6. Pre-Launch Security Checklist

- [ ] Enable RLS on every `public` table and verify with automated attacker tests (anon, member A, member B, moderator, admin).
- [ ] Confirm no service-role keys exist in git history or built `dist/` assets.
- [ ] Test Storage bucket upload policies against oversized and disallowed file types.
- [ ] Configure production Auth redirect allowlist in Supabase Dashboard.
- [ ] Verify CSP headers in deployed preview environment.
