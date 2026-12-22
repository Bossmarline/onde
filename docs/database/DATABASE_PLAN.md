# CrowdSolve — Database Architecture Plan

**Engine:** PostgreSQL (via Supabase)  
**Status:** Architecture & Security Design (no tables migrated in Prompt 01)

## 1. Conventions

- **Primary keys:** `id uuid PRIMARY KEY DEFAULT gen_random_uuid()` for all domain entities (except `profiles` / `user_points`, which key directly on `user_id` referencing `auth.users(id)`).
- **Timestamps:** `created_at timestamptz NOT NULL DEFAULT now()`, `updated_at timestamptz NOT NULL DEFAULT now()` maintained by a shared `set_updated_at()` trigger. Soft-deletable content uses `deleted_at timestamptz NULL`.
- **Naming:** `snake_case` tables (plural) and columns.
- **Authorization:** Every table in `public` **MUST** have `ALTER TABLE ... ENABLE ROW LEVEL SECURITY;` with explicit least-privilege policies. No permissive `USING (true)` policies on writes or private data.
- **Identity source:** `auth.users` managed strictly by Supabase Auth. Public user details live in `profiles`.

## 2. High-Level Entity Relationships

```mermaid
erDiagram
    AUTH_USERS ||--|| PROFILES : has
    PROFILES ||--o{ PROBLEMS : authors
    PROFILES ||--o{ SOLUTIONS : contributes
    PROFILES ||--o{ COMMENTS : writes
    PROFILES ||--o{ VOTES : casts
    PROFILES ||--o{ COMMUNITY_MEMBERS : joins
    COMMUNITIES ||--o{ COMMUNITY_MEMBERS : contains
    COMMUNITIES ||--o{ PROBLEMS : scopes
    COMMUNITIES ||--o{ DISCUSSIONS : hosts
    PROBLEMS ||--o{ SOLUTIONS : receives
    PROBLEMS ||--o{ PROJECTS : inspires
    CHALLENGES ||--o{ CHALLENGE_ENTRIES : accepts
    PROFILES ||--o{ CHALLENGE_ENTRIES : submits
    PROJECTS ||--o{ PROJECT_MEMBERS : has
    PROFILES ||--o{ NOTIFICATIONS : receives
    PROFILES ||--o{ MESSAGES : sends_receives
    PROFILES ||--o{ REPORTS : submits
    PROFILES ||--o{ BOOKMARKS : saves
    PROFILES ||--o{ USER_BADGES : earns
    BADGES ||--o{ USER_BADGES : awarded_as
    PROFILES ||--|| USER_POINTS : tracks
    PROFILES ||--o{ MODERATION_LOGS : acts_in
```

## 3. Planned Modules (20 Entities)

### 1. Users (`auth.users`, Supabase-managed)
- Managed exclusively by Supabase Auth (PKCE, email verification, password hashing via bcrypt).
- **Never** exposed directly via public PostgREST queries.

### 2. Profiles (`profiles`)
- **PK:** `user_id uuid` -> FK `auth.users(id) ON DELETE CASCADE`
- **Columns:** `username text UNIQUE NOT NULL`, `display_name text NOT NULL`, `bio text`, `avatar_url text`, `location text`, `skills text[]`, `role text NOT NULL DEFAULT 'member'` (`CHECK (role IN ('member','moderator','admin'))`), `is_suspended boolean NOT NULL DEFAULT false`, `created_at`, `updated_at`.
- **Indexes:** Unique lowercase index on `lower(username)`, GIN index on `skills`.
- **RLS:** Public `SELECT` on non-sensitive profile columns; `UPDATE` restricted to `auth.uid() = user_id` **excluding** `role` and `is_suspended` (protected via trigger or separate admin RPC).

### 3. Problems (`problems`)
- **PK:** `id uuid`
- **FKs:** `author_id` -> `profiles(user_id) ON DELETE SET NULL`, `community_id` -> `communities(id) ON DELETE SET NULL` (optional).
- **Columns:** `title text NOT NULL`, `summary text NOT NULL`, `body text NOT NULL`, `status text NOT NULL DEFAULT 'open'` (`open`, `in_progress`, `solved`, `archived`), `severity text` (`low`, `medium`, `high`, `critical`), `location_scope text`, `tags text[]`, `accepted_solution_id uuid NULL`, `votes_count integer NOT NULL DEFAULT 0`, `solutions_count integer NOT NULL DEFAULT 0`, `search_vector tsvector`, `created_at`, `updated_at`, `deleted_at`.
- **Indexes:** GIN on `search_vector` and `tags`, composite `(status, created_at DESC)`, `(community_id, created_at DESC)`, `(author_id)`.
- **RLS:** Public `SELECT` where `deleted_at IS NULL`; authenticated `INSERT` with `auth.uid() = author_id`; `UPDATE`/`DELETE` restricted to owner or `moderator`/`admin`.

### 4. Solutions (`solutions`)
- **PK:** `id uuid`
- **FKs:** `problem_id` -> `problems(id) ON DELETE CASCADE`, `author_id` -> `profiles(user_id) ON DELETE SET NULL`.
- **Columns:** `body text NOT NULL`, `is_accepted boolean NOT NULL DEFAULT false`, `votes_count integer NOT NULL DEFAULT 0`, `created_at`, `updated_at`, `deleted_at`.
- **Indexes:** `(problem_id, is_accepted DESC, votes_count DESC, created_at DESC)`, `(author_id)`.
- **RLS:** Public `SELECT` where `deleted_at IS NULL`; authenticated `INSERT` as self; owner can edit body; only parent problem author or moderator can mark `is_accepted`.

### 5. Comments (`comments`)
- **PK:** `id uuid`
- **FKs:** `author_id` -> `profiles(user_id) ON DELETE SET NULL`, `parent_comment_id` -> `comments(id) ON DELETE CASCADE` (optional nesting).
- **Columns:** `target_type text NOT NULL CHECK (target_type IN ('problem','solution','discussion','project'))`, `target_id uuid NOT NULL`, `body text NOT NULL`, `created_at`, `updated_at`, `deleted_at`.
- **Indexes:** `(target_type, target_id, created_at ASC)`, `(parent_comment_id)`.
- **RLS:** Public `SELECT` on non-deleted rows; authenticated `INSERT` as self; `UPDATE`/`DELETE` by owner or moderator.

### 6. Votes (`votes`)
- **PK:** `id uuid`
- **FKs:** `user_id` -> `profiles(user_id) ON DELETE CASCADE`.
- **Columns:** `target_type text NOT NULL CHECK (target_type IN ('problem','solution','discussion','comment'))`, `target_id uuid NOT NULL`, `value smallint NOT NULL CHECK (value IN (-1, 1))`, `created_at`.
- **Unique Constraint:** `UNIQUE (user_id, target_type, target_id)` prevents duplicate voting.
- **Trigger:** Updates denormalized `votes_count` atomically inside PostgreSQL (never trusted from frontend).
- **RLS:** Users can `SELECT`, `INSERT`, `UPDATE`, `DELETE` only their own vote rows (`auth.uid() = user_id`).

### 7. Communities (`communities`)
- **PK:** `id uuid`
- **FKs:** `created_by` -> `profiles(user_id) ON DELETE SET NULL`.
- **Columns:** `slug text UNIQUE NOT NULL`, `name text NOT NULL`, `description text`, `rules text`, `category text NOT NULL`, `is_verified boolean NOT NULL DEFAULT false`, `members_count integer NOT NULL DEFAULT 0`, `created_at`, `updated_at`.
- **Indexes:** Unique on `lower(slug)`, `(category, members_count DESC)`.
- **RLS:** Public `SELECT`; authenticated `INSERT`; `UPDATE` restricted to community owner/moderator or platform admin.

### 8. Community Members (`community_members`)
- **PK:** `(community_id, user_id)` composite key (also guarantees uniqueness).
- **FKs:** `community_id` -> `communities(id) ON DELETE CASCADE`, `user_id` -> `profiles(user_id) ON DELETE CASCADE`.
- **Columns:** `role text NOT NULL DEFAULT 'member'` (`member`, `moderator`, `owner`), `joined_at timestamptz NOT NULL DEFAULT now()`.
- **RLS:** Public `SELECT` for public communities; user may `INSERT` (self, role=`member` only) and `DELETE` (self); role promotion restricted to community owner/admin.

### 9. Discussions (`discussions`)
- **PK:** `id uuid`
- **FKs:** `author_id` -> `profiles(user_id) ON DELETE SET NULL`, `community_id` -> `communities(id) ON DELETE SET NULL`.
- **Columns:** `title text NOT NULL`, `body text NOT NULL`, `tags text[]`, `votes_count integer NOT NULL DEFAULT 0`, `comments_count integer NOT NULL DEFAULT 0`, `created_at`, `updated_at`, `deleted_at`.
- **Indexes:** `(community_id, created_at DESC)`, GIN on `tags`.
- **RLS:** Public `SELECT` where `deleted_at IS NULL`; authenticated `INSERT` as self; `UPDATE`/`DELETE` by owner or moderator.

### 10. Challenges (`challenges`)
- **PK:** `id uuid`
- **FKs:** `created_by` -> `profiles(user_id) ON DELETE SET NULL`, `community_id` -> `communities(id) ON DELETE SET NULL`.
- **Columns:** `slug text UNIQUE NOT NULL`, `title text NOT NULL`, `description text NOT NULL`, `rules text`, `status text NOT NULL DEFAULT 'upcoming'` (`upcoming`, `active`, `judging`, `completed`), `starts_at timestamptz`, `ends_at timestamptz`, `created_at`, `updated_at`.
- **Indexes:** `(status, ends_at ASC)`.
- **RLS:** Public `SELECT`; creation/editing restricted to `admin`/`moderator` (or approved organizers).

### 11. Challenge Entries (`challenge_entries`)
- **PK:** `id uuid`
- **FKs:** `challenge_id` -> `challenges(id) ON DELETE CASCADE`, `author_id` -> `profiles(user_id) ON DELETE CASCADE`, `problem_id` -> `problems(id) ON DELETE SET NULL`, `solution_id` -> `solutions(id) ON DELETE SET NULL`.
- **Columns:** `title text NOT NULL`, `summary text NOT NULL`, `submission_url text`, `status text NOT NULL DEFAULT 'submitted'`, `created_at`, `updated_at`.
- **Unique Constraint:** Optional `UNIQUE (challenge_id, author_id)` or configurable per challenge.
- **RLS:** Public `SELECT` for published entries; `INSERT`/`UPDATE` restricted to `auth.uid() = author_id` while challenge is `active`.

### 12. Projects (`projects`)
- **PK:** `id uuid`
- **FKs:** `owner_id` -> `profiles(user_id) ON DELETE SET NULL`, `source_problem_id` -> `problems(id) ON DELETE SET NULL`.
- **Columns:** `slug text UNIQUE NOT NULL`, `title text NOT NULL`, `summary text NOT NULL`, `status text NOT NULL DEFAULT 'planning'` (`planning`, `active`, `paused`, `completed`), `repo_url text`, `website_url text`, `needed_skills text[]`, `created_at`, `updated_at`.
- **Indexes:** `(status, created_at DESC)`, GIN on `needed_skills`.
- **RLS:** Public `SELECT`; authenticated `INSERT` as owner; `UPDATE`/`DELETE` restricted to owner or project admin.

### 13. Project Members (`project_members`)
- **PK:** `(project_id, user_id)`
- **FKs:** `project_id` -> `projects(id) ON DELETE CASCADE`, `user_id` -> `profiles(user_id) ON DELETE CASCADE`.
- **Columns:** `role text NOT NULL DEFAULT 'contributor'`, `status text NOT NULL DEFAULT 'pending'` (`pending`, `active`, `declined`), `joined_at timestamptz NOT NULL DEFAULT now()`.
- **RLS:** Public `SELECT` for `active` members; applicants can `INSERT` own `pending` row; project owner approves/updates status.

### 14. Notifications (`notifications`)
- **PK:** `id uuid`
- **FKs:** `recipient_id` -> `profiles(user_id) ON DELETE CASCADE`, `actor_id` -> `profiles(user_id) ON DELETE SET NULL`.
- **Columns:** `type text NOT NULL`, `entity_type text`, `entity_id uuid`, `message text NOT NULL`, `is_read boolean NOT NULL DEFAULT false`, `created_at`.
- **Indexes:** `(recipient_id, is_read, created_at DESC)`.
- **RLS:** Strict owner-only `SELECT` and `UPDATE` (`auth.uid() = recipient_id`); rows inserted by trusted database triggers/functions only (never arbitrary client writes).

### 15. Messages (`messages`)
- **PK:** `id uuid`
- **FKs:** `sender_id` -> `profiles(user_id) ON DELETE SET NULL`, `recipient_id` -> `profiles(user_id) ON DELETE SET NULL`.
- **Columns:** `conversation_key text NOT NULL` (sorted pair hash/UUIDs), `body text NOT NULL`, `read_at timestamptz NULL`, `created_at`.
- **Indexes:** `(conversation_key, created_at DESC)`, `(recipient_id, read_at)`.
- **RLS:** Strict participant-only `SELECT` (`auth.uid() IN (sender_id, recipient_id)`); `INSERT` only where `auth.uid() = sender_id` and recipient has not blocked sender.

### 16. Reports (`reports`)
- **PK:** `id uuid`
- **FKs:** `reporter_id` -> `profiles(user_id) ON DELETE SET NULL`, `resolved_by` -> `profiles(user_id) ON DELETE SET NULL`.
- **Columns:** `target_type text NOT NULL`, `target_id uuid NOT NULL`, `reason text NOT NULL`, `details text`, `status text NOT NULL DEFAULT 'open'` (`open`, `reviewing`, `resolved`, `dismissed`), `resolution_note text`, `created_at`, `resolved_at`.
- **Unique Constraint:** Partial unique index preventing duplicate open reports by the same `reporter_id` on the same `(target_type, target_id)`.
- **RLS:** Reporters can `INSERT` as self and `SELECT` their own reports; moderators/admins can `SELECT` and `UPDATE` all reports.

### 17. Bookmarks (`bookmarks`)
- **PK:** `id uuid`
- **FKs:** `user_id` -> `profiles(user_id) ON DELETE CASCADE`.
- **Columns:** `target_type text NOT NULL CHECK (target_type IN ('problem','solution','discussion','project'))`, `target_id uuid NOT NULL`, `created_at`.
- **Unique Constraint:** `UNIQUE (user_id, target_type, target_id)`.
- **RLS:** Strictly private to owner (`auth.uid() = user_id`).

### 18. Badges (`badges`) & `user_badges`
- **`badges` PK:** `id uuid` | **Columns:** `slug text UNIQUE NOT NULL`, `name text NOT NULL`, `description text NOT NULL`, `icon_name text`, `criteria text`, `created_at`.
- **`user_badges` PK:** `(user_id, badge_id)` | **FKs:** `user_id` -> `profiles`, `badge_id` -> `badges` | **Columns:** `awarded_at timestamptz NOT NULL DEFAULT now()`.
- **RLS:** Public `SELECT`; writes restricted to server-side triggers/functions or `admin`.

### 19. User Points (`user_points`)
- **PK:** `user_id uuid` -> FK `profiles(user_id) ON DELETE CASCADE`.
- **Columns:** `total_points integer NOT NULL DEFAULT 0`, `problems_count integer NOT NULL DEFAULT 0`, `solutions_count integer NOT NULL DEFAULT 0`, `accepted_solutions_count integer NOT NULL DEFAULT 0`, `updated_at`.
- **Indexes:** `(total_points DESC)` for leaderboard queries.
- **RLS:** Public `SELECT`; **no client write access** (updated solely by trusted PostgreSQL functions/triggers to prevent score tampering).

### 20. Moderation Logs (`moderation_logs`)
- **PK:** `id uuid`
- **FKs:** `actor_id` -> `profiles(user_id) ON DELETE SET NULL`.
- **Columns:** `action text NOT NULL`, `target_type text NOT NULL`, `target_id uuid`, `reason text`, `metadata jsonb NOT NULL DEFAULT '{}'::jsonb`, `created_at`.
- **Indexes:** `(created_at DESC)`, `(actor_id, created_at DESC)`, `(target_type, target_id)`.
- **RLS:** `SELECT` restricted to `moderator`/`admin`; `INSERT` only via `SECURITY DEFINER` moderation functions; **no `UPDATE` or `DELETE`** (append-only audit log).

## 4. Planned Supabase Storage Buckets

- `avatars` (public read, authenticated user writes only to `{auth.uid()}/*`, max 2 MB, JPEG/PNG/WebP only)
- `attachments` (scoped to problem/solution records, max 5 MB, strict MIME allowlist, no SVG/HTML executable uploads)
