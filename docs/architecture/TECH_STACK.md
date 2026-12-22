# CrowdSolve — Technology Stack

Every dependency in CrowdSolve is chosen intentionally to stay lightweight, maintainable, type-safe, and compatible with free-tier hosting.

## 1. Core Stack

| Layer | Technology | Role in CrowdSolve |
| :--- | :--- | :--- |
| UI Library | **React** | Declarative component architecture with strict mode |
| Language | **TypeScript (strict)** | End-to-end compile-time safety across components, routes, and database types |
| Build Tool | **Vite** | Fast HMR dev server and optimized ES2022 production bundles |
| Styling | **Tailwind CSS v4 (`@tailwindcss/vite`)** | Utility styling bound directly to centralized CSS custom property tokens |
| Routing | **React Router (`react-router-dom`)** | Nested layout routing for public, auth, workspace, and admin sections |
| Animation | **Framer Motion** | Subtle, reduced-motion-aware transitions (`<MotionConfig reducedMotion="user">`) |
| Icons | **Lucide React** | Consistent, crisp stroke-based iconography |
| Backend / BaaS | **Supabase (`@supabase/supabase-js`)** | Managed PostgreSQL, Auth (PKCE), Storage, and optional Realtime |
| Database | **PostgreSQL** | Relational data integrity, full-text search, triggers, and Row Level Security |
| Hosting Target | **Vercel (free tier)** | Static SPA deployment with rewrite rules and HTTP security headers in `vercel.json` |
| Version Control | **Git / GitHub** | Source control and future CI/CD workflows |

## 2. Quality & Tooling

- **TypeScript Compiler Configuration (`tsconfig.app.json`):** `strict: true`, `noUnusedLocals: true`, `noUnusedParameters: true`, `noUncheckedIndexedAccess: true`, `verbatimModuleSyntax: true`, `erasableSyntaxOnly: true`.
- **ESLint 9 Flat Config (`eslint.config.js`):** `@eslint/js`, `typescript-eslint` strict ruleset, `eslint-plugin-react-hooks`, `eslint-plugin-react-refresh`.

## 3. Explicitly Excluded Technologies

Per CrowdSolve engineering rules:

- **No AI APIs or paid LLM services.**
- **No unnecessary state-management libraries** until real complexity demands them (React context + hooks cover foundation needs).
- **No heavy UI component frameworks** that fight CrowdSolve's custom macOS/Linear/Stripe-inspired design tokens.
- **No exposed backend secrets or custom unverified crypto.**
