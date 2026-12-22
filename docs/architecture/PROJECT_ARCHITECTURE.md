# CrowdSolve — Project Architecture

**Product:** CrowdSolve  
**Tagline:** *Don't Just Scroll. Solve Something.*  
**Initial Market:** India  
**Future Market:** Global  

## 1. Architectural Goals

CrowdSolve is structured as a modular, feature-oriented single-page application (SPA) backed by Supabase (PostgreSQL, Auth, Storage). The foundation is engineered to evolve from an initial free-tier launch into a high-trust community problem-solving ecosystem without rewriting core layers.

Key architectural principles:

- **Feature-first modularity:** UI primitives, layout shells, domain features, and data services are strictly separated.
- **Zero-trust client boundary:** The browser only ever receives `VITE_SUPABASE_URL` and the public `VITE_SUPABASE_ANON_KEY`. All authorization is enforced in PostgreSQL via Row Level Security (RLS).
- **Honest configuration states:** If Supabase environment variables are missing, the client returns `null` safely and displays an explicit configuration badge instead of mocking data or faking interactions.
- **No AI API dependencies:** Problem discovery, categorization, matching, and search rely on structured metadata and PostgreSQL full-text indexing.
- **Accessibility & mobile-first by default:** Semantic landmarks, keyboard focus management, native `<dialog>`, reduced-motion support, and responsive layouts from the smallest viewport upward.

## 2. Folder Structure

```text
onde/
├── public/
│   └── favicon.svg                 # CrowdSolve SVG brand mark
├── src/
│   ├── app/
│   │   ├── providers/
│   │   │   └── AppProviders.tsx    # ErrorBoundary + MotionConfig (reducedMotion="user")
│   │   ├── App.tsx                 # Root composition
│   │   └── router.tsx              # React Router route tree across 4 layout shells
│   ├── assets/                     # Static media assets (future)
│   ├── components/
│   │   ├── common/                 # BrandLogo, ErrorBoundary, RoutePlaceholder, SupabaseStatusBadge
│   │   ├── layout/                 # PublicLayout, AppLayout, AuthLayout, AdminLayout
│   │   └── ui/                     # Button, Badge, Card, Input, Textarea, Avatar, Skeleton, EmptyState, Dialog
│   ├── constants/
│   │   ├── routes.ts               # Centralized typed route paths & app metadata
│   │   └── index.ts
│   ├── features/                   # Future domain modules (auth, problems, solutions, etc.)
│   ├── hooks/                      # Shared custom hooks (future)
│   ├── lib/
│   │   ├── supabase/
│   │   │   ├── client.ts           # Singleton PKCE Supabase client (returns null if unconfigured)
│   │   │   ├── env.ts              # Safe URL & key validation
│   │   │   └── index.ts
│   │   └── utilities/
│   │       └── index.ts            # cn(), getInitials(), toUserErrorMessage()
│   ├── pages/
│   │   ├── Admin/                  # Admin route shell pages
│   │   ├── App/                    # Main workspace & ecosystem shell pages
│   │   ├── Auth/                   # Login, register, forgot/reset password shells
│   │   ├── Landing/                # CrowdSolve landing page
│   │   ├── NotFound/               # Accessible 404 page
│   │   └── Public/                 # About, Help, Privacy, Terms shells
│   ├── services/                   # Typed Supabase data-access layer (future)
│   ├── styles/
│   │   ├── tokens.css              # Centralized CSS custom properties (design tokens)
│   │   └── global.css              # Tailwind v4 entry, base rules, glass/dialog/a11y helpers
│   ├── types/
│   │   ├── common.ts               # Shared app types (UserRole, AsyncState, ApiError)
│   │   ├── database.ts             # Supabase Database type scaffold
│   │   └── index.ts
│   ├── main.tsx                    # React DOM entry point
│   └── vite-env.d.ts               # Typed Vite environment declarations
├── supabase/
│   ├── migrations/                 # Ordered PostgreSQL SQL migrations (future)
│   └── seed/                       # Optional non-production dev seed scripts (future)
├── docs/
│   ├── architecture/
│   ├── database/
│   ├── security/
│   └── development/
├── .env.example                    # Public environment variable template
├── eslint.config.js                # ESLint flat config with strict TypeScript rules
├── index.html                      # Semantic HTML entry point
├── package.json
├── tsconfig.json / .app / .node    # Strict TypeScript project references
├── vercel.json                     # SPA rewrites + security headers (CSP, X-Frame-Options, etc.)
└── vite.config.ts                  # Vite + React + Tailwind v4 + @ alias
```

## 3. Application Layers

1. **Presentation Layer (`src/components/ui`, `src/components/layout`, `src/pages`)**  
   Renders accessible UI strictly driven by centralized design tokens in `src/styles/tokens.css`.
2. **Routing & Shell Layer (`src/app/router.tsx`, `src/constants/routes.ts`)**  
   Splits the platform into four distinct layout contexts: `PublicLayout`, `AuthLayout`, `AppLayout`, and `AdminLayout`.
3. **Domain Feature Layer (`src/features/*`, future)**  
   Each module (problems, solutions, communities, discussions, challenges, collaboration, notifications, messaging, profiles, authentication) will own its components, hooks, validation schemas, and feature types.
4. **Data & Integration Layer (`src/lib/supabase`, `src/services/*`)**  
   Encapsulates all Supabase Auth, PostgREST, Storage, and Realtime interactions with strict typed responses and structured error normalization.
5. **Database & Security Layer (`supabase/migrations`)**  
   PostgreSQL schema, constraints, indexes, triggers, and Row Level Security policies serving as the single source of truth for authorization.

## 4. Path Aliasing

All internal imports use the `@/` alias mapped to `./src/` in both `vite.config.ts` and `tsconfig.app.json` to keep refactors clean and avoid brittle deep relative paths.
